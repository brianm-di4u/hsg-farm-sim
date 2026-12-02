// W2-B17 (WF-3 materials_lighting): W3-S2-03 declarative night windows (BUILDING_META), W3-S2-04 single-dialect
// pixel springs, tufa, campfire light and quarry pits, W3-S2-05 snow-day materials, W3-S3-09 sealed building
// holes, pack-time hydrant saturation and ground-contact wear pads.
import { chapter } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
const nightWindows = (t) => t.page.evaluate(() => (window.__vovScene.R.lastNightWindows || []).map((w) => ({ ...w })));
// Alpha of each window anchor on its building's shipped T=32 sprite (mirrored anchors already carry fx).
const anchorAlpha = (t, wins) => t.page.evaluate(async (list) => {
  const cache = {};
  const load = (n) => cache[n] || (cache[n] = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = `assets/px/32/${n}.png`; }));
  const out = [];
  for (const w of list) {
    const im = w.art && await load(w.art);
    if (!im) { out.push({ ...w, alpha: null }); continue; }
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const x = Math.min(c.width - 1, Math.floor(w.fx * c.width)), y = Math.min(c.height - 1, Math.floor(w.fy * c.height));
    out.push({ id: w.id, art: w.art, kind: w.kind, alpha: g.getImageData(x, y, 1, 1).data[3] });
  }
  return out;
}, wins);

