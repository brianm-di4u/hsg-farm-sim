// Procedural WebAudio synthesis with shared live/OfflineAudioContext DSP graph,
// pre-baked deterministic noise buffers, tab-hide suspend/resume, and probe hooks.
const MASTER_SCALE = 0.72;
const AMB_BUS_GAIN = 0.42;
const RESUME_FRESH_MS = 150;
const NOISE_SECS = 2;
// W4-S5-05: a modal ducks the ambience bus -7.5 dB under a 900 Hz low-pass (tau 70 ms: 95% there in 210 ms); weather and
// time crossfade the bed over XF seconds.
const DUCK_GAIN = 0.42, DUCK_HZ = 900, DUCK_TAU = 0.07, XF = 1.0;

// W4-S4-05: the unvaried draw, the cues that keep their own jitter (vary) and a seed from a string (FNV-1a).
const V1 = [1, 1, 1], FIXED = /^(quest|sleep|era|goals|heart|finale|click|ui_|step_|bird|talk)/;
const hashId = (s = '') => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

let live = null;
let pendingCue = null;
let resuming = null;

const A = {
  volume: 0.5,
  mute: false,
  played: 0,
  suspended: false,
  resuming: false,
  lastFlush: null,
  hasLimiter: false,
  hasSoftClip: false,
  noiseBufferCount: 0,
  noiseBufferAllocs: 0,
  log: [],
  seq: 0,
  ambVol: 0.5,
  duck: false,
  amb: { a: null, b: 'day', p: 'valley', n: [1, 6500, 0], nk: '' },
  room: 'farm',
  spotKinds: [],
  heard: [],
  era: 1,
};
export const audioState = A;

// Deterministic mulberry32 PRNG (same algorithm as src/js/sim/rng.js).
function makeRng(seed = 0x564F5631) {
  let rs = seed >>> 0;
  return () => {
    rs = (rs + 0x6D2B79F5) | 0;
    let t = rs;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth odd-length soft-clipper curve: linear up to 0.78, asymptotic ceiling strictly < 0.94.
let SOFT_CLIP_CURVE = null;
function softClipCurve() {
  if (SOFT_CLIP_CURVE) return SOFT_CLIP_CURVE;
  const n = 4097;
  const ceiling = 0.94;
  const knee = 0.78;
  const span = ceiling - knee;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const ax = Math.abs(x);
    curve[i] = ax <= knee ? x : Math.sign(x) * (knee + span * Math.tanh((ax - knee) / span));
  }
  SOFT_CLIP_CURVE = curve;
  return curve;
}

// Pre-bake two deterministic 2.0 s seamless noise buffers (white + pink) once per context.
function bakeNoiseBuffers(ctx, seed = 0x564F5631) {
  const len = Math.max(1, Math.ceil(ctx.sampleRate * NOISE_SECS));
  const rngW = makeRng(seed ^ 0xA341316C);
  const white = ctx.createBuffer(1, len, ctx.sampleRate);
  const wd = white.getChannelData(0);
  for (let i = 0; i < len; i++) wd[i] = rngW() * 2 - 1;

  const rngP = makeRng(seed ^ 0xC8013EA4);
  const pink = ctx.createBuffer(1, len, ctx.sampleRate);
  const raw = new Float32Array(len);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, peak = 0;
  for (let i = 0; i < len; i++) {
    const w = rngP() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    const p = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
    b6 = w * 0.115926;
    raw[i] = p;
    const a = Math.abs(p);
    if (a > peak) peak = a;
  }
  const norm = peak > 0 ? 0.92 / peak : 1;
  const pd = pink.getChannelData(0);
  for (let i = 0; i < len; i++) pd[i] = raw[i] * norm;
  const fade = Math.min(64, len >> 2);
  for (let i = 0; i < fade; i++) {
    const u = i / fade;
    pd[len - fade + i] = pd[len - fade + i] * (1 - u) + pd[i] * u;
  }
  return { white, pink };
}

// A biquad of one type, frequency and Q (and gain, for a peaking band).
function bq(ctx, type, f, q = 0.7, gain = 0) {
  const b = ctx.createBiquadFilter();
  b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain;
  return b;
}
const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
// W4-S4-04: the room-glue send per zone: [delay s, wet gain] (-18 dB farm .. -12 dB springs).
const ROOM = { farm: [0.028, 0.126], lake: [0.045, 0.178], ridge: [0.04, 0.2], town: [0.032, 0.224], springs: [0.036, 0.251] };
const ROOM_FB = 0.3, ROOM_TAU = 0.4;

// Shared DSP graph used identically by live AudioContext and OfflineAudioContext renders.
function createGraph(ctx, opts = {}) {
  const volume = opts.volume ?? A.volume;
  const ambVol = opts.ambVol ?? 1;
  const seed = (opts.seed ?? 0x564F5631) >>> 0;
  const gain = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };

  const master = gain(opts.mute ? 0 : volume * MASTER_SCALE);
  const sfxBus = gain(1);
  sfxBus.connect(master);
  // W4-S4-03: the UI voices have their own bus, clear of the room send
  const uiBus = gain(1);
  uiBus.connect(master);
  // W4-S4-04: one shared room-glue send off the SFX bus: a damped 28-45 ms feedback delay under an 1800 Hz low-pass,
  // its length and wet level set per zone (setRoom). No convolver.
  const R = ROOM[opts.room] || ROOM.farm, room = gain(R[1]), roomDl = ctx.createDelay(0.1), roomLp = bq(ctx, 'lowpass', 1800), fb = gain(ROOM_FB);
  roomDl.delayTime.value = R[0];
  // the 220 Hz high-pass keeps thumps dry
  chain(sfxBus, room, bq(ctx, 'highpass', 220), roomDl, roomLp, fb, roomDl);
  roomLp.connect(master);

  const ambBus = gain(AMB_BUS_GAIN * ambVol);
  // The modal duck: a low-pass (no resonance) and a gain at the end of the ambience bus, after the -3 dB 2.2 kHz carve.
  const duckLp = bq(ctx, 'lowpass', opts.duck ? DUCK_HZ : 20000, 0), duck = gain(opts.duck ? DUCK_GAIN : 1);
  chain(ambBus, bq(ctx, 'highpass', 55), bq(ctx, 'peaking', 2200, 1.2, -3), duckLp, duck, master);

  let tail = master;
  let limiter = null;
  if (typeof ctx.createDynamicsCompressor === 'function') {
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 12;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.08;
    tail = chain(tail, limiter);
  }

  let softClip = null;
  if (typeof ctx.createWaveShaper === 'function') {
    softClip = ctx.createWaveShaper();
    softClip.curve = softClipCurve();
    softClip.oversample = 'none';
    tail = chain(tail, softClip);
  }

  tail.connect(ctx.destination);

  const { white, pink } = bakeNoiseBuffers(ctx, seed);
  return { ctx, master, sfxBus, uiBus, ambBus, duck, duckLp, room, roomDl, limiter, softClip, whiteNoise: white, pinkNoise: pink, rng: makeRng(seed ^ 0x9E3779B9), v: V1, ring: {}, vlog: [] };
}

