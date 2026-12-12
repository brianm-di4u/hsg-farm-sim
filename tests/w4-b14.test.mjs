// W4-B14 (wave 4, WF-4 vfx_readability), item W4-S3-04.
// Rain: pixel rain lands as 2-frame splash ticks from a fixed pool of 20 spots (16-24), each on an open ground tile
//   in view (not water, not under a building, a tree's canopy or an object), drawn in the rain streak's own blocks; none
//   under reduced motion, none in clear weather.
// Gifts: a Loved gift that doesn't raise a heart level lifts a compact burst of 2 pixel hearts (1 under reduced motion)
//   on the action tier; a heart level-up keeps its 5-heart Tier-3 burst instead. Friendship values are unchanged.
// Steam: the springs already spawn up to sx1 + 4 (19aa60d, locked by w4-b08); Bathhouse Row's puffs now do too.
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
  {
    name: 'W4-S3-04 a Loved gift lifts a compact 1-2 heart burst; a heart level-up keeps its own Tier-3 climax burst',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { at: 'tradeCamp', time: 700 });
      await waitArt(t);
      // Give Josiah one item at a set friendship and read the heart particles it raised (only hearts are counted: no
      // ambient system makes them, and the pool is cleared first, ruling 9).
      const give = (item, pts, reduced = false) => t.page.evaluate(([item, pts, reduced]) => {
        const sc = window.__vovScene, S = window.__vovApp.gm.S, n = S.npcs.josiah;
        n.pts = pts; n.giftDay = null; S.inv[1] = { id: item, n: 1 };
        sc.clearFx(); sc.R.reduced = reduced;
        const r = window.__game.act('give', 'josiah', item);
        const hearts = sc.R.particles.filter((p) => p.heart).map((p) => ({ tier: p.tier, max: p.max, vy: p.vy }));
        sc.R.reduced = false;
        return { reaction: r && r.reaction, pts: n.pts, hearts };
      }, [item, pts, reduced]);
      const love = await give('hickory', 0);
      t.equal(love.reaction, 'love', 'hickory is a Loved gift for Josiah');
      t.equal(love.pts, 12, 'friendship +12, as before (the burst changes no value)');
      t.equal(love.hearts.length, 2, `a Loved gift lifts 2 hearts (${JSON.stringify(love.hearts)})`);
      t.expect(love.hearts.every((h) => h.tier === 2 && h.max <= 48), 'on the action tier, shorter-lived than the climax burst');
      const up = await give('hickory', 30);
      t.equal(up.pts, 42, 'friendship 30 -> 42 (a heart level-up), as before');
      t.equal(up.hearts.length, 5, `the level-up keeps its 5-heart burst (${up.hearts.length})`);
      t.expect(up.hearts.every((h) => h.tier === 3 && h.max >= 60), 'all on the climax tier, none of the compact gift hearts on top');
      for (const [item, want, pts] of [['corn', 'like', 6], ['wood', 'neutral', 2], ['acorn', 'dislike', 6]]) {
        const g = await give(item, item === 'acorn' ? 10 : 0);
        t.equal(g.reaction, want, `${item} is a ${want} gift`);
        t.equal(g.pts, pts, `${item}: friendship ${pts} afterwards, as before`);
        t.equal(g.hearts.length, 0, `${item}: no hearts`);
      }
      const rm = await give('hickory', 0, true);
      t.expect(rm.hearts.length === 1 && rm.hearts[0].tier === 2, `reduced motion: one gift heart (${JSON.stringify(rm.hearts)})`);
      t.equal(rm.pts, 12, 'reduced motion: friendship +12');
      const rmUp = await give('hickory', 30, true);
      t.expect(rmUp.hearts.length === 1 && rmUp.hearts[0].tier === 3, `reduced motion: the level-up keeps its one climax heart (${JSON.stringify(rmUp.hearts)})`);
      // The two hearts drawn above Josiah, a few ticks into their rise, with the steward beside him so he is in view.
      await t.page.evaluate(() => { const n = window.__vovApp.gm.S.npcs.josiah; window.__game.act('teleport', Math.floor(n.x) - 2, Math.floor(n.y - 0.1), 'right'); });
      await give('hickory', 0);
      await t.game('step', 12);
      const shown = await t.page.evaluate(() => window.__vovScene.R.particles.filter((p) => p.heart).length);
      t.equal(shown, 2, 'both gift hearts are still up after 12 ticks');
      await t.shot('w4b14-gift-hearts', { wait: false });
    },
  },
  {
    name: 'W4-S3-04 Bathhouse Row steam spawns up to 4 tiles east of the view, like the springs (sx1 + 4)',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 2, { at: 'farmDoor', time: 660, weather: 'clear' });
      await waitArt(t);
      // Ch 2 Bathhouse Row: bath1 x 26, bath2 x 31, bath3 x 39, bath4 x 44 (5 wide, y 8). One synchronous render with
      // every spawn roll passing (Math.random pinned, then restored at once); only the row-bath puffs are counted.
      const fire = (sx1Want) => t.page.evaluate((want) => {
        const sc = window.__vovScene, R = sc.R, gm = window.__vovApp.gm, S = gm.S;
        const vw = R.cssW / R.ts;
        let sx1 = null;
        for (let tx = Math.floor(want - vw / 2) - 3; tx <= Math.floor(want - vw / 2) + 3 && sx1 !== want; tx++) {
          window.__game.act('teleport', tx, 12, 'right');
          sx1 = Math.ceil(R.cam.x + R.cssW / R.ts);
        }
        const baths = gm.world.buildings.filter((b) => /^bath[1-4]$/.test(b.id));
        const rnd = Math.random;
        sc.clearFx();
        Math.random = () => 0.001;
        try { window.__game.step(0); } finally { Math.random = rnd; }
        const puffs = R.particles.filter((p) => p.steam && !p.smoke);
        const out = baths.map((b) => ({ id: b.id, x: b.x, d: b.x - sx1, steam: puffs.some((p) => Math.abs(p.x - (b.x + b.w * 0.3503)) < 0.05 && Math.abs(p.y - (b.y + 0.6)) < 0.05) }));
        sc.clearFx();
        return { sx1, out };
      }, sx1Want);
      let r = await fire(35);
      t.equal(r.sx1, 35, 'the view ends at x 35');
      const by = (id) => r.out.find((b) => b.id === id);
      t.expect(by('bath2').steam, `a bath in view steams (control) ${JSON.stringify(by('bath2'))}`);
      t.expect(by('bath3').d === 4 && by('bath3').steam, `a bath 4 tiles east of the view steams ${JSON.stringify(by('bath3'))}`);
      t.expect(by('bath4').d === 9 && !by('bath4').steam, `a bath 9 tiles east does not ${JSON.stringify(by('bath4'))}`);
      r = await fire(34);
      t.equal(r.sx1, 34, 'the view ends at x 34');
      t.expect(by('bath3').d === 5 && !by('bath3').steam, `a bath 5 tiles east does not steam ${JSON.stringify(by('bath3'))}`);
    },
  },
];
