// W3-B11 (wave 3, WF-4 VFX readability).
// W4-P-N04: particles, pops, queued impacts and the feel timers never carry into the next scene, and a modal never
// leaves freshly tilled soil hidden.
// W4-S3-03: one 160-slot particle pool (96 ambient / 48 action / 16 climax) reused without per-frame filtering;
// harvest and catch pops hop at a fixed whole-pixel size (24 art px) instead of a fractional ctx.scale().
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
const clean = async (t, what) => {
  const s = await fx(t);
  t.expect(s.parts === 0 && s.pops === 0 && s.queue === 0 && s.feel === 0, `${what}: no particles, pops, queued impacts or feel timers carry over (${JSON.stringify(s)})`);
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
      await t.game('act', 'sleep');
      await clean(t, 'a night\'s sleep');
      await t.game('act', 'closeAll');

      await dirty(t);
      await t.game('act', 'save');
      await t.game('act', 'reloadSave');
      await clean(t, 'loading a save');
      s = await fx(t);
      t.expect(s.useT < -1e8, 'the pose starts idle');

      await dirty(t);
      await t.game('scene', 'title');
      await clean(t, 'the title screen');

      await chapter(t, 1);
      await dirty(t);
      await chapter(t, 2);
      await clean(t, 'a new game');

      await dirty(t);
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await clean(t, 'an era turn');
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
];
