// W4-B09 (wave 4, WF-3 modular_economy).
// W3-S4-05: the composed-sprite cache (art.js, cap 512), the pixel light cache (scene.js pxLights, cap 128) and the
// pixel ellipse cache (pxEllipses, cap 64) are bounded LRU maps; steam puffs grow in 2 art-px radius steps, so they
// share a few cached lights; and a start or an era turn empties all three (main.js startGame/doTurn), so a 6-chapter
// session can't pile up the last chapter's canvases.
// (W3-P-N03 was built by W3-B15 and W2-B14; its checks live in w3-b15.test.mjs and art.test.mjs.)
// Every check here is deterministic: a fixed run seed, a paused clock, and Math.random pinned to a seeded generator
// while steam is drawn.
import { chapter } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
const sizes = (t) => t.page.evaluate(() => { const c = window.__vovScene.renderCaches(); return { art: c.art.size, lights: c.lights.size, ellipses: c.ellipses.size }; });

export const tests = [
  {
    name: 'W3-S4-05 the art, light and ellipse caches are LRU maps capped at 512 / 128 / 64',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      const r = await t.page.evaluate(() => {
        const C = window.__vovScene.renderCaches(), dummy = document.createElement('canvas'), out = {};
        for (const [name, c] of Object.entries(C)) {
          c.clear();
          const n = c.cap + 88;
          for (let i = 0; i < n; i++) c.set('w4b09|' + i, dummy);
          const full = c.size, firstGone = !c.has('w4b09|0') && !c.has('w4b09|87'), lastKept = c.has('w4b09|88') && c.has('w4b09|' + (n - 1));
          // touch the oldest entry, then add one more: the next-oldest goes, the touched one stays
          c.get('w4b09|88');
          c.set('w4b09|new', dummy);
          out[name] = { cap: c.cap, full, firstGone, lastKept, touchedKept: c.has('w4b09|88'), nextGone: !c.has('w4b09|89'), size: c.size };
          c.clear();
        }
        return out;
      });
      t.equal([r.art.cap, r.lights.cap, r.ellipses.cap], [512, 128, 64], 'caps: art 512, lights 128, ellipses 64');
      for (const [name, c] of Object.entries(r)) {
        t.equal(c.full, c.cap, `${name}: ${c.cap + 88} inserts leave ${c.cap} entries`);
        t.expect(c.firstGone && c.lastKept, `${name}: the 88 oldest entries went, the newest stayed`);
        t.expect(c.touchedKept && c.nextGone, `${name}: a read refreshes an entry (least recently used goes first)`);
        t.equal(c.size, c.cap, `${name}: still at the cap after one more insert`);
      }
    },
  },
  {
    name: 'W3-S4-05 a busy frame fits under the caps without evictions, and a start or era turn empties the caches',
    async run(t) {
      // The busiest views: the Ch 6 town at noon, the Ch 4 town at night (lamps, windows, neon), the Ch 3 springs.
      for (const [ch, at, time] of [[6, 'town', 720], [4, 'town', 1250], [3, 'springs', 700]]) {
        await chapter(t, ch, { at, time });
        await waitArt(t);
        const r = await t.page.evaluate(() => {
          const C = window.__vovScene.renderCaches();
          for (let i = 0; i < 4; i++) window.__game.step(1);
          const k1 = { art: C.art.keys(), lights: C.lights.keys(), ellipses: C.ellipses.keys() };
          for (let i = 0; i < 4; i++) window.__game.step(1);
          const lost = Object.fromEntries(Object.entries(k1).map(([n, ks]) => [n, ks.filter((k) => !C[n].has(k)).length]));
          return { art: C.art.size, lights: C.lights.size, ellipses: C.ellipses.size, lost };
        });
        t.log(`ch${ch} ${at} ${time}: art ${r.art}/512, lights ${r.lights}/128, ellipses ${r.ellipses}/64`);
        t.expect(r.art > 0 && r.art < 512 && r.lights < 128 && r.ellipses < 64, `ch${ch} ${at}: the frame's working set is under every cap (${r.art}, ${r.lights}, ${r.ellipses})`);
        t.equal(r.lost, { art: 0, lights: 0, ellipses: 0 }, `ch${ch} ${at}: nothing a frame used was evicted by the next frames`);
      }
      // A start (chapter() -> startGame) empties all three caches.
      const plant = () => t.page.evaluate(() => { const C = window.__vovScene.renderCaches(), d = document.createElement('canvas'); for (const c of Object.values(C)) c.set('w4b09|sentinel', d); return Object.values(C).every((c) => c.has('w4b09|sentinel')); });
      const gone = () => t.page.evaluate(() => Object.fromEntries(Object.entries(window.__vovScene.renderCaches()).map(([n, c]) => [n, !c.has('w4b09|sentinel')])));
      t.expect(await plant(), 'sentinels planted in all three caches');
      await chapter(t, 1);
      t.equal(await gone(), { art: true, lights: true, ellipses: true }, 'a new game clears the art, light and ellipse caches');
      // An era turn empties them too (Ch 1 -> Ch 2), read in the same page call as the turn.
      await waitArt(t);
      await t.game('step', 2);
      const before = await sizes(t);
      t.expect(before.art > 0, `Ch 1 has composed sprites before the turn (${before.art})`);
      t.expect(await plant(), 'sentinels planted again');
      const turned = await t.page.evaluate(() => {
        window.__game.act('completeGoals'); window.__game.act('turnEra');
        const C = window.__vovScene.renderCaches();
        return { ch: window.__vovApp.gm.S.ch, gone: Object.fromEntries(Object.entries(C).map(([n, c]) => [n, !c.has('w4b09|sentinel')])) };
      });
      t.equal(turned.ch, 2, 'turned to Ch 2');
      t.equal(turned.gone, { art: true, lights: true, ellipses: true }, 'the era turn clears the art, light and ellipse caches');
      await t.game('act', 'endWipe');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W3-S4-05 steam puffs grow in 2 art-px radius steps and share a few cached lights',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 3, { at: 'springs', time: 420, weather: 'fog' });
      await waitArt(t);
      const r = await t.page.evaluate(() => {
        // a seeded generator for the steam's spawns and drift (mulberry32), restored afterwards
        let a = 0x9e3779b9; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
        const real = Math.random; Math.random = rnd;
        const C = window.__vovScene.renderCaches(), steamKeys = new Set();
        let maxLive = 0;
        try {
          C.lights.clear();
          for (let i = 0; i < 240; i++) {
            window.__game.step(1);
            maxLive = Math.max(maxLive, window.__vovScene.activeParticleCount(1));
            for (const k of C.lights.keys()) { const [rx, ry, col, bands] = k.split('|'); if (bands === '3' && rx === ry && (col === '#ffffff' || col === '#8e8c86')) steamKeys.add(+rx); }
          }
        } finally { Math.random = real; }
        return { radii: [...steamKeys].sort((p, q) => p - q), maxLive, lights: C.lights.size };
      });
      t.log(`steam radii ${r.radii.join(',')}; ${r.maxLive} live ambient particles at most; ${r.lights} cached lights`);
      t.expect(r.maxLive > 4, `steam was rising over the springs (${r.maxLive} live)`);
      t.expect(r.radii.length >= 3, `several steam puff sizes were drawn (${r.radii.join(',')})`);
      t.expect(r.radii.every((x) => x >= 2 && x % 2 === 0), `every steam puff radius is an even number of art px (${r.radii.join(',')})`);
      t.expect(r.lights < 128, `the light cache stays under its cap (${r.lights})`);
    },
  },
];
