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
      t.expect(!['bld-tent', 'bld-tent2', 'bld-hut'].some((n) => ch1Lit.has(n)), `Ch 1 tents and huts carry no window glows (${[...ch1Lit].join(', ')})`);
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
];