function ensure() {
  if (live) return true;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return false;
    const ctx = new C();
    live = createGraph(ctx, { volume: A.volume, mute: A.mute, ambVol: A.ambVol, duck: A.duck, room: A.room, seed: 0x564F5631 });
    applyBed();
    A.vlog = live.vlog;
    A.hasLimiter = !!live.limiter;
    A.hasSoftClip = !!live.softClip;
    A.noiseBufferCount = 2;
    A.noiseBufferAllocs += 2;
    return true;
  } catch { return false; }
}

function flushPending() {
  if (!pendingCue) return;
  const p = pendingCue;
  pendingCue = null;
  if (A.mute || A.suspended || !live || live.ctx.state !== 'running') return;
  const age = performance.now() - p.at;
  const fresh = age <= RESUME_FRESH_MS;
  A.lastFlush = { id: p.id, age: +age.toFixed(1), fresh, played: false };
  if (!fresh) return;
  fireCue(p.id, p.arg);
  A.lastFlush.played = true;
}

function requestResume() {
  if (A.mute || A.suspended || !live) return Promise.resolve();
  if (live.ctx.state === 'running') {
    flushPending();
    return Promise.resolve();
  }
  if (!resuming && typeof live.ctx.resume === 'function') {
    A.resuming = true;
    resuming = live.ctx.resume().then(() => {
      resuming = null;
      A.resuming = false;
      flushPending();
    }).catch(() => {
      resuming = null;
      A.resuming = false;
      pendingCue = null;
    });
  }
  return resuming || Promise.resolve();
}

export function setVolume(v, mute) {
  A.volume = v;
  A.mute = !!mute;
  if (A.mute) pendingCue = null;
  if (live) {
    const target = A.mute ? 0 : v * MASTER_SCALE;
    const g = live.master.gain;
    if (typeof g.setTargetAtTime === 'function') g.setTargetAtTime(target, live.ctx.currentTime, 0.015);
    else g.value = target;
  }
  if (!A.mute && !A.suspended && live && live.ctx.state === 'suspended') {
    requestResume();
  }
}

export function unlock() {
  if (A.suspended) return;
  if (ensure() && !A.mute && live.ctx.state === 'suspended') requestResume();
}

export function suspend() {
  A.suspended = true;
  pendingCue = null;
  if (live && live.ctx.state === 'running' && typeof live.ctx.suspend === 'function') {
    return live.ctx.suspend().catch(() => {});
  }
  return Promise.resolve();
}

export function resume() {
  A.suspended = false;
  if (A.mute) return Promise.resolve();
  if (live && live.ctx.state === 'suspended') {
    return requestResume();
  }
  return Promise.resolve();
}

export function contextState() {
  return live ? live.ctx.state : 'uninitialized';
}

// ---------- synthesis primitives (shared live + offline) ----------
function panDest(g, pan, dest) {
  if (!pan || typeof g.ctx.createStereoPanner !== 'function') return dest;
  const p = g.ctx.createStereoPanner();
  p.pan.value = Math.max(-0.35, Math.min(0.35, pan));
  p.connect(dest);
  return p;
}

// W4-S4-03: an { a, d, s, r } envelope: attack to v, decay (to the sustain level s, or out when s is 0), then release r;
// returns its end time.
function env(p, t, v, a, d, s, r) {
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(Math.max(0.0002, v), t + a);
  if (!s) { p.exponentialRampToValueAtTime(0.0001, t + a + d); return t + a + d; }
  p.exponentialRampToValueAtTime(v * s, t + a + d);
  p.exponentialRampToValueAtTime(0.0001, t + a + d + r);
  return t + a + d + r;
}
// One sculpted oscillator: o = { type, v, a, d, s, r, slide, lp, q, delay, t, dest }. Square and sawtooth always pass a
// low-pass (6x the pitch, never above 9.5 kHz), so no raw square blip reaches the bus (CD-WF4-07).
// W4-S4-05: the cue's draw g.v = [pitch, filter, decay] scales every voice (V1 outside a varied cue).
function adsrVoice(g, f, o) {
  const c = g.ctx, [vp, vf, vd] = g.v, t = (o.t ?? c.currentTime) + (o.delay || 0), osc = c.createOscillator(), gn = c.createGain();
  osc.type = o.type || 'sine';
  f *= vp;
  osc.frequency.setValueAtTime(f, t);
  const end = env(gn.gain, t, o.v, o.a, o.d * vd, o.s, o.r * vd);
  if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f + o.slide * vp), end);
  let dst = o.dest || g.sfxBus;
  const lp = (o.lp || (/^(square|sawtooth)$/.test(osc.type) ? f * 6 : 0)) * vf;
  if (lp) { const fl = c.createBiquadFilter(); fl.frequency.value = Math.min(9500, lp); fl.Q.value = o.q ?? 0.7; fl.connect(dst); dst = fl; }
  osc.connect(gn); gn.connect(dst); osc.start(t); osc.stop(end + 0.02);
}
// One band of the shared noise: o = { type (default band-pass), f, q, pink, v, a, d, s, r, delay, t, dest }.
function filteredNoise(g, o) {
  const c = g.ctx, t = (o.t ?? c.currentTime) + (o.delay || 0), s = c.createBufferSource(), fl = c.createBiquadFilter(), gn = c.createGain();
  s.buffer = o.pink ? g.pinkNoise : g.whiteNoise;
  s.loop = true;
  const offset = g.rng() * (NOISE_SECS - 0.1);
  fl.type = o.type || 'bandpass';
  fl.frequency.value = o.f * g.v[1];
  if (o.q != null) fl.Q.value = o.q;
  const end = env(gn.gain, t, o.v, o.a, o.d * g.v[2], o.s, o.r * g.v[2]);
  s.connect(fl); fl.connect(gn); gn.connect(o.dest || g.sfxBus);
  s.start(t, offset); s.stop(end + 0.02);
}
// The older call shapes, as plain attack/decay voices on the primitives above.
function tone(g, freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0, baseT = g.ctx.currentTime, dest = g.sfxBus) {
  const a = Math.max(0.002, Math.min(0.01, dur * 0.3));
  adsrVoice(g, freq, { type, v: vol, a, d: Math.max(dur, a + 0.006) - a, slide, delay, t: baseT, dest });
}
function noiseBurst(g, dur, vol = 0.2, hp = 800, delay = 0, baseT = g.ctx.currentTime, opts = {}) {
  const a = Math.max(0.002, opts.attack ?? 0.004);
  filteredNoise(g, { ...opts, type: opts.filterType || 'highpass', f: hp, v: vol, a, d: Math.max(dur, a + 0.008) - a, delay, t: baseT });
}
const tones = (g, t, w, ...L) => L.forEach(([f, d, v, sl = 0, at = 0]) => tone(g, f, d, w, v, sl, at, t));
const sus = (g, t, f, type, v, d, slide, delay) => adsrVoice(g, f, { type, v, a: 0.035, d, s: 0.5, r: d * 1.2, slide, delay, t });
const BP3 = { filterType: 'bandpass', q: 3 };

