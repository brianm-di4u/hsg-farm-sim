// W3-B11 (wave 3, WF-4 VFX readability).
// W4-P-N04: particles, pops, queued impacts and the feel timers never carry into the next scene, and a modal never
// leaves freshly tilled soil hidden.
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
];
