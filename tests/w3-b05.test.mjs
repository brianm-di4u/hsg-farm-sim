// W3-B05 (wave 3, WF-5 UX architecture).
// W5-P-N03: a screen opened from Pause closes back to Pause, a backdrop click closes utility screens, and a person
// already gifted today shows "Gifted today" instead of a dead Give button.
import { chapter, click } from './helpers.mjs';

// A point on the dimmed backdrop, outside the open panel.
const backdropPoint = (t) => t.page.evaluate(() => {
  const s = document.getElementById('screen').getBoundingClientRect(), p = document.querySelector('#screen .panel').getBoundingClientRect();
  return p.left - s.left > 12 ? { x: s.left + 6, y: (p.top + p.bottom) / 2 } : { x: (p.left + p.right) / 2, y: p.bottom + 6 < s.bottom ? p.bottom + 6 : s.top + 4 };
});
const modal = async (t) => (await t.state()).modal;

export const tests = [
  {
    name: 'W5-P-N03 Pause sub-screens return to Pause, backdrop clicks close, and Gifted today replaces a dead Give',
    async run(t) {
      await chapter(t, 1);
      for (const sub of ['settings', 'help', 'journal']) {
        await t.game('scene', 'pause');
        await click(t, 'open', sub);
        let s = await t.state();
        t.expect(s.modal === sub && s.parentModal === 'pause', `${sub} opens from Pause with a return link`);
        await click(t, 'close');
        t.equal(await modal(t), 'pause', `Close on ${sub} returns to Pause`);
        await click(t, 'open', sub);
        await t.page.keyboard.press('Escape');
        t.equal(await modal(t), 'pause', `Esc on ${sub} returns to Pause`);
        await t.page.keyboard.press('Escape');
        s = await t.state();
        t.expect(s.modal === null && s.parentModal === null, `Esc on Pause resumes play (${s.modal})`);
      }
      // The Journal key closes the Journal back to Pause too; closeAll clears the link.
      await t.game('scene', 'pause');
      await click(t, 'open', 'journal');
      await t.page.keyboard.press('KeyL');
      t.equal(await modal(t), 'pause', 'L on a Journal opened from Pause returns to Pause');
      await click(t, 'open', 'settings');
      await t.game('act', 'closeAll');
      let s = await t.state();
      t.expect(s.modal === null && s.parentModal === null, 'closeAll clears the return link');
      // Opened from play (not Pause), Settings and the Journal close straight back to the game.
      await t.game('scene', 'journal');
      await click(t, 'close');
      t.equal(await modal(t), null, 'a Journal opened from play closes to play');

      // Backdrop: a click outside the panel closes a utility screen (back to Pause for a Pause sub-screen).
      await t.game('scene', 'inventory');
      let pt = await backdropPoint(t);
      await t.page.mouse.click(pt.x, pt.y);
      t.equal(await modal(t), null, 'a backdrop click closes the Pack');
      await t.game('scene', 'pause');
      await click(t, 'open', 'settings');
      pt = await backdropPoint(t);
      await t.page.mouse.click(pt.x, pt.y);
      t.equal(await modal(t), 'pause', 'a backdrop click on Settings from Pause returns to Pause');
      // A click inside the panel never closes it.
      await t.page.click('#screen .panel h2');
      t.equal(await modal(t), 'pause', 'a click inside the panel keeps it open');
      await t.game('act', 'closeAll');
      // Cards, the bed and the morning summary ignore the backdrop.
      await t.game('scene', 'card');
      pt = await backdropPoint(t);
      await t.page.mouse.click(pt.x, pt.y);
      t.equal(await modal(t), 'card', 'a backdrop click leaves a history card open');
      await t.game('act', 'closeAll');

      // Gifts: after today's gift, talking again shows "Gifted today" and no Give button.
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hickory', n: 3 }] });
      await t.game('act', 'selectItem', 'hickory');
      await t.game('act', 'talk', 'josiah');
      t.expect(await t.page.$('[data-act="give"][data-arg="josiah"]'), 'Give is offered before today\'s gift');
      t.expect(!/Gifted today/.test(await t.page.textContent('#screen')), 'no Gifted today label before the gift');
      await click(t, 'give', 'josiah');
      t.expect(/lights up/.test(await t.page.textContent('#screen')), 'the gift reaction shows');
      await click(t, 'close');
      await t.game('act', 'talk', 'josiah');
      t.equal(await t.page.$('[data-act="give"]'), null, 'no Give button once gifted today');
      t.expect(/Gifted today/.test(await t.page.textContent('#screen')), 'Gifted today label shows instead');
      await t.checkLayout();
      await t.shot('w3-b05-gifted-today');
      await t.game('act', 'closeAll');
      await t.game('act', 'sleepSkip');
      await t.game('act', 'talk', 'josiah');
      t.expect(await t.page.$('[data-act="give"][data-arg="josiah"]'), 'Give returns the next day');
      await t.game('act', 'closeAll');
    },
  },
];
