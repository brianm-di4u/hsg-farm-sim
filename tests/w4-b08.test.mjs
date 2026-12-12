// W4-B08 (wave 4, WF-2 visual_hierarchy).
// W2-S2-07: a watered tile's non-colour cue (cool-blue glints along the south furrow rim and a droplet in the
// lower-left corner, the WF-2 thermal accent #58E0FF / #1C4A5C) sits in the tile's front 2 art px, below y + 0.86
// where every crop sprite stands, so stage-3/4 corn, beans, hops and tomatoes never hide it on a 390 px phone.
// W2-S5-11 (built by W2-S5-03, 19aa60d; locked here): hot-spring steam spawns up to 4 tiles east of the view, so the
// east-hillside plumes rise before the player reaches the tufa, and forage on dark forest ground stands on a warm
// 1 art-px light rim that does not animate.
// (W2-S1-05 was built by W3-S2-03 and W3-S2-04; its checks live in w2-b17.test.mjs.)
// Every check here is deterministic: a fixed run seed, a paused clock, synchronous renders; the one random source
// (steam spawning) is pinned for a single render.
import { chapter } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });

// Cue pixels (thermal accent, its ink, the glint) in one tile of the final frame: in the whole tile and in its
// front band (the 2 art px below the crop base).
const cueCount = (t, tiles) => t.page.evaluate((list) => {
  const R = window.__vovScene.R, u = R.u, q = 2;
  const PAL = { col: [88, 224, 255], ink: [28, 74, 92], glint: [216, 240, 255] };
  const out = [];
  for (const { x, y } of list) {
    const sx = Math.round((x - R.cam.x) * u), sy = Math.round((y - R.cam.y) * u);
    const d = R.ctx.getImageData(sx, sy, u, u).data;
    const c = { col: 0, ink: 0, glint: 0, all: 0, band: 0, bandCol: 0 };
    for (let i = 0; i < d.length; i += 4) {
      const row = Math.floor(i / 4 / u);
      for (const [k, [r, g, b]] of Object.entries(PAL)) {
        if (d[i] !== r || d[i + 1] !== g || d[i + 2] !== b) continue;
        c[k]++; c.all++;
        if (row >= u - 2 * q) { c.band++; if (k === 'col') c.bandCol++; }
      }
    }
    out.push({ x, y, ...c });
  }
  return out;
}, tiles);

