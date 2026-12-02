// W4-B24 (wave 4, WF-6 technical_polish).
// W6-S6-04: every canvas the game reads back with getImageData (the pixel chunks crispify() reads, terrain.js's reused
// low-res bake canvas, the pixel fog sprite) asks for willReadFrequently at its first getContext call (c2dab41), so a
// session logs no Chromium readback warning: from boot (the listener is attached before a reload), on desktop and mobile,
// through the Title vista, all six chapters in fog, a walk across the map and an era wipe.
// W6-S6-05: two tabs never overwrite each other's progress silently. A story save this tab didn't write and that is
// newer (savedAt) than the one it loaded or wrote holds autosave and asks Reload or Overwrite; the storage event asks at
// once. Checked with two real pages in one browser context (shared localStorage), with a write whose event never
// arrives (a page never hears its own writes), with an older save without savedAt, alone, and with storage blocked or full.
// W6-S6-07: the render caches are bounded (W4-B09, d11298e) and the tree variant cells W4-B23 added (0f513cd) live in
// the bounded art cache, cleared at an era turn; the vista vignette cache stays capped at 4 and, keyed by size alone,
// is kept across era turns.
// Every check waits on game state (hooks, the storage latch, the open modal), never on time.
import { chapter } from './helpers.mjs';

const waitArt = (t, page = t.page) => page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
const stored = (page) => page.evaluate(() => localStorage.getItem('vov-farm-save'));
const money = (txt) => JSON.parse(txt).state.money;
const savedAt = (txt) => JSON.parse(txt).savedAt;
// Another tab's newer save written from this page, so no storage event reaches it (as when an event is missed).
const writeOtherTab = (page, m, dt = 60000) => page.evaluate(([m, dt]) => {
  const o = JSON.parse(localStorage.getItem('vov-farm-save'));
  o.savedAt += dt; o.state.money = m;
  const txt = JSON.stringify(o);
  localStorage.setItem('vov-farm-save', txt);
  return txt;
}, [m, dt]);