const SOUNDS = {
  till: (g, t) => { noiseBurst(g, 0.12, 0.25, 200, 0, t); tone(g, 90, 0.1, 'triangle', 0.2, 0, 0, t); },
  // W4-S4-03: water pours as a pink trickle under 1.6 kHz with a 900 Hz band (was white noise over an 1800 Hz high-pass: radio static).
  water: (g, t) => { filteredNoise(g, { type: 'lowpass', f: 1600, q: 1.1, pink: 1, v: 0.15, a: 0.02, d: 0.08, s: 0.5, r: 0.16, t }); filteredNoise(g, { f: 900, q: 1.4, pink: 1, v: 0.06, a: 0.01, d: 0.06, s: 0.6, r: 0.12, delay: 0.03, t }); },
  splash: (g, t) => { noiseBurst(g, 0.3, 0.18, 900, 0, t); tone(g, 500, 0.15, 'sine', 0.08, -300, 0, t); },
  plant: (g, t) => tone(g, 420, 0.08, 'triangle', 0.15, 120, 0, t),
  pickup: (g, t) => tones(g, t, 'square', [660, 0.07, 0.08], [990, 0.08, 0.07, 0, 0.06]),
  chop: (g, t) => { noiseBurst(g, 0.07, 0.3, 400, 0, t); tone(g, 160, 0.08, 'triangle', 0.25, -60, 0, t); },
  clink: (g, t) => { tones(g, t, 'triangle', [1400, 0.12, 0.15]); tones(g, t, 'sine', [2100, 0.08, 0.08, 0, 0.02]); },
  // W4-S4-05: a novaculite outcrop rings like flint: inharmonic 2.4 + 3.9 kHz partials over a short pick tick, longer
  // and brighter than a field rock's 1400 + 2100 Hz clink.
  clink_novaculite: (g, t) => { noiseBurst(g, 0.018, 0.08, 3000, 0, t, { filterType: 'bandpass', q: 2 }); tones(g, t, 'sine', [2400, 0.26, 0.09], [3900, 0.18, 0.05, 0, 0.003]); tones(g, t, 'triangle', [1100, 0.05, 0.07]); },
  // The Ch 5-6 Garden Tiller churns in three staggered pulses on its swing's ticks 3, 5 and 7 (impact, +33, +67 ms).
  tiller: (g, t) => [0, 0.033, 0.067].forEach((delay, i) => { filteredNoise(g, { type: 'lowpass', f: 640 - i * 90, pink: 1, v: 0.3, a: 0.004, d: 0.07, delay, t }); adsrVoice(g, 72 + i * 9, { type: 'sawtooth', v: 0.14, a: 0.003, d: 0.05, slide: -14, delay, t }); }),
  swish: (g, t) => noiseBurst(g, 0.15, 0.12, 2500, 0, t),
  coin: (g, t) => tones(g, t, 'square', [988, 0.08, 0.08], [1319, 0.14, 0.08, 0, 0.07]),
  drop: (g, t) => tone(g, 300, 0.1, 'triangle', 0.15, -120, 0, t),
  craft: (g, t) => tones(g, t, 'triangle', [523, 0.08, 0.15], [659, 0.08, 0.15, 0, 0.08], [784, 0.12, 0.15, 0, 0.16]),
  place: (g, t) => tone(g, 220, 0.12, 'triangle', 0.2, -40, 0, t),
  // Two crunchy bites (was a 330 Hz square buzzer).
  eat: (g, t) => [0, 0.11].forEach((delay) => { filteredNoise(g, { f: 1400, q: 1.4, pink: 1, v: 0.095, a: 0.004, d: 0.05, delay, t }); adsrVoice(g, 180, { type: 'triangle', v: 0.06, a: 0.004, d: 0.05, slide: -40, delay, t }); }),
  cast: (g, t) => { noiseBurst(g, 0.2, 0.08, 3000, 0, t); tone(g, 700, 0.25, 'sine', 0.06, -400, 0, t); },
  // Two quick bobber plunks with a splash tick (was an 880 Hz square alarm).
  bite: (g, t) => [0, 0.12].forEach((delay) => { adsrVoice(g, 1250, { v: 0.1, a: 0.003, d: 0.07, slide: -650, delay, t }); filteredNoise(g, { f: 1800, q: 1.5, v: 0.06, a: 0.002, d: 0.04, delay, t }); }),
  catch: (g, t) => tones(g, t, 'triangle', [523, 0.1, 0.18], [784, 0.1, 0.18, 0, 0.09], [1047, 0.18, 0.18, 0, 0.18]),
  nope: (g, t) => tone(g, 160, 0.15, 'square', 0.08, -40, 0, t),
  // W4-S4-05: each person talks in a range of their own inside 220-560 Hz: a base seeded by their id (240-440 Hz), two
  // syllables up to 16% above it and a glide of -20..+40 Hz (no id: the old 500-620 Hz blip).
  talk: (g, t, who) => { const h = hashId(who), b = who ? 240 + h % 201 : 500, sl = who ? (h >>> 8) % 61 - 20 : 0; for (const at of who ? [0, 0.085] : [0]) tone(g, b * (1 + g.rng() * 0.16), 0.06, 'triangle', 0.08, sl, at, t); },
  // W4-S5-03: milestone stingers voiced in the chapter's palette (`ch` overrides it: the era turn speaks the new era).
  quest: (g, t, ch) => stinger(g, t, 'quest', ch),
  sleep: (g, t, ch) => stinger(g, t, 'sleep', ch),
  era: (g, t, ch) => stinger(g, t, 'era', ch),
  goals: (g, t, ch) => stinger(g, t, 'goals', ch),
  heart: (g, t, ch) => stinger(g, t, 'heart', ch),
  finale: (g, t) => stinger(g, t, 'finale', 6),
  // W4-S5-02: the UI speaks in the chapter's frame material (ui.js MATERIAL), one voice per verb. 'click' is ui_tap.
  click: (g, t) => uiVoice(g, t, 'tap'),
  ui_tap: (g, t) => uiVoice(g, t, 'tap'),
  ui_tab: (g, t) => uiVoice(g, t, 'tab'),
  ui_open: (g, t) => uiVoice(g, t, 'open'),
  ui_close: (g, t) => uiVoice(g, t, 'close'),
  ui_hotbar: (g, t, slot) => uiVoice(g, t, 'hotbar', slot),
  ui_refuse: (g, t) => uiVoice(g, t, 'refuse'),
  bird: (g, t) => birdCall(g, t, 0.075, g.sfxBus),
  // W4-S5-04: soft surface footsteps (voice gain 0.08-0.11, about -22..-19 dB) and diegetic world-contact cues.
  step_grass: (g, t) => step(g, t, 1500, 0.6, 0.07, 0.09, 0, 1),
  step_grit: (g, t) => step(g, t, 3200, 0.9, 0.05, 0.1, 0, 0),
  step_snow: (g, t) => step(g, t, 1100, 0.8, 0.11, 0.1, 0, 0),
  step_wood: (g, t) => step(g, t, 760, 3, 0.05, 0.08, 180, 1),
  step_stone: (g, t) => step(g, t, 2600, 2, 0.03, 0.09, 300, 0),
  grind: (g, t) => { noiseBurst(g, 0.6, 0.3, 220, 0, t, { pink: 1, filterType: 'lowpass', attack: 0.08 }); tone(g, 70, 0.5, 'triangle', 0.12, -10, 0, t); noiseBurst(g, 0.45, 0.05, 3000, 0.08, t, { filterType: 'bandpass', q: 0.7, attack: 0.05 }); },
  soak: (g, t) => { noiseBurst(g, 0.9, 0.08, 1300, 0, t, { pink: 1, filterType: 'bandpass', q: 0.6, attack: 0.25 }); noiseBurst(g, 0.55, 0.1, 480, 0.2, t, { pink: 1, filterType: 'lowpass', attack: 0.06 }); tone(g, 190, 0.45, 'sine', 0.05, -70, 0.25, t); },
  pet: (g, t) => { tone(g, 540, 0.09, 'sine', 0.06, 160, 0, t); tone(g, 720, 0.1, 'sine', 0.05, 120, 0.1, t); noiseBurst(g, 0.12, 0.04, 1600, 0, t, { pink: 1, filterType: 'bandpass', q: 0.7, attack: 0.02 }); },
  feed: (g, t) => { noiseBurst(g, 0.24, 0.09, 2200, 0, t, { pink: 1, filterType: 'bandpass', q: 0.6, attack: 0.03 }); tone(g, 150, 0.07, 'triangle', 0.09, -30, 0.12, t); },
  // W4-S4-02: distinct cues for refusals, warnings and outcomes that used to be silent or shared one sound.
  // tones(): [Hz, s, gain, slide, delay] voices of one wave; sus(): a sustained { a, d, s: 0.5, r } voice.
  empty_jug: (g, t) => { tones(g, t, 'triangle', [520, 0.06, 0.09]); tones(g, t, 'sine', [1170, 0.04, 0.035]); noiseBurst(g, 0.03, 0.05, 900, 0.07, t, BP3); },
  jug_fill: (g, t) => { filteredNoise(g, { f: 700, q: 0.8, pink: 1, v: 0.08, a: 0.03, d: 0.15, s: 0.6, r: 0.15, t }); tones(g, t, 'sine', [300, 0.07, 0.07, 160], [360, 0.07, 0.07, 160, 0.09], [430, 0.07, 0.07, 160, 0.18]); },
  fish_early: (g, t) => { noiseBurst(g, 0.12, 0.07, 2500, 0, t); tones(g, t, 'sine', [260, 0.14, 0.07, -120, 0.04]); },
  fish_dud: (g, t) => tones(g, t, 'sine', [330, 0.2, 0.06, -90], [247, 0.22, 0.05, -60, 0.14]),
  low_energy: (g, t) => { sus(g, t, 196, 'triangle', 0.07, 0.12, -30); sus(g, t, 165, 'triangle', 0.06, 0.16, -25, 0.2); },
  bedtime: (g, t) => { sus(g, t, 392, 'sine', 0.06, 0.14); sus(g, t, 330, 'sine', 0.05, 0.2, 0, 0.32); },
  collapse: (g, t) => { noiseBurst(g, 0.25, 0.22, 300, 0, t, { pink: 1, filterType: 'lowpass' }); tones(g, t, 'triangle', [110, 0.4, 0.12, -50]); tones(g, t, 'sine', [220, 0.5, 0.04, -110, 0.15]); },
  tree_fall: (g, t) => { SOUNDS.chop(g, t); tones(g, t, 'sawtooth', [140, 0.3, 0.06, -60, 0.05]); noiseBurst(g, 0.3, 0.24, 500, 0.28, t, { pink: 1, filterType: 'lowpass', attack: 0.02 }); },
  rock_break: (g, t, kind) => { SOUNDS[kind === 'outcrop' ? 'clink_novaculite' : 'clink'](g, t); noiseBurst(g, 0.22, 0.2, 700, 0.02, t, { pink: 1, filterType: 'bandpass', q: 0.8 }); tones(g, t, 'triangle', [95, 0.15, 0.12, -30, 0.02]); },
  gift_love: (g, t) => tones(g, t, 'sine', [660, 0.1, 0.13], [880, 0.1, 0.13, 0, 0.09], [1320, 0.22, 0.13, 0, 0.18]),
  gift: (g, t) => tones(g, t, 'sine', [660, 0.1, 0.15], [880, 0.16, 0.15, 0, 0.1]),
  gift_neutral: (g, t) => tones(g, t, 'sine', [660, 0.16, 0.1, -70]),
  buy_animal: (g, t) => { SOUNDS.coin(g, t); sus(g, t, 180, 'sawtooth', 0.05, 0.2, 40, 0.22); },
  build_brick: (g, t) => { SOUNDS.coin(g, t); for (const at of [0.2, 0.32]) { tones(g, t, 'triangle', [240, 0.06, 0.12, -30, at]); noiseBurst(g, 0.04, 0.1, 1200, at, t, BP3); } },
  donate_chime: (g, t) => tones(g, t, 'sine', [1047, 0.6, 0.08], [2637, 0.3, 0.03], [1568, 0.6, 0.06, 0, 0.12]),
};
// Per era: [noise band Hz (0 = none), partial A Hz, partial B Hz (0 = none), partial A wave].
const ERA_UI = [0,
  // 1807 stitch: taut hide and cedar tap (BPF 380-620 Hz + 180 Hz thump)
  [500, 180, 0, 'triangle'],
  // 1871 grain: hollow sawn-plank knock (460 + 920 Hz)
  [460, 920, 0, 'triangle'],
  // 1886 bead: polished brass ping
  [0, 1480, 2960, 'sine'],
  // 1931 double: crisp gilt-enamel Deco tick
  [0, 1120, 2240, 'triangle'],
  // 1955 chrome: anodized detent click + 620 Hz latch
  [1850, 620, 0, 'triangle'],
  // 2026 led: frosted glass pulse
  [0, 1320, 2640, 'sine'],
];
// A 30 ms hit (+/-7% jitter); a tab sits 15% higher, the hotbar climbs a semitone a slot (voice gain 0.1, -20 dB; other verbs 0.07, -23 dB), open adds a rising
// second hit (70 ms), close a falling one (55 ms), and a refusal two low, soft hits.
function uiVoice(g, t, verb, slot = 0) {
  const [nb, fa, fb, w] = ERA_UI[A.era] || ERA_UI[1];
  const m = (0.93 + g.rng() * 0.14) * (verb === 'tab' ? 1.15 : verb === 'refuse' ? 0.6 : verb === 'hotbar' ? 0.9 * 2 ** (slot / 12) : 1);
  const d = verb === 'open' ? 0.07 : verb === 'close' ? 0.055 : 0.03, v = verb === 'hotbar' ? 0.1 : 0.07;
  const hit = (k, at, vv) => {
    if (nb) noiseBurst(g, d * 0.6, vv, nb * m * k, at, t, { filterType: 'bandpass', q: 3, attack: 0.002, dest: g.uiBus });
    tone(g, fa * m * k, d, w, vv * (nb ? 0.8 : 1), 0, at, t, g.uiBus);
    if (fb) tone(g, fb * m * k, d * 0.6, 'sine', vv * 0.35, 0, at, t, g.uiBus);
  };
  hit(1, 0, v);
  if (verb === 'open') hit(1.26, 0.035, v * 0.7);
  else if (verb === 'close') hit(0.8, 0.03, v * 0.6);
  else if (verb === 'refuse') hit(0.89, 0.07, v * 0.8);
}
export function setEra(ch) { A.era = ch; }
// Stinger palettes per era: [root Hz, chord (semitones), wave, low-pass Hz (0 = none), overtone ratio, overtone gain, tremolo Hz].
const ERA_ST = [0,
  // 1807 open-fifth folk pluck (D)
  [146.8, [0, 7, 12, 19, 24], 'triangle', 0, 2, 0.3, 0],
  // 1871 Americana triad (G)
  [196, [0, 4, 7, 12, 16], 'triangle', 0, 3, 0.12, 0],
  // 1886 parlor brass under a bell partial (F)
  [174.6, [0, 4, 7, 12, 16], 'sawtooth', 1200, 2.76, 0.22, 0],
  // 1931 warm maj6/7 Deco chord (Eb)
  [155.6, [0, 4, 9, 11, 16], 'triangle', 2400, 2, 0.15, 0],
  // 1955 vibraphone shimmer (C maj9, 5.5 Hz tremolo)
  [261.6, [0, 4, 7, 11, 14], 'sine', 0, 4, 0.2, 5.5],
  // 2026 bright open major (A)
  [220, [0, 4, 7, 12, 16, 19], 'triangle', 0, 2, 0.35, 0],
];
// the era stinger and the era wipe (main.js startWipe) share this length
export const ERA_STING_S = 1.8;
// One stinger note in an era voice: attack `at`, exponential release to t + d.
function sting(g, t, f, d, v, E, at = 0.006) {
  const c = g.ctx, o = c.createOscillator(), gn = c.createGain();
  let dst = g.sfxBus;
  if (E[3]) { const lp = c.createBiquadFilter(); lp.frequency.value = E[3]; lp.connect(dst); dst = lp; }
  if (E[6]) { const tg = c.createGain(), l = c.createOscillator(), lg = c.createGain(); tg.gain.value = 0.75; l.frequency.value = E[6]; lg.gain.value = 0.25; l.connect(lg); lg.connect(tg.gain); tg.connect(dst); dst = tg; l.start(t); l.stop(t + d + 0.02); }
  o.type = E[2]; o.frequency.value = f;
  gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(v, t + at); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(gn); gn.connect(dst); o.start(t); o.stop(t + d + 0.02);
  if (E[4]) tone(g, f * E[4], d * 0.45, 'sine', v * E[5], 0, 0, t);
}
// quest 0.87 s rising; sleep 1.0 s falling; heart 0.93 s two-note lift; goals waits out the quest arpeggio (0.45 s), then
// runs up into a held chord (ends 1.71 s); era swells every chord tone to the wipe's midpoint (0.9 s) and is gone by
// 1.76 s; finale is a IV-V-I cadence in the 2026 voice, the I held to 1.76 s (CD-WF4-06: stingers stay <= 1.8 s).
function stinger(g, t, verb, ch) {
  const E = ERA_ST[ch] || ERA_ST[A.era] || ERA_ST[1], C = E[1], L = C.length, n = (i) => E[0] * 2 ** (C[i % L] / 12 + Math.floor(i / L));
  if (verb === 'quest') for (let i = 0; i < 4; i++) sting(g, t + i * 0.09, n(i + 1), 0.6, 0.13, E);
  else if (verb === 'sleep') [3, 2, 0].forEach((k, i) => sting(g, t + i * 0.2, n(k), 0.6, 0.1, E, 0.03));
  else if (verb === 'heart') { sting(g, t, n(L + 1), 0.8, 0.09, E); sting(g, t + 0.13, n(L + 2), 0.8, 0.09, E); }
  else if (verb === 'goals') { for (let i = 0; i < 3; i++) sting(g, t + 0.45 + i * 0.07, n(i + 2), 0.3, 0.1, E); for (let i = 0; i < 4; i++) sting(g, t + 0.66, n(i), 1.05, 0.07, E, 0.02); }
  else if (verb === 'era') C.forEach((_, i) => sting(g, t + i * 0.12, n(i), 1.76 - i * 0.12, 0.05, E, Math.max(0.006, 0.9 - i * 0.12)));
  else [[5, 9, 12], [7, 11, 14], [0, 4, 7, 12]].forEach((tri, k) => tri.forEach((s) => sting(g, t + k * 0.4, E[0] * 2 ** (s / 12), k < 2 ? 0.5 : 0.96, 0.045, E, 0.015)));
}
// One footfall: a band of noise (pink for soft ground) plus an optional hollow thump, each jittered +/-10%.
function step(g, t, f, q, dur, vol, thump, pink) {
  const j = () => 0.9 + g.rng() * 0.2;
  noiseBurst(g, dur * j(), vol, f * j(), 0, t, { filterType: 'bandpass', q, pink, attack: 0.003 });
  if (thump) tone(g, thump * j(), dur, 'triangle', vol * 0.8, -thump * 0.3, 0, t);
}