export const tests = [
  {
    name: 'W2-S2-07 watered soil keeps its south-rim glints and lower-corner droplet visible under stage-3/4 tall crops',
    viewports: ['mobile', 'desktop'],
    async run(t) {
      await chapter(t, 1, { at: 'field', time: 600, weather: 'clear' });
      await waitArt(t);
      // A field row with no fixed blocker on it or south of it; its loose field debris (weeds, stones) is cleared so
      // nothing in front overlaps the tiles' front band.
      const row = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, S = gm.S, k = (x, y) => x + ',' + y;
        const free = (x, y) => !gm.fixed[k(x, y)] && !S.soil[k(x, y)] && !S.crops[k(x, y)];
        for (let y = 20; y <= 28; y++) {
          let ok = true;
          for (let x = 6; x <= 16 && ok; x++) ok = free(x, y) && free(x, y + 1);
          if (!ok) continue;
          for (let x = 6; x <= 16; x++) { delete S.objs[k(x, y)]; delete S.objs[k(x, y + 1)]; }
          let open = true;
          for (let x = 6; x <= 16 && open; x++) open = !window.__game.act('blocked', x, y) && !window.__game.act('blocked', x, y + 1);
          if (open) return y;
        }
        return null;
      });
      t.expect(row != null, `a free field row with free ground south of it (${row})`);
      if (row == null) return;
      // Tall ripe and stage-3 crops, each watered and dry, plus a bare watered and a bare dry tile.
      const plan = [['corn', 6, true], ['corn', 6, false], ['beans', 4, true], ['beans', 4, false], ['hops', 6, true], ['tomato', 6, true], ['corn', 5, true], ['tomato', 5, false]];
      const crops = plan.map(([id, age, watered], i) => ({ x: 6 + i, y: row, id, age, watered }));
      const bareWet = { x: 15, y: row }, bareDry = { x: 16, y: row };
      await t.game('setState', { crops, soil: { [`${bareWet.x},${row}`]: 2, [`${bareDry.x},${row}`]: 1 }, player: { tx: 11, ty: row - 3, face: 'down' } });
      await t.game('step', 0);
      const st = await t.state();
      const stages = await t.page.evaluate((r) => { const S = window.__vovApp.gm.S; return [6, 7, 8, 9, 10, 11, 12, 13].map((x) => { const c = S.crops[x + ',' + r]; return c ? { id: c.id, age: c.age, soil: S.soil[x + ',' + r] } : null; }); }, row);
      t.expect(stages.every((c, i) => c && c.id === plan[i][0] && c.soil === (plan[i][2] ? 2 : 1)), `crops placed as planned (${JSON.stringify(stages)})`);
      t.equal(st.modal, null, 'no modal over the field');
      const counts = await cueCount(t, [...crops.map(({ x, y }) => ({ x, y })), bareWet, bareDry]);
      const by = (x) => counts.find((c) => c.x === x);
      const ref = by(bareWet.x);
      t.expect(ref.col >= 24 && ref.ink >= 16 && ref.glint >= 4, `a bare watered tile shows the glints and the droplet (${JSON.stringify(ref)})`);
      t.equal(by(bareDry.x).all, 0, 'a bare dry tile shows no water cue');
      crops.forEach((c, i) => {
        const n = by(c.x), what = `${c.id} age ${c.age} (${c.watered ? 'watered' : 'dry'})`;
        if (!c.watered) { t.equal(n.all, 0, `${what}: no water cue on dry soil`); return; }
        // the front band is never under the tile's own crop: every glint and the droplet's body stay in view
        t.expect(n.bandCol >= 24 && n.band === ref.band, `${what}: the whole front-band cue is visible (${JSON.stringify(n)} vs bare ${ref.band})`);
        t.expect(n.all >= Math.round(ref.all * 0.6), `${what}: at least 60% of the cue is visible under the crop (${n.all} of ${ref.all})`);
      });
      await t.shot('w4-b08-watered-tall-crops');
    },
  },
  {
    name: 'W2-S5-11 hot-spring steam spawns up to 4 tiles east of the view (and no further)',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { at: 'farmDoor', time: 660, weather: 'clear' });
      await waitArt(t);
      // Put the view's east edge (sx1) at x 50, two tiles short of the first hot spring (x 52).
      const vw = await t.page.evaluate(() => window.__vovScene.R.cssW / window.__vovScene.R.ts);
      await t.game('setState', { player: { tx: Math.floor(49.1 - vw / 2), ty: 12, face: 'right' } });
      const res = await t.page.evaluate(() => {
        const sc = window.__vovScene, R = sc.R, gm = window.__vovApp.gm;
        const sx1 = Math.ceil(R.cam.x + R.cssW / R.ts), sy0 = Math.floor(R.cam.y), sy1 = Math.ceil(R.cam.y + R.cssH / R.ts);
        const springs = Object.entries(gm.world.special).filter(([, v]) => v !== 'cold').map(([k]) => k.split(',').map(Number)).filter(([, y]) => y >= sy0 - 1 && y <= sy1 + 3);
        // One synchronous render with every spawn roll passing (Math.random pinned, then restored at once).
        const rnd = Math.random;
        sc.clearFx();
        Math.random = () => 0.001;
        try { window.__game.step(0); } finally { Math.random = rnd; }
        const steam = R.particles.filter((p) => p.steam && !p.smoke).map((p) => [p.x, p.y]);
        const fired = springs.map(([x, y]) => ({ x, y, d: x - sx1, steam: steam.some(([px, py]) => Math.abs(px - (x + 0.2006)) < 0.05 && Math.abs(py - (y + 0.2)) < 0.1) }));
        sc.clearFx();
        return { sx1, fired };
      });
      t.equal(res.sx1, 50, 'the view ends at x 50');
      const east = res.fired.filter((f) => f.d > 1 && f.d <= 4);
      t.expect(east.length >= 3 && east.every((f) => f.steam), `springs 2-4 tiles east of the view steam (${JSON.stringify(east)})`);
      const far = res.fired.filter((f) => f.d > 4);
      t.expect(far.length >= 1 && far.every((f) => !f.steam), `springs more than 4 tiles east do not (${JSON.stringify(far)})`);
    },
  },
  {
    name: 'W2-S5-11 forage on dark forest ground stands on a static warm 1 art-px light rim',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 1, { at: 'farmDoor', time: 660, weather: 'clear' });
      await waitArt(t);
      // A walkable forest tile of the north ridge where the day's forage can spawn, with open ground south of it.
      const spot = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, S = gm.S, g = gm.world.g, W = 60, FOREST = 1;
        const open = (x, y) => !S.objs[x + ',' + y] && !gm.fixed[x + ',' + y] && !S.soil[x + ',' + y] && !S.crops[x + ',' + y] && !window.__game.act('blocked', x, y);
        for (let y = 2; y <= 8; y++) for (let x = 26; x <= 48; x++) {
          if (g[y * W + x] !== FOREST || !open(x, y)) continue;
          if ([[x, y + 1], [x - 1, y + 1], [x + 1, y + 1]].every(([a, b]) => open(a, b))) return { x, y };
        }
        return null;
      });
      t.expect(spot != null, `an open forest tile on the ridge (${JSON.stringify(spot)})`);
      if (!spot) return;
      await t.game('setState', { player: { tx: spot.x - 3, ty: spot.y + 2, face: 'right' } });
      const read = () => t.page.evaluate(({ x, y }) => {
        const R = window.__vovScene.R, u = R.u, s = 2, rx = Math.round(u * 0.28), ry = Math.round(u * 0.11);
        const gx = Math.round((x + 0.5 - R.cam.x) * u), gy = Math.round((y + 0.8 - R.cam.y) * u);
        const d = R.ctx.getImageData(gx - rx, gy + ry, 2 * rx, s + 4).data;
        return Array.from(d);
      }, spot);
      const set = (f) => t.page.evaluate(([k, id]) => { const S = window.__vovApp.gm.S; S.forage = id ? { [k]: id } : {}; window.__game.step(0); }, [`${spot.x},${spot.y}`, f]);
      const g = await t.page.evaluate(({ x, y }) => window.__vovApp.gm.world.g[y * 60 + x], spot);
      t.equal(g, 1, 'the tile is G.FOREST');
      await set(null);
      const bare = await read();
      await set('mushroom');
      const lit = await read();
      await t.game('act', 'clock', 4321);
      await t.game('step', 0);
      const later = await read();
      const w = Math.round(32 * 0.28) * 2, lum = (a, i) => 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
      let rim = 0, warm = 0, base = 0, n = 0;
      for (let i = 0; i < w * 2 * 4; i += 4) {
        if (lum(lit, i) - lum(bare, i) >= 30) rim++;
        if (lit[i] >= lit[i + 2] + 40 && lit[i + 1] >= lit[i + 2] + 20) warm++;
      }
      for (let i = w * 3 * 4; i < w * 6 * 4; i += 4) { base += lum(bare, i); n++; }
      const rimLum = (() => { let s = 0, k = 0; for (let i = 0; i < w * 2 * 4; i += 4) { s += lum(lit, i); k++; } return s / k; })();
      t.expect(rim >= w * 2 * 0.8, `a 1 art-px light rim under the forage (${rim} of ${w * 2} px brighter by 30+)`);
      t.expect(warm >= w * 2 * 0.8, `the rim is warm (${warm} of ${w * 2} px)`);
      t.expect(rimLum - base / n >= 40, `the rim stands out from the forest floor (${rimLum.toFixed(0)} vs ${(base / n).toFixed(0)})`);
      t.expect(lit.every((v, i) => v === later[i]), 'the rim does not animate (same pixels 4.3 s later)');
      await t.shot('w4-b08-forage-rim');
    },
  },
];
