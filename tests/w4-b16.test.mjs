// W4-B16 (wave 4, WF-5 ux_architecture), items W5-P-N04 and W5-S1-05.
// W5-P-N04: Ship 1 in the shipping bin and Move 1 / Shift+Click in the chest were built by W3-B06 (114addd, 5ebd380).
//   This file pins what they must never do: Ship 1 pays exactly one item's price overnight, and a split move never
//   loses or duplicates an item, at stack sizes 1, 2 and 99 and with a full chest or a full pack.
// W5-S1-05: Settings splits Sound into labelled Mute / Volume / Ambience sub-rows (the data-act="mute" and "vol"
//   buttons unchanged) and Assists into Fishing window / HUD contrast; a Graphics choice that waits for a reload shows
//   an inline Reload to apply (the game is saved first); Pause's quit button says when quitting does not save; Help
//   describes the controls the game has now.
// Nothing here is random, and every wait is on state, never on time (rulings 9 and 13).
import { chapter } from './helpers.mjs';

const S = (t, f, a) => t.page.evaluate(f, a);
// Click a control; the handler runs inside the click, so the state is read straight after.
const press = async (t, act, arg, mods) => {
  const sel = arg != null ? `#screen [data-act="${act}"][data-arg="${arg}"]` : `#screen [data-act="${act}"]`;
  await t.page.click(sel, mods ? { modifiers: mods } : undefined);
};
// How many of an item the pack, the chest and the bin hold.
const where = (t, id) => S(t, (id) => {
  const s = window.__vovApp.gm.S, sum = (a) => a.reduce((n, x) => n + (x && x.id === id ? x.n : 0), 0);
  return { pack: sum(s.inv), chest: sum(s.chest), bin: sum(s.bin) };
}, id);
const total = (w) => w.pack + w.chest + w.bin;