// W4-S4-05: anti-repetition. A recurring cue draws one of 7 pitch steps across +/-6% that is neither of its last two
// (the 2-step ring guard), a filter cutoff within +/-10% and a decay within +/-8%; all of the cue's voices share it.
// Stingers, UI voices, footsteps, birds and talk keep their own shapes and jitter.
function vary(g, id) {
  if (FIXED.test(id)) return V1;
  const R = g.ring[id] || (g.ring[id] = []);
  let s;
  do s = Math.floor(g.rng() * 7); while (R.includes(s));
  R.unshift(s); R.length = Math.min(2, R.length);
  const v = [1 + (s - 3) * 0.02, 0.9 + g.rng() * 0.2, 0.92 + g.rng() * 0.16];
  g.vlog.push([id, s, ...v.map((x) => +x.toFixed(3))]); if (g.vlog.length > 16) g.vlog.shift();
  return v;
}

function fireCue(id, arg) {
  const f = SOUNDS[id];
  if (!f || !live) return;
  try {
    live.v = vary(live, id);
    f(live, live.ctx.currentTime, arg);
    A.played++;
  } catch { /* ignore */ } finally { live.v = V1; }
}

// `arg` reaches the cue (the hotbar slot). Every requested cue is logged for the tests, audible or not.
export function play(id, arg) {
  if (!SOUNDS[id]) return;
  A.seq++; A.log.push(id); if (A.log.length > 16) A.log.shift();
  if (A.mute || A.suspended || !ensure()) return;
  if (live.ctx.state === 'running') {
    pendingCue = null;
    fireCue(id, arg);
  } else if (live.ctx.state === 'suspended') {
    A.lastFlush = null;
    pendingCue = { id, arg, at: performance.now() };
    requestResume();
  }
}

