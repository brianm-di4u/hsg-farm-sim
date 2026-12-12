// W3-B08 (wave 3, WF-5 input and accessibility).
// W5-S5-02: every screen but the Title is an aria-modal dialog named by its heading, the world behind it is inert, Tab
// stays inside, the last close gives focus back to the opener, a refresh keeps the panel, its scroll and the focused
// control, the Pack/Shop/Journal tabs are a tablist with arrow keys, the energy bar is a progressbar, and #sr announces
// a bite, low energy and the hotbar selection.
// W5-S5-04 (in the second test): rebinding refuses Tab/Enter/Meta, swaps instead of leaving an action with no key,
// offers a tappable Cancel and says what happened in #sr; the hotbar nameplate names the item and its verb.
// (W5-S5-03 is in tests/a11y.test.mjs.)
import { chapter, click } from './helpers.mjs';

const sr = (t) => t.page.evaluate(() => document.getElementById('sr').textContent);
const focus = (t) => t.page.evaluate(() => {
  const a = document.activeElement, s = document.getElementById('screen');
  return { inScreen: s.contains(a), act: a.dataset.act || null, arg: a.dataset.arg ?? null, tag: a.tagName, id: a.id || null };
});

export const tests = [
  {
    name: 'W5-S5-02 modal dialogs: ARIA, inert world, Tab trap, focus return, in-place refresh, tablists and #sr',
    async run(t) {
      await chapter(t, 1, { setup: { inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'radish', n: 1 }, { id: 'corn', n: 3 }] } });
      const dlg = () => t.page.evaluate(() => {
        const d = document.getElementById('screen').firstElementChild, lb = d && d.getAttribute('aria-labelledby');
        return { role: d && d.getAttribute('role'), modal: d && d.getAttribute('aria-modal'), name: d && (d.getAttribute('aria-label') || (lb && document.getElementById(lb)?.textContent.trim()) || ''),
          inert: ['hud', 'hotbar', 'touch', 'view'].map((id) => document.getElementById(id).inert) };
      });
      for (const sc of ['inventory', 'journal', 'shop', 'bin', 'stand', 'chest', 'settings', 'help', 'about', 'pause', 'bed', 'card', 'summary', 'chapters']) {
        await t.game('scene', sc);
        const d = await dlg();
        t.expect(d.role === 'dialog' && d.modal === 'true' && d.name.length > 1, `${sc} is an aria-modal dialog named "${d.name}"`);
        t.expect(d.inert.every(Boolean), `${sc}: the HUD, hotbar, touch pad and world are inert`);
        await t.game('act', 'closeAll');
      }
      const id = (await t.state()).npcs[0].id;
      await t.game('act', 'talk', id);
      t.expect((await dlg()).modal === 'true', 'a conversation is an aria-modal dialog');
      await t.game('act', 'closeAll');
      t.expect((await dlg()).inert.every((v) => !v), 'closing the screen lifts inert');

      // Tab and Shift+Tab never leave the Journal.
      await t.game('scene', 'journal');
      for (let i = 0; i < 12; i++) { await t.page.keyboard.press(i % 3 ? 'Tab' : 'Shift+Tab'); t.expect((await focus(t)).inScreen, `Tab #${i + 1} stays inside the Journal`); }
      await t.game('act', 'closeAll');

      // Tablists: roles, aria-selected and Left/Right roving focus with wrap-around.
      await t.game('scene', 'journal');
      const tabs = () => t.page.evaluate(() => { const l = document.querySelector('#screen [role="tablist"]'); return { n: l ? l.querySelectorAll('[role="tab"]').length : 0, sel: [...document.querySelectorAll('#screen [role="tab"][aria-selected="true"]')].map((b) => b.dataset.arg) }; });
      let tb = await tabs();
      t.expect(tb.n === 5 && tb.sel.join() === 'goals', `Journal tabs are a 5-tab tablist with Goals selected (${JSON.stringify(tb)})`);
      t.equal((await focus(t)).arg, 'goals', 'the Journal opens focused on its selected tab');
      await t.page.keyboard.press('ArrowRight');
      tb = await tabs();
      let f = await focus(t);
      t.expect((await t.state()).modal === 'journal' && tb.sel.join() === 'quests' && f.act === 'jtab' && f.arg === 'quests', `ArrowRight opens and focuses Quests (${f.arg})`);
      await t.page.keyboard.press('ArrowLeft'); await t.page.keyboard.press('ArrowLeft');
      f = await focus(t);
      t.expect(f.arg === 'almanac' && (await tabs()).sel.join() === 'almanac', `ArrowLeft wraps to Almanac (${f.arg})`);
      await t.game('act', 'closeAll');
      for (const [sc, act, n] of [['inventory', 'invtab', 2], ['shop', 'shoptab', 2]]) {
        await t.game('scene', sc);
        const r = await t.page.evaluate((a) => [...document.querySelectorAll(`#screen [role="tablist"] [role="tab"][data-act="${a}"]`)].map((b) => b.getAttribute('aria-selected')), act);
        t.expect(r.length === n && r.filter((v) => v === 'true').length === 1, `${sc} tabs are a tablist with one selected (${r})`);
        await t.page.focus(`#screen [data-act="${act}"][aria-selected="true"]`);
        await t.page.keyboard.press('ArrowRight');
        f = await focus(t);
        t.expect(f.act === act && (await t.page.getAttribute(`#screen [data-act="${act}"][data-arg="${f.arg}"]`, 'aria-selected')) === 'true', `${sc}: ArrowRight selects and keeps focus on the next tab (${f.arg})`);
        await t.game('act', 'closeAll');
      }

      // In-place refresh: the panel node survives, and so do its scroll position and the focused control.
      await t.game('scene', 'settings');
      await click(t, 'text', '1.5');
      await t.page.evaluate(() => { const p = document.querySelector('#screen .panel'); p.__b08 = 1; p.scrollTop = 99999; });
      await t.page.focus('#screen [data-act="assist"][data-arg="on"]');
      // Read the scroll after focusing: focus() itself scrolls the option into view.
      const mark = await t.page.evaluate(() => { const p = document.querySelector('#screen .panel'); return { top: p.scrollTop, can: p.scrollHeight > p.clientHeight }; });
      await t.page.keyboard.press('Enter');
      const after = await t.page.evaluate(() => { const p = document.querySelector('#screen .panel'); return { same: p.__b08 === 1, top: p.scrollTop }; });
      f = await focus(t);
      t.expect((await t.state()).settings.assist === true, 'Enter on a Settings option applies it');
      t.expect(after.same, 'a Settings refresh keeps the same panel element');
      t.expect(f.act === 'assist' && f.arg === 'on', `focus stays on the pressed option (${f.act} ${f.arg})`);
      if (mark.can) t.expect(Math.abs(after.top - mark.top) <= 1 && mark.top > 0, `scroll position survives (${mark.top} -> ${after.top})`);
      else t.log('Settings panel does not scroll at this size; scroll check skipped');
      await click(t, 'text', '1');
      await t.game('act', 'closeAll');
      // When the focused control is gone (the last radish shipped), focus falls to a live control, not Close.
      await t.game('scene', 'bin');
      const ri = (await t.state()).invSlots.indexOf('radish');
      await t.page.focus(`#screen [data-act="ship"][data-arg="${ri}"]`);
      await t.page.keyboard.press('Enter');
      f = await focus(t);
      t.expect(!(await t.state()).invSlots.includes('radish') && f.inScreen && f.act && f.act !== 'close', `after the stack is gone focus lands on ${f.act} ${f.arg}`);
      await t.game('act', 'closeAll');

      // Return focus: the HUD button that opened the Journal gets focus back, and Space then uses the tool, not the button.
      await t.page.focus('#hud .hbtn[data-arg="journal"]');
      await t.page.keyboard.press('Enter');
      t.equal((await t.state()).modal, 'journal', 'Enter on the HUD Journal button opens the Journal');
      await t.page.keyboard.press('Escape');
      f = await focus(t);
      t.expect((await t.state()).modal === null && f.tag === 'BUTTON' && !f.inScreen && f.arg === 'journal', `closing returns focus to the opener (${f.tag} ${f.arg})`);
      await t.page.keyboard.press('Space');
      await t.game('step', 2);
      t.equal((await t.state()).modal, null, 'Space after the return does not press the focused HUD button');

      // Energy progressbar and #sr announcements.
      const bar = await t.page.evaluate(() => { const b = document.getElementById('h-ebar'); return { role: b.getAttribute('role'), now: +b.getAttribute('aria-valuenow'), max: +b.getAttribute('aria-valuemax'), label: b.getAttribute('aria-label') }; });
      const st = await t.state();
      t.expect(bar.role === 'progressbar' && bar.label === 'Energy' && bar.now === Math.round(st.energy) && bar.max === st.maxEnergy, `#h-ebar is a labelled progressbar (${JSON.stringify(bar)})`);
      await t.page.keyboard.press('Digit2'); await t.game('step', 1);
      t.equal(await sr(t), 'Slot 2: Watering jug', 'a hotbar selection is announced');
      await t.game('setState', { energy: 16 }); await t.game('step', 1);
      await t.page.evaluate(() => { window.__vovApp.gm.S.energy = 12; }); await t.game('step', 1);
      t.expect(/^Energy low: 12\//.test(await sr(t)), `crossing into low energy is announced (${await sr(t)})`);
      t.expect(/low$/.test(await t.page.getAttribute('#h-ebar', 'aria-valuetext')), 'the progressbar value text says low');
      await t.game('act', 'teleport', 21, 18, 'right');
      await t.page.evaluate(() => { window.__vovApp.gm.S.fishing = { phase: 'wait', t: 0, biteAt: 2, win: 36, water: 'creek', x: 22, y: 18, empty: false }; });
      await t.game('step', 3);
      t.equal(await sr(t), 'Bite! Use to reel in.', 'a bite is announced');

      // The Title is not a dialog.
      await t.game('scene', 'title');
      t.equal((await dlg()).role, null, 'the Title is not marked as a dialog');
    },
  },
  {
    name: 'W5-S5-04 rebinding guards, swap, Cancel and #sr status; the nameplate names the item and its verb',
    async run(t) {
      await chapter(t, 1);
      const keys = async () => (await t.state()).settings.keys;
      const k0 = await keys();
      await t.game('scene', 'settings');
      await click(t, 'rebind', 'use');
      t.expect(/Press a key/.test(await t.page.textContent('#screen')) && /press a key, or Cancel/.test(await sr(t)), 'waiting for a key is shown and announced');
      t.expect(!!(await t.page.$('#screen [data-act="rebindcancel"]')), 'a tappable Cancel shows while waiting');
      for (const k of ['Tab', 'Enter', 'Meta']) {
        await t.page.keyboard.press(k);
        const s = await t.state();
        t.expect(s.modal === 'settings' && /Press a key/.test(await t.page.textContent('#screen')), `${k} is refused and the row keeps waiting`);
        t.expect(/kept for menus/.test(await sr(t)), `refusing ${k} is announced (${await sr(t)})`);
        t.equal(s.settings.keys, k0, `${k} changes no binding`);
      }
      t.expect((await focus(t)).act === 'rebind', 'focus stays on the waiting row');
      await click(t, 'rebindcancel');
      t.expect(!/Press a key/.test(await t.page.textContent('#screen')) && (await sr(t)) === 'Key change cancelled.', 'Cancel stops waiting and says so');
      t.equal(await keys(), k0, 'Cancel changes nothing');
      // F is Eat's only key: taking it for Use swaps Eat onto Use's old Space instead of leaving Eat with no key.
      await click(t, 'rebind', 'use');
      await t.page.keyboard.press('KeyF');
      let k = await keys();
      t.equal(k.use, ['KeyF', 'KeyJ'], 'Use is now F, J');
      t.equal(k.eat, ['Space'], 'Eat swaps onto Space');
      t.expect(/Use tool \/ item: F\. Eat selected moved to Space\./.test(await sr(t)), `the swap is announced (${await sr(t)})`);
      t.expect(/moved to Space/.test(await t.page.textContent('#screen')), 'the swap is shown under Keys');
      // E is one of Talk's two keys: Talk keeps K.
      await click(t, 'rebind', 'use');
      await t.page.keyboard.press('KeyE');
      k = await keys();
      t.expect(k.use.join() === 'KeyE,KeyF' && k.talk.join() === 'KeyK', `Talk keeps K when E moves to Use (${k.use} / ${k.talk})`);
      t.expect(Object.values(k).every((c) => c.length >= 1), 'every action still has a key');
      await click(t, 'resetkeys');
      t.equal(await keys(), k0, 'Reset keys restores the defaults');
      await t.game('act', 'closeAll');
      // A settings file an older build left with an empty action gets its free default key back on load.
      await t.page.evaluate(() => localStorage.setItem('vov-farm-settings', JSON.stringify({ keys: { eat: [] } })));
      await t.reload();
      t.equal((await keys()).eat, ['KeyF'], 'an emptied Eat gets F back on load');

      // Nameplate: item name plus verb; the plate's own text stays the item name.
      await chapter(t, 1, { setup: { inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'radish', n: 2 }, { id: 'seed:radish', n: 3 }] } });
      const plate = () => t.page.evaluate(() => { const n = document.getElementById('hot-name'); return n && { text: n.textContent, after: getComputedStyle(n, '::after').content }; });
      for (const [i, name, v] of [[0, 'Hoe', 'Till'], [1, 'Watering jug', 'Water'], [3, 'Washita radish seeds', 'Plant']]) {
        await t.page.keyboard.press('Digit' + (i + 1)); await t.game('step', 1);
        const p = await plate();
        t.expect(p && p.text === name && p.after.includes(v), `slot ${i + 1}: "${p && p.text}" ${p && p.after}`);
      }
      await t.page.keyboard.press('Digit3'); await t.game('step', 1);
      t.expect((await plate()).after.includes('Eat · F'), 'food names Eat and its key');
      await t.shot('w3b08-nameplate');
    },
  },
];
