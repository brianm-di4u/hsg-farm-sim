import { chapter, click, freeField } from './helpers.mjs';

export const tests = [
  {
    name: 'autosave, continue and manual save',
    async run(t) {
      await t.seed(21);
      await t.game('newGame', {});
      const [f] = await freeField(t);
      await t.game('setState', { money: 777, crops: [{ x: f.x, y: f.y, id: 'corn', age: 2, watered: true }] });
      await t.game('act', 'sleepSkip');
      let s = await t.state();
      const want = { day: s.day, money: s.money, crops: s.crops.length, date: s.date };
      await t.reload();
      s = await t.state();
      t.equal(s.scene, 'title', 'reload lands on the title');
      t.expect(!(await t.page.$('.title-menu button[disabled]')), 'Continue enabled');
      t.expect(/Chapter 1/.test(await t.page.textContent('#screen')), 'title shows the saved chapter');
      await click(t, 'continue');
      s = await t.state();
      t.equal(s.day, want.day, 'day restored');
      t.equal(s.money, want.money, 'money restored');
      t.equal(s.crops.length, want.crops, 'crops restored');
      t.equal(s.crops[0].age, 3, 'crop age restored');
      // Manual save from the pause menu.
      await t.game('setState', { money: 4321 });
      await t.game('scene', 'pause');
      await click(t, 'save');
      await t.reload();
      await click(t, 'continue');
      t.equal((await t.state()).money, 4321, 'manual save restored');
    },
  },
  {
    name: 'old save versions migrate',
    async run(t) {
      await chapter(t, 2);
      const raw = await t.game('act', 'rawSave');
      const o = JSON.parse(raw || '{}');
      const st = o.state || (await t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovApp.gm.S))));
      // Build a v0-style save: money was `gold`, chapter was `era`, no almanac.
      const v0 = { ...st, v: 0, gold: 999, era: st.ch };
      delete v0.money; delete v0.ch; delete v0.almanac; delete v0.chaptersReached;
      const r = await t.game('act', 'loadRaw', JSON.stringify({ v: 0, state: v0 }));
      t.equal(r, true, 'v0 save loads');
      const s = await t.state();
      t.equal(s.money, 999, 'gold became money');
      t.equal(s.ch, 2, 'era became the chapter');
      t.equal(s.almanac, 0, 'almanac added');
      const bad = await t.game('act', 'loadRaw', JSON.stringify({ v: 1, state: { ch: 9 } }));
      t.expect(typeof bad === 'string', `a broken save is rejected with a message (${bad})`);
    },
  },
  {
    name: 'storage blocked',
    initScript: () => {
      const no = () => { throw new Error('storage blocked'); };
      Object.defineProperty(window, 'localStorage', { get: no, configurable: true });
    },
    async run(t) {
      let s = await t.state();
      t.equal(s.storageOK, false, 'storage detected as blocked');
      t.expect(/unavailable/.test(await t.page.textContent('#screen')), 'title explains saving is unavailable');
      await t.seed(4);
      await t.game('newGame', {});
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.day, 1, 'the game still plays');
      await t.game('scene', 'pause');
      t.expect(await t.page.$('[data-act="save"][disabled]'), 'Save button disabled');
      await t.game('scene', 'settings');
      await click(t, 'text', '1.25');
      t.equal((await t.state()).settings.text, 1.25, 'settings still apply');
    },
  },
  {
    name: 'determinism',
    async run(t) {
      const runOnce = async () => {
        await t.seed(99);
        await t.game('newGame', { paused: true });
        const [f] = await freeField(t);
        await t.game('act', 'teleport', f.x, f.y - 1, 'down');
        await t.game('act', 'select', 0); await t.game('act', 'use');
        await t.game('act', 'selectItem', 'seed:corn'); await t.game('act', 'use');
        await t.page.keyboard.down('ArrowRight'); await t.game('step', 37); await t.page.keyboard.up('ArrowRight');
        await t.game('step', 900);
        for (let i = 0; i < 4; i++) await t.game('act', 'sleepSkip');
        await t.game('act', 'goto', 'creek', 'right');
        await t.game('act', 'selectItem', 'rod');
        await t.game('act', 'use'); await t.game('step', 300);
        const s = await t.state();
        return JSON.stringify({ p: s.player, w: s.weather, f: s.forage, c: s.crops, n: s.npcs.map((n) => [n.x, n.y]), m: s.money, e: s.energy, fish: s.fishing, inv: s.inv });
      };
      const a = await runOnce();
      const b = await runOnce();
      t.equal(a, b, 'same seed and same inputs give the same state');
    },
  },
  {
    name: 'newer-version save lock and cross-tab guard',
    async run(t) {
      // Seed a save written by a newer game version (v: 99) and reload.
      const rawV99 = JSON.stringify({
        v: 99,
        savedAt: 1700000000000,
        state: { v: 99, seed: 7, ch: 3, day: 12, time: 480, money: 5432, energy: 90, player: { x: 10, y: 12, face: 'down' }, inv: [], soil: {}, crops: {}, objs: {}, npcs: {}, quests: {} },
      });
      await t.page.evaluate((raw) => localStorage.setItem('vov-farm-save', raw), rawV99);
      await t.reload();
      let s = await t.state();
      t.equal(s.scene, 'title', 'lands on title with v:99 save present');
      t.equal(s.saveReadOnly, true, 'v:99 save latches saveReadOnly');
      t.equal(s.saveReadOnlyReason, 'newer-version', 'read-only reason is newer-version');
      t.expect(await t.page.$('.title-menu button[disabled]'), 'Continue disabled for unreadable v:99 save');
      const titleTxt = await t.page.textContent('#screen');
      t.expect(/newer version/i.test(titleTxt) && /will not overwrite/i.test(titleTxt), `title shows newer-version notice (${titleTxt.slice(0, 120)})`);
      await t.checkLayout();
      await t.shot('68-newer-save-title');

      // Direct parse/loadRaw rejects v:99 with a typed error message.
      const rawErr = await t.game('act', 'loadRaw', rawV99);
      t.expect(typeof rawErr === 'string' && /99|newer version/i.test(rawErr), `loadRaw rejects v:99 (${rawErr})`);

      // Playing a new game, sleeping, opening pause, attempting manual save, and quitting to title must NEVER overwrite SAVE_KEY.
      await t.game('newGame', { seed: 42 });
      s = await t.state();
      t.expect(s.toasts.some((x) => /newer version/i.test(x)), 'toast announces newer-version read-only mode on new game');
      await t.game('setState', { money: 123 });
      await t.game('act', 'sleepSkip');
      await t.game('scene', 'pause');
      t.expect(await t.page.$('[data-act="save"][disabled]'), 'Pause Save button disabled in read-only mode');
      const pauseTxt = await t.page.textContent('#screen');
      t.expect(/newer version/i.test(pauseTxt) && /will not overwrite/i.test(pauseTxt), 'Pause panel displays newer-version notice');
      await t.checkLayout();
      await t.shot('68b-newer-save-pause');
      const saved = await t.game('act', 'save');
      t.equal(saved, false, 'manual save returns false when read-only');
      await t.game('scene', 'title');
      const afterV99 = await t.page.evaluate(() => localStorage.getItem('vov-farm-save'));
      t.equal(afterV99, rawV99, 'v:99 save payload remains byte-for-byte untouched');

      // Part 2: Cross-tab storage event overwrite guard.
      await t.page.evaluate(() => localStorage.removeItem('vov-farm-save'));
      await t.reload();
      await t.game('newGame', { seed: 12 });
      await t.game('setState', { money: 321 });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.saveReadOnly, false, 'fresh session is writable before cross-tab update');
      const otherRaw = await t.page.evaluate(() => {
        const cur = JSON.parse(localStorage.getItem('vov-farm-save'));
        cur.state.money = 8888;
        const txt = JSON.stringify(cur);
        localStorage.setItem('vov-farm-save', txt);
        window.dispatchEvent(new StorageEvent('storage', { key: 'vov-farm-save', newValue: txt }));
        return txt;
      });
      await t.waitFrames(2);
      s = await t.state();
      t.equal(s.saveReadOnly, true, 'cross-tab storage event latches saveReadOnly');
      t.equal(s.saveReadOnlyReason, 'other-tab', 'read-only reason is other-tab');
      // W6-S6-05: the player is asked (Reload or Overwrite) instead of only told by a toast
      t.equal(s.modal, 'tabconflict', 'the cross-tab update opens the Reload / Overwrite prompt');
      await t.game('setState', { money: 111 });
      await t.game('act', 'sleepSkip');
      t.equal(await t.game('act', 'save'), false, 'save blocked after cross-tab update');
      await t.game('scene', 'title');
      const afterTab = await t.page.evaluate(() => localStorage.getItem('vov-farm-save'));
      t.equal(afterTab, otherRaw, 'other tab save remains untouched after sleep and quit-to-title');
      await t.page.evaluate(() => localStorage.removeItem('vov-farm-save'));
    },
  },
  {
    name: 'new game overwrite confirmation and isolated chapter replay',
    async run(t) {
      // Create a Chapter 3 Story save with distinctive state and reached chapters [1, 2, 3].
      await t.page.evaluate(() => {
        localStorage.removeItem('vov-farm-save');
        localStorage.removeItem('vov-farm-replay');
      });
      await t.seed(31);
      await t.game('scene', { era: 3, money: 2345 });
      await t.game('setState', { day: 4, chaptersReached: [1, 2, 3] });
      await t.game('act', 'save');

      // Go to Title and snapshot Story save before testing New game confirmation and Chapter Select.
      await t.game('scene', 'title');
      const storyBefore = await t.page.evaluate(() => localStorage.getItem('vov-farm-save'));
      t.expect(!!storyBefore, 'story save exists before testing Title and Chapter Select');
      await click(t, 'newgame');
      let s = await t.state();
      t.equal(s.modal, 'confirmnew', 'New game opens Replace saved game? confirmation modal');
      const confirmTxt = await t.page.textContent('#screen');
      t.expect(/Replace saved game\?/i.test(confirmTxt) && /Chapter 3/.test(confirmTxt) && /2,345/.test(confirmTxt) && /reached chapters/i.test(confirmTxt), `confirmation summarizes save and reached chapters (${confirmTxt.slice(0, 140)})`);
      const focusedAct = await t.page.evaluate(() => document.activeElement && document.activeElement.dataset && document.activeElement.dataset.act);
      t.equal(focusedAct, 'close', 'Cancel button has default focus on confirmation modal');
      await t.checkLayout();
      await t.shot('68c-confirm-newgame');

      // Cancelling returns to Title and leaves Story save byte-for-byte untouched.
      await click(t, 'close');
      s = await t.state();
      t.equal(s.scene, 'title', 'Cancel returns to Title');
      t.equal(await t.page.evaluate(() => localStorage.getItem('vov-farm-save')), storyBefore, 'Story save untouched after Cancel');

      // Chapter select starts Chapter 2 immediately (no blocking modal) in isolated vov-farm-replay.
      await click(t, 'open', 'chapters');
      const chTxt = await t.page.textContent('#screen');
      t.expect(/separate replay|untouched/i.test(chTxt), 'Chapter select explains replay slot isolation');
      await click(t, 'chapter', '2');
      s = await t.state();
      t.equal(s.scene, 'game', 'Chapter select launches immediately without blocking modal');
      t.equal(s.ch, 2, 'Chapter select starts Chapter 2');
      t.equal(s.saveMode, 'replay', 'Chapter select runs in replay saveMode');
      t.equal(await t.page.evaluate(() => localStorage.getItem('vov-farm-save')), storyBefore, 'Chapter select launch leaves Story save untouched');
      t.expect(!!(await t.page.evaluate(() => localStorage.getItem('vov-farm-replay'))), 'Chapter select writes to vov-farm-replay');

      // Playing, sleeping, manually saving, and returning to Title only updates vov-farm-replay.
      await t.game('setState', { money: 888 });
      await t.game('act', 'sleepSkip');
      await t.game('scene', 'pause');
      const pauseTxt = await t.page.textContent('#screen');
      t.expect(/replay/i.test(pauseTxt), 'Pause screen identifies replay session');
      await click(t, 'save');
      await t.game('scene', 'title');
      t.equal(await t.page.evaluate(() => localStorage.getItem('vov-farm-save')), storyBefore, 'Story save remains byte-for-byte untouched after replay sleep/save/quit');
      const replayRaw = await t.page.evaluate(() => localStorage.getItem('vov-farm-replay'));
      t.expect(!!replayRaw && JSON.parse(replayRaw).state.ch === 2 && JSON.parse(replayRaw).state.money === 888, 'vov-farm-replay holds updated Chapter 2 replay state');
      t.expect(await t.page.$('[data-act="continuereplay"]'), 'Title shows Resume replay button');
      await t.checkLayout();
      await t.shot('68d-title-with-replay');

      // Resume replay restores replay state; Continue restores untouched Story state.
      await click(t, 'continuereplay');
      s = await t.state();
      t.equal(s.ch, 2, 'Resume replay restores Chapter 2');
      t.equal(s.money, 888, 'Resume replay restores replay money');
      t.equal(s.saveMode, 'replay', 'Resume replay stays in replay mode');
      await t.game('scene', 'title');
      await click(t, 'continue');
      s = await t.state();
      t.equal(s.ch, 3, 'Continue restores untouched Story Chapter 3');
      t.equal(s.money, 2345, 'Continue restores untouched Story money');
      t.equal(s.saveMode, 'story', 'Continue runs in story mode');

      // Confirming New game replaces Story save while preserving chaptersReached (CD-WF0-07).
      await t.game('scene', 'title');
      await click(t, 'newgame');
      await click(t, 'confirmnew');
      s = await t.state();
      t.equal(s.ch, 1, 'confirmed New game starts Chapter 1');
      t.equal(s.saveMode, 'story', 'confirmed New game runs in story mode');
      const replaced = JSON.parse(await t.page.evaluate(() => localStorage.getItem('vov-farm-save')));
      t.equal(replaced.state.ch, 1, 'Story save replaced with Chapter 1');
      t.expect([1, 2, 3].every((c) => replaced.state.chaptersReached.includes(c)), 'chaptersReached [1, 2, 3] preserved across New game');

      await t.page.evaluate(() => {
        localStorage.removeItem('vov-farm-save');
        localStorage.removeItem('vov-farm-replay');
      });
    },
  },
];