// ---------- 2-node Hades-lean ambience scenes (used by OfflineAudioContext previews & Wave 3 director) ----------
const AMBIENCE_SCENES = {
  'ch1-farm-day': {
    chA: { pink: true, type: 'lowpass', freq: 920, q: 0.7, gain: 0.30, pan: 0.24, lfo: { rate: 0.14, depth: 0.22 } },
    chB: { pink: true, type: 'lowpass', freq: 380, q: 0.6, gain: 0.22, pan: -0.22 },
    spots: ['bird', 'crackle'],
  },
  'ch2-mill-day': {
    chA: { pink: true, type: 'bandpass', freq: 620, q: 0.85, gain: 0.34, pan: 0.28, lfo: { rate: 0.85, depth: 0.30 } },
    chB: { pink: true, type: 'lowpass', freq: 400, q: 0.65, gain: 0.22, pan: -0.20 },
    spots: ['wood', 'bird'],
  },
  'ch3-row-day': {
    chA: { pink: false, type: 'bandpass', freq: 1100, q: 0.8, gain: 0.22, pan: 0.26, lfo: { rate: 0.18, depth: 0.25 } },
    chB: { pink: true, type: 'lowpass', freq: 440, q: 0.65, gain: 0.24, pan: -0.24 },
    spots: ['steam', 'bell'],
  },
  'ch4-town-night': {
    chA: { pink: true, type: 'lowpass', freq: 300, q: 0.7, gain: 0.26, pan: -0.25 },
    chB: { pink: true, type: 'lowpass', freq: 540, q: 0.7, gain: 0.20, pan: 0.25, lfo: { rate: 0.18, depth: 0.24 } },
    spots: ['cricket', 'muffled'],
  },
  'ch5-farm-rain': {
    chA: { pink: true, type: 'bandpass', freq: 1150, q: 0.65, gain: 0.36, pan: -0.20 },
    chB: { pink: false, type: 'bandpass', freq: 2500, q: 1.0, gain: 0.16, pan: 0.22 },
    spots: ['drop'],
  },
  'ch6-lake-day': {
    chA: { pink: true, type: 'lowpass', freq: 680, q: 0.7, gain: 0.32, pan: 0.30, lfo: { rate: 0.16, depth: 0.32 } },
    chB: { pink: true, type: 'lowpass', freq: 420, q: 0.65, gain: 0.22, pan: -0.26 },
    spots: ['bird', 'lap'],
  },
};

