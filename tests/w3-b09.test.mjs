// W3-B09 (wave 3, WF-4 sonic information).
// W4-P-N01: a cue requested while the context is still resuming (the first click after a tab return) plays once resume
// lands, never late and never twice (built in wave 1, 015870e; this checks it again).
// W4-S4-03: sculpted { a, d, s, r } voices and filtered noise; square and sawtooth voices pass a low-pass; eat, bite and
// water are rebuilt; the UI has its own bus.
// W4-S4-02: the gameplay cue matrix: refusals, the empty jug, fishing misses, low energy, bedtime and the collapse,
// tree falls and rock breaks, the three gift reactions, the jug refill, animals, the brick house and the fund.
import { chapter, freeField } from './helpers.mjs';

// Decode a rendered WAV (16-bit stereo) into its left channel, as floats.
const pcm = (r) => {
  const b = Buffer.from(r.wav, 'base64'), out = new Float32Array((b.length - 44) >> 2);
  for (let i = 0; i < out.length; i++) out[i] = b.readInt16LE(44 + i * 4) / 32768;
  return out;
};
// The share of a render's energy above `hz` (radix-2 FFT over the first 2^k samples).
const hfShare = (r, hz, rate) => {
  const x = pcm(r);
  let n = 1; while (n * 2 <= x.length) n *= 2;
  const re = Float64Array.from(x.subarray(0, n)), im = new Float64Array(n);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k), a = i + k, b = a + len / 2;
      const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
  let all = 0, hi = 0;
  for (let k = 1; k < n / 2; k++) { const e = re[k] * re[k] + im[k] * im[k]; all += e; if (k * rate / n >= hz) hi += e; }
  return all ? hi / all : 0;
};
const cuesAfter = async (t, fn) => {
  const q = (await t.state()).audioSeq;
  await fn();
  const s = await t.state();
  return s.audioLog.slice(s.audioLog.length - Math.min(16, s.audioSeq - q)).filter((c) => !/^step_/.test(c));
};
const amb = (t) => t.state().then((s) => s.amb);
const waitAmb = (t, fn, timeout = 6000) => t.page.waitForFunction(`(${fn})(window.__game.getState().amb)`, null, { timeout });
// Put the player at a point without moving the clock (the frame loop keeps the director running).
const standAt = (t, x, y) => t.page.evaluate(([x, y]) => { const p = window.__vovApp.gm.S.player; p.x = x; p.y = y; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(window.__game.getState().amb)))); }, [x, y]);
const hide = (t, on) => t.page.evaluate((on) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => on });
  document.dispatchEvent(new Event('visibilitychange'));
}, on);

