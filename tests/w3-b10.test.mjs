// W3-B10 (wave 3, WF-4 sonic information).
// W4-S4-05: recurring cues vary (+/-6% pitch in 7 steps with a 2-step no-repeat ring, +/-10% filter, +/-8% decay);
// novaculite outcrops ring apart from field rocks; the Ch 5-6 Garden Tiller churns in three pulses; each person talks
// in a seeded range of their own inside 220-560 Hz. (Era UI voices, surface footsteps and the eat crunch were built in
// W3-B03 and W3-B09.)
import { chapter, freeField } from './helpers.mjs';

const pcm = (r) => {
  const b = Buffer.from(r.wav, 'base64'), out = new Float32Array((b.length - 44) >> 2);
  for (let i = 0; i < out.length; i++) out[i] = b.readInt16LE(44 + i * 4) / 32768;
  return out;
};
// The pitch in [a, b) seconds by autocorrelation (best lag for 150-4000 Hz, parabolic interpolation).
const pitch = (x, rate, a, b) => {
  const i0 = Math.floor(a * rate), n = Math.floor((b - a) * rate) >> 1, ac = (L) => { let s = 0; for (let i = i0; i < i0 + n; i++) s += x[i] * x[i + L]; return s; };
  const lo = Math.floor(rate / 4000), hi = Math.min(n, Math.ceil(rate / 150)), c = [];
  for (let L = 0; L <= hi + 1; L++) c.push(L < lo ? 0 : ac(L));
  // Past the zero-lag lobe (the first negative lag), the first peak that reaches 80% of the best (so an octave below
  // never wins).
  let k0 = lo, L = lo, best = 0;
  while (k0 < hi && c[k0] >= 0) k0++;
  for (let k = k0; k <= hi; k++) best = Math.max(best, c[k]);
  for (let k = k0 + 1; k < hi; k++) if (c[k] >= 0.8 * best && c[k] >= c[k - 1] && c[k] >= c[k + 1]) { L = k; break; }
  const d = (c[L - 1] - c[L + 1]) / (2 * (c[L - 1] - 2 * c[L] + c[L + 1]) || 1);
  return rate / (L + d);
};
// The compressor's look-ahead delays the output a few ms: the first sample above `floor`, in seconds.
const onset = (x, rate, floor = 0.003) => { for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > floor) return i / rate; return 0; };
// The share of energy in [a, b) seconds above `hz`, by a one-pole split (cheap, enough to rank two sounds).
const brightness = (x, rate, hz) => {
  const k = Math.exp(-2 * Math.PI * hz / rate);
  let lp = 0, hi = 0, all = 0;
  for (const v of x) { lp = (1 - k) * v + k * lp; const h = v - lp; hi += h * h; all += v * v; }
  return all ? hi / all : 0;
};
// Every sim event emitted while fn runs (the cue argument rides on the sound events).
const eventsDuring = (t, fn) => t.page.evaluate(async (src) => {
  const ev = window.__vovApp.gm.events, push = ev.push, out = [];
  ev.push = function (...a) { out.push(...a.map((e) => ({ ...e }))); return push.apply(this, a); };
  try { await (0, eval)(src)(); } finally { ev.push = push; }
  return out.filter((e) => e.type === 'sound').map((e) => (e.arg ? `${e.id}:${e.arg}` : e.id));
}, `(${fn})`);
const ringOk = (steps) => steps.every((s, i) => s !== steps[i - 1] && s !== steps[i - 2]);