function scheduleSpot(g, kind, t, gain, pan) {
  const dst = panDest(g, pan, g.ambBus);
  const rr = (a, b) => a + (b - a) * g.rng();
  switch (kind) {
    case 'bird': birdCall(g, t, gain, dst); break;
    case 'crackle':
      noiseBurst(g, 0.035, gain, rr(2600, 4200), 0, t, { dest: dst, filterType: 'bandpass', q: 1.6, attack: 0.002 });
      break;
    case 'wood':
      noiseBurst(g, 0.055, gain, rr(460, 760), 0, t, { pink: true, dest: dst, filterType: 'bandpass', q: 2.2, attack: 0.002 });
      break;
    case 'steam':
      noiseBurst(g, rr(0.6, 1.1), gain, rr(1800, 2800), 0, t, { dest: dst, filterType: 'bandpass', q: 1.1, attack: 0.08 });
      break;
    case 'bell':
      tone(g, rr(760, 920), 0.75, 'sine', gain * 0.65, 0, 0, t, dst);
      tone(g, rr(1520, 1840), 0.38, 'sine', gain * 0.25, 0, 0, t, dst);
      break;
    case 'cricket': {
      const f = rr(4100, 4700);
      for (let i = 0; i < 3; i++) tone(g, f, 0.03, 'sine', gain * 0.55, 0, i * 0.055, t, dst);
      break;
    }
    case 'muffled': {
      const lp = g.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 740;
      lp.connect(dst);
      tone(g, 220, 0.8, 'triangle', gain * 0.5, 0, 0, t, lp);
      tone(g, 277.2, 0.75, 'sine', gain * 0.35, 0, 0.05, t, lp);
      break;
    }
    case 'drop':
      tone(g, rr(1100, 1750), 0.055, 'sine', gain * 0.65, -420, 0, t, dst);
      break;
    case 'lap':
      noiseBurst(g, rr(0.45, 0.9), gain, rr(520, 820), 0, t, { pink: true, dest: dst, filterType: 'bandpass', q: 0.9, attack: 0.08 });
      break;
    default: break;
  }
}

// W4-S5-01: a two-note bird call; pitch, glide and gap each jitter +/-15% so no two calls share a contour.
function birdCall(g, t, gain, dst) {
  const j = () => 0.85 + g.rng() * 0.3, f = 2600 * j();
  tone(g, f, 0.07, 'sine', gain * 0.7, 360 * j(), 0, t, dst);
  tone(g, f * 1.15 * j(), 0.09, 'sine', gain * 0.65, -280 * j(), 0.11 * j(), t, dst);
}
// One continuous bed channel: a looping shared noise buffer through a filter, fading in from t over `fade` seconds.
// Channel A also feeds a parallel band-pass (pf -> pg) from the same source: the place bed it crossfades into (W4-S5-01).
// W4-S4-04: that path also runs through a distance low-pass (pl) and a pan (pp); N = [gain share, low-pass Hz, pan].
function bedVoice(g, ch, t, fade, P, N = NEAR0) {
  const src = g.ctx.createBufferSource();
  src.buffer = ch.pink ? g.pinkNoise : g.whiteNoise;
  src.loop = true;
  const flt = bq(g.ctx, ch.type || 'lowpass', ch.freq, ch.q ?? 0.7);
  const gn = g.ctx.createGain();
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.linearRampToValueAtTime(ch.gain, t + fade);
  let lfo = null;
  if (ch.lfo) {
    lfo = g.ctx.createOscillator();
    const lg = g.ctx.createGain();
    lfo.frequency.value = ch.lfo.rate;
    lg.gain.value = ch.gain * ch.lfo.depth * 0.45;
    lfo.connect(lg);
    lg.connect(gn.gain);
    lfo.start(t);
  }
  const cg = g.ctx.createGain();
  src.connect(flt);
  flt.connect(cg);
  cg.connect(gn);
  let pf = null, pl = null, pg = null, pp = null;
  if (P) {
    pf = bq(g.ctx, 'bandpass', P[1], P[2]); pl = bq(g.ctx, 'lowpass', N[1]); pg = g.ctx.createGain();
    cg.gain.value = P[0]; pg.gain.value = P[3] * N[0];
    chain(src, pf, pl, pg);
    if (g.ctx.createStereoPanner) { pp = g.ctx.createStereoPanner(); pp.pan.value = N[2]; chain(pg, pp, gn); } else pg.connect(gn);
  }
  gn.connect(panDest(g, ch.pan || 0, g.ambBus));
  src.start(t, g.rng() * (NOISE_SECS - 0.1));
  return { src, flt, cg, pf, pl, pg, pp, gn, lfo };
}
function fadeStop(v, t, d) {
  ramp(v.gn.gain, 0.0001, t, d);
  v.src.stop(t + d);
  if (v.lfo) v.lfo.stop(t + d);
}
// The place path's targets: [chapter-path gain, band-pass Hz, Q, place gain, distance low-pass Hz, pan].
const placeParams = (v) => [v.cg.gain, v.pf.frequency, v.pf.Q, v.pg.gain, v.pl.frequency, v.pp && v.pp.pan];
const placeTargets = (P, N) => [P[0], P[1], P[2], P[3] * N[0], N[1], N[2]];
function ramp(p, v, t, d = XF) {
  if (!p) return;
  p.cancelScheduledValues(t);
  p.setValueAtTime(p.value, t);
  p.linearRampToValueAtTime(v, t + d);
}

function scheduleAmbience(g, sceneName, seconds, place, near = NEAR0) {
  const def = AMBIENCE_SCENES[sceneName];
  if (!def) return null;
  let continuousNoiseNodes = 0;
  for (const ch of [def.chA, def.chB]) {
    if (!ch) continue;
    const v = bedVoice(g, ch, 0, 0.025, ch === def.chA && PLACE[place], near);
    v.gn.gain.setValueAtTime(ch.gain, Math.max(0.04, seconds - 0.03));
    v.gn.gain.linearRampToValueAtTime(0.0001, seconds);
    v.src.stop(seconds + 0.02);
    if (v.lfo) v.lfo.stop(seconds + 0.02);
    continuousNoiseNodes++;
  }
  let spotCount = 0;
  for (const k of def.spots) {
    const [lo, hi, gain] = SPOT[k];
    for (let t = 0.25 + g.rng() * Math.min(2.5, hi * 0.5); t < seconds - 0.35; t += lo + g.rng() * (hi - lo)) {
      scheduleSpot(g, k, t, gain, (g.rng() * 2 - 1) * 0.32);
      spotCount++;
    }
  }
  return { continuousNoiseNodes, spotCount };
}

