// W3-B05 (wave 3, WF-5 UX architecture).
// W5-P-N03: a screen opened from Pause closes back to Pause, a backdrop click closes utility screens, and a person
// already gifted today shows "Gifted today" instead of a dead Give button.
// W5-S1-03: one-tap Mute in Pause and on M, interactive screens focus a content control (not Close), the HUD date
// counts Day X/7 and flags the last day, and the hotbar nameplate fades and returns only on a new selection.
import { chapter, click } from './helpers.mjs';

// A point on the dimmed backdrop, outside the open panel.
const backdropPoint = (t) => t.page.evaluate(() => {
  const s = document.getElementById('screen').getBoundingClientRect(), p = document.querySelector('#screen .panel').getBoundingClientRect();
  return p.left - s.left > 12 ? { x: s.left + 6, y: (p.top + p.bottom) / 2 } : { x: (p.left + p.right) / 2, y: p.bottom + 6 < s.bottom ? p.bottom + 6 : s.top + 4 };
});
const modal = async (t) => (await t.state()).modal;
// Click a control inside the open screen (the HUD has its own Journal buttons under the scrim), then wait until the
// screen it opened has settled (the game's isIdle() hook: its 130 ms open settle is over), not for a fixed time.
const sclick = async (t, act, arg) => { await t.page.click(`#screen [data-act="${act}"][data-arg="${arg}"]`); t.expect(await t.waitForStable(), `the screen opened by ${act} ${arg} settles`); };

