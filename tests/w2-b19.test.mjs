// W2-B19-hotfix (wave-2 follow-up): fixes the second verifier and the first verifier asked for before re-audit.
// 1. Pre-wave saves no longer load with the player frozen on a tile wave 2 made solid (yard centerpieces
//    x=9..11 y=9..10 from W2-S3-01 / W1-S5-01, crossroads signposts from W2-S5-01).
import { chapter, holdKey } from './helpers.mjs';

// A save as the wave-base build wrote it (v1, without the fields wave 2 added), with the player on tile (x, y).
async function baseSaveAt(t, ch, x, y) {
  await chapter(t, ch);
  const st = await t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovApp.gm.S)));
  for (const k of ['chronicle', 'ripples', 'ripplePeriod', 'springDraws', 'standStock']) delete st[k];
  st.player = { ...st.player, x: x + 0.5, y: y + 0.9, face: 'down', moving: false };
  return JSON.stringify({ v: 1, savedAt: 0, state: st });
}

export const tests = [
  {
    name: 'W2-B19 pre-wave save standing on a now-solid tile loads free to walk',
    async run(t) {
      const cases = [
        { ch: 2, x: 10, y: 9, what: 'Ch 2 yard wagon' },
        { ch: 2, x: 11, y: 10, what: 'Ch 2 yard wagon (corner)' },
        { ch: 2, x: 21, y: 12, what: 'Ch 2 bridgehead signpost' },
        { ch: 2, x: 38, y: 12, what: 'Ch 2 ridge-trail signpost' },
        { ch: 3, x: 36, y: 26, what: 'Ch 3 south-spur signpost' },
        { ch: 5, x: 9, y: 9, what: 'Ch 5 yard tractor' },
      ];
      for (const c of cases) {
        const raw = await baseSaveAt(t, c.ch, c.x, c.y);
        t.equal(await t.game('act', 'blocked', c.x, c.y), true, `${c.what}: (${c.x},${c.y}) is solid on this build`);
        // Through the title's Continue, the way a player meets it.
        await t.page.evaluate((r) => localStorage.setItem('vov-farm-save', r), raw);
        await t.reload();
        await t.page.click('[data-act="continue"]');
        await t.game('pause');
        let s = await t.state();
        t.equal(s.ch, c.ch, `${c.what}: save loaded`);
        const moved = Math.hypot(s.player.x - (c.x + 0.5), s.player.y - (c.y + 0.9));
        t.expect(moved > 0 && moved <= 2.3, `${c.what}: player moved to a nearby free tile (${s.player.tx},${s.player.ty}, ${moved.toFixed(2)} tiles)`);
        t.equal(await t.game('act', 'blocked', s.player.tx, s.player.ty), false, `${c.what}: player tile (${s.player.tx},${s.player.ty}) is walkable`);
        // Walk: each arrow held 40 ticks; the player must get away in at least one direction.
        let best = 0;
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
          const a = await t.state();
          await holdKey(t, k, 40);
          const b = await t.state();
          best = Math.max(best, Math.hypot(b.player.x - a.player.x, b.player.y - a.player.y));
        }
        t.expect(best >= 1, `${c.what}: player walks away after load (best ${best.toFixed(2)} tiles in 40 ticks)`);
      }
    },
  },
  {
    name: 'W2-B19 a save on a free tile loads exactly where it was',
    async run(t) {
      // The lane just below the yard, a farm tile and the Day-1 gate: unstick must not touch a player who already fits.
      for (const [ch, x, y] of [[2, 10, 12], [4, 8, 13], [1, 4, 14]]) {
        const raw = await baseSaveAt(t, ch, x, y);
        t.equal(await t.game('act', 'blocked', x, y), false, `Ch ${ch} (${x},${y}) is walkable`);
        t.equal(await t.game('act', 'loadRaw', raw), true, `Ch ${ch} save loads`);
        const s = await t.state();
        t.equal(s.player.x, x + 0.5, `Ch ${ch} player x unchanged`);
        t.equal(s.player.y, y + 0.9, `Ch ${ch} player y unchanged`);
      }
    },
  },
];