// ---------- the live ambience bed (W4-S5-05) ----------
// Channel A is the chapter's place bed (Ch 5 borrows the Ch 1 farm bed: its preview scene is a rain day); channel B the
// weather/time layer. Each channel is one looping noise source (CD-WF4-07). Weather and time morph channel B's filter
// and level over XF (1.0 s); a chapter change fades the old pair out (0.45 s) before the new pair fades in (0.55 s), so
// no more than 2 sources ever run.
// W4-S5-01 director: where the player stands crossfades channel A (over XF) between the chapter bed and a place bed on
// the same source: [chapter-path gain, place band-pass Hz, Q, place-path gain]. The valley is the chapter bed alone.
const PLACE = {
  valley: [1, 900, 0.7, 0],
  // Gulpha Creek's babble
  creek: [0.45, 1500, 0.7, 1.5],
  // steam hiss off the tufa
  springs: [0.4, 2700, 0.9, 1.3],
  // the Cold Spring trickle
  cold: [0.5, 1900, 1.2, 1.4],
  // Lake Hamilton's wash
  lake: [0.5, 520, 0.6, 1.3],
  // the mill wheel's churn
  mill: [0.45, 300, 1.3, 1.6],
};
const BED_A = [0, 'ch1-farm-day', 'ch2-mill-day', 'ch3-row-day', 'ch4-town-night', 'ch1-farm-day', 'ch6-lake-day'];
const LAYER_B = {
  day: { freq: 320, q: 0.35, gain: 0.22 },
  night: { freq: 240, q: 0.4, gain: 0.26 },
  rain: { freq: 1150, q: 0.65, gain: 0.36 },
  snow: { freq: 330, q: 0.4, gain: 0.15 },
  fog: { freq: 520, q: 0.45, gain: 0.2 },
};
let bed = null;
function applyBed() {
  if (!live) return;
  const g = live, t = g.ctx.currentTime, a = A.ambVol > 0 ? BED_A[A.amb.a] || null : null, L = LAYER_B[A.amb.b] || LAYER_B.day;
  const P = PLACE[A.amb.p] || PLACE.valley;
  if (bed && bed.a === a) {
    if (bed.b !== A.amb.b) { bed.b = A.amb.b; bed.xfAt = t; ramp(bed.vb.flt.frequency, L.freq, t); ramp(bed.vb.flt.Q, L.q, t); ramp(bed.vb.gn.gain, L.gain, t); }
    const T = placeTargets(P, A.amb.n), Q = placeParams(bed.va);
    if (bed.p !== A.amb.p) { bed.p = A.amb.p; bed.pAt = t; Q.forEach((q, i) => ramp(q, T[i], t)); }
    // W4-S4-04: walking nearer or farther retargets the place path's share, low-pass and pan; inside a place change's
    // crossfade the ramp keeps its end time, so the crossfade never becomes a step.
    else if (bed.nk !== A.amb.nk) { const left = bed.pAt + XF - t; for (let i = 3; i < 6; i++) if (Q[i]) { if (left > 0.02) ramp(Q[i], T[i], t, left); else Q[i].setTargetAtTime(T[i], t, NEAR_TAU); } }
    bed.nk = A.amb.nk;
    return;
  }
  let t1 = t;
  if (bed) { fadeStop(bed.va, t, XF * 0.45); fadeStop(bed.vb, t, XF * 0.45); t1 += XF * 0.45; }
  bed = null;
  if (!a) return;
  const def = AMBIENCE_SCENES[a];
  bed = { a, b: A.amb.b, p: A.amb.p, nk: A.amb.nk, xfAt: t1, pAt: t1, va: bedVoice(g, def.chA, t1, XF * 0.55, P, A.amb.n), vb: bedVoice(g, { pink: true, type: 'bandpass', pan: def.chB.pan, ...L }, t1, XF * 0.55) };
}
// The chapter (0 = none: title), the weather/time layer ('day', 'night', 'rain', 'snow', 'fog'), the place (PLACE) and
// how near its landmark is (N, main.js ambPlace).
const NEAR0 = [1, 6500, 0], NEAR_TAU = 0.45;
export function setAmbience(ch, layer, place = 'valley', near = NEAR0) {
  const nk = near.join();
  if (A.amb.a === ch && A.amb.b === layer && A.amb.p === place && A.amb.nk === nk) return;
  A.amb = { a: ch, b: layer, p: place, n: near, nk };
  applyBed();
}
// W4-S4-04: the zone sets the room send's length and wet level, gliding over ROOM_TAU so zones blend.
export function setRoom(zone) {
  if (A.room === zone || !ROOM[zone]) return;
  A.room = zone;
  if (!live) return;
  const [d, w] = ROOM[zone], t = live.ctx.currentTime;
  live.roomDl.delayTime.setTargetAtTime(d, t, ROOM_TAU);
  live.room.gain.setTargetAtTime(w, t, ROOM_TAU);
}
// The sparse spot scheduler: one-shot nodes only, never a continuous one. `kinds` are the spots the director allows
// now (main.js ambSpots); each keeps its own next-due time on the audio clock, re-drawn inside [min, max] s after it
// fires. Nothing is scheduled without a bed, under a modal or the wipe, muted, suspended or with Ambience Off.
// kind: [min s, max s, gain]. CD-WF4-06: the CLUB/RADIO breath ('muffled') waits >= 18 s, lasts 0.8 s under a 740 Hz LPF.
const SPOT = { bird: [4.5, 10, 0.09], crackle: [1.6, 3.2, 0.08], cricket: [2, 3.8, 0.07], muffled: [18, 24, 0.05], wood: [3.8, 7.2, 0.1], steam: [3.6, 7, 0.1], lap: [3.2, 6, 0.1], bell: [9.5, 14.5, 0.07], drop: [0.8, 2, 0.09] };
let due = {};
export function ambSpots(kinds) {
  A.spotKinds = kinds;
  const g = live;
  if (!g || !bed || A.duck || A.mute || A.suspended || g.ctx.state !== 'running') { due = {}; return; }
  const t = g.ctx.currentTime;
  for (const k in due) if (!kinds.includes(k)) delete due[k];
  for (const k of kinds) {
    const [lo, hi, gain] = SPOT[k];
    if (due[k] == null) due[k] = t + lo * 0.4 + g.rng() * (hi - lo) * 0.5;
    else if (t >= due[k]) {
      scheduleSpot(g, k, t + 0.02, gain, (g.rng() * 2 - 1) * 0.32);
      A.heard.push(k); if (A.heard.length > 12) A.heard.shift();
      due[k] = t + lo + g.rng() * (hi - lo);
    }
  }
}
export function setAmbVol(v) {
  if (A.ambVol === v) return;
  A.ambVol = v;
  if (live) live.ambBus.gain.setTargetAtTime(AMB_BUS_GAIN * v, live.ctx.currentTime, 0.05);
  applyBed();
}
export function setModalDuck(on) {
  on = !!on;
  if (A.duck === on) return;
  A.duck = on;
  if (!live) return;
  const t = live.ctx.currentTime;
  live.duck.gain.setTargetAtTime(on ? DUCK_GAIN : 1, t, DUCK_TAU);
  live.duckLp.frequency.setTargetAtTime(on ? DUCK_HZ : 20000, t, DUCK_TAU);
}
export function ambienceState() {
  return { bed: bed ? bed.a : null, layer: bed ? bed.b : null, sources: bed ? 2 : 0, xf: XF, xfAt: bed ? bed.xfAt : null, now: live ? live.ctx.currentTime : null, bFreq: bed ? +bed.vb.flt.frequency.value.toFixed(1) : null, duck: A.duck, duckGain: live ? +live.duck.gain.value.toFixed(3) : null, duckHz: live ? Math.round(live.duckLp.frequency.value) : null, vol: A.ambVol, place: bed ? bed.p : null, pAt: bed ? bed.pAt : null, pGain: bed ? +bed.va.pg.gain.value.toFixed(3) : null, near: A.amb.n, pLp: bed ? Math.round(bed.va.pl.frequency.value) : null, pPan: bed && bed.va.pp ? +bed.va.pp.pan.value.toFixed(3) : null, room: A.room, roomWet: live ? +live.room.gain.value.toFixed(3) : null, spots: A.spotKinds.slice(), heard: A.heard.slice(), due: Object.keys(due).length };
}