export const tests = [
  {
    name: 'W5-P-N03 Pause sub-screens return to Pause, backdrop clicks close, and Gifted today replaces a dead Give',
    async run(t) {
      await chapter(t, 1);
      for (const sub of ['settings', 'help', 'journal']) {
        await t.game('scene', 'pause');
        await sclick(t, 'open', sub);
        let s = await t.state();
        t.expect(s.modal === sub && s.parentModal === 'pause', `${sub} opens from Pause with a return link`);
        await click(t, 'close');
        t.equal(await modal(t), 'pause', `Close on ${sub} returns to Pause`);
        await sclick(t, 'open', sub);
        await t.page.keyboard.press('Escape');
        t.equal(await modal(t), 'pause', `Esc on ${sub} returns to Pause`);
        await t.page.keyboard.press('Escape');
        s = await t.state();
        t.expect(s.modal === null && s.parentModal === null, `Esc on Pause resumes play (${s.modal})`);
      }
      // The Journal key closes the Journal back to Pause too; closeAll clears the link.
      await t.game('scene', 'pause');
      await sclick(t, 'open', 'journal');
      await t.page.keyboard.press('KeyL');
      t.equal(await modal(t), 'pause', 'L on a Journal opened from Pause returns to Pause');
      await sclick(t, 'open', 'settings');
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
      await sclick(t, 'open', 'settings');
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
  {
    name: 'W5-S1-03 one-tap mute, content-first focus, Day X/7 and the fading nameplate',
    async run(t) {
      await chapter(t, 1);
      // #h-quest is a real button that opens Journal Goals.
      t.equal(await t.page.evaluate(() => { const q = document.getElementById('h-quest'); return q.tagName + ':' + q.dataset.act + ':' + q.dataset.arg; }), 'BUTTON:open:journal', '#h-quest is a button opening the Journal');
      await t.page.click('#h-quest');
      let s = await t.state();
      t.expect(s.modal === 'journal' && !!(await t.page.$('[data-act="jtab"][data-arg="goals"].on')), 'clicking #h-quest opens Journal Goals');
      await t.game('act', 'closeAll');

      // Mute: one tap in Pause, and M in play; Settings keeps its own mute and volume buttons.
      const muted0 = (await t.state()).settings.mute;
      await t.game('scene', 'pause');
      t.expect(/Mute sound/.test(await t.page.textContent('[data-act="mutetoggle"]')), 'Pause offers Mute sound');
      await click(t, 'mutetoggle');
      s = await t.state();
      t.expect(s.settings.mute === !muted0 && s.modal === 'pause', 'one tap mutes and Pause stays open');
      t.expect(/Unmute sound/.test(await t.page.textContent('[data-act="mutetoggle"]')), 'the button now reads Unmute sound');
      await t.game('act', 'closeAll');
      await t.page.keyboard.press('KeyM');
      t.equal((await t.state()).settings.mute, muted0, 'M toggles mute back in play');
      await t.page.keyboard.press('KeyM');
      t.equal((await t.state()).settings.mute, !muted0, 'M toggles it again');
      await t.reload();
      t.equal((await t.state()).settings.mute, !muted0, 'the M toggle persists');
      await t.game('scene', 'settings');
      t.expect(await t.page.$('[data-act="mute"][data-arg="on"]') && await t.page.$('[data-act="vol"][data-arg="0.5"]'), 'Settings keeps Sound on/Muted and volume');
      await click(t, 'mute', 'off');
      t.equal((await t.state()).settings.mute, false, 'Settings unmutes');
      await t.game('act', 'closeAll');

      // Focus: interactive screens start on a content control, read-only ones on Close.
      await chapter(t, 1, { setup: { inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'radish', n: 4 }] } });
      const focusAct = () => t.page.evaluate(() => { const a = document.activeElement, sc = document.getElementById('screen'); return sc.contains(a) ? (a.dataset.act || a.tagName) : null; });
      for (const sc of ['inventory', 'journal', 'shop', 'bin', 'stand', 'chest', 'settings']) {
        await t.game('scene', sc);
        const f = await focusAct();
        t.expect(f && f !== 'close', `${sc} focuses a content control (${f})`);
        await t.game('act', 'closeAll');
      }
      await t.game('scene', 'bin');
      t.equal(await focusAct(), 'shipall', 'the bin focuses Ship produce');
      await t.game('act', 'closeAll');
      await t.game('scene', 'help');
      t.equal(await focusAct(), 'close', 'read-only Help keeps Close');
      await t.game('act', 'closeAll');
      // A held key's auto-repeat never presses the newly focused button.
      await t.page.keyboard.down('Space'); // pressed in play, still held when the bin opens
      await t.game('scene', 'bin');
      await t.page.keyboard.down('Space');
      await t.page.keyboard.down('Space');
      await t.page.keyboard.up('Space');
      t.expect(await t.waitForStable(), 'the bin screen settles'); // two game frames, then isIdle()
      s = await t.state();
      t.equal(s.bin.length, 0, 'auto-repeat of a held Space ships nothing');
      await t.game('act', 'closeAll');

      // Day X/7 and the last-day flag live only in the HUD; sim.dateLabel() is unchanged.
      const hdate = () => t.page.textContent('#h-date');
      let d = await hdate();
      s = await t.state();
      t.expect(/^Spring 1\/7, 1807$/.test(d.trim()) && s.date === 'Spring 1, 1807', `Day 1 reads ${d} (dateLabel ${s.date})`);
      await t.game('setState', { day: 6 });
      await t.game('step', 1);
      d = await hdate();
      t.expect(/Spring 7\/7, 1807/.test(d) && /Last day/.test(d), `Day 7 flags the last day (${d})`);
      t.expect(/wilt/.test(await t.page.getAttribute('#h-date', 'title')), 'the last-day title explains the wilt');
      await t.checkLayout();
      await t.shot('w3-b05-day7-hud');
      await t.game('setState', { day: 7 });
      await t.game('step', 1);
      d = await hdate();
      t.expect(/Summer 1\/7/.test(d) && !/Last day/.test(d), `the next season starts at 1/7 (${d})`);

      // Nameplate: fades, and survives slot rebuilds that keep the selection.
      await t.game('act', 'select', 0);
      await t.game('step', 1);
      const plate = () => t.page.evaluate(() => { const n = document.getElementById('hot-name'); if (!n) return null; n.__seen = n.__seen || Math.random(); return { id: n.__seen, text: n.textContent, anim: getComputedStyle(n).animationName }; });
      const p0 = await plate();
      t.expect(p0 && p0.text === 'Hoe' && p0.anim === 'hn-fade', `the nameplate names the Hoe and fades (${p0 && p0.anim})`);
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'radish', n: 2 }] });
      await t.game('step', 1);
      const p1 = await plate();
      t.expect(p1 && p1.id === p0.id, 'a stack change rebuilds the slots but leaves the nameplate (no re-flash)');
      await t.game('act', 'select', 1);
      await t.game('step', 1);
      const p2 = await plate();
      t.expect(p2 && p2.id !== p0.id && p2.text !== 'Hoe', `a new selection shows a fresh nameplate (${p2 && p2.text})`);
      t.equal(await t.page.$$eval('#hotbar .slot', (b) => b.length), 8, 'the hotbar still has 8 slots');
      await t.game('scene', 'settings');
      await click(t, 'motion', 'reduced');
      await t.game('act', 'closeAll');
      t.equal((await plate()).anim, 'none', 'reduced motion keeps the nameplate shown');
      await t.game('scene', 'settings');
      await click(t, 'motion', 'auto');
      await t.game('act', 'closeAll');
    },
  },
];
