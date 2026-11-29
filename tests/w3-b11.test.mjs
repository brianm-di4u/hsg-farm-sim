// W3-B11 (wave 3, WF-4 VFX readability).
// W4-P-N04: particles, pops, queued impacts and the feel timers never carry into the next scene, and a modal never
// leaves freshly tilled soil hidden.
// W4-S3-03: one 160-slot particle pool (96 ambient / 48 action / 16 climax) reused without per-frame filtering;
// harvest and catch pops hop at a fixed whole-pixel size (24 art px) instead of a fractional ctx.scale().
// W4-S3-01: rings snap out (impact_snap_out) as stepped pixel ellipses; plant, harvest, scythe, cast, catch, eat/soak,
// craft and quest/goal each leave a restrained Three-Read mark, and reduced motion keeps one still glyph per verb.
// W4-S3-02: one pixel dialect: a 2-band dithered campfire with 1-2 rising embers, a Bayer-dithered era-wipe curtain,
// still dithered steam wisps under reduced motion.
import { chapter, freeField } from './helpers.mjs';

const standAbove = (t, x, y) => t.game('act', 'teleport', x, y - 1, 'down');
const useTick = (t) => t.page.evaluate(() => { window.__vovApp.queue.push({ k: 'use' }); window.__game.step(1); });
const fx = (t) => t.page.evaluate(() => { const R = window.__vovScene.R; return { queue: (R.fxQueue || []).length, pend: R.soilPend, parts: R.particles.length, pops: R.pops.length, feel: (R.feel || []).length, useT: R.useT, lastT: R.lastT }; });
// A tilled tile with its puff landed, a harvest pop and a live hit-feel entry: something every reset must clear.
const dirty = async (t) => {
  const [f] = await freeField(t);
  await standAbove(t, f.x, f.y);
  await t.game('act', 'select', 0);
  await useTick(t);
  await t.game('step', 6);
  await t.page.evaluate(([x, y]) => window.__vovScene.addPop(x, y, 'corn', 1), [f.x, f.y]);
  const s = await fx(t);
  t.expect(s.parts > 0 && s.pops > 0, `the scene has particles and a pop to clear (${JSON.stringify(s)})`);
};
// The renders so far, read just before a reset.
const mark = (t) => t.page.evaluate(() => window.__vovScene.R.frames);
// Tier-1 ambient steam and chimney smoke spawn on an unseeded Math.random() every render, so the first render after a
// reset may already hold a fresh wisp (wave-3 verifiers: ~2% of Ch 2 new games). So the check counts every particle
// outside Tier 1 (only actions make those), and lets a Tier-1 particle through only if it was born after the reset:
// its age (max - life) fits in the renders since `f0` (a render ages a particle by dt <= 3).
const clean = async (t, what, f0) => {
  const s = await t.page.evaluate((f0) => {
    const R = window.__vovScene.R, renders = R.frames - f0, amb = R.particles.filter((p) => p.tier === 1);
    return { queue: (R.fxQueue || []).length, parts: R.particles.length - amb.length, ambient: amb.length, oldAmbient: amb.filter((p) => p.max - p.life > 3 * renders).length, renders, pops: R.pops.length, feel: (R.feel || []).length };
  }, f0);
  t.expect(s.parts === 0 && s.oldAmbient === 0 && s.pops === 0 && s.queue === 0 && s.feel === 0, `${what}: no particles, pops, queued impacts or feel timers carry over (${JSON.stringify(s)})`);
};

