// W4-B01 (wave 4, WF-1 core loop rules), W1-P-N04: the shared chest follows the era-turn rule the pack follows
// (old-era seeds sold back, huts and stands retire), and nothing may later fill the tile in front of a placed hut or
// stand, so placeOf('stand') never sends Dr. Ambry into a blocked tile.
// Every check here is deterministic: a fixed run seed, a paused clock, no ambient or random state counted.
import { chapter, click } from './helpers.mjs';

const S = (t, f, a) => t.page.evaluate(f, a);
const TOOLS = [{ id: 'hoe' }, { id: 'jug' }, { id: 'axe' }, { id: 'pick' }, { id: 'scythe' }, { id: 'rod' }];

// Chapter 1 with the given pack and chest, all goals done, then the era turn into Chapter 2.
async function turnWith(t, { inv = [], chest = [] }) {
  await chapter(t, 1, { setup: { inv: [...TOOLS, ...inv] } });
  await S(t, (c) => { const s = window.__vovApp.gm.S; s.chest = new Array(24).fill(null); c.forEach((it, i) => { s.chest[i] = { ...it }; }); }, chest);
  await t.game('act', 'completeGoals');
  await t.game('act', 'turnEra');
  await t.game('act', 'endWipe');
  await t.game('act', 'closeAll');
  return S(t, () => { const s = window.__vovApp.gm.S; return { ch: s.ch, money: s.money, chest: s.chest.filter(Boolean).map((x) => ({ ...x })), inv: s.inv.filter(Boolean).map((x) => ({ ...x })) }; });
}
const n = (list, id) => list.filter((x) => x.id === id).reduce((a, x) => a + x.n, 0);

// A free field tile (x, y) whose neighbours (x, y-1), (x, y+1), (x, y+2), (x+1, y+1), (x+1, y+2) are free too.
async function plot(t, y0 = 18) {
  return S(t, (y0) => {
    const s = window.__vovApp.gm.S, g = window.__game;
    const free = (x, y) => { const k = x + ',' + y; return !s.objs[k] && !s.soil[k] && !s.crops[k] && !s.forage[k] && !g.act('blocked', x, y); };
    for (let y = y0; y <= 28; y++) for (let x = 4; x <= 17; x++) {
      if ([[0, 0], [0, -1], [0, 1], [0, 2], [1, 1], [1, 2]].every(([dx, dy]) => free(x + dx, y + dy))) return { x, y };
    }
    return null;
  }, y0);
}
// Stand at (x, y0) facing dir and use the selected item (id) on the tile in front.
async function placeFrom(t, id, x, y, face) {
  await t.game('act', 'teleport', x, y, face);
  await t.game('act', 'selectItem', id);
  await t.game('act', 'use');
}

