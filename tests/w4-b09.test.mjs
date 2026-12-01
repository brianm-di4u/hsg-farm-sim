// W4-B09 (wave 4, WF-3 modular_economy).
// W3-S4-05: the composed-sprite cache (art.js, cap 512), the pixel light cache (scene.js pxLights, cap 128) and the
// pixel ellipse cache (pxEllipses, cap 64) are bounded LRU maps; steam puffs grow in 2 art-px radius steps, so they
// share a few cached lights; and a start or an era turn empties all three (main.js startGame/doTurn), so a 6-chapter
// session can't pile up the last chapter's canvases.
// W3-S5-12: the retired painted style's runtime branches are gone; the pixel sprites come out the same (fingerprint).
// W3-S1-13: the Wave 3 cast ships as 8 chapter-batched atlases (chars-ch1..6, chars-folk, portraits), each recorded in
// art-src/px-manifest.json, packed on its own and inside the WF-3 budgets (check-pipeline.mjs atlas_batches).
// (W3-P-N03 was built by W3-B15 and W2-B14; its checks live in w3-b15.test.mjs and art.test.mjs.)
// Every check here is deterministic: a fixed run seed, a paused clock, and Math.random pinned to a seeded generator
// while steam is drawn.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chapter } from './helpers.mjs';

