// W4-B16 (wave 4, WF-5 ux_architecture), items W5-P-N04 and W5-S1-05.
// W5-P-N04: Ship 1 in the shipping bin and Move 1 / Shift+Click in the chest were built by W3-B06 (114addd, 5ebd380).
//   This file pins what they must never do: Ship 1 pays exactly one item's price overnight, and a split move never
//   loses or duplicates an item, at stack sizes 1, 2 and 99 and with a full chest or a full pack.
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
];