export const tests = [
  {
    name: 'W4-S4-05 recurring cues vary in pitch, filter and decay and never repeat a pitch step within two plays',
    viewports: ['desktop'],
    async run(t) {
      const rate = 48000, at = [0.02, 0.62, 1.22, 1.82, 2.42, 3.02];
      const mix = 'mix:' + at.map((a) => `craft@${a}`).join('+');
      const plain = await t.game('audioRender', mix, 3.5, true, { volume: 1, seed: 7, rate });
      const varied = await t.game('audioRender', mix, 3.5, true, { volume: 1, seed: 7, rate, vary: true });
      const xp = pcm(plain), xv = pcm(varied);
      // The first note of each copy (523 Hz triangle, 5-75 ms in): unvaried copies share one pitch; varied copies move
      // by their drawn step.
      const lag = onset(xp, rate) - at[0] - 0.003;
      const p0 = at.map((a) => pitch(xp, rate, a + lag + 0.012, a + lag + 0.07)), p1 = at.map((a) => pitch(xv, rate, a + lag + 0.012, a + lag + 0.07));
      t.log(`plain ${p0.map((f) => f.toFixed(1)).join(' ')} Hz; varied ${p1.map((f) => f.toFixed(1)).join(' ')} Hz`);
      t.expect(p0.every((f) => Math.abs(f - p0[0]) < 1), 'without variation every copy is the same pitch');
      const draws = varied.built.vary.filter((d) => d[0] === 'craft');
      t.equal(draws.length, at.length, 'one draw per cue');
      t.expect(ringOk(draws.map((d) => d[1])), `no pitch step repeats within two plays (${draws.map((d) => d[1]).join(',')})`);
      t.expect(new Set(p1.map((f) => Math.round(f))).size >= 3, 'the varied copies spread over at least three pitches');
      draws.forEach(([, s, vp, vf, vd], i) => {
        t.expect(Math.abs(vp - 1) <= 0.0601 && vf >= 0.9 && vf <= 1.1 && vd >= 0.92 && vd <= 1.08, `draw ${i}: pitch x${vp}, filter x${vf}, decay x${vd} inside +/-6/10/8%`);
        t.expect(Math.abs(p1[i] / p0[i] - vp) < 0.006, `copy ${i} sounds at its drawn pitch (x${(p1[i] / p0[i]).toFixed(3)} vs x${vp})`);
      });
      t.expect(plain.clipped === 0 && varied.clipped === 0 && varied.peak < 0.95, `clean at Loud (peak ${varied.peak})`);
      // Stingers, UI voices, footsteps, birds and talk keep their own shapes: no draw.
      const fixed = await t.game('audioRender', 'mix:quest@0.02+ui_tap@0.5+step_grass@0.6+bird@0.7+talk@0.9', 2, false, { seed: 7, vary: true });
      t.equal(fixed.built.vary.length, 0, 'stingers, UI, steps, birds and talk are not re-pitched');

      // Live: eight tills in a row on the farm draw through the same ring.
      await chapter(t, 1, { time: 600, weather: 'clear' });
      await t.page.mouse.click(5, 300);
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'running', null, { timeout: 4000 });
      await t.page.evaluate(() => { window.__vovApp.gm.S.autoPath = null; window.__vovApp.autoAct = null; });
      const cells = await freeField(t, 3, 16, 8);
      for (const c of cells) {
        await t.game('act', 'teleport', c.x, c.y - 1, 'down');
        await t.game('setState', { inv: [{ id: 'hoe', n: 1 }], sel: 0, energy: 100 });
        await t.game('act', 'use');
        await t.game('step', 20);
      }
      const live = (await t.state()).audioVary.filter((d) => d[0] === 'till');
      t.log(`live till steps ${live.map((d) => d[1]).join(',')}`);
      t.expect(live.length >= 6, `the tills were heard (${live.length})`);
      t.expect(ringOk(live.map((d) => d[1])), 'live tills never repeat a pitch step within two plays');
    },
  },
  {
    name: 'W4-S4-05 novaculite rings like flint, the Garden Tiller churns in three pulses, each person has a voice',
    viewports: ['desktop'],
    async run(t) {
      const rate = 48000;
      // Novaculite: inharmonic 2.4 + 3.9 kHz partials, brighter and longer than a field rock's clink.
      const rock = await t.game('audioRender', 'clink', 0.6, true, { volume: 1, seed: 11, rate });
      const nova = await t.game('audioRender', 'clink_novaculite', 0.6, true, { volume: 1, seed: 11, rate });
      const xr = pcm(rock), xn = pcm(nova);
      const br = brightness(xr, rate, 2000), bn = brightness(xn, rate, 2000);
      const tail = (x) => { let e = 0; for (let i = Math.floor(0.16 * rate); i < 0.3 * rate; i++) e += x[i] * x[i]; return e; };
      t.log(`clink peak ${rock.peak}, novaculite ${nova.peak}; energy above 2 kHz ${(br * 100).toFixed(1)}% vs ${(bn * 100).toFixed(1)}%; 160-300 ms tail ${tail(xr).toExponential(2)} vs ${tail(xn).toExponential(2)}`);
      t.expect(bn > br * 1.3, `novaculite is brighter than a field rock (${(bn / br).toFixed(2)}x)`);
      t.expect(tail(xn) > tail(xr) * 4, 'novaculite rings on after the rock has died');
      const fn = pitch(xn, rate, 0.1, 0.2);
      t.expect(Math.abs(fn - 2400) < 120, `its ring sits on 2.4 kHz (${fn.toFixed(0)} Hz)`);
      const brk = await t.game('audioRender', 'rock_break', 0.6, true, { volume: 1, seed: 11, rate });
      const brkN = await t.game('audioRender', 'rock_break', 0.6, true, { volume: 1, seed: 11, rate, arg: 'outcrop' });
      t.expect(brightness(pcm(brkN), rate, 2000) > brightness(pcm(brk), rate, 2000) * 1.5, 'an outcrop breaks with the flint ring');

      // The Tiller: three onsets 33 ms apart (ticks 3, 5, 7 of its swing).
      const til = await t.game('audioRender', 'tiller', 0.6, true, { volume: 1, seed: 11, rate });
      const xt = pcm(til), on = onset(xt, rate) * 1000, pk = (a, b) => { let m = 1e-6; for (let i = Math.floor(a * rate / 1000); i < b * rate / 1000; i++) m = Math.max(m, Math.abs(xt[i])); return m; };
      const jumps = [0, 33, 67].map((d) => pk(on + d + 1, on + d + 8) / pk(on + d - 7, on + d - 2));
      t.log(`tiller peak ${til.peak}; first onset ${on.toFixed(1)} ms; level jump at +0/+33/+67 ms x${jumps.map((j) => j.toFixed(1)).join(' x')}`);
      jumps.forEach((j, i) => t.expect(j > 2.5, `pulse ${i + 1} starts a new burst (x${j.toFixed(1)})`));
      const plainTill = await t.game('audioRender', 'till', 0.6, false, { volume: 1, seed: 11 });
      t.log(`till peak ${plainTill.peak}`);

      // Talk: every person stays inside 220-560 Hz; two far-apart people never overlap, whatever the seed.
      const people = ['josiah', 'margaux', 'ezra', 'corinna', 'amos', 'lucius', 'duval', 'hattie', 'walt', 'ora', 'sal', 'june', 'lorraine', 'ambry', 'rusty', 'priya', 'marcus', 'jo'];
      const voice = async (who, seed) => { const r = await t.game('audioRender', 'talk', 0.4, true, { volume: 1, seed, rate, arg: who }), x = pcm(r), o = onset(x, rate); return pitch(x, rate, o + 0.008, o + 0.045); };
      const all = [];
      for (const who of people) all.push(await voice(who, 3));
      t.log(`talk ${people.map((p, i) => `${p} ${all[i].toFixed(0)}`).join(', ')}`);
      t.expect(all.every((f) => f >= 215 && f <= 565), 'every voice sits inside 220-560 Hz');
      t.expect(new Set(all.map((f) => Math.round(f / 20))).size >= 6, 'the people spread across the range');
      const lo = [], hi = [];
      for (const seed of [1, 2, 3, 4, 5]) { lo.push(await voice('priya', seed)); hi.push(await voice('ora', seed)); }
      t.expect(Math.max(...lo) < Math.min(...hi), `Priya (${lo.map((f) => f.toFixed(0))}) always sits below Ora (${hi.map((f) => f.toFixed(0))})`);
      for (const id of ['clink_novaculite', 'tiller', 'talk']) {
        const r = await t.game('audioRender', id, 0.6, false, { volume: 1, seed: 11, arg: 'priya' });
        t.expect(r.clipped === 0 && r.peak < 0.95, `${id} is clean at Loud (peak ${r.peak})`);
      }

      // In play: an outcrop strike asks for the novaculite ring and a break carries its kind; Ch 5 tills with the
      // Tiller and Ch 1 with the hoe; talking passes the person to the voice.
      await chapter(t, 1, { time: 600, weather: 'clear' });
      const [f] = await freeField(t, 3, 16, 1);
      const strike = async (obj) => {
        await t.game('act', 'teleport', f.x, f.y - 1, 'down');
        await t.game('setState', { inv: [{ id: 'pick', n: 1 }], sel: 0, energy: 100 });
        await t.page.evaluate(([k, o]) => { window.__vovApp.gm.S.objs[k] = o; }, [`${f.x},${f.y}`, obj]);
        const ev = await eventsDuring(t, `async () => { window.__game.act('use'); }`);
        await t.game('step', 20);
        return ev.join();
      };
      t.equal(await strike({ t: 'outcrop', hp: 2 }), 'clink_novaculite:outcrop', 'an outcrop strike rings as novaculite');
      t.equal(await strike({ t: 'rock', hp: 2 }), 'clink:rock', 'a field rock still clinks');
      t.equal(await strike({ t: 'outcrop', hp: 1 }), 'rock_break:outcrop', 'the outcrop break carries its kind');
      const sfx = await t.page.evaluate(() => window.__vovApp.sfx.length);
      t.equal(sfx, 0, 'the held strike sounds all played');
      await t.page.evaluate((k) => { delete window.__vovApp.gm.S.objs[k]; }, `${f.x},${f.y}`);
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('setState', { inv: [{ id: 'hoe', n: 1 }], sel: 0, energy: 100 });
      t.equal((await eventsDuring(t, `async () => { window.__game.act('use'); }`)).join(), 'till', 'Ch 1 tills with the hoe');
      await t.game('step', 20);
      const talk = await eventsDuring(t, `async () => { window.__game.act('talk', 'josiah'); }`);
      t.expect(talk.includes('talk:josiah'), `talking passes the person (${talk})`);
      await t.game('act', 'closeAll');
      await chapter(t, 5, { at: 'field', time: 600, weather: 'clear' });
      await t.game('setState', { inv: [{ id: 'hoe', n: 1 }], sel: 0, energy: 100 });
      const ch5 = await eventsDuring(t, `async () => { window.__game.act('use'); }`);
      t.expect(ch5.includes('tiller') && !ch5.includes('till'), `Ch 5 tills with the Garden Tiller (${ch5})`);
    },
  },
];
