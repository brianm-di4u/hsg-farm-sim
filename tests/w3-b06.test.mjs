// W3-B06 (wave 3, WF-5 UX architecture), W5-S1-04: management-panel safeguards and decision context.
// Bin: Quest badges, Ship 1 beside Ship, the Keep delivery-quest items toggle never holds back 'ship' goal crops.
// Shop: owned counts on Buy rows, an atomic Undo last sale that stays locked when the sale completed a quest.
// Crafting: a functional line on every recipe. Chest: detail footer, Deposit matching, Move 1 / Shift+Click split,
// and a stack that overflows the chest moves what fits instead of nothing.
import { chapter, click } from './helpers.mjs';

const S = (t, f) => t.page.evaluate(f);
const text = (t) => t.page.textContent('#screen');

export const tests = [
  {
    name: 'W5-S1-04 bin: Quest badge, Ship 1 beside Ship, keep toggle spares only delivery-quest items',
    async run(t) {
      await chapter(t, 1, { setup: { inv: [{ id: 'hoe' }, { id: 'radish', n: 4 }, { id: 'corn', n: 12 }, { id: 'squash', n: 1 }] } });
      await t.game('scene', 'bin');
      const html = await t.page.innerHTML('#screen');
      t.expect(/Corn ×12\s*<span class="tag">Quest<\/span>/.test(html), 'Corn wanted by The trader\'s order carries a Quest badge');
      t.expect(!/radish ×4\s*<span class="tag">Quest/.test(html), 'radish (only a ship-count goal crop) has no Quest badge');
      t.equal(await t.page.$$eval('#screen [data-act="shipall"]', (b) => b.length), 1, 'exactly one bulk Ship produce button');
      t.expect(await t.page.$('[data-act="ship1"][data-arg="1"]'), 'Ship 1 sits beside Ship on the 4-radish stack');
      t.expect(!(await t.page.$('[data-act="ship1"][data-arg="3"]')), 'no Ship 1 on a single squash');
      await click(t, 'ship1', 1);
      let s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'radish')?.n, 3, 'Ship 1 moves one radish');
      t.equal(s.bin.find((b) => b.id === 'radish')?.n, 1, 'and it is in the bin');
      await click(t, 'unship', 0);
      t.equal((await t.state()).inv.find((i) => i.id === 'radish')?.n, 4, 'Take back returns it');
      // Owner Decision 155: Keep delivery-quest items is on by default.
      t.equal(await t.page.getAttribute('[data-act="keepquest"]', 'aria-pressed'), 'true', 'Keep starts on');
      await click(t, 'shipall');
      s = await t.state();
      t.expect(!s.inv.some((i) => i.id === 'radish'), 'with Keep on, the ship-goal radishes still ship');
      t.equal(s.inv.find((i) => i.id === 'corn')?.n, 10, 'the 10 corn the order needs stay in the pack');
      t.equal(s.inv.find((i) => i.id === 'squash')?.n, 1, 'the squash the order needs stays');
      await t.shot('w3b06-bin');
      await t.checkLayout();
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S1-04 shop: owned counts, atomic Undo last sale, locked when the sale completed a quest',
    async run(t) {
      await chapter(t, 1, { at: 'tradeCamp', time: 540, setup: { inv: [{ id: 'hoe' }, { id: 'seed:corn', n: 6 }, { id: 'radish', n: 5 }] } });
      await t.game('act', 'face', 'up');
      await t.game('act', 'interact');
      t.equal((await t.state()).modal, 'shop', 'the trade camp shop opens');
      const buyTxt = await text(t);
      t.expect(/You have 6/.test(buyTxt), 'the corn seed row shows the 6 already owned');
      await click(t, 'shoptab', 'sell');
      t.expect(!(await t.page.$('[data-act="undosale"]')), 'no Undo before any sale');
      const snap = () => S(t, () => { const s = window.__vovApp.gm.S; return JSON.stringify([s.money, s.chapterEarned, s.stats.earned, s.stats.shipped, s.cstats.shipped.radish || 0, s.cstats.shippedKind.crop || 0, s.inv.filter(Boolean).map((i) => i.id + i.n).sort()]); });
      const before = await snap();
      await click(t, 'sell', 'radish|99');
      let s = await t.state();
      t.expect(!s.inv.some((i) => i.id === 'radish'), 'All sold every radish');
      t.expect(/Sold 5 Washita radish/.test(await text(t)), 'the sale is named beside Undo');
      t.equal(await t.page.getAttribute('[data-act="undosale"]', 'disabled'), null, 'Undo last sale is live');
      await t.shot('w3b06-shop-undo');
      await t.checkLayout();
      await click(t, 'undosale', '');
      t.equal(await snap(), before, 'Undo rolls back money, chapter and lifetime earnings, shipped counts and the radishes');
      t.expect(!(await t.page.$('[data-act="undosale"]')), 'one Undo per sale');
      // A purchase ends the undo window (no sell, buy, undo into debt).
      await click(t, 'sell', 'radish|1');
      await click(t, 'shoptab', 'buy');
      await click(t, 'buy', 'seed:corn|1');
      await click(t, 'shoptab', 'sell');
      t.expect(!(await t.page.$('[data-act="undosale"]')), 'buying ends the undo window');
      // Leaving the shop ends it too.
      await click(t, 'sell', 'radish|1');
      t.expect(await t.page.$('[data-act="undosale"]'), 'a new sale is undoable');
      await t.game('act', 'closeAll');
      await t.game('act', 'interact');
      await click(t, 'shoptab', 'sell');
      t.expect(!(await t.page.$('[data-act="undosale"]')), 'reopening the shop starts without an Undo');
      // A sale that completes First harvest (ship 50 crops) stays sold.
      await t.game('setState', { cstats: { shippedKind: { crop: 49 } } });
      await click(t, 'sell', 'radish|1');
      s = await t.state();
      t.expect(s.quests.find((q) => q.id === 'c1-ship')?.done, 'the sale completed First harvest');
      t.equal(await t.page.getAttribute('[data-act="undosale"]', 'disabled'), '', 'Undo is disabled for a quest-completing sale');
      t.expect(/stays sold/.test(await text(t)), 'and says why');
      t.equal(await t.game('act', 'undoSale'), false, 'the API refuses it too');
      t.expect(/Prices are game prices, not historical ones\./.test(await text(t)), 'the game-price note stays (CD-WF6-05)');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S1-04 crafting: every recipe shows a functional line next to its ingredients and r.alt variants',
    viewports: ['desktop'],
    async run(t) {
      for (const ch of [1, 2, 3, 5]) {
        await chapter(t, ch, { setup: { inv: [{ id: 'hoe' }] } });
        await t.game('scene', 'inventory');
        await click(t, 'invtab', 'craft');
        const lines = await t.page.$$eval('#screen .list .li .grow', (els) => els.map((e) => (e.querySelector('.small.muted') || {}).textContent || ''));
        t.expect(lines.length > 3 && lines.every((l) => l.trim().length > 4), `Ch ${ch}: all ${lines.length} recipes carry a functional line`);
        const txt = await text(t);
        if (ch === 1) t.expect(/Hoe, axe and pick cost 1 less energy/.test(txt) && /24 storage slots/.test(txt) && /Eat for \+40 energy/.test(txt) && /\$8 rent a day/.test(txt), 'Ch 1 lines: whetstone, chest, tea, hut');
        if (ch === 2) t.expect(/For Shingles for Valley Street/.test(txt), 'Ch 2 shingles name the open goal that wants them');
        if (ch === 3) t.expect(/4 tomato/.test(txt) && /3 blueberries/.test(txt), 'Ch 3 preserves still list their r.alt variants');
        if (ch === 5) t.expect(/4 soil tiles beside it/.test(txt) && /\+25%/.test(txt), 'Ch 5 sprinkler and stand lines');
        await t.game('act', 'closeAll');
      }
    },
  },
  {
    name: 'W5-S1-04 chest: overflow moves what fits, Move 1 and Shift+Click split, Deposit matching, detail footer',
    async run(t) {
      await chapter(t, 1, { setup: { inv: [{ id: 'hoe' }, { id: 'stone', n: 12 }, { id: 'wood', n: 10 }, { id: 'radish', n: 3 }] } });
      // A chest full except for room for 4 more stone on its one stone stack.
      await S(t, () => { const s = window.__vovApp.gm.S; s.chest = s.chest.map((_, i) => ({ id: i ? 'hay' : 'stone', n: i ? 99 : 95 })); s.chest[23] = { id: 'wood', n: 90 }; });
      await t.game('scene', 'chest');
      t.expect(/Shift\+Click/.test(await text(t)), 'the footer explains splitting before anything is picked');
      await click(t, 'pslot', 1);
      let st = await S(t, () => window.__vovApp.gm.S);
      t.equal(st.chest[0].n, 99, 'the chest stone stack tops up to 99');
      t.equal(st.inv[1]?.n, 8, 'the 8 stone that do not fit stay in the pack');
      const foot = await t.page.textContent('#screen .detail');
      t.expect(/Stone/.test(foot) && /pack 8/.test(foot) && /chest 99/.test(foot), `the footer details the item moved (${foot.trim()})`);
      await click(t, 'pslot', 1);
      t.expect((await t.state()).toasts.some((x) => /chest is full/.test(x)), 'a full chest says so');
      await click(t, 'pslot', 0);
      t.expect((await t.state()).toasts.some((x) => /Tools stay in your pack/.test(x)), 'a tool says it stays');
      // Move 1 toggle and Shift+Click each move one.
      await click(t, 'move1');
      t.equal(await t.page.getAttribute('[data-act="move1"]', 'aria-pressed'), 'true', 'Move 1 turns on');
      await click(t, 'pslot', 2);
      st = await S(t, () => window.__vovApp.gm.S);
      t.equal(st.inv[2]?.n, 9, 'Move 1 moves one wood into the chest');
      t.equal(st.chest[23].n, 91, 'onto the chest wood stack');
      await click(t, 'move1');
      await t.page.click('[data-act="cslot"][data-arg="23"]', { modifiers: ['Shift'] });
      st = await S(t, () => window.__vovApp.gm.S);
      t.equal(st.inv[2]?.n, 10, 'Shift+Click brings one back');
      // Deposit matching tops up the chest's wood and leaves the radishes (the chest has none).
      await click(t, 'deposit', '');
      st = await S(t, () => window.__vovApp.gm.S);
      t.equal(st.chest[23].n, 99, 'Deposit matching tops the wood up to 99');
      t.equal(st.inv[2]?.n, 1, 'the one wood that does not fit stays');
      t.equal(st.inv[3]?.n, 3, 'radishes, which the chest does not hold, stay in the pack');
      t.equal(st.inv[1]?.n, 8, 'stone stays (its chest stack is full)');
      await t.shot('w3b06-chest');
      await t.checkLayout();
      // Taking out a whole stack into a pack with room still works (goals.test chest round trip uses this path).
      await S(t, () => { const s = window.__vovApp.gm.S; s.chest[5] = { id: 'novaculite', n: 7 }; });
      await t.game('act', 'closeAll');
      await t.game('scene', 'chest');
      await click(t, 'cslot', 5);
      st = await S(t, () => window.__vovApp.gm.S);
      t.expect(!st.chest[5] && st.inv.some((i) => i && i.id === 'novaculite' && i.n === 7), 'a chest stack comes out whole');
      t.equal(await t.page.$('#screen .detail b') && await t.page.textContent('#screen .detail b'), 'Novaculite', 'the footer follows the latest move');
      await t.game('act', 'closeAll');
    },
  },
];