export const tests = [
  {
    name: 'W5-P-N04 bin: Ship 1 at stack sizes 1, 2 and 99 moves exactly one, and the night pays exactly one item',
    async run(t) {
      await chapter(t, 1, { setup: { inv: [{ id: 'hoe' }, { id: 'radish', n: 1 }, { id: 'beans', n: 2 }, { id: 'corn', n: 99 }] } });
      await t.game('scene', 'bin');
      t.expect(/Ship sends the whole stack and Ship 1 sends one/.test(await t.page.textContent('#screen')), 'the bin note names both buttons');
      // Size 1: no Ship 1 (Ship already sends the one item).
      t.expect(!(await t.page.$('#screen [data-act="ship1"][data-arg="1"]')), 'a single radish has no Ship 1');
      t.expect(await t.page.$('#screen [data-act="ship"][data-arg="1"]'), 'but has Ship');
      // Size 2: Ship 1 leaves one, and the button goes with the stack of one.
      await press(t, 'ship1', 2);
      let w = await where(t, 'beans');
      t.equal(JSON.stringify(w), JSON.stringify({ pack: 1, chest: 0, bin: 1 }), 'Ship 1 on 2 beans: 1 in the pack, 1 in the bin');
      t.expect(!(await t.page.$('#screen [data-act="ship1"][data-arg="2"]')), 'one bean left: no Ship 1');
      await press(t, 'unship', 0);
      t.equal(total(await where(t, 'beans')), 2, 'Take back returns it: still 2 beans');
      t.equal((await where(t, 'beans')).bin, 0, 'and the bin is empty');
      // Size 99: Ship 1 twice tops up one bin stack, never a whole stack.
      await press(t, 'ship1', 3);
      await press(t, 'ship1', 3);
      w = await where(t, 'corn');
      t.equal(JSON.stringify(w), JSON.stringify({ pack: 97, chest: 0, bin: 2 }), 'two Ship 1 on 99 corn: 97 in the pack, 2 in the bin');
      t.equal(await S(t, () => window.__vovApp.gm.S.bin.length), 1, 'one bin row for the two corn');
      await t.shot('w4b16-bin');
      await t.checkLayout();
      await press(t, 'unship', 0);
      t.equal(JSON.stringify(await where(t, 'corn')), JSON.stringify({ pack: 99, chest: 0, bin: 0 }), 'Take back returns both');
      // One corn shipped overnight pays exactly the price its row shows.
      const rowEach = await t.page.evaluate(() => {
        const b = document.querySelector('#screen [data-act="ship1"][data-arg="3"]');
        const m = b && b.closest('.li').textContent.match(/\$([\d,]+) each/);
        return m ? +m[1].replace(/,/g, '') : null;
      });
      t.expect(rowEach > 0, `the corn row shows its price each ($${rowEach})`);
      await press(t, 'ship1', 3);
      const before = await S(t, () => { const s = window.__vovApp.gm.S; return { money: s.money, earned: s.chapterEarned }; });
      await t.game('act', 'sleep');
      const after = await S(t, () => { const s = window.__vovApp.gm.S; return { money: s.money, earned: s.chapterEarned, sum: s.summary, shipped: s.cstats.shipped.corn || 0 }; });
      const line = after.sum.shipped;
      t.equal(JSON.stringify(line), JSON.stringify([{ id: 'corn', n: 1, each: rowEach, total: rowEach }]), 'the Morning Summary lists one corn at its price');
      t.equal(after.sum.total, rowEach, `the night's shipping total is one corn ($${after.sum.total})`);
      t.equal(after.money - before.money, rowEach + after.sum.rent, `money rises by exactly one corn (${after.money - before.money})`);
      t.equal(after.earned - before.earned, rowEach + after.sum.rent, 'and so does the chapter purse');
      t.equal(after.shipped, 1, 'one corn counts as shipped');
      t.equal((await where(t, 'corn')).pack, 98, '98 corn are still in the pack');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-P-N04 chest: Move 1 and Shift+Click never lose or duplicate an item (sizes 1, 2, 99, full chest, full pack)',
    async run(t) {
      await chapter(t, 1, { setup: { inv: [{ id: 'hoe' }, { id: 'stone', n: 1 }, { id: 'wood', n: 2 }, { id: 'hay', n: 99 }] } });
      await t.game('scene', 'chest');
      const ids = ['stone', 'wood', 'hay'];
      const snap = async () => Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await where(t, id)])));
      const kept = (a, b, label) => { for (const id of ids) t.equal(total(b[id]), total(a[id]), `${label}: ${id} total unchanged (${total(b[id])})`); };
      // Move 1 into the chest at sizes 1, 2 and 99, then Shift+Click each back.
      await press(t, 'move1');
      t.equal(await t.page.getAttribute('#screen [data-act="move1"]', 'aria-pressed'), 'true', 'Move 1 is on');
      let a = await snap();
      for (const [slot, id, n] of [[1, 'stone', 1], [2, 'wood', 2], [3, 'hay', 99]]) {
        await press(t, 'pslot', slot);
        const w = await where(t, id);
        t.equal(JSON.stringify([w.pack, w.chest]), JSON.stringify([n - 1, 1]), `Move 1 on a stack of ${n} ${id}: ${n - 1} stay, 1 goes in`);
      }
      kept(a, await snap(), 'Move 1 into the chest');
      await press(t, 'move1');
      t.equal(await t.page.getAttribute('#screen [data-act="move1"]', 'aria-pressed'), 'false', 'Move 1 is off');
      const cslot = (id) => S(t, (id) => window.__vovApp.gm.S.chest.findIndex((c) => c && c.id === id), id);
      for (const id of ids) await press(t, 'cslot', await cslot(id), ['Shift']);
      const back = await snap();
      t.equal(JSON.stringify(ids.map((id) => back[id].pack)), JSON.stringify([1, 2, 99]), 'Shift+Click brings each one back');
      t.equal(JSON.stringify(ids.map((id) => back[id].chest)), JSON.stringify([0, 0, 0]), 'and the chest is empty again');
      // Shift+Click from the pack moves one of 99 and the whole stack click moves the rest onto the same chest stack.
      await press(t, 'pslot', 3, ['Shift']);
      await press(t, 'pslot', 3);
      t.equal(JSON.stringify(await where(t, 'hay')), JSON.stringify({ pack: 0, chest: 99, bin: 0 }), 'one hay then the other 98: one chest stack of 99');
      t.equal(await S(t, () => window.__vovApp.gm.S.chest.filter((c) => c && c.id === 'hay').length), 1, 'in one chest slot');
      await press(t, 'cslot', await cslot('hay'));
      // A full chest: every slot holds 99 hay, so nothing goes in, by Move 1, Shift+Click or a whole-stack click.
      await S(t, () => { const s = window.__vovApp.gm.S; s.chest = s.chest.map(() => ({ id: 'hay', n: 99 })); });
      await t.game('act', 'closeAll');
      await t.game('scene', 'chest');
      a = await snap();
      await press(t, 'move1');
      for (const slot of [1, 2, 3]) await press(t, 'pslot', slot);
      await press(t, 'move1');
      for (const slot of [1, 2, 3]) await press(t, 'pslot', slot, ['Shift']);
      for (const slot of [1, 2, 3]) await press(t, 'pslot', slot);
      let b = await snap();
      kept(a, b, 'full chest');
      t.equal(JSON.stringify(ids.map((id) => b[id].pack)), JSON.stringify([1, 2, 99]), 'a full chest takes nothing from the pack');
      t.expect((await t.state()).toasts.some((x) => /chest is full/.test(x)), 'and says the chest is full');
      // A full pack: 23 slots of 99 stone beside the hoe, so a chest item has nowhere to go.
      await S(t, () => {
        const s = window.__vovApp.gm.S;
        s.inv = s.inv.map((_, i) => (i ? { id: 'stone', n: 99 } : { id: 'hoe', n: 1 }));
        s.chest = s.chest.map(() => null); s.chest[0] = { id: 'wood', n: 2 }; s.chest[1] = { id: 'hay', n: 99 }; s.chest[2] = { id: 'stone', n: 1 };
      });
      await t.game('act', 'closeAll');
      await t.game('scene', 'chest');
      a = await snap();
      await press(t, 'move1');
      await press(t, 'cslot', 0);
      await press(t, 'cslot', 1);
      await press(t, 'move1');
      await press(t, 'cslot', 0, ['Shift']);
      await press(t, 'cslot', 1);
      b = await snap();
      kept(a, b, 'full pack');
      t.equal(JSON.stringify([b.wood.chest, b.hay.chest]), JSON.stringify([2, 99]), 'a full pack takes nothing from the chest');
      t.expect((await t.state()).toasts.some((x) => /Pack is full/.test(x)), 'and says the pack is full');
      // A full pack with room on a matching stack: one stone tops it up, and the rest of the chest stays.
      await S(t, () => { window.__vovApp.gm.S.inv[5].n = 98; });
      await t.game('act', 'closeAll');
      await t.game('scene', 'chest');
      a = await snap();
      await press(t, 'cslot', 2, ['Shift']);
      b = await snap();
      kept(a, b, 'full pack with room on a stack');
      t.equal(JSON.stringify([b.stone.chest, await S(t, () => window.__vovApp.gm.S.inv[5].n)]), JSON.stringify([0, 99]), 'the chest stone tops up the pack stack of 98');
      await t.shot('w4b16-chest-split');
      await t.checkLayout();
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S1-05 Settings: labelled Mute, Volume and Ambience sub-rows; Fishing window and HUD contrast sub-rows',
    async run(t) {
      await chapter(t, 1);
      await t.game('scene', 'settings');
      const groups = await t.page.$$eval('#screen .setrow[role="group"]', (gs) => gs.map((g) => ({
        label: g.getAttribute('aria-label'), shown: g.querySelector('.sl').textContent,
        btns: [...g.querySelectorAll('.tabs button')].map((b) => `${b.dataset.act}:${b.dataset.arg}:${b.textContent}`),
        tops: [...g.querySelectorAll('.tabs button')].map((b) => Math.round(b.getBoundingClientRect().top)),
        right: Math.max(...[...g.children].map((c) => c.getBoundingClientRect().right)), panelRight: g.closest('.panel').getBoundingClientRect().right,
      })));
      t.equal(groups.map((g) => g.label).join(' | '), 'Mute | Volume | Ambience | Fishing window | HUD contrast', 'five labelled sub-rows in order');
      for (const g of groups) {
        t.equal(g.shown, g.label, `${g.label}: the label is shown on screen`);
        t.expect(g.tops.every((y) => y === g.tops[0]), `${g.label}: its choices sit on one line (${g.tops})`);
        t.expect(g.right <= g.panelRight, `${g.label}: inside the panel (${g.right} <= ${g.panelRight})`);
      }
      const by = Object.fromEntries(groups.map((g) => [g.label, g.btns.join(', ')]));
      t.equal(by.Mute, 'mute:off:Sound on, mute:on:Muted', 'Mute keeps its two data-act="mute" buttons');
      t.equal(by.Volume, 'vol:0.25:Quiet, vol:0.5:Normal, vol:1:Loud', 'Volume keeps its three data-act="vol" buttons');
      t.equal(by.Ambience, 'amb:0:Off, amb:0.5:Soft, amb:1:Full', 'Ambience: Off, Soft, Full');
      t.equal(by['Fishing window'], 'assist:on:Wider, assist:off:Normal', 'Fishing window: Wider, Normal');
      t.equal(by['HUD contrast'], 'contrast:on:High, contrast:off:Standard', 'HUD contrast: High, Standard');
      const pressed = () => t.page.$$eval('#screen .setrow[role="group"] [aria-pressed="true"]', (b) => b.map((x) => x.dataset.act + ':' + x.dataset.arg).join(' '));
      t.equal(await pressed(), 'mute:off vol:0.5 amb:0.5 assist:off contrast:off', 'defaults: Sound on, Normal, Soft, Normal window, Standard HUD');
      await t.shot('w4b16-settings');
      await t.checkLayout();
      // The Graphics row with its Reload to apply, at this viewport.
      await t.page.click('#screen [data-act="gfx"][data-arg="simple"]');
      await t.page.$eval('#screen [data-act="gfxreload"]', (b) => b.scrollIntoView({ block: 'center' }));
      await t.shot('w4b16-settings-gfx');
      await t.checkLayout();
      await t.page.click('#screen [data-act="gfx"][data-arg="pixel"]');
      // Each sub-row sets only its own setting.
      await t.page.click('#screen [data-act="assist"][data-arg="on"]');
      let s = (await t.state()).settings;
      t.expect(s.assist === true && s.contrast === false, 'Wider sets the fishing window only');
      await t.page.click('#screen [data-act="contrast"][data-arg="on"]');
      s = (await t.state()).settings;
      t.expect(s.assist === true && s.contrast === true, 'High sets HUD contrast only');
      await t.page.click('#screen [data-act="amb"][data-arg="1"]');
      t.equal(await pressed(), 'mute:off vol:0.5 amb:1 assist:on contrast:on', 'the pressed choices follow');
      // Persisted, and an older settings record without ambVol reads as Soft with its other values kept.
      await t.reload();
      s = (await t.state()).settings;
      t.expect(s.ambVol === 1 && s.assist && s.contrast, 'Ambience Full, Wider and High survive a reload');
      await t.page.evaluate(() => localStorage.setItem('vov-farm-settings', JSON.stringify({ text: 1.25, motion: 'reduced', mute: true, volume: 1, assist: true })));
      await t.reload();
      s = (await t.state()).settings;
      t.equal(JSON.stringify([s.ambVol, s.text, s.motion, s.mute, s.volume, s.assist, s.contrast, s.gfx]), JSON.stringify([0.5, 1.25, 'reduced', true, 1, true, false, 'pixel']), 'an older settings record loads unchanged, with Ambience Soft');
    },
  },
  {
    name: 'W5-S1-05 Graphics: an inline Reload to apply while the choice waits; it saves the game, then reloads into it',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { money: 4321 });
      await t.game('scene', 'settings');
      const reloadBtn = () => t.page.$('#screen [data-act="gfxreload"]');
      const status = () => t.page.evaluate(() => [...document.querySelectorAll('#screen p[role="status"]')].map((p) => p.textContent).join(' '));
      t.expect((await t.state()).px != null, 'Pixel graphics on screen');
      t.expect(!(await reloadBtn()), 'no Reload to apply while the choice matches the screen');
      await t.page.click('#screen [data-act="gfx"][data-arg="simple"]');
      t.expect(await reloadBtn(), 'Simple chosen: Reload to apply appears');
      t.expect(await t.page.evaluate(() => !!document.querySelector('#screen [data-act="gfxreload"]').closest('.setrow').querySelector('[data-act="gfx"]')), 'in the Graphics row');
      t.equal(await status(), 'Simple graphics after a reload. Your game is saved first.', 'the note says what happens');
      t.expect(!(await t.state()).toasts.some((x) => /reload/i.test(x)), 'no transient toast stands in for it');
      t.equal((await t.state()).modal, 'settings', 'nothing blocks: Settings stays open');
      await t.shot('w4b16-settings-reload');
      await t.checkLayout();
      await t.page.click('#screen [data-act="gfx"][data-arg="pixel"]');
      t.expect(!(await reloadBtn()) && !(await status()), 'back to Pixel: the button and note go');
      await t.page.click('#screen [data-act="gfx"][data-arg="simple"]');
      await Promise.all([t.page.waitForEvent('load'), t.page.click('#screen [data-act="gfxreload"]')]);
      await t.page.waitForFunction(() => !!window.__game, null, { timeout: 10000 });
      let s = await t.state();
      t.expect(s.px == null && s.settings.gfx === 'simple', 'the page came back in Simple graphics');
      const saved = JSON.parse(await t.game('act', 'rawSave'));
      t.equal(saved.state.money, 4321, 'the game was saved before the reload');
      // From the Title (no game on screen) the note just says a reload applies it.
      await t.game('scene', 'settings');
      t.expect(!(await reloadBtn()), 'Simple on screen and chosen: no button');
      await t.page.click('#screen [data-act="gfx"][data-arg="pixel"]');
      t.equal(await status(), 'Pixel graphics after a reload.', 'on the Title the note has no save to mention');
      await Promise.all([t.page.waitForEvent('load'), t.page.click('#screen [data-act="gfxreload"]')]);
      await t.page.waitForFunction(() => !!window.__game, null, { timeout: 10000 });
      s = await t.state();
      t.expect(s.px != null && s.settings.gfx === 'pixel', 'and back in Pixel graphics');
    },
  },
  {
    name: 'W5-S1-05 Pause names what quitting does: Save and quit, Save replay, or Quit to title (not saved)',
    viewports: ['desktop'],
    async run(t) {
      const quit = async () => { await t.game('scene', 'pause'); const q = await t.page.textContent('#screen [data-act="title"]'); await t.game('act', 'closeAll'); return q; };
      await t.seed(5);
      await t.game('newGame', { paused: true });
      t.equal(await quit(), 'Save and quit to title', 'a story game saves on the way out');
      await t.page.evaluate(() => { const a = window.__vovApp; a.saveReadOnly = true; a.saveReadOnlyReason = 'other-tab'; });
      t.equal(await quit(), 'Quit to title (not saved)', 'open in another tab: says it will not save');
      await t.page.evaluate(() => { const a = window.__vovApp; a.saveReadOnly = false; a.saveReadOnlyReason = null; });
      await t.game('newGame', { replay: true, paused: true });
      t.equal(await quit(), 'Save replay & return to title', 'a replay saves to its own slot');
    },
  },
  {
    name: 'W5-S1-05 storage blocked: Quit to title (not saved), Ambience Soft, and no Reload button that cannot keep the choice',
    initScript: () => {
      const no = () => { throw new Error('storage blocked'); };
      Object.defineProperty(window, 'localStorage', { get: no, configurable: true });
    },
    async run(t) {
      await t.seed(4);
      await t.game('newGame', { paused: true });
      t.equal((await t.state()).storageOK, false, 'storage is blocked');
      await t.game('scene', 'pause');
      t.equal(await t.page.textContent('#screen [data-act="title"]'), 'Quit to title (not saved)', 'the quit button says it will not save');
      t.expect(/storage blocked/.test(await t.page.textContent('#screen')), 'and the note says why');
      await t.shot('w4b16-pause-blocked');
      await t.game('act', 'closeAll');
      await t.game('scene', 'settings');
      t.equal((await t.state()).settings.ambVol, 0.5, 'Ambience defaults to Soft without storage');
      await t.page.click('#screen [data-act="gfx"][data-arg="simple"]');
      t.expect(!(await t.page.$('#screen [data-act="gfxreload"]')), 'no Reload to apply: the choice could not survive it');
      t.expect(/Storage is blocked, so Simple graphics can't be kept after a reload\./.test(await t.page.textContent('#screen')), 'the note says so');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S1-05 Help describes the controls, bin and chest the game has now, and follows rebinding',
    async run(t) {
      // The Settings sub-row class never reaches the Title's "Through the Ages" line (.title-wrap .sub).
      t.equal(await t.page.$eval('.title-wrap .sub', (e) => getComputedStyle(e).display), 'block', 'the Title subtitle keeps its block layout');
      await t.game('scene', 'help');
      let help = await t.page.textContent('#screen');
      t.expect(/Controls/.test(help) && /touch pad/i.test(help) && /game content/i.test(help), 'keeps Controls, touch pad and the game-content note');
      const keys = await t.page.$$eval('#screen .keys tr', (rs) => Object.fromEntries(rs.map((r) => [r.cells[0].textContent, [...r.cells[1].querySelectorAll('.kbd')].map((k) => k.textContent).join(' ')])));
      t.equal(keys.Hotbar, '1 8 Q R', 'hotbar: 1-8, Q and R');
      t.expect(/mouse wheel/.test(help) && /tap a slot/.test(help), 'and the wheel and a slot tap');
      t.expect(/hold to keep working/.test(help), 'holding Use repeats field work');
      t.equal(keys['In menus'], 'Esc Tab ← →', 'menu keys: Esc, Tab, arrows');
      t.equal(keys['Skip the era wipe'], 'Space Enter', 'the era wipe can be skipped');
      t.expect(/Ship 1/.test(help) && /Ship produce/.test(help) && /Keep delivery-quest items/.test(help), 'the bin: Ship 1, Ship produce and Keep');
      t.expect(/Shift\+Click/.test(help) && /Move 1/.test(help), 'the chest: Shift+Click and Move 1');
      t.expect(/Sleep and finish the story/.test(help), 'Chapter 6 ends with Sleep and finish the story');
      t.expect(!/lift/i.test(help), 'nothing about lifting chests (not in the game yet)');
      await t.shot('w4b16-help');
      await t.checkLayout();
      await t.game('act', 'closeAll');
      // Rebound keys show in Help.
      await t.game('scene', 'settings');
      await t.page.click('#screen [data-act="rebind"][data-arg="prev"]');
      await t.page.keyboard.press('KeyZ');
      t.equal((await t.state()).settings.keys.prev[0], 'KeyZ', 'Previous slot is now Z');
      await t.game('act', 'closeAll');
      await t.game('scene', 'help');
      help = await t.page.$$eval('#screen .keys tr', (rs) => [...rs.find((r) => r.cells[0].textContent === 'Hotbar').cells[1].querySelectorAll('.kbd')].map((k) => k.textContent).join(' '));
      t.equal(help, '1 8 Z Q R', 'Help\'s hotbar row follows the rebinding (Z first, Q kept as the second key)');
      await t.game('act', 'closeAll');
    },
  },
];
