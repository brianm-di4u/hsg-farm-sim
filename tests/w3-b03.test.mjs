// W3-B03 (wave 3, WF-4 sonic world).
// W4-S5-04: stride-synced surface footsteps and diegetic world-contact cues (mill, soak, pet, feed, a silent empty pen).
import { chapter } from './helpers.mjs';

// Walk with a held direction for n ticks, inside the page (no animation frame can tick the paused game in between);
// returns each footstep cue with the anim tick it fired on.
const walk = (t, code, n) => t.page.evaluate(([code, n]) => {
  const app = window.__vovApp, out = [];
  app.held.add(code);
  for (let i = 0; i < n; i++) {
    const q = window.__game.getState().audioSeq, s = window.__game.step(1);
    for (const id of s.audioLog.slice(s.audioLog.length - (s.audioSeq - q))) if (/^step_/.test(id)) out.push({ id, tick: s.anim, x: +app.gm.S.player.x.toFixed(2) });
  }
  app.held.delete(code);
  window.__game.step(1);
  return out;
}, [code, n]);
// The cue ids an action requested.
const cuesAfter = async (t, fn) => {
  const q = (await t.state()).audioSeq;
  await fn();
  const s = await t.state();
  return s.audioLog.slice(s.audioLog.length - Math.min(16, s.audioSeq - q));
};