export const tests = [
  {
    name: 'W6-S6-04 no willReadFrequently readback warning from boot through every chapter, fog, a map walk and an era wipe',
    async run(t) {
      const warnings = [];
      const onConsole = (m) => { if (m.type() === 'warning' || m.type() === 'error') warnings.push(m.text()); };
      t.page.on('console', onConsole);
      try {
        await t.reload(); // boot with the listener attached
        await t.waitForStable(15000);
        await t.waitFrames(4); // the Title vista
        for (const ch of [1, 2, 3, 4, 5, 6]) {
          await chapter(t, ch, { at: 'farmDoor', time: 400, weather: 'fog' });
          await waitArt(t);
          for (const place of ['field', 'bridge', 'town', 'springs', 'creek', 'farmDoor']) {
            if (await t.game('act', 'goto', place)) await t.game('step', 2);
          }
        }
        // an era wipe (Ch 1 -> Ch 2) draws both vistas every frame
        await chapter(t, 1, { at: 'farmDoor', time: 400 });
        await waitArt(t);
        await t.page.evaluate(() => { window.__game.act('completeGoals'); window.__game.act('turnEra'); });
        t.expect((await t.state()).wipe, 'the era wipe is running');
        await t.waitFrames(8);
        await t.game('act', 'endWipe');
        await t.game('act', 'closeAll');
        const r = await t.page.evaluate(() => ({ bakes: window.__vovScene.R.chunkBakes, crisp: (window.__vovScene.R.crispLog || []).length }));
        t.log(`${r.bakes} chunk bakes (${r.crisp} crispified in the last 20), ${warnings.length} console warnings`);
        t.expect(r.bakes > 12 && r.crisp > 5, `the walk read back many chunk canvases (${r.bakes} bakes, ${r.crisp} crispified)`);
        const readback = warnings.filter((w) => /willReadFrequently|getImageData|readback/i.test(w));
        t.equal(readback, [], 'no Canvas2D readback warning');
      } finally {
        t.page.off('console', onConsole);
      }
    },
  },
  {
    name: 'W6-S6-05 two tabs: a newer save from tab B holds tab A\'s autosave and asks; Overwrite writes, Reload loads B\'s progress',
    viewports: ['desktop'],
    async run(t) {
      const A = t.page;
      await t.seed(11);
      await t.game('newGame', { paused: true });
      await t.game('setState', { money: 500 });
      await t.game('act', 'sleepSkip');
      t.equal(money(await stored(A)), 500, 'tab A saved its game');
      // Tab B: the same game in a second page of the same browser (same origin, shared localStorage).
      const B = await A.context().newPage();
      const bErrors = [];
      B.on('pageerror', (e) => bErrors.push(e.message));
      B.on('console', (m) => { if (m.type() === 'error') bErrors.push(m.text()); });
      try {
        await B.goto(A.url(), { waitUntil: 'load' });
        await B.waitForFunction(() => !!window.__game, null, { timeout: 10000 });
        await B.click('[data-act="continue"]');
        await B.evaluate(() => { window.__game.pause(); window.__game.act('closeAll'); window.__game.setState({ money: 7777 }); window.__game.act('sleepSkip'); });
        const bSave = await stored(B);
        t.equal(money(bSave), 7777, 'tab B saved newer progress');
        // Tab A hears it at once: autosave pauses and the prompt opens.
        await A.waitForFunction(() => window.__vovApp.saveReadOnlyReason === 'other-tab' && window.__vovApp.ui.modal === 'tabconflict', null, { timeout: 10000 });
        const txt = await A.textContent('#screen');
        t.expect(/Saved in another tab/.test(txt) && /Autosave is paused/.test(txt), `tab A asks (${txt.replace(/\s+/g, ' ').slice(0, 120)})`);
        t.equal(await A.evaluate(() => [...document.querySelectorAll('#screen button')].map((b) => b.textContent.trim())), ['Reload', 'Overwrite'], 'the prompt offers Reload and Overwrite');
        await t.shot('w4-b24-tab-conflict');
        // Tab A's next autosave is held: B's save stays, and the prompt is back after the sleep closed it.
        await t.game('setState', { money: 123 });
        await t.game('act', 'sleepSkip');
        t.equal(await stored(A), bSave, 'tab A\'s next autosave did not overwrite tab B\'s save');
        t.equal((await t.state()).modal, 'tabconflict', 'and it asks again');
        // Overwrite: tab A's game is written over B's.
        const aMoney = await A.evaluate(() => window.__vovApp.gm.S.money);
        await A.click('[data-act="taboverwrite"]');
        const aSave = await stored(A);
        t.equal(money(aSave), aMoney, 'Overwrite saved tab A\'s game');
        t.expect(savedAt(aSave) >= savedAt(bSave), 'with a newer savedAt');
        let s = await t.state();
        t.expect(!s.saveReadOnly && s.modal !== 'tabconflict', 'tab A saves again and the prompt is gone');
        t.expect(s.toasts.includes('Game saved.'), 'tab A says it saved');
        // Now tab B holds and asks; Reload loads tab A's progress there.
        await B.waitForFunction(() => window.__vovApp.saveReadOnlyReason === 'other-tab' && window.__vovApp.ui.modal === 'tabconflict', null, { timeout: 10000 });
        t.equal(await stored(B), aSave, 'tab B did not write');
        await B.click('[data-act="tabreload"]');
        const b = await B.evaluate(() => ({ money: window.__vovApp.gm.S.money, day: window.__vovApp.gm.S.day, ro: window.__vovApp.saveReadOnly, modal: window.__vovApp.ui.modal }));
        t.equal(b.money, aMoney, 'Reload loaded the newer save in tab B');
        t.expect(!b.ro && b.modal !== 'tabconflict', 'tab B saves again');
        // Tab B carries on alone: its own saves never ask.
        await B.evaluate(() => { window.__game.act('closeAll'); window.__game.act('sleepSkip'); window.__game.act('sleepSkip'); });
        const b2 = await stored(B);
        t.expect(b2 !== aSave && savedAt(b2) >= savedAt(aSave), 'tab B saved twice more');
        t.expect(await B.evaluate(() => window.__vovApp.ui.modal !== 'tabconflict' && !window.__vovApp.saveReadOnly), 'tab B never asked about its own saves');
        t.equal(bErrors, [], 'tab B logged no errors');
      } finally {
        await B.close();
      }
    },
  },
  {
    name: 'W6-S6-05 a newer save whose storage event never came is not overwritten; a save without savedAt saves as before',
    viewports: ['desktop'],
    async run(t) {
      await t.seed(5);
      await t.game('newGame', { paused: true });
      const other = await writeOtherTab(t.page, 4242);
      t.equal((await t.state()).saveReadOnly, false, 'no storage event reached this page');
      await t.game('act', 'sleepSkip');
      let s = await t.state();
      t.equal(await stored(t.page), other, 'the autosave held: the newer save is untouched');
      t.equal([s.saveReadOnlyReason, s.modal], ['other-tab', 'tabconflict'], 'autosave paused and the prompt is open');
      // Pause says the game will not save and offers no Save now
      await t.game('act', 'closeAll');
      await t.game('scene', 'pause');
      t.expect(await t.page.$('[data-act="save"][disabled]'), 'Pause: Save now is off');
      t.equal(await t.page.textContent('#screen [data-act="title"]'), 'Quit to title (not saved)', 'Pause: quitting says it will not save');
      await t.game('act', 'closeAll');
      await t.game('act', 'save');
      t.equal((await t.state()).modal, 'tabconflict', 'a held save asks again');
      await t.page.click('[data-act="tabreload"]');
      s = await t.state();
      t.equal(s.money, 4242, 'Reload plays on from the newer save');
      t.expect(!s.saveReadOnly && s.modal !== 'tabconflict', 'and autosave is back on');
      await t.game('act', 'closeAll');
      await t.game('act', 'sleepSkip');
      const next = await stored(t.page);
      t.expect(next !== other && money(next) === 4242, 'the next autosave writes');
      // An older build's save (no savedAt) is no evidence of another tab: it loads and saves as before.
      await t.page.evaluate(() => { const o = JSON.parse(localStorage.getItem('vov-farm-save')); delete o.savedAt; o.state.money = 3131; localStorage.setItem('vov-farm-save', JSON.stringify(o)); });
      await t.reload();
      await t.page.click('[data-act="continue"]');
      await t.game('pause');
      await t.game('act', 'closeAll');
      t.equal((await t.state()).money, 3131, 'the save without savedAt loaded');
      await t.game('setState', { money: 999 });
      await t.game('act', 'sleepSkip');
      const after = await stored(t.page);
      t.equal(money(after), 999, 'and saves normally');
      t.expect(typeof savedAt(after) === 'number', 'now with a savedAt');
      s = await t.state();
      t.expect(!s.saveReadOnly && s.modal !== 'tabconflict', 'no prompt');
      // Mid-game, an older build's save without savedAt and without an event is saved over as before (no evidence).
      await t.page.evaluate(() => { const o = JSON.parse(localStorage.getItem('vov-farm-save')); delete o.savedAt; o.state.money = 55; localStorage.setItem('vov-farm-save', JSON.stringify(o)); });
      await t.game('act', 'sleepSkip');
      t.expect(money(await stored(t.page)) !== 55 && !(await t.state()).saveReadOnly, 'a save without savedAt is saved over');
    },
  },
  {
    name: 'W6-S6-05 one tab alone never sees the prompt (autosaves, Save now, an era turn, Title and Continue, a replay)',
    async run(t) {
      const never = [];
      const look = async (what) => { const s = await t.state(); if (s.modal === 'tabconflict' || s.saveReadOnly) never.push(`${what}: ${s.modal}/${s.saveReadOnlyReason}`); };
      await t.seed(3);
      await t.game('newGame', { paused: true });
      await look('new game');
      for (let i = 0; i < 3; i++) { await t.game('act', 'sleepSkip'); await look('sleep ' + i); }
      await t.game('scene', 'pause');
      await t.page.click('[data-act="save"]');
      t.expect((await t.state()).toasts.includes('Game saved.'), 'Save now saved');
      await look('save now');
      await t.game('act', 'closeAll');
      await t.page.evaluate(() => { window.__game.act('completeGoals'); window.__game.act('turnEra'); });
      await t.game('act', 'endWipe');
      await look('era turn');
      t.equal(JSON.parse(await stored(t.page)).state.ch, 2, 'the era turn saved Chapter 2');
      await t.game('act', 'closeAll');
      await t.game('scene', 'title');
      await t.page.click('[data-act="continue"]');
      await t.game('pause');
      await t.game('act', 'closeAll');
      await t.game('act', 'sleepSkip');
      await look('continue + sleep');
      await t.game('newGame', { era: 2, replay: true, paused: true });
      await t.game('act', 'sleepSkip');
      await look('replay sleep');
      t.equal(never, [], 'the prompt never opened and saving never paused');
    },
  },
  {
    name: 'W6-S6-05 storage blocked: the game plays and saves nothing, with no prompt and no error',
    initScript: () => {
      const no = () => { throw new Error('storage blocked'); };
      Object.defineProperty(window, 'localStorage', { get: no, configurable: true });
    },
    async run(t) {
      await t.seed(4);
      await t.game('newGame', { paused: true });
      await t.game('act', 'sleepSkip');
      t.equal(await t.game('act', 'save'), false, 'nothing is saved');
      const s = await t.state();
      t.expect(!s.storageOK && s.day === 1 && s.modal !== 'tabconflict', `plays on, no prompt (day ${s.day}, ${s.modal})`);
      await t.game('scene', 'title');
      t.equal((await t.state()).scene, 'title', 'quits to the Title');
    },
  },
  {
    name: 'W6-S6-05 storage full: a save that does not fit fails quietly, with no prompt and no error',
    initScript: () => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (String(v).length > 2000) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
    },
    async run(t) {
      t.equal((await t.state()).storageOK, true, 'storage works for small writes');
      await t.seed(4);
      await t.game('newGame', { paused: true });
      await t.game('act', 'sleepSkip');
      t.equal(await t.game('act', 'save'), false, 'the full store refuses the save');
      t.equal(await stored(t.page), null, 'nothing half-written');
      const s = await t.state();
      t.expect(s.modal !== 'tabconflict' && !s.saveReadOnly, 'no prompt, saving not paused');
    },
  },
  {
    name: 'W6-S6-05 the prompt: Reload focused, keyboard and touch reachable, 44 px targets, Escape defers, reduced motion still',
    reducedMotion: true,
    async run(t) {
      await t.seed(9);
      await t.game('newGame', { paused: true });
      await writeOtherTab(t.page, 2020);
      await t.game('act', 'sleepSkip');
      t.equal((await t.state()).modal, 'tabconflict', 'the prompt is open');
      const r = await t.page.evaluate(() => {
        const bs = [...document.querySelectorAll('#screen button')], p = document.querySelector('#screen .panel');
        return {
          focus: document.activeElement && document.activeElement.dataset.act,
          sizes: bs.map((b) => { const q = b.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; }),
          rm: document.documentElement.classList.contains('rm'),
          anims: [document.getElementById('screen'), p].flatMap((e) => e.getAnimations()).filter((a) => a.playState === 'running').length,
          role: p.getAttribute('role'),
        };
      });
      t.equal(r.focus, 'tabreload', 'Reload has the focus');
      t.expect(r.sizes.every(([w, h]) => w >= 44 && h >= 44), `both buttons are at least 44 px (${JSON.stringify(r.sizes)})`);
      t.expect(r.rm && r.anims === 0, `reduced motion: the prompt opens without motion (${r.anims} running)`);
      t.equal(r.role, 'dialog', 'it is a dialog');
      await t.checkLayout();
      await t.shot('w4-b24-tab-conflict-' + t.viewport);
      // Tab reaches Overwrite and wraps back
      await t.page.keyboard.press('Tab');
      t.equal(await t.page.evaluate(() => document.activeElement.dataset.act), 'taboverwrite', 'Tab reaches Overwrite');
      await t.page.keyboard.press('Shift+Tab');
      t.equal(await t.page.evaluate(() => document.activeElement.dataset.act), 'tabreload', 'Shift+Tab back to Reload');
      // Escape puts it off: autosave stays paused and the next save asks again
      await t.page.keyboard.press('Escape');
      let s = await t.state();
      t.expect(s.modal === null && s.saveReadOnlyReason === 'other-tab', `Escape closes it, saving stays paused (${s.modal}/${s.saveReadOnlyReason})`);
      await t.game('act', 'sleepSkip');
      t.equal((await t.state()).modal, 'tabconflict', 'the next autosave asks again');
      const mine = await t.page.evaluate(() => window.__vovApp.gm.S.money);
      if (t.viewport === 'mobile') {
        const b = await t.page.evaluate(() => { const q = document.querySelector('[data-act="taboverwrite"]').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
        await t.tap(b);
      } else {
        await t.page.keyboard.press('Tab');
        await t.page.keyboard.press('Enter');
      }
      await t.page.waitForFunction(() => window.__vovApp.ui.modal !== 'tabconflict');
      t.equal(money(await stored(t.page)), mine, `Overwrite by ${t.viewport === 'mobile' ? 'touch' : 'keyboard'} saved this game`);
      s = await t.state();
      t.expect(!s.saveReadOnly, 'saving is back on');
    },
  },
  {
    name: 'W6-S6-07 tree variant cells live in the bounded art cache and go at an era turn; the vista vignette cache stays at 4',
    viewports: ['desktop'],
    async run(t) {
      let most = 0;
      for (const ch of [1, 2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'farmDoor', time: 600 });
        await waitArt(t);
        for (const place of ['field', 'bridge', 'town', 'springs', 'creek', 'farmDoor']) {
          if (!(await t.game('act', 'goto', place))) continue;
          await t.game('step', 2);
          most = Math.max(most, await t.page.evaluate(() => window.__vovScene.renderCaches().art.size));
        }
      }
      const C = await t.page.evaluate(() => { const a = window.__vovScene.renderCaches().art; return { size: a.size, cap: a.cap, trees: a.keys().filter((k) => k.startsWith('tree|')).length }; });
      t.log(`art cache: at most ${most}/${C.cap} over a walk of all six chapters; ${C.trees} tree variant cells in Ch 6`);
      t.expect(most <= C.cap && C.cap === 512, `the art cache never passed its cap (${most}/${C.cap})`);
      // Ch 1's border oaks and pines draw their variant cells from the art cache; an era turn empties them.
      await chapter(t, 1, { at: 'farmDoor', time: 600 });
      await waitArt(t);
      for (const place of ['field', 'town', 'farmDoor']) { await t.game('act', 'goto', place); await t.game('step', 2); }
      const turn = await t.page.evaluate(() => {
        // by canvas identity: the turn draws the new era (its own tree cells) as the wipe starts
        const a = window.__vovScene.renderCaches().art, cells = () => a.keys().filter((k) => k.startsWith('tree|')).map((k) => a.get(k));
        const before = cells();
        window.__game.act('completeGoals'); window.__game.act('turnEra');
        const after = cells();
        return { before: before.length, after: after.length, kept: after.filter((c) => before.includes(c)).length };
      });
      await t.game('act', 'endWipe');
      await t.game('act', 'closeAll');
      t.expect(turn.before > 0, `Ch 1 drew tree variant cells from the art cache (${turn.before})`);
      t.equal(turn.kept, 0, `the era turn cleared them (${turn.after} new Ch 2 cells drawn since)`);
      // The vignette: keyed by size and phase only, so ten sizes keep the newest four.
      await t.game('scene', 'title');
      await waitArt(t);
      const v = await t.page.evaluate(() => {
        const vc = window.__vovScene.vignetteCache(), c = document.createElement('canvas'), g = c.getContext('2d'), out = [];
        vc.clear();
        for (let i = 0; i < 10; i++) { const w = 640 + i * 64, h = 400 + i * 40; c.width = w; c.height = h; window.__vovScene.vista(g, w, h, 3); out.push(vc.size); }
        const cells = vc.keys().map((k) => { const e = vc.get(k); return e.c.width * e.c.height; });
        return { sizes: out, cap: vc.cap, cells, keys: vc.keys() };
      });
      t.log(`vignette cache sizes ${v.sizes.join(',')}; cells ${v.cells.join(',')} (about ${Math.round(v.cells.reduce((a, b) => a + b, 0) * 4 / 1024)} KB)`);
      t.equal(v.cap, 4, 'the vignette cache is capped at 4');
      t.expect(v.sizes[v.sizes.length - 1] === 4 && Math.max(...v.sizes) <= 4, `ten sizes keep four vignettes (${v.sizes.join(',')})`);
      t.expect(v.keys.every((k) => k.split('|').length === 5), `keyed by size, scale and phase only, no chapter (${v.keys[0]})`);
    },
  },
];
