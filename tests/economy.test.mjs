import { chapter, click } from './helpers.mjs';

export const tests = [
  {
    name: 'shipping bin pays overnight',
    async run(t) {
      await chapter(t, 1);
      await t.game('setState', { money: 100, inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'radish', n: 4 }, { id: 'corn', n: 2 }] });
      await t.game('act', 'goto', 'bin', 'up');
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.modal, 'bin', 'bin panel opens');
      await t.shot('05b-bin');
      await t.checkLayout();
      // Owner Decision 155: Keep delivery-quest items starts on; this test ships the quest corn too, so it turns Keep off.
      await click(t, 'keepquest');
      t.equal(await t.page.getAttribute('[data-act="keepquest"]', 'aria-pressed'), 'false', 'Keep delivery-quest items switched off');
      await click(t, 'shipall');
      s = await t.state();
      t.equal(s.bin.length, 2, 'two stacks in the bin');
      t.expect(!s.inv.some((i) => i.id === 'radish'), 'radishes left the pack');
      await t.game('act', 'closeAll');
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.money, 100 + 4 * 10 + 2 * 21, 'paid 4×$10 + 2×$21 (game prices)');
      t.equal(s.summary.total, 82, 'summary total');
      t.equal(s.bin.length, 0, 'bin emptied');
      const q = s.quests.find((x) => x.id === 'c1-ship');
      t.equal(q.progress[0], 6, 'shipped crops count toward First harvest');
    },
  },
  {
    name: 'shop buy and sell, hours',
    async run(t) {
      await chapter(t, 1, { at: 'tradeCamp', time: 540 });
      await t.game('act', 'face', 'up');
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.modal, 'shop', 'trade camp opens the shop at 9:00');
      await t.shot('07-shop');
      await t.checkLayout();
      const m0 = s.money;
      await click(t, 'buy', 'seed:corn|5');
      s = await t.state();
      t.equal(s.money, m0 - 35, 'bought 5 corn seeds for $35');
      t.equal(s.inv.find((i) => i.id === 'seed:corn').n, 11, 'seeds added (6 + 5)');
      await t.game('setState', { money: 3 });
      await t.game('act', 'buy', 'seed:corn', 1);
      s = await t.state();
      t.equal(s.money, 3, 'cannot overspend');
      await click(t, 'shoptab', 'sell');
      await t.shot('07b-shop-sell');
      await click(t, 'sell', 'seed:radish|1');
      s = await t.state();
      t.equal(s.money, 5, 'sold one radish seed for $2');
      await t.game('act', 'closeAll');
      await t.game('setState', { time: 1200 });
      await t.game('act', 'interact');
      s = await t.state();
      t.expect(s.modal !== 'shop' && s.toasts.some((x) => /closed/.test(x)), 'closed at 20:00');
    },
  },
  {
    name: 'inventory and hotbar',
    async run(t) {
      await chapter(t, 1);
      for (const [k, i] of [['Digit3', 2], ['Digit8', 7], ['Digit1', 0]]) { await t.page.keyboard.press(k); t.equal((await t.state()).sel, i, `${k} selects slot ${i + 1}`); }
      await t.page.keyboard.press('KeyR');
      t.equal((await t.state()).sel, 1, 'R selects the next slot');
      await t.page.keyboard.press('KeyQ');
      t.equal((await t.state()).sel, 0, 'Q selects the previous slot');
      await t.page.click('#hotbar [data-act="hot"][data-arg="4"]');
      t.equal((await t.state()).sel, 4, 'clicking a hotbar slot selects it');
      await t.page.keyboard.press('KeyI');
      let s = await t.state();
      t.equal(s.modal, 'inventory', 'I opens the pack');
      await click(t, 'slot', 0); await click(t, 'slot', 9);
      s = await t.state();
      t.equal(s.invSlots[9], 'hoe', 'hoe swapped into slot 10');
      t.equal(s.invSlots[0], null, 'slot 1 now empty');
      await click(t, 'slot', 9); await click(t, 'slot', 0);
      await click(t, 'slot', 6);
      await t.shot('05-inventory');
      await t.checkLayout();
      // Stacks cap at 99.
      await t.game('act', 'fill', [['wood', 150]]);
      s = await t.state();
      const woods = s.inv.filter((i) => i.id === 'wood').map((i) => i.n);
      t.equal(woods.join(','), '99,51', 'wood stacks to 99');
      await t.page.keyboard.press('KeyI');
      t.equal((await t.state()).modal, null, 'I closes the pack');
    },
  },
  {
    name: 'crafting and the whetstone',
    async run(t) {
      await chapter(t, 1, { at: 'field' });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'axe' }, { id: 'pick' }, { id: 'novaculite', n: 2 }, { id: 'stone', n: 1 }, { id: 'wood', n: 4 }] });
      await t.game('scene', 'inventory');
      await click(t, 'invtab', 'craft');
      await t.shot('06-craft');
      await t.checkLayout();
      await click(t, 'craft', 'whetstone');
      let s = await t.state();
      t.expect(s.flags.whet, 'whetstone sharpens the tools');
      t.expect(s.inv.some((i) => i.id === 'whetstone'), 'whetstone in the pack');
      t.expect(s.quests.find((q) => q.id === 'c1-whet').done, 'Razor stone goal done');
      await t.game('act', 'closeAll');
      await t.game('act', 'cardNext');
      await t.game('act', 'closeAll');
      await t.game('act', 'select', 0);
      await t.game('act', 'face', 'down');
      const e0 = (await t.state()).energy;
      const [f] = await t.page.evaluate(() => { const S = window.__vovApp.gm.S; for (let y = 16; y < 31; y++) for (let x = 3; x < 20; x++) if (!S.objs[x + ',' + y] && !S.objs[x + ',' + (y - 1)]) return [{ x, y }]; return [null]; });
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.energy, e0 - 1, 'a sharp hoe costs 1 energy');
      await t.game('act', 'craft', 'fence');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'fence')?.n, 2, 'fence recipe makes 2');
    },
  },
  {
    name: 'full pack prevents item loss across all gameplay actions and chapter carryover',
    async run(t) {
      const FILLERS = [
        'radish', 'beans', 'squash', 'wheat', 'potato', 'cabbage', 'tomato', 'strawberry',
        'sweetpotato', 'pepper', 'peanut', 'collards', 'sweetcorn', 'okra', 'watermelon',
        'heirloom', 'hops', 'blueberry', 'tulip', 'charcoal', 'staves', 'shingles', 'tea', 'preserves',
      ];
      const fullInv = (extras = [], skip = []) => {
        const base = [{ id: 'hoe' }, { id: 'jug' }, { id: 'axe' }, { id: 'pick' }, { id: 'scythe' }, { id: 'rod' }, ...extras];
        const used = new Set([...base.map((x) => x.id), ...skip]);
        for (const id of FILLERS) {
          if (base.length >= 24) break;
          if (!used.has(id)) { base.push({ id, n: 1 }); used.add(id); }
        }
        return base;
      };
      const chestItems = () => t.page.evaluate(() => window.__vovApp.gm.S.chest.filter(Boolean).map((x) => ({ id: x.id, n: x.n })));

      // 1. Harvest: ripe crop stays intact with full pack.
      await chapter(t, 1);
      await t.game('setState', {
        inv: fullInv([], ['corn']),
        crops: [{ x: 6, y: 18, id: 'corn', age: 6, watered: true }],
      });
      await t.game('act', 'teleport', 6, 17, 'down');
      await t.game('act', 'use');
      let s = await t.state();
      t.equal(s.crops.length, 1, 'harvest refuses when pack is full: crop stays on tile');
      t.expect(s.toasts.some((x) => /Pack is full/i.test(x)), 'harvest shows Pack is full toast');

      // 2. pickForage: rare oakleaf stays on ridge when pack is full.
      await t.game('setState', { inv: fullInv([], ['oakleaf']), forage: { '8,18': 'oakleaf' } });
      await t.game('act', 'teleport', 8, 17, 'down');
      await t.game('act', 'use');
      s = await t.state();
      t.expect(s.forage.some((f) => f.k === '8,18' && f.id === 'oakleaf'), 'pickForage keeps oakleaf on ground when full');
      t.equal(s.modal, null, 'rare oakleaf card does not fire when pickForage is refused');

      // 3. chop: pine tree stays intact with zero energy spent when pack is full.
      await t.page.evaluate(() => { window.__vovApp.gm.S.objs['9,18'] = { t: 'tree', k: 'pine', hp: 1 }; });
      await t.game('setState', { energy: 80, inv: fullInv([], ['wood', 'pineknot']) });
      await t.game('act', 'teleport', 9, 17, 'down');
      await t.game('act', 'selectItem', 'axe');
      await t.game('act', 'use');
      s = await t.state();
      t.equal((await t.game('act', 'objAt', 9, 18))?.t, 'tree', 'chop keeps tree intact when full');
      t.equal(s.energy, 80, 'chop spends 0 energy when refused for full pack');

      // 4. mine: novaculite outcrop stays intact when stone fits but novaculite does not.
      await t.page.evaluate(() => { window.__vovApp.gm.S.objs['10,18'] = { t: 'outcrop', hp: 1 }; });
      await t.game('setState', { energy: 80, inv: fullInv([{ id: 'stone', n: 1 }], ['novaculite']) });
      await t.game('act', 'teleport', 10, 17, 'down');
      await t.game('act', 'selectItem', 'pick');
      await t.game('act', 'use');
      s = await t.state();
      t.equal((await t.game('act', 'objAt', 10, 18))?.t, 'outcrop', 'mine keeps outcrop intact when novaculite cannot fit');
      t.equal(s.energy, 80, 'mine spends 0 energy when refused for full pack');

      // 5. scythe: grass tuft stays intact with zero energy spent when full.
      await t.page.evaluate(() => { window.__vovApp.gm.S.objs['11,18'] = { t: 'tuft' }; });
      await t.game('setState', { energy: 80, inv: fullInv([], ['hay']) });
      await t.game('act', 'teleport', 11, 17, 'down');
      await t.game('act', 'selectItem', 'scythe');
      await t.game('act', 'use');
      s = await t.state();
      t.equal((await t.game('act', 'objAt', 11, 18))?.t, 'tuft', 'scythe keeps tuft intact when full');
      t.equal(s.energy, 80, 'scythe spends 0 energy when refused for full pack');

      // 6. pickUp: placed fence stays on map when pack is full.
      await t.page.evaluate(() => { window.__vovApp.gm.S.objs['12,18'] = { t: 'fence', placed: true }; });
      await t.game('setState', { inv: fullInv([], ['fence']) });
      await t.game('act', 'teleport', 12, 17, 'down');
      await t.game('act', 'selectItem', 'axe');
      await t.game('act', 'use');
      t.equal((await t.game('act', 'objAt', 12, 18))?.t, 'fence', 'pickUp keeps placed fence intact when full');

      // 7. fillJug: refuses when emptyjug x2 leaves no free slot; succeeds when emptyjug x1 frees its slot.
      await t.game('act', 'goto', 'springs', 'up');
      await t.game('setState', { inv: fullInv([{ id: 'emptyjug', n: 2 }], ['hotwater']) });
      await t.game('act', 'selectItem', 'emptyjug');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'emptyjug')?.n, 2, 'fillJug refuses without consuming emptyjug when 2 remain');
      t.expect(!s.inv.some((i) => i.id === 'hotwater'), 'no hotwater created when refused');
      await t.game('setState', { inv: fullInv([{ id: 'emptyjug', n: 1 }], ['hotwater']) });
      await t.game('act', 'selectItem', 'emptyjug');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'hotwater')?.n, 1, 'fillJug succeeds when removing last emptyjug frees a slot');

      // 8. craft: refuses without consuming ingredients when leftovers keep all slots full; succeeds when ingredients empty a slot.
      await t.game('setState', { inv: fullInv([{ id: 'novaculite', n: 3 }, { id: 'stone', n: 2 }], ['whetstone']) });
      const craftRefused = await t.game('act', 'craft', 'whetstone');
      s = await t.state();
      t.equal(craftRefused, false, 'craft refuses when output cannot fit');
      t.equal(s.inv.find((i) => i.id === 'novaculite')?.n, 3, 'craft preserves novaculite when refused');
      t.equal(s.inv.find((i) => i.id === 'stone')?.n, 2, 'craft preserves stone when refused');
      t.expect(!s.flags.whet, 'craft does not set whetstone flag when refused');
      await t.game('setState', { inv: fullInv([{ id: 'novaculite', n: 2 }, { id: 'stone', n: 1 }], ['whetstone']) });
      const craftOk = await t.game('act', 'craft', 'whetstone');
      s = await t.state();
      t.equal(craftOk, true, 'craft succeeds when exact ingredients free a slot');
      t.expect(s.inv.some((i) => i.id === 'whetstone'), 'whetstone added into freed slot');

      // 9. cast & reel: cast refuses with 0 energy loss; direct reel on full pack refuses without deleting fish or counting catch.
      await t.game('act', 'goto', 'creek', 'right');
      await t.game('setState', { energy: 80, inv: fullInv([], ['bream', 'catfish', 'gar', 'drum']) });
      await t.game('act', 'selectItem', 'rod');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.fishing, null, 'cast refuses when pack cannot fit catchable fish');
      t.equal(s.energy, 80, 'cast spends 0 energy when refused for full pack');
      await t.page.evaluate(() => {
        const S = window.__vovApp.gm.S;
        S.fishing = { phase: 'bite', t: 100, biteAt: 90, win: 36, water: 'creek', x: 22, y: 18, empty: false };
      });
      await t.game('act', 'reel');
      const caughtAfter = await t.page.evaluate(() => window.__vovApp.gm.S.stats.caught);
      t.equal(caughtAfter, 0, 'reel refuses when pack is full without incrementing stats.caught');

      // Verify zero wireless remote-chest teleport happened during any live gameplay action (CD-WF1-05).
      t.equal((await chestItems()).length, 0, 'S.chest untouched during all live gameplay refusals');

      // 10. Chapter 2: trough retains unfitted leftovers in S.penOut, and mill handles full-pack slot swap cleanly.
      await chapter(t, 2, { at: 'trough' });
      await t.game('setState', { inv: fullInv([], ['milk']), penOut: { milk: 3 } });
      await t.game('act', 'face', 'up');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.penOut.milk, 3, 'trough retains all 3 milk in S.penOut when pack is full');
      await t.game('setState', { inv: fullInv([{ id: 'milk', n: 98 }], []), penOut: { milk: 3 } });
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'milk')?.n, 99, 'trough tops up existing milk stack to 99');
      t.equal(s.penOut.milk, 2, 'trough retains remaining 2 unfitted milk in S.penOut');

      // Mill in Chapter 2 with full pack (corn x5 frees slot for cornmeal x5).
      await t.game('act', 'goto', 'mill', 'up');
      await t.game('setState', { inv: fullInv([{ id: 'corn', n: 5 }], ['cornmeal']) });
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'cornmeal')?.n, 5, 'mill converts corn into cornmeal using freed slot');

      // 11. enterChapter()/compactTools() overflow routes starter-kit carryover into S.chest with zero item loss.
      await chapter(t, 1);
      const carryInv = fullInv([], []);
      await t.game('setState', { inv: carryInv });
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await t.game('act', 'endWipe');
      await t.game('act', 'closeAll');
      s = await t.state();
      t.equal(s.ch, 2, 'advanced to Chapter 2 with full 24-slot pack');
      const chest = await chestItems();
      const allIds = [...s.inv, ...chest];
      const countAll = (id) => allIds.filter((x) => x.id === id).reduce((a, b) => a + b.n, 0);
      t.equal(countAll('seed:wheat'), 10, 'Chapter 2 starter wheat seeds preserved (inv + chest)');
      t.equal(countAll('seed:corn'), 6, 'Chapter 2 starter corn seeds preserved (inv + chest)');
      t.expect(chest.length >= 2, `overflow starter kit stored in S.chest (${chest.length} stacks)`);
      for (const it of carryInv.slice(6)) {
        t.equal(countAll(it.id), it.n, `carryover item ${it.id} preserved across era turn`);
      }
    },
  },
  {
    name: 'overnight shipping completes quests on wake-up and quest friendship rewards trigger heart-ups',
    viewports: ['desktop'],
    async run(t) {
      // 1. Overnight bin shipping completes c1-ship immediately on wake-up (sleep() calls checkQuests()).
      await chapter(t, 1);
      await t.game('setState', { money: 100, inv: [{ id: 'hoe' }, { id: 'radish', n: 50 }] });
      await t.game('act', 'ship', 'radish', 50);
      await t.game('act', 'sleepSkip');
      let s = await t.state();
      t.expect(s.quests.find((q) => q.id === 'c1-ship').done, 'c1-ship completes overnight on wake-up');
      t.equal(s.money, 100 + 50 * 10 + 50, 'shipped total + $50 c1-ship reward credited');

      // 2. Overnight earnings complete c2-earn immediately on wake-up.
      await chapter(t, 2, { money: 200 });
      // W3-B16: the goal is $4,000 (was $3,000), so the setup starts $50 short of it (was 2950).
      await t.game('setState', { chapterEarned: 3950, inv: [{ id: 'hoe' }, { id: 'wheat', n: 3 }] });
      await t.game('act', 'ship', 'wheat', 3);
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.expect(s.quests.find((q) => q.id === 'c2-earn').done, 'c2-earn completes overnight after shipping crosses $4,000');

      // 3. Quest friendship reward (+15 pts) routes through addPts(): triggers heart-up toast and completes c3-trust.
      await chapter(t, 3, { at: 'bathhouse', time: 600 });
      await t.game('setState', {
        npcs: { hattie: { pts: 45, talkDay: 0 } },
        inv: [{ id: 'hoe' }, { id: 'hotwater', n: 5 }],
      });
      await t.game('act', 'talk', 'hattie');
      await click(t, 'handin', 'hattie|c3-hot'); // W6-S3-06: handed over on the button, not by talking
      s = await t.state();
      const hattie = s.npcs.find((n) => n.id === 'hattie');
      t.equal(hattie.pts, 60, 'Hattie reaches 60 pts (3 hearts) from c3-hot +15 reward');
      t.equal(hattie.hearts, 3, 'Hattie has 3 hearts');
      t.expect(s.quests.find((q) => q.id === 'c3-hot').done, 'c3-hot completes');
      t.expect(s.quests.find((q) => q.id === 'c3-trust').done, 'c3-trust completes via addPts() heart-up chain');
      t.expect(s.toasts.some((x) => /Hattie Coleman: ♥♥♥/.test(x)), 'heart-up celebration toast fires');
      await t.game('act', 'closeAll');
    },
  },
];
