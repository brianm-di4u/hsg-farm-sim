// W3-B01 (wave 3, WF-4 state machine and feel).
// W4-S2-04: animation, NPC, bobber and queued tool-FX timers run on the sim's pausable 60 Hz gm.anim tick.
import { chapter, freeField } from './helpers.mjs';

const standAbove = (t, x, y) => t.game('act', 'teleport', x, y - 1, 'down');
// Queue a tool use the way a key press does and play one tick (synchronous: no frame can run in between).
const useTick = (t) => t.page.evaluate(() => { window.__vovApp.queue.push({ k: 'use' }); window.__game.step(1); });
const fx = (t) => t.page.evaluate(() => ({ queue: (window.__vovScene.R.fxQueue || []).map((q) => ({ ...q })), useT: window.__vovScene.R.useT, anim: window.__vovApp.gm.anim.tick }));

export const tests = [
  {
    name: 'W4-S2-04 animation clock steps with the sim and freezes behind modals and a hidden tab',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      const [f] = await freeField(t);
      await standAbove(t, f.x, f.y);
      await t.game('act', 'select', 0);
      let s = await t.state();
      const a0 = s.anim;
      await t.game('step', 3);
      s = await t.state();
      t.equal(s.anim, a0 + 3, 'gm.anim.tick advances one per sim tick');
      await t.waitFrames(10);
      t.equal((await t.state()).anim, a0 + 3, 'a paused game keeps its animation clock still');

      // A hoe swing queues its soil puff on the animation clock, then a modal opens mid-swing.
      await useTick(t);
      let q = await fx(t);
      t.equal(q.queue.length, 1, 'the till queues one impact');
      t.expect(q.queue[0].at > q.useT && q.queue[0].at - q.useT <= 200, `impact is stamped on the animation clock (${q.queue[0].at - q.useT} ms after the press)`);
      await t.game('scene', 'inventory');
      await t.waitFrames(30);
      await t.game('act', 'render');
      const held = await fx(t);
      t.equal(held.anim, q.anim, 'the animation clock does not move behind the modal');
      t.equal(held.queue.length, 1, 'the queued impact is still waiting behind the modal (it does not expire on the wall clock)');
      await t.game('act', 'closeAll');
      await t.game('step', 12);
      q = await fx(t);
      t.equal(q.queue.length, 0, 'the impact lands once the game plays on');

      // A running game animates; a hidden tab freezes it and drops held input.
      await t.game('resume');
      const r0 = (await t.state()).anim;
      await t.waitFrames(12);
      const r1 = (await t.state()).anim;
      t.expect(r1 > r0, `a running game advances the clock (${r0} -> ${r1})`);
      await t.page.evaluate(() => {
        window.__vovApp.held.add('ArrowLeft'); window.__vovApp.pad.x = 1;
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      const h0 = (await t.state()).anim;
      await t.waitFrames(12);
      const hid = await t.page.evaluate(() => ({ anim: window.__vovApp.gm.anim.tick, held: window.__vovApp.held.size, pad: window.__vovApp.pad.x }));
      t.equal(hid.anim, h0, 'a hidden tab freezes the animation clock');
      t.equal(hid.held + hid.pad, 0, 'hiding clears held keys and the pad');
      await t.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await t.game('pause');

      // The clock is monotonic across a new game, and a hook action on a frozen clock shows its result settled.
      const before = (await t.state()).anim;
      await chapter(t, 2);
      t.expect((await t.state()).anim >= before, 'a new game keeps one monotonic animation clock');
      const [g] = await freeField(t);
      await standAbove(t, g.x, g.y);
      await t.game('act', 'select', 0);
      await t.game('act', 'use');
      q = await fx(t);
      t.equal(q.queue.length, 0, 'a test-hook use on a paused clock lands at once (no soil left hidden)');
      t.expect(q.useT < -1e8, 'and the pose is back to idle');
    },
  },
];