export const tests = [
  {
    name: 'W1-P-N04 era turn: old-era seeds in the chest are sold back like the pack, huts and stands in it retire',
    viewports: ['desktop'],
    async run(t) {
      const pack = await turnWith(t, { inv: [{ id: 'seed:radish', n: 7 }], chest: [{ id: 'stone', n: 5 }] });
      const chest = await turnWith(t, { chest: [{ id: 'seed:radish', n: 7 }, { id: 'hut', n: 1 }, { id: 'stand', n: 1 }, { id: 'stone', n: 5 }, { id: 'seed:corn', n: 3 }] });
      const none = await turnWith(t, { chest: [{ id: 'stone', n: 5 }] });
      t.expect(pack.ch === 2 && chest.ch === 2 && none.ch === 2, 'all three runs reach Chapter 2');
      t.equal(n(pack.inv, 'seed:radish') + n(pack.chest, 'seed:radish'), 0, 'radish seeds in the pack are sold back (the existing rule)');
      t.equal(n(chest.chest, 'seed:radish'), 0, 'radish seeds (Chapter 1 only) leave the chest at the turn');
      t.equal(n(chest.inv, 'seed:radish'), 0, 'and do not reappear in the pack');
      t.expect(pack.money > none.money, `seven radish seeds in the pack refund money (${pack.money} > ${none.money})`);
      t.equal(chest.money, pack.money, 'seven radish seeds in the chest refund exactly what seven in the pack do');
      t.equal(n(chest.chest, 'hut') + n(chest.inv, 'hut'), 0, 'a rental hut stored in the chest retires, as one in the pack does');
      t.equal(n(chest.chest, 'stand') + n(chest.inv, 'stand'), 0, 'a roadside stand stored in the chest retires');
      t.equal(n(chest.chest, 'stone'), 5, 'goods in the chest carry over untouched');
      t.equal(n(chest.chest, 'seed:corn'), 3, 'corn seeds (Chapters 1-2) stay in the chest');
    },
  },
  {
    name: 'W1-P-N04 stand: the tile in front stays clear, so Dr. Ambry\'s spot is never blocked',
    async run(t) {
      await chapter(t, 5, { time: 600, setup: { inv: [...TOOLS, { id: 'stand', n: 1 }, { id: 'fence', n: 4 }] } });
      const p = await plot(t);
      t.expect(p, 'found a free plot on the farm');
      await placeFrom(t, 'stand', p.x, p.y - 1, 'down');
      t.equal((await t.game('act', 'objAt', p.x, p.y))?.t, 'stand', `stand placed at (${p.x},${p.y})`);
      await placeFrom(t, 'fence', p.x, p.y + 2, 'up');
      t.equal(await t.game('act', 'objAt', p.x, p.y + 1), null, 'a fence may not go on the tile in front of the stand');
      t.expect((await t.state()).toasts.some((x) => /in front of the stand clear/.test(x)), 'and the player is told why');
      t.equal(await t.game('act', 'blocked', p.x, p.y + 1), false, 'the stand\'s front tile stays walkable');
      const spot = await S(t, () => { const gm = window.__vovApp.gm; const k = Object.keys(gm.S.objs).find((k) => gm.S.objs[k].t === 'stand'); const [x, y] = k.split(',').map(Number); return { x, y: y + 1 }; });
      t.equal(`${spot.x},${spot.y}`, `${p.x},${p.y + 1}`, 'placeOf(stand) is that front tile');
      await placeFrom(t, 'fence', p.x + 1, p.y + 2, 'up');
      t.equal((await t.game('act', 'objAt', p.x + 1, p.y + 1))?.t, 'fence', 'a fence beside the front tile still goes down (the guard is only the one tile)');
      await t.shot('w4b01-stand-front');
    },
  },
  {
    name: 'W1-P-N04 hut: blocked front refuses the hut, and a placed hut keeps its front tile clear',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { time: 600, setup: { inv: [...TOOLS, { id: 'hut', n: 1 }, { id: 'fence', n: 4 }] } });
      const p = await plot(t);
      t.expect(p, 'found a free plot on the farm');
      await placeFrom(t, 'fence', p.x, p.y + 2, 'up');
      t.equal((await t.game('act', 'objAt', p.x, p.y + 1))?.t, 'fence', 'a fence on the would-be front tile');
      await placeFrom(t, 'hut', p.x, p.y - 1, 'down');
      t.equal(await t.game('act', 'objAt', p.x, p.y), null, 'the hut is refused while its front tile is blocked');
      t.expect((await t.state()).toasts.some((x) => /Leave the tile in front clear/.test(x)), 'with the existing toast');
      await placeFrom(t, 'pick', p.x, p.y + 2, 'up');
      t.equal(await t.game('act', 'objAt', p.x, p.y + 1), null, 'the pick lifts the fence again');
      await placeFrom(t, 'hut', p.x, p.y - 1, 'down');
      t.equal((await t.game('act', 'objAt', p.x, p.y))?.t, 'hut', 'with the front clear the hut goes down');
      await placeFrom(t, 'fence', p.x, p.y + 2, 'up');
      t.equal(await t.game('act', 'objAt', p.x, p.y + 1), null, 'a fence may not then fill the hut\'s front tile');
      t.expect((await t.state()).toasts.some((x) => /in front of the hut clear/.test(x)), 'and the player is told why');
    },
  },
  {
    name: 'W1-P-N04 chest: the crafting line says every chest shares one store',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { setup: { inv: [{ id: 'hoe' }] } });
      await t.game('scene', 'inventory');
      await click(t, 'invtab', 'craft');
      t.expect(/24 storage slots, shared by every chest/.test(await t.page.textContent('#screen')), 'the chest recipe names the shared store');
      await t.game('act', 'closeAll');
    },
  },
];