export const tests = [
  {
    name: 'W4-S5-04 footsteps land on the stride contacts and follow the surface underfoot',
    viewports: ['desktop'],
    async run(t) {
      // Ch 2: the farm path (x 18-21, gravel), Gulpha Creek bridge (x 22-23, timber), then the town street (stone).
      await chapter(t, 2);
      await t.game('act', 'teleport', 18, 13, 'right');
      await t.page.evaluate(() => { window.__vovApp.gm.S.player.walk = 0; window.__vovApp.gm.S.energy = 100; });
      const steps = await walk(t, 'ArrowRight', 112);
      t.expect(steps.length >= 7 && steps.length <= 8, `one footstep per stride contact over 112 ticks (${steps.length})`);
      const gaps = steps.slice(1).map((s, i) => s.tick - steps[i].tick);
      t.expect(gaps.every((g) => g === 14), `footsteps are 14 ticks apart, on walk frames 0 and 3 (${gaps.join(',')})`);
      const surf = (x) => (x < 22 ? 'step_grit' : x < 24 ? 'step_wood' : 'step_stone');
      const wrong = steps.filter((s) => s.id !== surf(Math.floor(s.x)));
      t.equal(wrong.length, 0, `gravel path, timber bridge, stone street (${steps.map((s) => s.id.slice(5) + '@' + s.x).join(' ')})`);
      t.expect(steps.some((s) => s.id === 'step_wood') && steps.some((s) => s.id === 'step_stone') && steps.some((s) => s.id === 'step_grit'), 'all three surfaces heard on the walk');

      // Fatigue slows the stride: a footstep every 20 ticks.
      await t.game('act', 'teleport', 30, 13, 'right');
      await t.page.evaluate(() => { window.__vovApp.gm.S.player.walk = 0; window.__vovApp.gm.S.energy = 10; });
      const tired = await walk(t, 'ArrowRight', 80);
      const tg = tired.slice(1).map((s, i) => s.tick - tired[i].tick);
      t.expect(tired.length >= 3 && tg.every((g) => g === 20), `a fatigued stride steps every 20 ticks (${tg.join(',')})`);

      // Ch 1 farm grass: a soft brush; on a snow day the same ground crunches.
      await chapter(t, 1);
      const run = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, S = gm.S, g = gm.world.g;
        for (let y = 5; y < 40; y++) for (let x = 2; x < 50; x++) {
          let ok = true;
          for (let d = 0; d < 6 && ok; d++) { const k = (x + d) + ',' + y; ok = g[y * 60 + x + d] === 0 && !S.soil[k] && !S.objs[k] && window.__game.act('blocked', x + d, y) === false; }
          if (ok) return { x, y };
        }
        return null;
      });
      t.expect(!!run, `found a 6-tile run of open grass (${JSON.stringify(run)})`);
      await t.game('act', 'teleport', run.x, run.y, 'right');
      await t.page.evaluate(() => { window.__vovApp.gm.S.player.walk = 0; window.__vovApp.gm.S.weather = 'clear'; });
      const grass = await walk(t, 'ArrowRight', 56);
      t.expect(grass.length >= 3 && grass.every((s) => s.id === 'step_grass'), `grass brush (${grass.map((s) => s.id).join(',')})`);
      await t.game('act', 'teleport', run.x, run.y, 'right');
      await t.page.evaluate(() => { window.__vovApp.gm.S.player.walk = 0; window.__vovApp.gm.S.weather = 'snow'; });
      const snow = await walk(t, 'ArrowRight', 56);
      t.expect(snow.length >= 3 && snow.every((s) => s.id === 'step_snow'), `snow crunch on a snow day (${snow.map((s) => s.id).join(',')})`);

      // Standing still makes no footsteps; neither does a tool pose.
      const still = await t.page.evaluate(() => { const n = window.__game.getState().audioLog.join(); window.__game.step(40); return window.__game.getState().audioLog.join() === n; });
      t.expect(still, 'no footsteps while standing');

      // Every footstep renders quietly and cleanly: at Loud, each peak sits 9 dB or more under the till.
      const till = await t.game('audioRender', 'till', 0.6, false, { volume: 1, seed: 5 });
      for (const id of ['step_grass', 'step_grit', 'step_snow', 'step_wood', 'step_stone']) {
        const r = await t.game('audioRender', id, 0.4, false, { volume: 1, seed: 5 });
        t.expect(r.peak > 0.002 && r.clipped === 0 && r.peakDb <= till.peakDb - 9, `${id} peak ${r.peakDb} dB vs till ${till.peakDb} dB`);
      }
    },
  },
  {
    name: 'W4-S5-04 world-contact cues: mill grind, thermal soak, pet and feed, and a silent empty pen',
    viewports: ['desktop'],
    async run(t) {
      // The Ch 2 mill grinds with its own rumble, not the craft arpeggio.
      await chapter(t, 2);
      await t.game('act', 'goto', 'mill', 'up');
      await t.game('setState', { inv: [{ id: 'corn', n: 3 }] });
      let cues = await cuesAfter(t, () => t.game('act', 'interact'));
      t.expect(cues.includes('grind') && !cues.includes('craft'), `mill grinds (${cues})`);

      // A hot soak sighs; it no longer reuses the jug's splash.
      await chapter(t, 3, { at: 'soak', money: 50 });
      await t.game('act', 'goto', 'soak', 'up');
      cues = await cuesAfter(t, () => t.game('act', 'interact'));
      t.expect(cues.includes('soak') && !cues.includes('splash'), `soak sighs (${cues})`);

      // Ch 1 has no animals: looking at the empty pen spot is silent.
      await chapter(t, 1, { at: 'trough' });
      await t.game('act', 'face', 'up');
      cues = await cuesAfter(t, () => t.game('act', 'interact'));
      t.equal(cues.filter((c) => !/^step_/.test(c)).length, 0, `empty pen makes no sound (${cues})`);

      // Ch 2 with an animal: a scratch is a soft chirp, filling the trough a hay rustle, collecting a pickup.
      await chapter(t, 2, { at: 'trough' });
      await t.game('act', 'face', 'up');
      await t.page.evaluate(() => { const S = window.__vovApp.gm.S; S.animals = [{ kind: 'hen', x: 14.5, y: 9.6, petDay: -1, born: 0 }]; S.penOut = {}; S.sel = 0; });
      cues = await cuesAfter(t, () => t.game('act', 'interact'));
      t.expect(cues.includes('pet') && !cues.includes('pickup'), `petting chirps (${cues})`);
      await t.game('setState', { inv: [{ id: 'hay', n: 5 }], sel: 0 });
      cues = await cuesAfter(t, () => t.game('act', 'interact'));
      t.expect(cues.includes('feed') && !cues.includes('pickup') && !cues.includes('pet'), `filling the trough rustles (${cues})`);
      await t.game('setState', { penOut: { egg: 2 } });
      await t.page.evaluate(() => { window.__vovApp.gm.S.sel = 7; });
      cues = await cuesAfter(t, () => t.game('act', 'interact'));
      t.expect(cues.includes('pickup'), `collecting eggs is a pickup (${cues})`);

      // Each new cue renders, and none clips at Loud.
      const list = await t.game('audioList');
      for (const id of ['grind', 'soak', 'pet', 'feed']) {
        t.expect(list.sfx.includes(id), `${id} is listed for the probes`);
        const r = await t.game('audioRender', id, 1.2, false, { volume: 1, seed: 9 });
        t.expect(r.peak > 0.005 && r.peak < 0.95 && r.clipped === 0, `${id} renders cleanly at Loud (peak ${r.peak})`);
      }
    },
  },
];
