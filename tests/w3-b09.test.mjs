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
      // The tab comes back and the first click lands in the same task, before ctx.resume() has resolved.
      const at = await t.page.evaluate(() => {
        const g = window.__game, p0 = g.getState().audioPlayed;
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
        document.querySelector('#h-quest').click();
        const s = g.getState();
        return { p0, p1: s.audioPlayed, state: s.audioContextState, last: s.audioLog[s.audioLog.length - 1] };
      });
      t.equal(at.state, 'suspended', 'the context is still resuming when the click lands');
      t.equal(at.p1, at.p0, 'nothing could play yet');
      t.equal(at.last, 'ui_open', 'the click asked for its open voice');
      await t.page.waitForFunction((p0) => window.__game.getState().audioPlayed > p0, at.p0, { timeout: 4000 });
      await t.waitFrames(10);
      t.equal((await t.state()).audioPlayed, at.p0 + 1, 'the held cue played once resume landed, and only once');
      await t.game('act', 'closeAll');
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
        await t.game('teleport', x, y - 1, 'down');
        await t.page.evaluate(([setup, k, o]) => { const S = window.__vovApp.gm.S; Object.assign(S, setup); if (o) S.objs[k] = o; else delete S.objs[k]; }, [setup, `${x},${y}`, obj || null]);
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
      await t.game('teleport', 21, 18, 'right');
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
      await t.game('teleport', 21, 18, 'right');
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
];
