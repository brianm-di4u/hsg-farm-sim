// W3-B04 (wave 3, WF-4 sonic world and music).
// W4-S5-03: milestone stingers (quest, sleep, era, goals, heart, finale) voiced in each era's palette, the era stinger
// swelling with the 1.8 s era wipe, and dedicated goals/heart/finale cues wired in main.js.
// W4-S5-01: the ambient director: channel A crossfades into a place bed where the player stands, and a sparse one-shot
// scheduler plays birds at dawn, crickets on summer and fall nights, campfires, the Ch 4 RADIO/CLUB breath and more.
import { chapter, click } from './helpers.mjs';

// Decode a rendered WAV (16-bit stereo) into the left channel, as floats.
const pcm = (r) => {
  const b = Buffer.from(r.wav, 'base64'), out = new Float32Array((b.length - 44) >> 2);
  for (let i = 0; i < out.length; i++) out[i] = b.readInt16LE(44 + i * 4) / 32768;
  return out;
};
// How long a render sounds (last sample above -60 dBFS), its zero-crossing rate, its brightness (first-difference energy
// over energy: higher means more treble), and its loudest 50 ms window.
const shape = (r, rate = 22050) => {
  const x = pcm(r), thr = 0.001, win = Math.round(rate * 0.05);
  let last = 0, z = 0, n = 0, prev = 0, best = 0, bestAt = 0, e0 = 0, e1 = 0;
  for (let i = 0; i < x.length; i++) {
    e0 += x[i] * x[i]; if (i) e1 += (x[i] - x[i - 1]) ** 2;
    if (Math.abs(x[i]) > thr) { last = i; if (prev && Math.sign(x[i]) !== Math.sign(prev)) z++; prev = x[i]; n++; }
  }
  const env = [];
  for (let w = 0; w * win < x.length; w++) {
    let e = 0;
    for (let i = w * win; i < Math.min(x.length, (w + 1) * win); i++) e += x[i] * x[i];
    env.push(e);
    if (e > best) { best = e; bestAt = w; }
  }
  return { x, dur: +(last / rate).toFixed(3), zcr: n ? z / n : 0, bright: e0 ? e1 / e0 : 0, peakAt: +((bestAt + 0.5) * 0.05).toFixed(3), env, best };
};
// Normalised correlation of two renders over their first second: 1 for the same sound, near 0 for different notes (two
// eras that share one chord tone, like the 1807 and 1871 hearts on D5, still stay under 0.6).
const corr = (a, b) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < Math.min(22050, a.length, b.length); i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; } return ab / Math.sqrt(aa * bb || 1); };
const STINGERS = ['quest', 'sleep', 'era', 'goals', 'heart'];
const amb = (t) => t.state().then((s) => s.amb);
const waitAmb = (t, fn, timeout = 6000) => t.page.waitForFunction(`(${fn})(window.__game.getState().amb)`, null, { timeout });
// Put the player at a point without moving the clock (the game stays paused; the frame loop keeps the director running).
const standAt = (t, x, y) => t.page.evaluate(([x, y]) => { const p = window.__vovApp.gm.S.player; p.x = x; p.y = y; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(window.__game.getState().amb)))); }, [x, y]);
const setS = (t, o) => t.page.evaluate((o) => { Object.assign(window.__vovApp.gm.S, o); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(window.__game.getState().amb)))); }, o);