export const tests = [
  {
    name: 'W4-P-N01 a cue requested while the context resumes plays once, as soon as it is running',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('resume');
      await t.page.mouse.click(5, 300);
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'running', null, { timeout: 4000 });
      await hide(t, true);
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'suspended', null, { timeout: 4000 });
      // 1. Live browser resume: the tab returns and the first click lands in the same task, before ctx.resume() resolves.
      // Wait on the game's own audio state (audioResuming / audioLastFlush), never wall-clock polling (ruling 16).
      const liveStart = await t.page.evaluate(() => {
        const g = window.__game, p0 = g.getState().audioPlayed;
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
        document.querySelector('#h-quest').click();
        const s = g.getState();
        return { p0, p1: s.audioPlayed, state: s.audioContextState, resuming: s.audioResuming, last: s.audioLog[s.audioLog.length - 1] };
      });
      t.equal(liveStart.state, 'suspended', 'the context is still resuming when the click lands');
      t.equal(liveStart.resuming, true, 'audio state reports resume in flight');
      t.equal(liveStart.p1, liveStart.p0, 'nothing could play yet');
      t.equal(liveStart.last, 'ui_open', 'the click asked for its open voice');
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return !s.audioResuming && s.audioContextState === 'running' && s.audioLastFlush !== null;
      }, null, { timeout: 4000 });
      const liveDone = await t.state();
      const fl = liveDone.audioLastFlush;
      t.log(`live resume flush: id=${fl.id}, age=${fl.age} ms, fresh=${fl.fresh}, played=${liveDone.audioPlayed - liveStart.p0}`);
      t.equal(fl.id, 'ui_open', 'flushed cue matches the queued open voice');
      if (fl.fresh) t.equal(liveDone.audioPlayed, liveStart.p0 + 1, `fresh resume (${fl.age} ms <= 150 ms): held cue played once`);
      else t.equal(liveDone.audioPlayed, liveStart.p0, `stale resume (${fl.age} ms > 150 ms): stale cue dropped`);
      await t.waitFrames(2);
      t.equal((await t.state()).audioPlayed, liveDone.audioPlayed, 'live resume cue never plays a second time');
      await t.game('act', 'closeAll');

      // 2. Deterministic resume contract (ruling 16): gate the real AudioContext.prototype.resume promise and control
      // performance.now across the flush so BOTH fresh (40 ms <= 150 ms), stale (200 ms > 150 ms), and multi-cue
      // deduplication are asserted on every run with zero wall-clock flake.
      const det = await t.page.evaluate(async () => {
        const AC = window.AudioContext || window.webkitAudioContext;
        const origResume = AC.prototype.resume;
        const origNow = performance.now.bind(performance);
        let fakeNow = null, realDone = null, release = null;
        AC.prototype.resume = function () {
          const p = origResume.call(this);
          realDone = p;
          return new Promise((res, rej) => { release = () => p.then(res, rej); });
        };
        performance.now = () => (fakeNow == null ? origNow() : fakeNow);
        const setHidden = (on) => {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => on });
          document.dispatchEvent(new Event('visibilitychange'));
        };
        const waitState = (pred) => new Promise((res, rej) => {
          const t0 = origNow();
          const poll = () => (pred() ? res() : origNow() - t0 > 4000 ? rej(new Error('timeout')) : requestAnimationFrame(poll));
          poll();
        });
        const cycle = async (baseT, deltaMs, trigger) => {
          const g = window.__game;
          fakeNow = null;
          setHidden(true);
          await waitState(() => g.getState().audioContextState === 'suspended');
          const p0 = g.getState().audioPlayed;
          realDone = null; release = null;
          fakeNow = baseT;
          setHidden(false);
          trigger();
          const mid = g.getState();
          await realDone;
          fakeNow = baseT + deltaMs;
          release();
          await waitState(() => !g.getState().audioResuming && g.getState().audioLastFlush !== null);
          const done = g.getState();
          fakeNow = null;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const later = g.getState().audioPlayed;
          g.act('closeAll');
          return { p0, pMid: mid.audioPlayed, stateMid: mid.audioContextState, pDone: done.audioPlayed, pLater: later, flush: done.audioLastFlush };
        };
        try {
          const fresh = await cycle(10000, 40, () => document.querySelector('#h-quest').click());
          const stale = await cycle(20000, 200, () => document.querySelector('#h-quest').click());
          const dedupe = await cycle(30000, 50, () => {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: window.__vovApp.gm.S.sel === 1 ? 'Digit1' : 'Digit2', bubbles: true }));
            document.querySelector('#h-quest').click();
          });
          return { fresh, stale, dedupe };
        } finally {
          AC.prototype.resume = origResume;
          performance.now = origNow;
        }
      });
      t.equal([det.fresh.stateMid, det.fresh.pMid, det.fresh.pDone, det.fresh.pLater, det.fresh.flush], ['suspended', det.fresh.p0, det.fresh.p0 + 1, det.fresh.p0 + 1, { id: 'ui_open', age: 40, fresh: true, played: true }], 'fresh resume (40 ms <= 150 ms): plays once and never twice');
      t.equal([det.stale.stateMid, det.stale.pMid, det.stale.pDone, det.stale.pLater, det.stale.flush], ['suspended', det.stale.p0, det.stale.p0, det.stale.p0, { id: 'ui_open', age: 200, fresh: false, played: false }], 'stale resume (200 ms > 150 ms): drops the cue and never plays late');
      t.equal([det.dedupe.stateMid, det.dedupe.pMid, det.dedupe.pDone, det.dedupe.pLater, det.dedupe.flush], ['suspended', det.dedupe.p0, det.dedupe.p0 + 1, det.dedupe.p0 + 1, { id: 'ui_open', age: 50, fresh: true, played: true }], 'two cues queued while resuming: plays only the latest cue once');
    },
  },
  {
    name: 'W4-S4-03 filtered voices: no square buzz or white hiss above 9.5 kHz; eat, bite and water rebuilt',
    viewports: ['desktop'],
    async run(t) {
      const rate = 48000;
      for (const id of ['nope', 'pickup', 'coin', 'eat', 'bite', 'water', 'talk', 'catch']) {
        const r = await t.game('audioRender', id, 0.6, true, { volume: 1, seed: 11, rate });
        const hf = hfShare(r, 9500, rate);
        t.log(`${id}: peak ${r.peak}, ${(hf * 100).toFixed(3)}% of its energy above 9.5 kHz`);
        t.expect(r.peak > 0.01 && r.clipped === 0, `${id} renders cleanly at Loud (peak ${r.peak})`);
        t.expect(hf < 0.005, `${id} keeps under 0.5% of its energy above 9.5 kHz (${(hf * 100).toFixed(3)}%)`);
      }
      // The eat crunch and the bite plunk are no longer steady square tones: their crest factor (peak over RMS while
      // sounding) is well above a square's ~1.
      for (const id of ['eat', 'bite']) {
        const r = await t.game('audioRender', id, 0.6, true, { volume: 1, seed: 11 });
        const x = pcm(r).filter((v) => Math.abs(v) > 0.002), rms = Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
        t.expect(r.peak / rms > 2.2, `${id} crest factor ${(r.peak / rms).toFixed(2)} (a square is ~1)`);
      }
    },
  },
  {
    name: 'W4-S4-02 every refusal, warning and outcome has its own cue',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { time: 600, weather: 'clear' });
      const [f] = await freeField(t, 3, 16, 1);
      const face = async (x, y, setup, obj) => {
        await t.game('act', 'teleport', x, y - 1, 'down');
        await t.game('setState', setup); // a 24-slot pack, so the loot fits
        await t.page.evaluate(([k, o]) => { const S = window.__vovApp.gm.S; if (o) S.objs[k] = o; else delete S.objs[k]; }, [`${x},${y}`, obj || null]);
      };
      const use = (n = 12) => cuesAfter(t, async () => { await t.game('act', 'use'); await t.game('step', n); });
      // The empty jug on dry soil knocks hollow; an empty hand on grass is a plain 'nope'.
      await face(f.x, f.y, { inv: [{ id: 'jug', n: 1 }], sel: 0, jug: 0, energy: 100 });
      await t.page.evaluate((k) => { window.__vovApp.gm.S.soil[k] = 1; }, `${f.x},${f.y}`);
      let c = await use();
      t.expect(c.includes('empty_jug') && !c.includes('nope'), `the empty jug knocks (${c})`);
      await t.page.evaluate((k) => { delete window.__vovApp.gm.S.soil[k]; }, `${f.x},${f.y}`);
      await face(f.x, f.y, { inv: [], sel: 0 });
      c = await use();
      t.equal(c.join(), 'nope', 'an empty hand on plain grass says nope');
      // Refilling the jug at the creek glugs up; it no longer shares the splash.
      await t.game('act', 'teleport', 21, 18, 'right');
      await t.game('setState', { inv: [{ id: 'jug', n: 1 }], sel: 0, jug: 0 });
      c = await use();
      t.expect(c.includes('jug_fill') && !c.includes('splash'), `the creek refill glugs (${c})`);
      // A tree's last chop fells it; a rock's last strike breaks it; a mid-HP hit is still the plain hit.
      await face(f.x, f.y, { inv: [{ id: 'axe', n: 1 }], sel: 0, energy: 100 }, { t: 'tree', k: 'oak', hp: 3 });
      c = await use();
      t.expect(c.includes('chop') && !c.includes('tree_fall'), `a mid-HP chop (${c})`);
      await face(f.x, f.y, { inv: [{ id: 'axe', n: 1 }], sel: 0 }, { t: 'tree', k: 'oak', hp: 1 });
      c = await use();
      t.expect(c.includes('tree_fall'), `the felling chop (${c})`);
      await face(f.x, f.y, { inv: [{ id: 'pick', n: 1 }], sel: 0 }, { t: 'rock', hp: 2 });
      c = await use();
      t.expect(c.includes('clink') && !c.includes('rock_break'), `a mid-HP strike (${c})`);
      c = await use();
      t.expect(c.includes('rock_break'), `the breaking strike (${c})`);
      // Low energy: the use that crosses into 15 or less says so, once.
      await face(f.x, f.y, { inv: [{ id: 'axe', n: 1 }], sel: 0, energy: 16 }, { t: 'tree', k: 'oak', hp: 3 });
      c = await use();
      t.expect(c.includes('low_energy'), `crossing into low energy (${c})`);
      await face(f.x, f.y, { energy: 14 }, { t: 'tree', k: 'oak', hp: 3 });
      c = await use();
      t.expect(!c.includes('low_energy'), `already low: no repeat (${c})`);
      // Fishing: reeling in too early, and a spot where nothing bites.
      await t.game('act', 'teleport', 21, 18, 'right');
      await t.game('setState', { inv: [{ id: 'rod', n: 1 }], sel: 0, energy: 100 });
      c = await cuesAfter(t, async () => { await t.game('act', 'cast'); await t.game('step', 12); await t.game('act', 'interact'); await t.game('step', 12); });
      t.expect(c.includes('cast') && c.includes('fish_early'), `too early (${c})`);
      c = await cuesAfter(t, async () => { await t.page.evaluate(() => { window.__vovApp.gm.S.fishing = { phase: 'wait', t: 0, biteAt: 1, win: 36, water: 'creek', x: 22, y: 18, empty: true }; }); await t.game('step', 3); });
      t.expect(c.includes('fish_dud'), `nothing is biting (${c})`);
      // Gifts: love, like and neutral each sound different; a dislike is a nope.
      const gifts = [];
      for (const item of ['hickory', 'corn', 'stone', 'acorn']) {
        await t.page.evaluate((item) => { const S = window.__vovApp.gm.S; S.npcs.josiah.giftDay = -1; S.inv = [{ id: item, n: 1 }]; }, item);
        gifts.push((await cuesAfter(t, async () => { await t.game('act', 'give', 'josiah', item); await t.game('step', 1); })).filter((x) => /^(gift|nope)/.test(x)).join());
      }
      t.equal(gifts.join('|'), 'gift_love|gift|gift_neutral|nope', 'gift reactions');
      // A crafting refusal is heard.
      c = await cuesAfter(t, async () => { await t.game('setState', { inv: [] }); await t.game('act', 'craft', 'whetstone'); await t.game('step', 1); });
      t.expect(c.includes('nope'), `missing ingredients (${c})`);
      // 23:00 rings bedtime; 02:00 collapses with a thud, not the sleep cadence.
      await t.game('setState', { time: 1379 });
      c = await cuesAfter(t, () => t.game('step', 16));
      t.expect(c.includes('bedtime'), `23:00 (${c})`);
      await t.game('setState', { time: 1559 });
      c = await cuesAfter(t, () => t.game('step', 16));
      t.expect(c.includes('collapse') && !c.includes('sleep'), `the 02:00 collapse (${c})`);
      await t.game('act', 'closeAll');

      // Each new cue renders cleanly at Loud.
      const ids = ['empty_jug', 'jug_fill', 'fish_early', 'fish_dud', 'low_energy', 'bedtime', 'collapse', 'tree_fall', 'rock_break', 'gift_love', 'gift_neutral', 'buy_animal', 'build_brick', 'donate_chime'];
      const list = await t.game('audioList');
      for (const id of ids) {
        t.expect(list.sfx.includes(id), `${id} is listed for the probes`);
        const r = await t.game('audioRender', id, 1.2, false, { volume: 1, seed: 9 });
        t.expect(r.peak > 0.01 && r.peak < 0.95 && r.clipped === 0, `${id} renders cleanly at Loud (peak ${r.peak})`);
      }
    },
  },
  {
    name: 'W4-S4-04 distance low-pass, gain and pan on the place bed, and one zone-set room-glue send',
    viewports: ['desktop'],
    async run(t) {
      // Offline: the room send lengthens a chop's tail more in the springs than on the farm; the UI bus bypasses it.
      const energy = (x, a, b) => { let e = 0; for (let i = Math.round(a * 22050); i < Math.round(b * 22050); i++) e += x[i] * x[i]; return e; };
      const farm = await t.game('audioRender', 'chop', 0.6, true, { volume: 1, seed: 5, room: 'farm' });
      const springs = await t.game('audioRender', 'chop', 0.6, true, { volume: 1, seed: 5, room: 'springs' });
      const tf = energy(pcm(farm), 0.12, 0.4), ts = energy(pcm(springs), 0.12, 0.4);
      t.log(`chop tail 120-400 ms: farm ${tf.toExponential(2)}, springs ${ts.toExponential(2)}; peaks ${farm.peak} / ${springs.peak}`);
      t.expect(farm.built.room === 'farm' && springs.built.room === 'springs', 'the render names its room');
      t.expect(ts > tf * 1.3, `the springs room rings longer than the farm (${(ts / tf).toFixed(2)}x)`);
      t.expect(springs.peak < 0.95 && springs.clipped === 0, `the wettest room renders cleanly at Loud (peak ${springs.peak})`);
      const u1 = await t.game('audioRender', 'ui_tap', 0.4, false, { volume: 1, seed: 5, room: 'farm' });
      const u2 = await t.game('audioRender', 'ui_tap', 0.4, false, { volume: 1, seed: 5, room: 'springs' });
      t.equal(u2.rms, u1.rms, 'the UI bus is clear of the room send');

      // Offline: a far creek is quieter, darker and off to one side; still 2 continuous sources.
      const near = await t.game('audioRender', 'ch1-farm-day', 4, true, { volume: 1, seed: 3, place: 'creek', near: [1, 6500, 0] });
      const far = await t.game('audioRender', 'ch1-farm-day', 4, true, { volume: 1, seed: 3, place: 'creek', near: [0.2, 1300, -0.35] });
      const bright = (r) => { const x = pcm(r); let e0 = 0, e1 = 0; for (let i = 1; i < x.length; i++) { e0 += x[i] * x[i]; e1 += (x[i] - x[i - 1]) ** 2; } return e1 / e0; };
      t.log(`creek near ${near.rmsDb} dB, bright ${bright(near).toFixed(4)}, stereo ${near.stereo}; far ${far.rmsDb} dB, bright ${bright(far).toFixed(4)}, stereo ${far.stereo}`);
      t.expect(far.rmsDb < near.rmsDb - 1 && bright(far) < bright(near) && far.built.continuousNoiseNodes === 2, 'the far creek is quieter and darker on the same 2 sources');
      // The place path pans toward its landmark: left of the player gives more left-channel energy than right of it.
      const lr = (r) => { const b = Buffer.from(r.wav, 'base64'); let l = 0, rr = 0; for (let i = 44; i + 3 < b.length; i += 4) { l += (b.readInt16LE(i) / 32768) ** 2; rr += (b.readInt16LE(i + 2) / 32768) ** 2; } return (l - rr) / (l + rr); };
      const west = await t.game('audioRender', 'ch1-farm-day', 4, true, { volume: 1, seed: 3, place: 'creek', near: [1, 6500, -0.35] });
      const east = await t.game('audioRender', 'ch1-farm-day', 4, true, { volume: 1, seed: 3, place: 'creek', near: [1, 6500, 0.35] });
      t.log(`L-R balance: creek to the west ${lr(west).toFixed(3)}, to the east ${lr(east).toFixed(3)}`);
      t.expect(lr(west) > lr(east) + 0.05, `the creek pans toward its side (${lr(west).toFixed(3)} vs ${lr(east).toFixed(3)})`);

      // Live: the director tracks the nearest landmark by distance.
      await chapter(t, 1, { time: 600, day: 1, weather: 'clear' });
      await t.page.mouse.click(5, 300);
      await waitAmb(t, (a) => a.bed === 'ch1-farm-day' && a.sources === 2);
      let a = await standAt(t, 24.5, 13.9);
      t.expect(a.place === 'creek' && a.near[0] === 1 && a.near[1] === 6500, `on the bridge: the creek, full and open (${JSON.stringify(a.near)})`);
      a = await standAt(t, 28.5, 13.9);
      t.expect(a.place === 'creek' && a.near[0] > 0.15 && a.near[0] < 0.3 && a.near[1] > 1000 && a.near[1] < 1700 && a.near[2] === -0.35, `5.5 tiles east: fainter, darker, to the west (${JSON.stringify(a.near)})`);
      await waitAmb(t, (a) => a.pPan != null && a.pPan < -0.3 && a.pLp < 1800);
      t.equal((await amb(t)).sources, 2, 'still 2 continuous sources');
      a = await standAt(t, 37.5, 14.9);
      t.equal(a.place, 'valley', 'out of every landmark\'s reach: the valley bed');
      // The room follows the zone.
      a = await standAt(t, 52.5, 11.9);
      t.equal(a.room, 'springs', 'the springs room');
      await waitAmb(t, (a) => a.roomWet > 0.24);
      a = await standAt(t, 4.5, 11.9);
      t.equal(a.room, 'farm', 'the farm room');
      await waitAmb(t, (a) => a.roomWet < 0.14, 8000);
      a = await standAt(t, 30.5, 4.5);
      t.equal(a.room, 'ridge', 'the ridge room');
      await chapter(t, 2, { time: 600 });
      a = await standAt(t, 37.5, 14.9);
      t.equal(a.room, 'town', 'the town room');
      await chapter(t, 4, { time: 600 });
      a = await standAt(t, 12.5, 33.5);
      t.equal(a.room, 'lake', 'the lake room');
    },
  },
];
