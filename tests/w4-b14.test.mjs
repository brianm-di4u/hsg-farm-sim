// W4-B14 (wave 4, WF-4 vfx_readability), item W4-S3-04.
// Rain: pixel rain lands as 2-frame splash ticks from a fixed pool of 20 spots (16-24), each on an open ground tile
//   in view (not water, not under a building, a tree's canopy or an object), drawn in the rain streak's own blocks; none
//   under reduced motion, none in clear weather.
// Every check is deterministic: a fixed run seed, a paused game and a pinned anim clock (act('clock', ms)); the
// splash spots come from noise() of the clock, not Math.random, and only the splash pool is counted (ruling 9).
// Nothing waits on time (ruling 13).
import { chapter } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });

// Render the paused game at each pinned clock time and read the splash pool: what was drawn, where, on what ground.
const sampleSplash = (t, times) => t.page.evaluate((times) => {
  const sc = window.__vovScene, R = sc.R, gm = window.__vovApp.gm, W = 60, G = { WATER: 4, DEEP: 5, POOL: 6 };
  const out = [];
  for (const ms of times) {
    window.__game.act('clock', ms);
    const live = sc.SPLASH.filter((s) => s.f >= 0).map((s) => {
      const g = gm.world.g[s.ty * W + s.tx], o = window.__game.act('objAt', s.tx, s.ty);
      const roof = [0, 1, 2].some((k) => gm.bmap[(s.ty + k) * W + s.tx] >= 0);
      return { f: s.f, tx: s.tx, ty: s.ty, x: s.x, y: s.y, water: g === G.WATER || g === G.DEEP || g === G.POOL, roof, obj: o ? o.t : null };
    });
    out.push({ ms, drawn: R.lastSplash, live, sx0: Math.floor(R.cam.x), sx1: Math.ceil(R.cam.x + R.cssW / R.ts), sy0: Math.floor(R.cam.y), sy1: Math.ceil(R.cam.y + R.cssH / R.ts) });
  }
  return { pool: sc.SPLASH.length, frames: out };
}, times);

const TIMES = Array.from({ length: 48 }, (_, i) => 20000 + i * 45);

export const tests = [
  {
    name: 'W4-S3-04 pixel rain lands as 2-frame splash ticks on open ground, from a pool of 16-24 spots',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 1, { at: 'farmDoor', time: 660, weather: 'rain' });
      await waitArt(t);
      const st = await t.state();
      t.equal(st.modal, null, 'no modal over the farm');
      const { pool, frames } = await sampleSplash(t, TIMES);
      t.expect(pool >= 16 && pool <= 24, `the splash pool holds 16-24 spots (${pool})`);
      const drawn = frames.map((f) => f.drawn);
      t.expect(drawn.every((n) => n <= pool), `never more ticks than pool spots (max ${Math.max(...drawn)})`);
      t.expect(drawn.every((n, i) => n === frames[i].live.length), 'each drawn tick is a live pool spot');
      t.expect(drawn.filter((n) => n > 0).length >= 44, `ticks show in nearly every rainy frame (${drawn.filter((n) => n > 0).length} of ${drawn.length})`);
      const avg = drawn.reduce((a, b) => a + b, 0) / drawn.length;
      t.expect(avg >= 3 && avg <= 12, `restrained: about a third of the pool shows at once (${avg.toFixed(1)} on average)`);
      const live = frames.flatMap((f) => f.live.map((s) => ({ ...s, f0: f })));
      t.expect(live.some((s) => s.f === 0) && live.some((s) => s.f === 1), 'both frames of the tick are drawn (crown, then spread)');
      const bad = live.filter((s) => s.water || s.roof || s.obj);
      t.expect(bad.length === 0, `every tick sits on open ground: no water, roof or object (${JSON.stringify(bad.slice(0, 3))})`);
      const out = live.filter((s) => s.tx < s.f0.sx0 || s.tx > s.f0.sx1 || s.ty < s.f0.sy0 || s.ty > s.f0.sy1);
      t.expect(out.length === 0, `every tick lands in view (${out.length} outside)`);
      const tiles = new Set(live.map((s) => s.tx + ',' + s.ty));
      t.expect(tiles.size >= 30, `the ticks move about the ground (${tiles.size} distinct tiles)`);
      // The tick is drawn: a spot's centre block on its first frame is lighter than the same pixel 162 ms later, when
      // the same spot (same cycle, same place) is idle. Several clock times, every first-frame spot at each.
      const lit = await t.page.evaluate((times) => {
        const sc = window.__vovScene, R = sc.R, out = [];
        const px = (s) => { const ox = Math.round(-R.cam.x * R.u), oy = Math.round(-R.cam.y * R.u), d = R.ctx.getImageData(s.x + ox, s.y + oy, 1, 1).data; return d[0] + d[1] + d[2]; };
        for (const ms of times) {
          window.__game.act('clock', ms);
          const on = sc.SPLASH.map((s, i) => (s.f === 0 ? { i, cyc: s.cyc, x: s.x, y: s.y, v: px(s) } : null)).filter(Boolean);
          window.__game.act('clock', ms + 162);
          for (const o of on) { const s = sc.SPLASH[o.i]; out.push({ ...o, idle: s.f === -1 && s.cyc === o.cyc && s.x === o.x && s.y === o.y, off: px(s) }); }
        }
        return out;
      }, [21000, 23000, 25000, 27000]);
      t.expect(lit.length >= 6 && lit.every((o) => o.idle), `first-frame spots are idle 162 ms later, in place (${lit.length} spots)`);
      const brighter = lit.filter((o) => o.v - o.off >= 30).length;
      t.expect(brighter >= Math.ceil(lit.length * 0.8), `the crown block is drawn lighter than the ground under it (${brighter} of ${lit.length})`);
      await t.page.evaluate(() => window.__game.act('clock', 23000));
      await t.shot('w4b14-rain-ticks', { wait: false });
    },
  },
  {
    name: 'W4-S3-04 no splash ticks under reduced motion, in clear weather or in snow',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { at: 'farmDoor', time: 660, weather: 'rain' });
      await waitArt(t);
      let { frames } = await sampleSplash(t, TIMES);
      t.expect(frames.some((f) => f.drawn > 0), 'rain draws ticks (control)');
      await t.page.evaluate(() => { window.__vovScene.R.reduced = true; });
      ({ frames } = await sampleSplash(t, TIMES));
      await t.page.evaluate(() => { window.__vovScene.R.reduced = false; });
      t.expect(frames.every((f) => f.drawn === 0 && f.live.length === 0), `reduced motion: no ticks (${frames.map((f) => f.drawn).join(',')})`);
      for (const weather of ['clear', 'snow']) {
        await t.page.evaluate((w) => { window.__vovApp.gm.S.weather = w; }, weather);
        ({ frames } = await sampleSplash(t, TIMES));
        t.expect(frames.every((f) => f.drawn === 0), `${weather}: no ticks (${frames.map((f) => f.drawn).join(',')})`);
      }
    },
  },
];
