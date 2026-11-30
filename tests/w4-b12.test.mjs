// W4-B12 (wave 4, WF-4 animation craft).
// W4-P-N05: background ambient animation (townsfolk, rain/snow, water glints, fog) runs on the sim's pausable world
//   clock (gm.anim.tick, W4-S2-04), so it holds still behind a modal and while paused, however often the modal
//   re-renders the scene, and resumes after; act('clock', ms) (R.clockAt) still pins it for deterministic captures.
// W4-S1-05: every held tool sits in the drawn fists (CHAR_RIG.handSocket on the native sheets, CHAR_RIG.fallbackSocket
//   on the Blender-px cells), held by its handle (TOOL_GRIP), and stays at least 4 art px clear of a tall hat.
import { chapter, freeField } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
// The whole scene canvas, hashed (FNV-1a over its pixels), plus the ambient state the frame drew from.
const frame = (t) => t.page.evaluate(() => {
  const R = window.__vovScene.R, d = R.canvas.getContext('2d').getImageData(0, 0, R.canvas.width, R.canvas.height).data;
  let h = 2166136261;
  for (let i = 0; i < d.length; i += 4) { h ^= d[i] | (d[i + 1] << 8) | (d[i + 2] << 16); h = Math.imul(h, 16777619) >>> 0; }
  return { hash: h, frames: R.frames, tnow: R.tnow, anim: window.__vovApp.gm.anim.tick, folk: (R.folk ? R.folk.list : []).map((w) => +w.x.toFixed(3)).join(','), modal: window.__vovApp.ui.modal };
});
// Wait (on state, never on time) until the running game's world clock has moved on by n ticks.
const waitTicks = (t, n) => t.page.evaluate((n) => window.__vovApp.gm.anim.tick, n).then((a0) =>
  t.page.waitForFunction(([a0, n]) => window.__vovApp.gm.anim.tick >= a0 + n, [a0, n], { timeout: 10000 }));
// Wait until the scene has been drawn at least n more times.
const waitDraws = (t, n) => t.page.evaluate(() => window.__vovScene.R.frames).then((f0) =>
  t.page.waitForFunction(([f0, n]) => window.__vovScene.R.frames >= f0 + n, [f0, n], { timeout: 10000 }));

export const tests = [
  {
    name: 'W4-P-N05 townsfolk, rain/snow, water and fog hold still behind a modal and while paused, resume after, and R.clockAt still pins them',
    viewports: ['desktop'],
    async run(t) {
      for (const weather of ['rain', 'snow', 'fog']) {
        // Ch 3 at the bridge: the creek's glints, the Central Avenue passers-by and the weather all in view (fog at 07:00).
        await chapter(t, 3, { at: 'bridge', time: weather === 'fog' ? 420 : 700, weather }); // 07:00 fog is at full strength
        await waitArt(t);
        await t.game('act', 'clock', null);
        await t.game('resume');
        await waitTicks(t, 3);
        const run0 = await frame(t);
        await waitTicks(t, 20);
        const run1 = await frame(t);
        t.expect(run0.folk.length > 0, `${weather}: passers-by are on screen (${run0.folk})`);
        t.expect(run1.hash !== run0.hash && run1.folk !== run0.folk, `${weather}: the running scene animates (${run0.anim} -> ${run1.anim})`);

        // A modal: every UI click re-renders the scene behind it (app.dirty), and nothing in it moves.
        await t.game('scene', 'inventory'); // opens the Pack and draws the scene once behind it
        const m0 = await frame(t);
        for (let i = 0; i < 6; i++) {
          await t.page.evaluate(() => { window.__vovApp.dirty = true; });
          await waitDraws(t, 1);
        }
        // and real clicks on the open Pack (pick a slot, drop it on another, pick it back)
        for (const i of [2, 3, 2]) await t.page.click('#screen [data-act="slot"][data-arg="' + i + '"]');
        await t.page.evaluate(() => { window.__vovApp.dirty = true; });
        await waitDraws(t, 1);
        const m1 = await frame(t);
        t.expect(m1.modal, `${weather}: a modal is open (${m1.modal})`);
        t.expect(m1.frames >= m0.frames + 6, `${weather}: the scene re-rendered behind the modal (${m1.frames - m0.frames} draws)`);
        t.equal(m1.tnow, m0.tnow, `${weather}: the world clock holds behind the modal`);
        t.equal(m1.folk, m0.folk, `${weather}: passers-by hold their places behind the modal`);
        t.equal(m1.hash, m0.hash, `${weather}: the scene behind the modal is pixel-identical across re-renders`);
        await t.game('act', 'closeAll');

        // Paused (no modal): the scene draws every frame and stays pixel-identical.
        await t.game('pause');
        await waitDraws(t, 2);
        const p0 = await frame(t);
        await waitDraws(t, 12);
        const p1 = await frame(t);
        t.expect(p1.frames >= p0.frames + 12, `${weather}: the paused scene keeps drawing (${p1.frames - p0.frames} draws)`);
        t.equal([p1.tnow, p1.folk, p1.hash], [p0.tnow, p0.folk, p0.hash], `${weather}: the paused scene is pixel-identical frame to frame`);

        // Resumed: it moves on again.
        await t.game('resume');
        await waitTicks(t, 20);
        const r1 = await frame(t);
        t.expect(r1.tnow > p1.tnow && r1.folk !== p1.folk && r1.hash !== p1.hash, `${weather}: the scene resumes after the pause (${p1.anim} -> ${r1.anim})`);

        // R.clockAt pins the clock for captures: the same pinned time draws the same frame, another time another.
        // The ambient steam and smoke are live particles drawn from Math.random (not part of this item), so each
        // capture starts from an empty pool and a seeded Math.random (ruling 9).
        await t.game('pause');
        const pinned = (ms) => t.page.evaluate((ms) => {
          let x = 12345; const rnd = Math.random;
          Math.random = () => { x = (x + 0x6D2B79F5) | 0; let r = Math.imul(x ^ (x >>> 15), 1 | x); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
          try { window.__vovScene.clearFx(); window.__game.act('clock', ms); } finally { Math.random = rnd; }
        }, ms).then(() => frame(t));
        const c1 = await pinned(40000);
        const c2 = await pinned(47000);
        const c3 = await pinned(40000);
        t.equal([c1.tnow, c2.tnow], [40000, 47000], `${weather}: act('clock') sets the animation time`);
        t.expect(c2.hash !== c1.hash && c2.folk !== c1.folk, `${weather}: another pinned time draws another frame`);
        t.equal([c3.hash, c3.folk], [c1.hash, c1.folk], `${weather}: the same pinned time draws the same frame`);
        await t.game('act', 'clock', null);
      }
      await t.shot('w4-b12-ambient-fog-paused');
    },
  },
];