export const tests = [
  {
    name: 'W4-S5-03 milestone stingers speak each era, swell with the wipe, and stay within 0.6-1.8 s without clipping',
    viewports: ['desktop'],
    async run(t) {
      const list = await t.game('audioList');
      for (const id of [...STINGERS, 'finale']) t.expect(list.sfx.includes(id), `${id} is listed for the probes`);
      t.equal(list.music, [], 'still no music tracks (CD-WF6-02)');
      const S = {};
      for (const id of STINGERS) {
        S[id] = [];
        for (let e = 1; e <= 6; e++) {
          const r = await t.game('audioRender', id, 2.2, true, { volume: 1, seed: 21, era: e });
          const s = shape(r);
          S[id].push(s);
          t.expect(r.peak > 0.01 && r.peak < 0.95 && r.clipped === 0, `${id} era ${e} renders cleanly at Loud (peak ${r.peak})`);
          t.expect(s.dur >= 0.55 && s.dur <= 1.8, `${id} era ${e} lasts ${s.dur} s (0.6-1.8 s)`);
        }
        const zs = S[id].map((s) => +s.zcr.toFixed(4));
        for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
          const c = corr(S[id][i].x, S[id][j].x);
          t.expect(Math.abs(c) < 0.6, `${id}: era ${i + 1} and era ${j + 1} are different sounds (correlation ${c.toFixed(3)})`);
        }
        t.log(`${id}: durations ${S[id].map((s) => s.dur).join(',')} zcr ${zs.join(',')}`);
      }
      // The era stinger swells to the wipe's midpoint (the eased sweep crosses the centre at 0.9 s) and is gone by 1.8 s.
      S.era.forEach((s, i) => {
        t.expect(s.peakAt >= 0.7 && s.peakAt <= 1.15, `era ${i + 1} stinger peaks at ${s.peakAt} s, with the sweep's midpoint`);
        const tail = s.env[Math.floor(1.75 / 0.05)] || 0;
        t.expect(tail < s.best * 0.02, `era ${i + 1} stinger has faded by 1.75 s (${(tail / s.best).toFixed(4)} of its peak)`);
      });
      // The goals stinger waits out the quest arpeggio before it lands.
      const goalsOnset = S.goals.map((s) => s.env.findIndex((e) => e > s.best * 0.02) * 0.05);
      t.expect(goalsOnset.every((o) => o >= 0.4), `goals starts after the quest arpeggio (${goalsOnset.join(',')} s)`);
      const fin = shape(await t.game('audioRender', 'finale', 2.2, true, { volume: 1, seed: 21, era: 2 }));
      t.expect(fin.dur >= 1.4 && fin.dur <= 1.8, `the chronicle cadence lasts ${fin.dur} s (CD-WF4-06 caps stingers at 1.8 s)`);
      // Busiest stack at Loud: every stinger on top of the rain bed and the loud tool cues stays under the limiter's ceiling.
      const mix = await t.game('audioRender', 'mix', 2.4, false, { volume: 1, seed: 101, era: 3, ambience: 'ch5-farm-rain', cues: ['chop', 'till', ...STINGERS, 'finale', 'catch', 'coin'] });
      t.expect(mix.peak < 0.95 && mix.clipped === 0, `every stinger at once over rain at Loud: peak ${mix.peak}, ${mix.clipped} clipped`);

      // Wiring: the goal set and a new heart get their own stingers; the era turn speaks the new era; Ch 6 plays the finale.
      await chapter(t, 2);
      const cues = async (fn) => { const q = (await t.state()).audioSeq; await fn(); const s = await t.state(); return s.audioLog.slice(s.audioLog.length - Math.min(16, s.audioSeq - q)); };
      let c = await cues(() => t.page.evaluate(() => { window.__vovApp.gm.events.push({ type: 'goals', ch: 2 }); window.__game.step(1); }));
      t.expect(c.includes('goals'), `all goals done plays the goals stinger (${c})`);
      c = await cues(() => t.page.evaluate(() => { const gm = window.__vovApp.gm; gm.events.push({ type: 'heart', npc: Object.keys(gm.S.npcs)[0] }); window.__game.step(1); }));
      t.expect(c.includes('heart'), `a new heart plays the heart stinger (${c})`);
      await t.game('act', 'completeGoals');
      c = await cues(() => t.game('act', 'turnEra'));
      t.expect(c.includes('era') && !c.includes('finale'), `turning the era plays the era stinger (${c})`);
      const wipe = await t.page.evaluate(() => window.__vovApp.fx.wipe && window.__vovApp.fx.wipe.dur);
      t.expect(wipe == null || wipe === 1800, `the wipe and the era stinger share 1.8 s (${wipe})`);
      await t.game('act', 'endWipe');
      t.equal((await t.state()).audioEra, 3, 'the voice is now 1886');
      await t.game('act', 'closeAll');
      await chapter(t, 6);
      await t.game('act', 'completeGoals');
      c = await cues(() => t.game('act', 'turnEra'));
      t.expect(c.includes('finale') && !c.includes('era'), `the last turn plays the chronicle cadence (${c})`);
    },
  },
  {
    name: 'W4-S5-01 place beds crossfade channel A on the same source and render cleanly',
    viewports: ['desktop'],
    async run(t) {
      const rows = [['ch1-farm-day', 'creek'], ['ch1-farm-day', 'springs'], ['ch1-farm-day', 'cold'], ['ch2-mill-day', 'mill'], ['ch6-lake-day', 'lake']];
      for (const [sc, place] of rows) {
        const a = await t.game('audioRender', sc, 4, true, { volume: 1, seed: 3 });
        const b = await t.game('audioRender', sc, 4, true, { volume: 1, seed: 3, place });
        const za = shape(a).bright, zb = shape(b).bright;
        t.log(`${sc} + ${place}: ${a.rmsDb} -> ${b.rmsDb} dB rms, peak ${a.peak} -> ${b.peak}, brightness ${za.toFixed(4)} -> ${zb.toFixed(4)}`);
        t.expect(b.built.place === place && b.built.continuousNoiseNodes === 2, `${place}: still 2 continuous sources (${b.built.continuousNoiseNodes})`);
        t.expect(b.peak < 0.95 && b.clipped === 0, `${place} bed renders cleanly at Loud (peak ${b.peak})`);
        t.expect(Math.abs(b.rmsDb - a.rmsDb) <= 6, `${place} bed sits within 6 dB of the chapter bed (${a.rmsDb} -> ${b.rmsDb})`);
        t.expect(Math.abs(zb - za) / Math.max(za, zb) > 0.1, `${place} bed has its own colour (brightness ${za.toFixed(4)} -> ${zb.toFixed(4)})`);
      }
    },
  },
  {
    name: 'W4-S5-01 the director follows place, clock, season and weather (dawn and night clocks), with sparse spots only',
    viewports: ['desktop'],
    async run(t) {
      // Dawn, 06:20 on a clear spring day at the farm door: the valley bed, and birds.
      await chapter(t, 1, { time: 380, day: 1, weather: 'clear' });
      await t.page.mouse.click(5, 300);
      await waitAmb(t, (a) => a.bed === 'ch1-farm-day' && a.sources === 2 && a.place === 'valley');
      let a = await amb(t);
      t.expect(a.spots.includes('bird') && !a.spots.includes('cricket'), `dawn clock 06:20: birds, no crickets (${a.spots})`);
      await waitAmb(t, (a) => a.heard.includes('bird'), 12000);
      t.equal((await amb(t)).sources, 2, 'a bird is a one-shot: still 2 continuous sources');
      // Rain at dawn: drops, no birds.
      a = await setS(t, { weather: 'rain' });
      t.expect(a.spots.includes('drop') && !a.spots.includes('bird'), `rain at dawn: drops, no birds (${a.spots})`);
      // Night, 21:00 on a summer day: crickets, no birds. A winter night is silent of crickets.
      a = await setS(t, { weather: 'clear', time: 1260, day: 8 });
      t.expect(a.spots.includes('cricket') && !a.spots.includes('bird'), `summer night clock 21:00: crickets, no birds (${a.spots})`);
      await waitAmb(t, (a) => a.heard.includes('cricket'), 10000);
      a = await setS(t, { day: 22 });
      t.expect(!a.spots.includes('cricket') && !a.spots.includes('bird'), `winter night: no crickets (${a.spots})`);
      a = await setS(t, { day: 15, time: 900 });
      t.expect(!a.spots.includes('cricket') && !a.spots.includes('bird'), `fall afternoon 15:00: neither (${a.spots})`);

      // Place beds: the creek by the bridge crossfades channel A over 1.0 s, never as a step.
      a = await standAt(t, 24.5, 13.9);
      t.equal(a.place, 'creek', 'the bridge over Gulpha Creek');
      t.expect(a.pGain < 1, `the creek bed ramps in (first frame ${a.pGain})`);
      await waitAmb(t, (a) => a.pGain >= 1.45);
      a = await amb(t);
      t.expect(a.now - a.pAt >= 0.9 && a.sources === 2, `the creek arrived over ${(a.now - a.pAt).toFixed(2)} s of audio time on the same 2 sources`);
      a = await standAt(t, 52.5, 11.9);
      t.expect(a.place === 'springs' && a.spots.includes('steam'), `the hot springs: steam (${a.place}, ${a.spots})`);
      a = await standAt(t, 8.5, 4.9);
      t.equal(a.place, 'cold', 'the Cold Spring');
      a = await standAt(t, 4.5, 11.9);
      t.equal(a.place, 'valley', 'back at the farm door, the valley bed');
      t.expect(a.spots.includes('crackle'), `the homestead fire crackles by the farm door (${a.spots})`);
      a = await standAt(t, 37.5, 14.9);
      t.expect(a.place === 'valley' && !a.spots.includes('crackle'), `no fire in the middle of the trade road (${a.place}, ${a.spots})`);
      // The Ch 1 trade-camp fire crackles within 4 tiles.
      a = await standAt(t, 26.5, 23.4);
      t.expect(a.spots.includes('crackle'), `the trade camp's fire crackles nearby (${a.spots})`);

      // A modal or Ambience Off holds every spot.
      await t.game('scene', 'inventory');
      await waitAmb(t, (a) => a.duck && a.due === 0);
      await t.page.keyboard.press('Escape');
      await waitAmb(t, (a) => !a.duck && a.due > 0);

      // Ch 2: the mill churns and knocks. Ch 6: the lake laps.
      await chapter(t, 2, { time: 700 });
      await t.game('act', 'goto', 'mill', 'up');
      await waitAmb(t, (a) => a.bed === 'ch2-mill-day' && a.place === 'mill' && a.spots.includes('wood'));
      await chapter(t, 6, { time: 700 });
      await t.game('act', 'goto', 'lake', 'down');
      await waitAmb(t, (a) => a.bed === 'ch6-lake-day' && a.place === 'lake' && a.spots.includes('lap'));

      // Ch 4: the RADIO and CLUB breathe only within 5 tiles.
      await chapter(t, 4, { time: 1260 });
      const near = await t.page.evaluate(() => {
        const b = window.__vovApp.gm.world.buildings.find((b) => b.id === 'radio');
        return { x: b.x + b.w / 2, y: b.y + b.h + 2.9 };
      });
      a = await standAt(t, near.x, near.y);
      t.expect(a.spots.includes('muffled'), `3 tiles below the RADIO: its breath (${a.spots})`);
      a = await standAt(t, 4.5, 11.9);
      t.expect(!a.spots.includes('muffled'), `at the farm door: none (${a.spots})`);

      // Ambience Off: no bed, nothing scheduled.
      await t.game('scene', 'settings');
      await click(t, 'amb', '0');
      await t.game('act', 'closeAll');
      await waitAmb(t, (a) => a.sources === 0 && a.due === 0);
      await t.game('scene', 'settings');
      await click(t, 'amb', '0.5');
    },
  },
];
