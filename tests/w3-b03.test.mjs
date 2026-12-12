// W3-B03 (wave 3, WF-4 sonic world).
// W4-S5-04: stride-synced surface footsteps and diegetic world-contact cues (mill, soak, pet, feed, a silent empty pen).
// W4-S5-05: the live ambience bed, its modal duck, the 1.0 s weather/time crossfade and the 3-step Ambience setting.
// W4-S5-02: era-material UI voices (six frames, six verbs) on every click, tab, open/close and hotbar path.
import { chapter, click } from './helpers.mjs';

// The most a modal may take the bed down: the -7.5 dB duck plus the 900 Hz low-pass on each scene's spectrum.
const DUCK_MAX = { 'ch1-farm-day': 16, 'ch4-town-night': 16, 'ch5-farm-rain': 24 };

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
// W4-T-S505-01: the first look at the ambience after `start` (run in the page), timed on the audio clock. The game
// applies the change in its next frame; this look comes after that frame, once the audio thread has rendered past it.
// A look more than LOOK_S of audio time after the change (age(look) in seconds) can't tell a ramp from a step, so
// `undo` puts the change back and it is tried again. Returns the look with t0 (the audio time before start) and tries.
const LOOK_S = 0.05;
const firstLook = async (t, start, age, undo) => {
  let look = null;
  for (let tries = 1; tries <= 20; tries++) {
    look = await t.page.evaluate((src) => new Promise((res) => {
      const amb = () => window.__game.getState().amb, t0 = amb().now;
      (0, eval)(src)();
      requestAnimationFrame(() => { // queued after the game's own next frame, which applies the change
        const t1 = amb().now;
        const poll = () => { const a = amb(); if (a.now > t1) res({ ...a, t0 }); else setTimeout(poll, 0); };
        poll();
      });
    }), start.toString());
    look.tries = tries;
    if (age(look) <= LOOK_S) return look;
    t.log(`try ${tries}: first look ${Math.round(age(look) * 1000)} ms of audio time in, too late to tell a ramp from a step`);
    await undo();
  }
  t.expect(false, `a first look within ${LOOK_S * 1000} ms of audio time (20 tries, last ${Math.round(age(look) * 1000)} ms)`);
  return look;
};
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
  {
    name: 'W4-S5-05 modal duck, weather crossfade and the 3-step Ambience setting',
    viewports: ['desktop'],
    async run(t) {
      // Offline: a modal takes the bed down by the -7.5 dB duck gain plus whatever the 900 Hz low-pass removes.
      for (const sc of ['ch1-farm-day', 'ch4-town-night', 'ch5-farm-rain']) {
        const a = await t.game('audioRender', sc, 4, false, { volume: 1, seed: 3 });
        const b = await t.game('audioRender', sc, 4, false, { volume: 1, seed: 3, duck: true });
        const drop = a.rmsDb - b.rmsDb;
        t.log(`${sc}: ${a.rmsDb} dB -> ${b.rmsDb} dB under a modal (${drop.toFixed(1)} dB)`);
        t.expect(b.built.duck && drop >= 7 && drop <= DUCK_MAX[sc], `${sc} ducks ${drop.toFixed(1)} dB under a modal`);
      }

      // Live: a real click unlocks audio and the Ch 1 game runs a 2-source bed on the clear-day layer.
      await chapter(t, 1, { time: 600 });
      await t.page.mouse.click(5, 300);
      await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.audioContextState === 'running' && s.amb.bed === 'ch1-farm-day' && s.amb.layer === 'day' && s.amb.sources === 2; }, null, { timeout: 5000 });
      // A modal ducks smoothly (never a step) and lets go when it closes. The first look is timed on the audio clock,
      // not by frames (W4-T-S505-01): a look that comes later than LOOK_S of audio time after the modal opened (a busy
      // machine can spend that long in one frame) cannot tell a ramp from a step, so the modal is closed and opened again.
      const first = await firstLook(t, () => window.__game.scene('inventory'), (a) => a.now - a.t0, async () => {
        await t.page.keyboard.press('Escape');
        await t.page.waitForFunction(() => { const a = window.__game.getState().amb; return !a.duck && a.duckGain > 0.97 && a.duckHz > 15000; }, null, { timeout: 3000 });
      });
      t.expect(first.duck && first.duckGain > 0.6, `the duck ramps rather than steps (first look ${first.duckGain}, ${Math.round((first.now - first.t0) * 1000)} ms of audio time after the modal opened, try ${first.tries})`);
      await t.page.waitForFunction(() => { const a = window.__game.getState().amb; return a.duckGain < 0.43 && a.duckHz <= 950; }, null, { timeout: 3000 });
      let a = (await t.state()).amb;
      t.expect(a.duckGain >= 0.39 && a.duckGain < 0.43 && a.duckHz <= 950, `modal: ambience at ${a.duckGain} (-7.5 dB) under a ${a.duckHz} Hz low-pass`);
      await t.page.keyboard.press('Escape');
      await t.page.waitForFunction(() => { const a = window.__game.getState().amb; return !a.duck && a.duckGain > 0.97 && a.duckHz > 15000; }, null, { timeout: 3000 });
      // 'closing the modal restores the bed'

      // Morning rain: channel B morphs over 1.0 s, from the clear-day layer, without a jump.
      const r0 = await firstLook(t, () => { window.__vovApp.gm.S.weather = 'rain'; }, (a) => a.now - a.xfAt, async () => {
        await t.page.evaluate(() => { window.__vovApp.gm.S.weather = 'clear'; });
        await t.page.waitForFunction(() => { const a = window.__game.getState().amb; return a.layer === 'day' && a.now - a.xfAt > 1.05; }, null, { timeout: 4000 });
      });
      t.equal(r0.layer, 'rain', 'the bed follows the weather');
      t.expect(r0.bFreq < 600 && r0.xf >= 0.8 && r0.xf <= 1.2, `channel B starts from the day layer (${r0.bFreq} Hz) and crossfades over ${r0.xf} s`);
      await t.page.waitForFunction(() => window.__game.getState().amb.bFreq > 1105, null, { timeout: 4000 });
      a = (await t.state()).amb;
      t.expect(a.now - a.xfAt >= 0.9, `the rain layer took ${(a.now - a.xfAt).toFixed(2)} s of audio time to arrive`);
      t.equal(a.sources, 2, 'still 2 continuous sources');
      // Night swaps the layer too.
      await t.page.evaluate(() => { const S = window.__vovApp.gm.S; S.weather = 'clear'; S.time = 1260; });
      await t.page.waitForFunction(() => window.__game.getState().amb.layer === 'night', null, { timeout: 3000 });

      // A new chapter swaps the place bed, fading the old pair out before the new one starts.
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await t.game('act', 'endWipe');
      await t.game('act', 'closeAll');
      await t.page.waitForFunction(() => { const a = window.__game.getState().amb; return a.bed === 'ch2-mill-day' && a.sources === 2; }, null, { timeout: 4000 });
      // 'Ch 2 runs the mill bed'

      // Settings -> Ambience: Off / Soft / Full below the untouched Sound row; Soft by default; persisted.
      await t.game('scene', 'settings');
      let s = await t.state();
      t.equal(s.settings.ambVol, 0.5, 'Ambience defaults to Soft');
      t.expect(await t.page.$('[data-act="mute"][data-arg="on"]') && await t.page.$('[data-act="vol"][data-arg="1"]'), 'Sound mute and volume buttons unchanged');
      t.equal(await t.page.$$eval('[data-act="amb"]', (b) => b.map((x) => x.textContent + ':' + x.getAttribute('aria-pressed')).join(',')), 'Off:false,Soft:true,Full:false', 'three Ambience steps, Soft pressed');
      await click(t, 'amb', '0');
      await t.game('act', 'closeAll');
      await t.page.waitForFunction(() => window.__game.getState().amb.sources === 0, null, { timeout: 3000 });
      t.equal((await t.state()).settings.ambVol, 0, 'Off stops the bed (0 sources)');
      await t.reload();
      t.equal((await t.state()).settings.ambVol, 0, 'Ambience setting survives a reload');
      await t.game('scene', 'settings');
      await click(t, 'amb', '1');
      t.equal((await t.state()).settings.ambVol, 1, 'Full');
      await click(t, 'amb', '0.5');
    },
  },
  {
    name: 'W4-S5-02 era-material UI voices: six materials, distinct verbs, wired to every hotbar path',
    viewports: ['desktop'],
    async run(t) {
      // Brightness of a seeded render: zero crossings per audible sample, and how long it sounds.
      const voice = async (id, era, arg) => {
        const r = await t.game('audioRender', id, 0.3, true, { volume: 1, seed: 11, era, arg });
        const b = Buffer.from(r.wav, 'base64');
        let z = 0, n = 0, prev = 0;
        for (let i = 44; i + 1 < b.length; i += 4) { const v = b.readInt16LE(i); if (Math.abs(v) > 40) { if (prev && Math.sign(v) !== Math.sign(prev)) z++; prev = v; n++; } }
        return { zcr: n ? z / n : 0, n, peak: r.peak, clipped: r.clipped };
      };
      const eras = [];
      for (let e = 1; e <= 6; e++) eras.push(await voice('ui_tap', e));
      t.expect(eras.every((v) => v.peak > 0.005 && v.peak < 0.95 && !v.clipped), `six era taps render cleanly (${eras.map((v) => v.peak).join(',')})`);
      const zs = eras.map((v) => +v.zcr.toFixed(4));
      for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) t.expect(Math.abs(zs[i] - zs[j]) / Math.max(zs[i], zs[j]) > 0.03, `era ${i + 1} and era ${j + 1} sound different (${zs[i]} vs ${zs[j]})`);
      t.expect(zs[2] > zs[0] && zs[5] > zs[1], `brass and glass ring brighter than hide and plank (${zs.join(',')})`);
      for (const e of [1, 3, 5]) {
        const tap = await voice('ui_tap', e), tab = await voice('ui_tab', e), open = await voice('ui_open', e), close = await voice('ui_close', e), h0 = await voice('ui_hotbar', e, 0), h7 = await voice('ui_hotbar', e, 7), nope = await voice('ui_refuse', e);
        t.expect(tab.zcr > tap.zcr, `era ${e}: a tab sits above a tap (${tab.zcr.toFixed(3)} > ${tap.zcr.toFixed(3)})`);
        t.expect(open.n > tap.n * 1.4 && close.n > tap.n * 1.2, `era ${e}: open and close are longer two-hit gestures (${tap.n}/${open.n}/${close.n})`);
        t.expect(h7.zcr > h0.zcr, `era ${e}: the hotbar climbs from slot 1 to slot 8 (${h0.zcr.toFixed(3)} -> ${h7.zcr.toFixed(3)})`);
        t.expect(nope.zcr < tap.zcr, `era ${e}: a refusal sits low (${nope.zcr.toFixed(3)} < ${tap.zcr.toFixed(3)})`);
      }
      const click = await voice('click', 3);
      t.expect(Math.abs(click.zcr - eras[2].zcr) < 1e-9, "'click' is the era tap, not the old 700 Hz square");

      // Wiring: the chapter's era drives the voice; every hotbar path, opening, tabs, closing and a menu refusal.
      await chapter(t, 4, { money: 0 });
      t.equal((await t.state()).audioEra, 4, 'Ch 4 UI speaks in Deco gilt');
      const cues = async (fn) => { const q = (await t.state()).audioSeq; await fn(); const s = await t.state(); return s.audioLog.slice(s.audioLog.length - (s.audioSeq - q)).join(','); };
      t.equal(await cues(() => t.page.keyboard.press('Digit3')), 'ui_hotbar', 'Digit3 ticks the hotbar');
      t.equal((await t.state()).sel, 2, 'slot 3 selected');
      t.equal(await cues(() => t.page.keyboard.press('KeyQ')), 'ui_hotbar', 'Q ticks the hotbar');
      t.equal(await cues(() => t.page.keyboard.press('KeyR')), 'ui_hotbar', 'R ticks the hotbar');
      const box = await t.page.$eval('#view', (v) => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await t.page.mouse.move(box.x, box.y);
      t.equal(await cues(async () => { await t.page.mouse.wheel(0, 120); await t.page.waitForFunction(() => window.__game.getState().sel === 3, null, { timeout: 2000 }); }), 'ui_hotbar', 'the wheel ticks the hotbar');
      t.equal(await cues(() => t.page.keyboard.press('KeyI')), 'ui_open', 'opening the pack');
      t.equal(await cues(() => t.page.click('[data-act="invtab"]:not(.on)')), 'ui_tab', 'switching a tab');
      t.equal(await cues(() => t.page.keyboard.press('Escape')), 'ui_close', 'closing');
      await t.game('scene', 'shop');
      const item = (await t.game('act', 'shopList'))[0];
      t.equal(await cues(() => t.game('act', 'buy', item.id, 1)), 'ui_refuse', 'a refusal inside a menu uses the era refuse voice, not the world nope');
    },
  },
];