const GAME = new URL('../', import.meta.url);
const readJson = (p) => JSON.parse(fs.readFileSync(new URL(p, GAME), 'utf8'));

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
  {
    // W3-S5-12: the painted style's runtime branches are gone. This fingerprints every sprite the trimmed functions
    // return (buildings with and without snow, trees, props, crops at every stage, animals, lamps, decor, icons, seed
    // packets, named people and muted passers-by, sunk stumps, the vistas): the batch report compares it before and
    // after the removal. Here it checks that every family still draws.
    name: 'W3-S5-12 the pixel sprite families all draw after the painted branches went (fingerprint logged)',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded >= s.artTotal; }, null, { timeout: 30000 });
      const r = await t.page.evaluate(() => {
        const sc = window.__vovScene, PA = sc.PA, man = ART_MANIFEST_PX['32'], u = sc.R.u;
        const fnv = (h, n) => Math.imul(h ^ n, 16777619) >>> 0;
        const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
        const hashOf = (c) => {
          const w = c.width || c.naturalWidth, h = c.height || c.naturalHeight;
          cv.width = w; cv.height = h; g.clearRect(0, 0, w, h); g.drawImage(c, 0, 0);
          let x = fnv(fnv(2166136261, w), h);
          const d = g.getImageData(0, 0, w, h).data;
          for (let i = 0; i < d.length; i++) x = fnv(x, d[i]);
          return x;
        };
        const fam = {}, add = (k, sp, ...extra) => {
          const f = fam[k] || (fam[k] = { n: 0, nulls: 0, h: 2166136261 });
          if (!sp) { f.nulls++; f.h = fnv(f.h, 0); return; }
          f.n++; f.h = fnv(f.h, hashOf(sp.c || sp));
          for (const v of [sp.ox, sp.oy, sp.x, sp.y, sp.w, sp.h, ...extra]) f.h = fnv(f.h, Math.round((v || 0) * 100) | 0);
        };
        const names = Object.keys(man), crops = names.filter((n) => n.startsWith('crop-')).map((n) => n.slice(5));
        for (let ch = 1; ch <= 6; ch++) {
          window.__game.scene({ era: ch, at: 'farmDoor' });
          for (const b of window.__vovApp.gm.world.buildings) { add('buildings', PA.buildingSprite(ch, b, u, false)); add('buildings-snow', PA.buildingSprite(ch, b, u, true)); }
          const v = document.createElement('canvas'); v.width = 390; v.height = 844; sc.vista(v.getContext('2d'), 390, 844, ch); add('vistas', v);
        }
        for (const kind of ['oak', 'pine', 'magnolia']) for (const sea of ['sp', 'su', 'fa', 'wi']) for (const snow of [false, true]) for (const [x, y] of [[3, 4], [4, 4], [5, 7]]) add('trees', PA.treeSprite(kind, sea, u, x, y, snow));
        for (const p of ['hut', 'stand', 'chest', 'sprinkler', 'drip', 'fence', 'fund', 'rock', 'outcrop', 'crystal', 'tuft', 'bin', 'trough', 'sign', 'campfire', 'bush']) for (const snow of [false, true]) for (const [x, y] of [[2, 3], [3, 3], [4, 6]]) add('props', PA.propSprite(p, u, x, y, snow));
        for (const id of crops) for (const st of [-1, 0, 1, 2, 3, 4]) add('crops', PA.cropSprite(id, st, u));
        for (const k of ['cow', 'goat', 'hen']) for (const f of ['left', 'right']) add('animals', PA.animalSprite(k, f, u));
        for (const k of ['door', 'lantern', 'gas', 'neon', 'sodium', 'led', 'fire']) add('lamps', PA.lampSprite(k, u));
        for (const n of names.filter((n) => /^(deco|street)-/.test(n))) add('decor', PA.decoSprite(n, 1.2, u));
        for (const n of names.filter((n) => n.startsWith('deco-stump') || n.startsWith('deco-logs'))) add('sunk', PA.sunkSprite(n, 7));
        for (const n of names.filter((n) => n.startsWith('icon-'))) add('icons', PA.iconSprite(n.slice(5), 24));
        for (const id of crops) add('seeds', PA.iconSprite('seed:' + id, 24));
        for (const k of ['cow', 'goat', 'hen']) add('icons-animal', PA.iconSprite(k, 24));
        const looks = [
          { shirt: '#6a5a3a', pants: '#4a3a2a', hat: 'cap-fur', hair: '#6a6a6a', skin: 1, beard: true },
          { shirt: '#3c9a4a', pants: '#4a5675', hat: 'none', hair: '#c8a060', dress: true, apron: '#efe7d2', skin: 0 },
          { shirt: '#7d8a90', pants: '#4a5058', hat: 'bonnet', hair: '#5a3a22', skin: 2, dress: true, muted: true },
          { shirt: '#8a7a6a', pants: '#3a3a3a', hat: 'fedora', hair: '#2a1c14', skin: 3, muted: true, glasses: true },
        ];
        const ids = [...Object.keys(sc.CHARACTER_ICONIC_TRAITS), 'folk3-0', 'folk3-1', 'folk5-2', 'nobody'];
        for (const id of ids) for (const [i, look] of looks.entries()) for (const face of ['down', 'up', 'left', 'right']) for (const fr of ['idle', 'walk0', 'walk3', 'use0', 'use4']) {
          if (i > 1 && sc.CHARACTER_ICONIC_TRAITS[id]) continue;
          add('people', PA.personSprite(id, look, face, fr, u));
        }
        const total = Object.values(fam).reduce((h, f) => fnv(fnv(h, f.h), f.n), 2166136261);
        return { total: total.toString(16), fam: Object.fromEntries(Object.entries(fam).map(([k, f]) => [k, `${f.n}/${f.n + f.nulls} ${f.h.toString(16)}`])) };
      });
      t.log(`fingerprint ${r.total}: ${Object.entries(r.fam).map(([k, v]) => `${k} ${v}`).join('; ')}`);
      for (const [k, v] of Object.entries(r.fam)) t.expect(+v.split('/')[0] > 0, `${k}: sprites drawn (${v})`);
    },
  },
  {
    name: 'W3-S1-13 the cast ships as 8 chapter-batched atlases, recorded per batch and inside the WF-3 budgets',
    node: true,
    async run(t) {
      const r = spawnSync(process.execPath, ['tools/check-pipeline.mjs', '--only', 'atlas_batches', '--json'], { cwd: fileURLToPath(GAME), encoding: 'utf8' });
      const gate = JSON.parse(r.stdout).gates[0];
      t.log(gate.notes.join(' | '));
      t.expect(gate.id === 'atlas_batches' && gate.passed, `check-pipeline atlas_batches passes (${gate.failures.join('; ')})`);
      const want = ['chars-ch1=shipped', 'chars-ch2=shipped', 'chars-ch3=shipped', 'chars-ch4=shipped', 'chars-ch5=shipped', 'chars-ch6=shipped', 'chars-folk=pending', 'portraits=shipped'];
      t.equal(gate.notes[0], want.join(', '), 'all 8 batches are recorded: Chapters 1-3 ship (Decision 160), the Chapter 4-6 sheets as W4-B27 packs them and the portraits as W4-B28 packs them; the townsfolk wait for the overworld budget (Decision 164)');
      const pxm = readJson('art-src/px-manifest.json'), man = readJson('assets/px/manifest.json')['32'];
      t.expect(pxm.pending['chars-folk'] && pxm.pending['chars-folk'].muted === true, 'the commuter sheet is recorded to pack muted');
      // no loose per-actor PNG ships: every character file in assets/px/32/ is one of the batches or the Blender-px layer atlases
      const chars = Object.keys(man).filter((n) => n.startsWith('chars') || n.startsWith('portrait') || /-(walk|tool)$/.test(n));
      t.expect(chars.every((n) => /^chars-(ch[1-6]|folk|trousers|dress|overlay)$/.test(n) || n === 'portraits'), `only batch atlases ship (${chars.join(', ')})`);
      // the packer lists the batches read-only and refuses a batch whose sources are not specified or missing
      const py = process.platform === 'win32' ? 'python' : 'python3';
      const st = spawnSync(py, ['-I', 'tools/pack-chars-px.py', '--status'], { cwd: fileURLToPath(GAME), encoding: 'utf8' });
      if (st.error) { t.log(`python not available here (${st.error.code}); the packer checks are in the batch report`); return; }
      t.equal(st.status, 0, `pack-chars-px.py --status exits 0 (${st.stderr.trim()})`);
      t.expect(want.every((w) => new RegExp('^' + w.split('=')[0] + '\\s+' + w.split('=')[1], 'm').test(st.stdout)), `--status lists each batch and its state (${st.stdout.trim().split('\n').length} lines)`);
      const folk = spawnSync(py, ['-I', 'tools/pack-chars-px.py', '--native', '--only', 'chars-folk'], { cwd: fileURLToPath(GAME), encoding: 'utf8' });
      t.expect(folk.status === 1 && /no actors or sources recorded yet for chars-folk/.test(folk.stderr), 'packing chars-folk before its actors are chosen refuses and writes nothing');
    },
  },
];