export const tests = [
  {
    name: 'W4-P-N04 a modal reveals tilled soil; new game, load, title, sleep and era turn clear the FX',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      const [f] = await freeField(t);
      await standAbove(t, f.x, f.y);
      await t.game('act', 'select', 0);
      await useTick(t);
      await t.game('act', 'render');
      let s = await fx(t);
      t.equal(s.queue, 1, 'the till queues its soil puff for the impact beat');
      t.equal(s.pend, 1, 'and the tile stays untilled until then');
      await t.game('scene', 'inventory');
      s = await fx(t);
      t.equal(s.pend, 0, 'a modal opening mid-swing shows the tilled soil at once');
      t.equal(s.queue, 1, 'the puff itself still waits behind the modal');
      await t.game('act', 'closeAll');
      await t.game('step', 12);
      s = await fx(t);
      t.expect(s.queue === 0 && s.parts > 0, `the puff lands once play resumes (${JSON.stringify(s)})`);

      await dirty(t);
      let f0 = await mark(t);
      await t.game('act', 'sleep');
      await clean(t, 'a night\'s sleep', f0);
      await t.game('act', 'closeAll');

      await dirty(t);
      await t.game('act', 'save');
      f0 = await mark(t);
      await t.game('act', 'reloadSave');
      await clean(t, 'loading a save', f0);
      s = await fx(t);
      t.expect(s.useT < -1e8, 'the pose starts idle');

      await dirty(t);
      f0 = await mark(t);
      await t.game('scene', 'title');
      await clean(t, 'the title screen', f0);

      await chapter(t, 1);
      await dirty(t);
      f0 = await mark(t);
      await chapter(t, 2);
      await clean(t, 'a new game', f0);

      await dirty(t);
      await t.game('act', 'completeGoals');
      f0 = await mark(t);
      await t.game('act', 'turnEra');
      await clean(t, 'an era turn', f0);
      await t.game('act', 'endWipe');
    },
  },
  {
    name: 'W4-S3-03 a tiered 160-slot particle pool and crisp fixed-size pops',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      const [f] = await freeField(t);
      const r = await t.page.evaluate(([x, y]) => {
        const sc = window.__vovScene, R = sc.R, list = R.particles, out = {};
        // 20 soil hits want ~300 action particles and 10 heart bursts 50 climax ones: the tiers cap them.
        for (let i = 0; i < 20; i++) sc.addFx('dirt', x, y);
        for (let i = 0; i < 10; i++) sc.addHearts(x, y);
        out.t2 = sc.activeParticleCount(2); out.t3 = sc.activeParticleCount(3); out.all = sc.activeParticleCount();
        out.state = window.__game.step(0).particles;
        const first = new Set(list);
        for (let i = 0; i < 40; i++) { window.__game.act('clock', 1e6 + i * 2000); window.__game.act('render'); }
        out.dead = sc.activeParticleCount();
        out.sameList = R.particles === list;
        sc.addFx('dirt', x, y);
        out.reused = R.particles.length > 0 && R.particles.every((p) => first.has(p));
        window.__game.act('clock', null);
        return out;
      }, [f.x, f.y]);
      t.equal(r.t2, 48, `Tier-2 action particles stop at 48 (${r.t2})`);
      t.equal(r.t3, 16, `Tier-3 climax particles stop at 16 (${r.t3})`);
      t.expect(r.all <= 160 && r.state === r.all, `the state reports the live count (${r.state} of ${r.all})`);
      t.equal(r.dead, 0, 'every particle dies and frees its slot');
      t.expect(r.sameList, 'the live list is never replaced (no per-frame filter)');
      t.expect(r.reused, 'new particles reuse the pooled slots');

      // Ambient steam at the springs never passes its 96-slot tier.
      await chapter(t, 3, { at: 'springs' });
      await t.game('resume');
      await t.waitFrames(90);
      const amb = await t.page.evaluate(() => window.__vovScene.activeParticleCount(1));
      t.expect(amb > 0 && amb <= 96, `spring steam lives in Tier 1 (${amb} <= 96)`);
      await t.game('pause');

      // A harvest pop: a fixed 24 art-px box on whole pixels at every point of its hop.
      await chapter(t, 1);
      const sizes = await t.page.evaluate(([x, y]) => {
        const sc = window.__vovScene, out = [];
        sc.addPop(x, y, 'corn', 2);
        for (let i = 0; i < 6; i++) { window.__game.act('clock', 2e6 + i * 100); window.__game.act('render'); out.push({ ...sc.R.lastPop }); }
        window.__game.act('clock', null);
        return out;
      }, [f.x, f.y]);
      t.expect(sizes.length && sizes.every((p) => p.w === sizes[0].w && p.h === sizes[0].h && p.w <= 24 && p.h <= 24 && Number.isInteger(p.x) && Number.isInteger(p.y)), `the pop keeps one size within 24x24 on whole pixels (${JSON.stringify(sizes.map((p) => [p.w, p.h, p.x, p.y]))})`);
      t.expect(sizes.some((p) => p.y !== sizes[0].y), 'and it still hops');
    },
  },
  {
    name: 'W4-S3-01 rings snap out as stepped pixel ellipses; every verb leaves its Three-Read mark',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('setState', { energy: 60 });
      // 1. A water ring: a 12% seed, ~85% of its radius by 35% of its life, then a slow settle (never linear).
      const ring = await t.page.evaluate(() => {
        const sc = window.__vovScene, out = [];
        sc.clearFx(); sc.addFx('water', 10, 18);
        for (let i = 0; i < 24 && sc.activeParticleCount(); i++) { sc.R.lastRing = null; window.__game.act('clock', 3e6 + i * 1000 / 60); window.__game.act('render'); if (sc.R.lastRing) out.push(sc.R.lastRing); }
        window.__game.act('clock', null);
        return { out, max: Math.round(sc.R.u * 0.6) };
      });
      const at = (lo, hi) => ring.out.find((r) => r.t >= lo && r.t <= hi);
      t.expect(ring.out.length >= 10 && ring.out[0].rx <= ring.max * 0.4, `the ring starts small (${ring.out[0] && ring.out[0].rx} of ${ring.max})`);
      t.expect(at(0.3, 0.4) && at(0.3, 0.4).rx >= ring.max * 0.78, `it has snapped out to ~85% by 35% of its life (${JSON.stringify(at(0.3, 0.4))})`);
      t.expect(ring.out.every((r, i) => !i || r.rx >= ring.out[i - 1].rx) && ring.out.every((r) => r.ry >= 1), 'then it settles outward as a closed ellipse');
      const lin = at(0.3, 0.4);
      t.expect(lin.rx > Math.round(ring.max * (0.25 + lin.t * 0.75)), 'faster than a linear ring at the same point');

      // 2. Verbs: plant puff, harvest star + leaves, scythe crescent + clips, cast ring + droplets, catch plume.
      const parts = () => t.page.evaluate(() => window.__vovScene.R.particles.map((p) => ({ g: p.g || null, ring: !!p.ring, col: p.col, x: p.x, y: p.y, drop: !!p.drop, dust: !!p.dust, tier: p.tier, vx: p.vx, vy: p.vy })));
      const clear = () => t.page.evaluate(() => window.__vovScene.clearFx());
      const [f] = await freeField(t);
      await standAbove(t, f.x, f.y);
      await t.game('act', 'select', 0);
      await useTick(t);
      await t.game('step', 20);
      const seed = (await t.state()).inv.find((i) => /^seed:/.test(i.id));
      await t.game('act', 'selectItem', seed.id);
      await clear();
      await useTick(t);
      await t.game('step', 3);
      let p = await parts();
      t.expect(p.some((q) => q.ring && q.col === '#c8a87a') && p.some((q) => q.dust), `planting puffs soil on its contact tick (${p.length} particles)`);
      await t.page.evaluate(([x, y]) => { window.__vovApp.gm.S.crops[x + ',' + y].age = 99; }, [f.x, f.y]);
      await clear();
      await useTick(t);
      p = await parts();
      t.expect(p.some((q) => q.g === 'star' && q.col === '#f4c542' && Math.abs(q.x - f.x - 0.5) < 0.01) && p.filter((q) => !q.g && !q.ring).length >= 3, 'a harvest bursts a gold star and leaves over the crop');
      await t.game('step', 20);

      const tuft = await t.page.evaluate(() => {
        const S = window.__vovApp.gm.S;
        for (const [k, o] of Object.entries(S.objs)) { if (o.t !== 'tuft') continue; const [x, y] = k.split(',').map(Number); if (window.__game.act('blocked', x, y - 1) === false) return { x, y }; }
        return null;
      });
      await t.game('act', 'fill', [['scythe', 1]]);
      await t.game('act', 'selectItem', 'scythe');
      await standAbove(t, tuft.x, tuft.y);
      await clear();
      await useTick(t);
      await t.game('step', 3);
      p = await parts();
      t.expect(p.some((q) => q.g === 'cres') && p.filter((q) => !q.g).length >= 3, 'the scythe sweeps a crescent and clips the grass');
      await t.game('step', 20);

      await t.game('act', 'fill', [['rod', 1]]);
      await t.game('act', 'selectItem', 'rod');
      await t.game('act', 'teleport', 21, 18, 'right');
      await clear();
      await useTick(t);
      await t.game('step', 9);
      const fish = (await t.state()).fishing;
      p = await parts();
      t.expect(fish && p.some((q) => q.ring && q.col === '#d8f0ff' && Math.abs(q.x - fish.x - 0.5) < 0.01) && p.some((q) => q.drop), 'the cast lands with a water ring and droplets at the bobber');
      await t.page.evaluate(() => { const f = window.__vovApp.gm.S.fishing; f.empty = false; f.biteAt = f.t + 1; });
      await t.game('step', 3);
      await clear();
      await useTick(t);
      p = await parts();
      t.expect(p.filter((q) => q.drop).length >= 5 && p.some((q) => q.ring), `the catch throws a droplet plume (${p.filter((q) => q.drop).length} drops)`);
      await t.shot('w3b11-catch');
      await t.game('step', 20);

      // 3. Restore, craft and goals: a rising green '+', a glint and a Tier-3 burst over the player.
      await t.game('act', 'fill', [['blackberry', 1]]);
      await clear();
      await t.game('act', 'eat', 'blackberry');
      const me = await t.state();
      p = await parts();
      t.expect(p.some((q) => q.g === 'plus' && q.col === '#7ee88a' && q.vy < 0 && q.y < me.player.y - 1), 'eating floats a green + over the player');
      await clear();
      await t.page.evaluate(() => { const gm = window.__vovApp.gm; gm.events.push({ type: 'sound', id: 'craft' }, { type: 'sound', id: 'quest' }); window.__game.act('render'); });
      p = await parts();
      t.expect(p.some((q) => q.g === 'star' && q.col === '#fff8d0'), 'a craft glints');
      t.expect(p.filter((q) => q.tier === 3).length >= 8, `a finished quest bursts Tier-3 stars (${p.filter((q) => q.tier === 3).length})`);
      await t.page.evaluate(() => window.__game.act('render'));
      await t.shot('w3b11-burst');
    },
  },
  {
    name: 'W4-S3-01 reduced motion: each verb keeps one still confirmation mark',
    viewports: ['desktop'],
    reducedMotion: true,
    async run(t) {
      await chapter(t, 1);
      await t.game('setState', { energy: 40 });
      await t.game('act', 'fill', [['blackberry', 1]]);
      await t.page.evaluate(() => window.__vovScene.clearFx());
      await t.game('act', 'eat', 'blackberry');
      await t.page.evaluate(() => { window.__vovApp.gm.events.push({ type: 'sound', id: 'quest' }, { type: 'sound', id: 'swish' }); window.__game.act('render'); });
      const p = await t.page.evaluate(() => window.__vovScene.R.particles.map((q) => ({ g: q.g, vx: q.vx, vy: q.vy })));
      t.expect(p.length === 2 && p.every((q) => q.g && q.vx === 0 && q.vy === 0), `one still glyph per verb (the eat '+', the scythe crescent), no quest burst, nothing flies (${JSON.stringify(p)})`);
    },
  },
  {
    name: 'W4-S3-02 one pixel dialect: dithered campfire with rising embers, dithered era-wipe curtain',
    viewports: ['desktop'],
    async run(t) {
      const fire = () => t.page.evaluate(() => ({ light: window.__vovScene.R.lastFireLight, embers: window.__vovScene.R.lastEmbers }));
      await chapter(t, 1, { at: 'farmDoor', time: 660 });
      await t.game('act', 'teleport', 7, 15, 'up');
      await t.waitFrames(3);
      let f = await fire();
      t.expect(f.light === 'ember' && f.embers === 2, `a daytime campfire: two rising embers, no halo (${JSON.stringify(f)})`);
      await chapter(t, 1, { at: 'farmDoor', time: 660, weather: 'rain' });
      await t.game('act', 'teleport', 7, 15, 'up');
      await t.waitFrames(3);
      t.equal((await fire()).embers, 1, 'one ember in the rain');
      await chapter(t, 1, { at: 'farmDoor', time: 1230 });
      await t.game('act', 'teleport', 7, 15, 'up');
      await t.waitFrames(3);
      f = await fire();
      t.expect(f.light === 'dither' && f.embers === 2, `at night the dithered halo and the embers (${JSON.stringify(f)})`);

      // The era wipe mid-sweep: every pixel of the curtain's edge is one era's painting or the other's, never a blend.
      await chapter(t, 1, { at: 'farmDoor', time: 600 });
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await t.game('act', 'animAt', 900);
      const w = await t.page.evaluate(() => {
        const W = window.__vovApp.fx.wipe, c = W.c, y = Math.round(c.height * 0.25), row = (cv) => cv.getContext('2d').getImageData(0, y, cv.width, 1).data;
        const out = row(c), a = row(W.a), b = row(W.b), near = (d, i) => Math.abs(d[i] - out[i]) + Math.abs(d[i + 1] - out[i + 1]) + Math.abs(d[i + 2] - out[i + 2]) <= 6;
        let blend = 0, fromA = 0, fromB = 0;
        for (let i = 0; i < out.length; i += 4) { const ia = near(a, i), ib = near(b, i); if (!ia && !ib) blend++; else if (ia && !ib) fromA++; else if (ib && !ia) fromB++; }
        return { blend, fromA, fromB, banner: window.__vovScene.R.lastWipeBanner };
      });
      t.expect(w.banner && w.banner.curtain === 'dither', `the pixel wipe uses the dithered curtain (${w.banner && w.banner.curtain})`);
      t.expect(w.fromA > 0 && w.fromB > 0 && w.blend === 0, `mid-sweep both eras show and no pixel is a blend (${JSON.stringify({ blend: w.blend, a: w.fromA, b: w.fromB })})`);
      await t.shot('w3b11-wipe-dither', { wait: false });
      await t.game('act', 'endWipe');
    },
  },
  {
    name: 'W4-S3-02 reduced motion: still dithered steam wisps over the springs',
    viewports: ['desktop'],
    reducedMotion: true,
    async run(t) {
      await chapter(t, 1, { at: 'springs' });
      await t.waitFrames(3);
      const s = await t.page.evaluate(() => ({ wisp: window.__vovScene.R.lastSteamWisp, px: !!window.__vovScene.R.pixel }));
      t.expect(!s.px || s.wisp === 'dither', `pixel style draws the reduced-motion steam as dithered wisps (${JSON.stringify(s)})`);
      t.equal((await t.state()).particles, 0, 'and still no drifting particles');
      await t.shot('w3b11-reduced-steam');
    },
  },
];