// ---------- probe hooks: audioList() & 4-arg audioRender(name, seconds, wantWav, opts) ----------
export function audioList() {
  return {
    music: [],
    ambience: Object.keys(AMBIENCE_SCENES),
    sfx: Object.keys(SOUNDS),
  };
}

function encodeWavBase64(L, R, rate) {
  const n = L.length;
  const bytes = new Uint8Array(44 + n * 4);
  const v = new DataView(bytes.buffer);
  const str = (at, s) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i); };
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 4, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
    v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export async function audioRender(name, seconds, wantWav = false, opts) {
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OC) throw new Error('OfflineAudioContext unavailable');
  const O = (opts && typeof opts === 'object') ? opts : (window.__FV && typeof window.__FV === 'object' ? window.__FV : {});
  const volume = O.volume ?? O.vol ?? A.volume ?? 0.5;
  const ambVol = O.ambVol ?? 1;
  const seed = (O.seed ?? 0x564F5631) >>> 0;
  const rate = O.rate || 22050;
  const era = A.era;
  if (O.era) A.era = O.era;

  const raw = String(name || '');
  let kind = null;
  let ambName = null;
  let cues = [];

  if (AMBIENCE_SCENES[raw] || raw.startsWith('amb:')) {
    kind = 'ambience';
    ambName = raw.startsWith('amb:') ? raw.slice(4) : raw;
    if (!AMBIENCE_SCENES[ambName]) return null;
  } else if (raw === 'mix' || raw.startsWith('mix:')) {
    kind = 'mix';
    if (raw.startsWith('mix:')) {
      for (const tok of raw.slice(4).split('+').filter(Boolean)) {
        const [id, atStr] = tok.split('@');
        if (AMBIENCE_SCENES[id] && !ambName) ambName = id;
        else if (SOUNDS[id]) cues.push({ id, at: atStr != null ? +atStr : null });
      }
    }
    if (O.ambience && AMBIENCE_SCENES[O.ambience]) ambName = O.ambience;
    if (Array.isArray(O.cues)) {
      for (const c of O.cues) {
        if (typeof c === 'string' && SOUNDS[c]) cues.push({ id: c, at: null });
        else if (c && typeof c === 'object' && SOUNDS[c.id]) cues.push({ id: c.id, at: c.at ?? null });
      }
    }
    if (!ambName && !cues.length) {
      ambName = 'ch5-farm-rain';
      cues = [{ id: 'chop', at: 0.04 }, { id: 'till', at: 0.05 }, { id: 'splash', at: 0.06 }, { id: 'quest', at: 0.08 }, { id: 'era', at: 0.10 }];
    }
  } else {
    const id = raw.startsWith('sfx:') || raw.startsWith('cue:') ? raw.slice(4) : raw;
    if (!SOUNDS[id]) return null;
    kind = 'sfx';
    cues = [{ id, at: 0.02 }];
  }

  const defaultSecs = kind === 'ambience' ? 30 : kind === 'mix' ? 4 : ({ era: ERA_STING_S, finale: ERA_STING_S, goals: ERA_STING_S, sleep: 1.2 }[cues[0]?.id] || 1.0);
  const dur = Math.max(0.25, Number(seconds) > 0 ? Number(seconds) : defaultSecs);
  const frames = Math.ceil(rate * dur);
  const oc = new OC(2, frames, rate);
  const g = createGraph(oc, { volume, mute: false, ambVol, seed, duck: !!O.duck, room: O.room });

  let ambInfo = null;
  if (ambName) ambInfo = scheduleAmbience(g, ambName, dur, O.place, O.near);
  cues.forEach((c, i) => {
    const at = c.at != null ? c.at : 0.02 + i * 0.015;
    if (at < dur - 0.02) { g.v = O.vary ? vary(g, c.id) : V1; SOUNDS[c.id](g, at, O.arg); g.v = V1; }
  });
  A.era = era;

  const buf = await oc.startRendering();
  const L = buf.getChannelData(0);
  const R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  const n = L.length;
  let peak = 0, clipped = 0, mid = 0, side = 0, run = 0, longest = 0;
  const secs = [];
  for (let s = 0; s * rate < n; s++) {
    const end = Math.min(n, (s + 1) * rate);
    let e = 0;
    for (let i = s * rate; i < end; i++) {
      const l = L[i], r = R[i];
      const m = (l + r) * 0.5;
      const d = (l - r) * 0.5;
      const p = Math.max(Math.abs(l), Math.abs(r));
      if (p > peak) peak = p;
      if (p >= 0.999) clipped++;
      e += m * m;
      side += d * d;
    }
    mid += e;
    const rSec = Math.sqrt(e / (end - s * rate));
    secs.push(+rSec.toFixed(5));
    if (rSec < 0.001) { run++; longest = Math.max(longest, run); }
    else run = 0;
  }
  const rms = Math.sqrt(mid / n);
  const db = (x) => +(20 * Math.log10(Math.max(x, 1e-9))).toFixed(1);
  const res = {
    name: raw,
    seconds: dur,
    peak: +peak.toFixed(4),
    rms: +rms.toFixed(4),
    peakDb: db(peak),
    rmsDb: db(rms),
    clipped,
    longestSilence: longest,
    stereo: +(Math.sqrt(side / n) / (rms || 1)).toFixed(3),
    secs,
    built: {
      kind,
      volume,
      ambVol,
      seed,
      duck: !!O.duck,
      place: O.place || null,
      room: ROOM[O.room] ? O.room : 'farm',
      limiter: !!g.limiter,
      softClip: !!g.softClip,
      continuousNoiseNodes: ambInfo ? ambInfo.continuousNoiseNodes : 0,
      spotCount: ambInfo ? ambInfo.spotCount : 0,
      cues: cues.map((c) => c.id),
      vary: g.vlog,
    },
  };
  if (wantWav) res.wav = encodeWavBase64(L, R, rate);
  return res;
}