export const tests = [
  {
    name: 'W3-S2-03 night windows come from declarative BUILDING_META: open-air market lanterns, no tent/hut glows, closed shops dark, CLUB neon kept',
    viewports: ['desktop'],
    async run(t) {
      // 1. Ch 6 at 20:00: the open-air Farmers Market gets exactly its 3 under-eave stall lanterns (fy 0.74), no
      // indoor window cutouts; every lit window anchor sits on an opaque pixel of its own sprite (no floating glows).
      await chapter(t, 6, { at: 'town', time: 1200 });
      await waitArt(t);
      await t.waitFrames(3);
      let wins = await nightWindows(t);
      const market = wins.filter((w) => w.id === 'market');
      t.equal(market.filter((w) => w.kind === 'underEave').length, 3, 'Ch 6 market hangs 3 under-eave stall lanterns');
      t.expect(market.every((w) => w.kind === 'underEave' && w.fy === 0.74), `market lanterns at fy 0.74 and no indoor windows (${JSON.stringify(market.map((w) => [w.kind, w.fy]))})`);
      t.expect(wins.filter((w) => w.kind === 'window').length >= 10, `Ch 6 town still lights its houses and shops (${wins.length})`);
      let alphas = await anchorAlpha(t, wins);
      let floating = alphas.filter((a) => a.alpha !== null && a.alpha < 128);
      t.equal(floating.length, 0, `Ch 6 window anchors all land on opaque sprite pixels (${JSON.stringify(floating)})`);
      await t.shot('w2-b17-ch6-market-night');

      // 2. Ch 1 at 18:30: the trade-camp and Margaux tents and the windowless huts light no indoor windows.
      await chapter(t, 1, { at: 'town', time: 1110 });
      await waitArt(t);
      await t.waitFrames(3);
      wins = await nightWindows(t);
      const ch1Lit = new Set(wins.map((w) => w.art));
      t.expect(!['bld-tent', 'bld-tent2', 'bld-hut', 'bld-hut-b'].some((n) => ch1Lit.has(n)), `Ch 1 tents and huts carry no window glows (${[...ch1Lit].join(', ')})`);
      alphas = await anchorAlpha(t, wins);
      floating = alphas.filter((a) => a.alpha !== null && a.alpha < 128);
      t.equal(floating.length, 0, `Ch 1 window anchors on opaque pixels (${JSON.stringify(floating)})`);

      // 3. Ch 5 at 20:00: motel and drive-in windows sit on the building, the closed Class A store lights none
      // and its sign is off.
      await chapter(t, 5, { at: 'town', time: 1200 });
      await waitArt(t);
      await t.waitFrames(3);
      wins = await nightWindows(t);
      t.expect(!wins.some((w) => w.id === 'store'), 'closed Ch 5 Class A store lights no windows after hours');
      const signs = await t.page.evaluate(() => (window.__vovScene.R.lastNightSigns || []).map((s) => ({ ...s })));
      t.equal(signs.find((s) => s.id === 'store')?.lit, false, 'closed Ch 5 store sign floodlight is off');
      alphas = await anchorAlpha(t, wins.filter((w) => w.id === 'motel' || w.id === 'drivein'));
      t.expect(alphas.length >= 4 && alphas.every((a) => a.alpha >= 128), `motel/drive-in windows on opaque facade pixels (${JSON.stringify(alphas.map((a) => [a.id, a.alpha]))})`);
      await t.shot('w2-b17-ch5-motel-night');

      // 4. Ch 4 at 00:30: Sal's CLUB keeps its Deco neon and lit windows through the 19:00-01:00 shift (CD-WF2-04);
      // ordinary houses have gone dark.
      await chapter(t, 4, { at: 'town', time: 1470 });
      await waitArt(t);
      await t.waitFrames(3);
      wins = await nightWindows(t);
      const ch4Signs = await t.page.evaluate(() => (window.__vovScene.R.lastNightSigns || []).map((s) => ({ ...s })));
      t.equal(ch4Signs.find((s) => s.id === 'club')?.neon, '#ff4a6a', 'CLUB Deco neon lit at 00:30');
      t.expect(wins.some((w) => w.id === 'club' && w.kind === 'window'), 'CLUB windows lit at 00:30');
      t.expect(wins.every((w) => w.id === 'club'), `only the CLUB is lit at 00:30 (${[...new Set(wins.map((w) => w.id))].join(', ')})`);

      // 5. Daytime: no window cutouts at all.
      await chapter(t, 6, { at: 'town', time: 660 });
      await t.waitFrames(2);
      t.equal((await nightWindows(t)).length, 0, 'no window glows at 11:00');
    },
  },
  {
    name: 'W3-S2-04 pixel springs, tufa rimstone, quarry pits: hard-edged whole pixels in one dialect',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { at: 'springs', time: 660 });
      await waitArt(t);
      await t.waitFrames(3);
      const res = await t.page.evaluate(() => {
        const sc = window.__vovScene, gm = window.__vovApp.gm;
        const read = (w, h, f) => {
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const g = c.getContext('2d'); f(g);
          const d = g.getImageData(0, 0, w, h).data, cols = new Set(), alphas = new Set();
          let off = 0, painted = 0;
          for (let i = 0; i < d.length; i += 4) {
            alphas.add(d[i + 3]);
            if (!d[i + 3]) continue;
            painted++;
            cols.add('#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
            const p = i / 4, x = p % w, y = (p - x) / w, j = ((y - (y % 2)) * w + (x - (x % 2))) * 4;
            if (d[j + 3] !== d[i + 3] || d[j] !== d[i]) off++;
          }
          return { cols: [...cols], alphas: [...alphas], painted, off };
        };
        const pool = read(32, 32, (g) => sc.drawTileKit(g, 'pool', 0, 0, 32, 1));
        const quarry = read(32, 32, (g) => sc.drawTileKit(g, 'quarry', 0, 0, 32, 1));
        const tufa = read(16 * 32, 16 * 32, (g) => { g.translate(-48 * 32, 0); sc.drawTileKit(g, 'tufa', 48, 0, 32, 1, gm.world); });
        return { pool, quarry, tufa };
      });
      const POOL = ['#5a4a30', '#efe4c8', '#d2c29a', '#b08850', '#8cd7be', '#3caaa0', '#1a6a78', '#ffffff'];
      const QUARRY = ['#3a2c1c', '#6a4a2c', '#8a6234', '#a8642e', '#c8902e', '#7a4a26', '#f2eee4', '#c8c0b0'];
      t.expect(res.pool.alphas.every((a) => a === 0 || a === 255), `pixel open spring is opaque whole pixels, no gradient alpha (${res.pool.alphas.join(',')})`);
      t.expect(res.pool.cols.every((c) => POOL.includes(c)) && res.pool.cols.length >= 6, `pixel open spring uses only its travertine rim + 3-step turquoise palette (${res.pool.cols.join(',')})`);
      t.expect(['#8cd7be', '#3caaa0', '#1a6a78'].every((c) => res.pool.cols.includes(c)), 'three turquoise steps down to the vent');
      t.expect(res.quarry.alphas.every((a) => a === 0 || a === 255) && res.quarry.cols.every((c) => QUARRY.includes(c)), `pixel quarry pit is opaque whole pixels in its own palette (${res.quarry.cols.join(',')})`);
      t.expect(res.tufa.painted > 200, `tufa rimstone and algae overlays drawn (${res.tufa.painted} px)`);
      t.expect(Math.max(...res.tufa.alphas) <= Math.round(0.35 * 255) + 1, `tufa overlays stay at or under 35% alpha (max ${Math.max(...res.tufa.alphas)})`);
      t.equal(res.tufa.off, 0, 'tufa overlays sit on the PX.S 2x2 art-pixel grid (no anti-aliased arc pixels)');
      await t.shot('w2-b17-springs-1807');
      await chapter(t, 2, { at: 'springs', time: 660 });
      await waitArt(t);
      await t.waitFrames(3);
      await t.shot('w2-b17-springs-1871');
      await t.game('act', 'teleport', 42, 5, 'up');
      await t.waitFrames(3);
      await t.shot('w2-b17-quarry');
    },
  },
  {
    name: 'W3-S2-04 campfire light: ember pixels by day and in rain, Bayer-dithered pxLight halo only at dusk/night',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { at: 'farmDoor', time: 660 });
      await waitArt(t);
      await t.game('act', 'teleport', 7, 15, 'up');
      await t.waitFrames(3);
      const fire = () => t.page.evaluate(() => window.__vovScene.R.lastFireLight || null);
      t.equal(await fire(), 'ember', '11:00 campfire shows only warm ember pixels, no halo over the grass');
      await t.shot('w2-b17-fire-day');
      await chapter(t, 1, { at: 'farmDoor', time: 660, weather: 'rain' });
      await t.game('act', 'teleport', 7, 15, 'up');
      await t.waitFrames(3);
      t.equal(await fire(), 'ember', 'rainy late morning: still no halo');
      await chapter(t, 1, { at: 'farmDoor', time: 1230 });
      await t.game('act', 'teleport', 7, 15, 'up');
      await t.waitFrames(3);
      t.equal(await fire(), 'dither', '20:30 campfire casts the dithered pxLight halo');
      await t.shot('w2-b17-fire-night');
    },
  },
  {
    name: 'W3-S2-05 snow days: snow-capped pines and winter oaks, frosted bushes; wilted/ripe cues and snow-gated scatter stay',
    viewports: ['desktop'],
    async run(t) {
      // Snow day on the Ch 2 farm (day 22 = winter): every tree drawn is a snow variant, never a green canopy.
      await chapter(t, 2, { at: 'field', day: 22, weather: 'snow', time: 600 });
      await waitArt(t);
      await t.page.waitForFunction(() => window.__vovScene.R.lastTreeArt && window.__vovScene.R.lastTreeArt.size > 0, null, { timeout: 15000 });
      await t.page.waitForFunction(() => [...window.__vovScene.R.lastTreeArt].every((n) => n.endsWith('-snow')), null, { timeout: 15000 }).catch(() => {});
      await t.waitFrames(2);
      let trees = await t.page.evaluate(() => [...window.__vovScene.R.lastTreeArt]);
      t.expect(trees.length > 0 && trees.every((n) => /^tree-(pine|oak-wi|magnolia)-snow$/.test(n)), `snow-day trees all snow-capped (${trees.join(', ')})`);
      const scatter = await t.page.evaluate(() => window.__vovScene.R.lastScatter || []);
      t.equal(scatter.length, 0, 'no walk-through scatter on a snow day (CD-WF2-05)');
      await t.shot('w2-b17-snow-trees');
      // Clear spring day: the plain canopies come back.
      await chapter(t, 2, { at: 'field', day: 2, weather: 'clear', time: 600 });
      await t.waitFrames(3);
      trees = await t.page.evaluate(() => [...window.__vovScene.R.lastTreeArt]);
      t.expect(trees.length > 0 && trees.every((n) => !n.endsWith('-snow')), `clear spring day trees are not snowy (${trees.join(', ')})`);
      // The packed snow sprites keep their parents' footprints (no rescale).
      const sizes = await t.page.evaluate(async () => {
        const dims = (n) => new Promise((res) => { const im = new Image(); im.onload = () => res([im.naturalWidth, im.naturalHeight]); im.onerror = () => res(null); im.src = `assets/px/32/${n}.png`; });
        const out = {};
        for (const n of ['tree-pine', 'tree-pine-snow', 'tree-oak-wi', 'tree-oak-wi-snow', 'tree-magnolia', 'tree-magnolia-snow', 'bush-v', 'bush-v-snow']) out[n] = await dims(n);
        return out;
      });
      for (const n of ['tree-pine', 'tree-oak-wi', 'tree-magnolia', 'bush-v']) t.equal(String(sizes[n + '-snow']), String(sizes[n]), `${n}-snow keeps the ${sizes[n]} footprint`);
    },
  },
  {
    name: 'W3-S3-09 sealed building holes (radio lattice kept), pack-time hydrant saturation cap, two-tone wear pads',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 5, { at: 'town', time: 660 });
      await waitArt(t);
      const res = await t.page.evaluate(async () => {
        const load = (n) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = `assets/px/32/${n}.png`; });
        const data = async (n) => { const im = await load(n); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }; };
        // Enclosed transparent pixels: transparent and not 4-connected to the sprite border.
        const enclosed = ({ w, h, d }) => {
          const t = (i) => d[i * 4 + 3] === 0, seen = new Uint8Array(w * h), st = [];
          for (let x = 0; x < w; x++) for (const y of [0, h - 1]) if (t(y * w + x)) { seen[y * w + x] = 1; st.push(y * w + x); }
          for (let y = 0; y < h; y++) for (const x of [0, w - 1]) if (t(y * w + x) && !seen[y * w + x]) { seen[y * w + x] = 1; st.push(y * w + x); }
          while (st.length) { const i = st.pop(), x = i % w, y = (i - x) / w; for (const [xx, yy] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (!seen[j] && t(j)) { seen[j] = 1; st.push(j); } } }
          let n = 0; for (let i = 0; i < w * h; i++) if (t(i) && !seen[i]) n++;
          return n;
        };
        const holes = {};
        for (const n of ['bld-farm-plank', 'bld-farm-brick', 'bld-ranchhouse', 'bld-ranchhouse-b', 'bld-ranchhouse-c', 'bld-farm-plank-snow', 'bld-radio']) holes[n] = enclosed(await data(n));
        const motel = await data('bld-motel');
        const motelFace = motel.d[(14 * motel.w + 160) * 4 + 3], motelPosts = motel.d[(34 * motel.w + 160) * 4 + 3];
        // Hydrant: max HSL saturation over its opaque pixels, straight from the packed sprite.
        const hy = await data('street-hydrant');
        let satMax = 0;
        for (let i = 0; i < hy.d.length; i += 4) {
          if (!hy.d[i + 3]) continue;
          const r = hy.d[i] / 255, g = hy.d[i + 1] / 255, b = hy.d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
          satMax = Math.max(satMax, mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)));
        }
        // Wear pads.
        const sc = window.__vovScene, gm = window.__vovApp.gm;
        const pads = sc.wearPads(5, gm.world.fixed).map((p) => p.id);
        const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); sc.drawTileKit(g, 'wear', 0, 0, 32, 5);
        const pd = g.getImageData(0, 0, 32, 32).data, alphas = new Set();
        for (let i = 3; i < pd.length; i += 4) if (pd[i]) alphas.add(pd[i]);
        return { holes, motelFace, motelPosts, satMax: +satMax.toFixed(3), pads, padAlphas: [...alphas].sort((a, b) => a - b) };
      });
      for (const n of ['bld-farm-plank', 'bld-farm-brick', 'bld-ranchhouse', 'bld-ranchhouse-b', 'bld-ranchhouse-c', 'bld-farm-plank-snow']) t.equal(res.holes[n], 0, `${n} has no see-through hole in its walls`);
      t.equal(res.motelFace, 255, 'motel marquee face is sealed');
      t.equal(res.motelPosts, 0, 'open sky between the motel sign posts stays open');
      t.expect(res.holes['bld-radio'] > 800, `bld-radio keeps its open tower lattice (${res.holes['bld-radio']} px, key_holes allowlist)`);
      t.expect(res.satMax <= 0.45, `packed street-hydrant saturation <= 45% S (${res.satMax})`);
      t.expect(['bin', 'trough', 'street-car55a', 'street-car55b'].every((id) => res.pads.includes(id)), `wear pads under the bin, trough and parked Ch 5 cars (${res.pads.join(', ')})`);
      t.equal(res.padAlphas.length, 2, `wear pad is exactly two tones (${res.padAlphas.join(',')})`);
      await t.game('act', 'teleport', 25, 20, 'down');
      await t.waitFrames(3);
      await t.shot('w2-b17-ch5-parking-pad');
      await chapter(t, 5, { at: 'motel', time: 660 });
      await t.waitFrames(3);
      await t.shot('w2-b17-motel-marquee');
      await chapter(t, 1, { at: 'farmDoor', time: 660 });
      await t.game('act', 'teleport', 12, 13, 'down');
      await t.waitFrames(3);
      await t.shot('w2-b17-bin-trough-pads');
    },
  },
];
