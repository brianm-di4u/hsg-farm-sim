// W4-B19 (wave 4, WF-5 layout_ergonomics), items W5-S3-04 and W5-S3-05.
// W5-S3-04: the Pack and Chest screens show the 24 pack slots as a labelled "Hotbar (1–8)" group above a "Pack (9–24)"
//   group: 4x2 + 4x4 on phones (under 700 px) behind a crisp 2 px rule, 8x1 + 8x2 with a subtle 1 px dashed rule on
//   desktop. The shipping bin's Keep toggle and "Ship produce" sit on their own row under "Your pack" instead of
//   crowding the heading. (Settings' Assists split into Fishing window / HUD contrast rows was already done by
//   W4-B16 6d03119 and is pinned by tests/w4-b16.test.mjs.)
// Nothing here is random (seed 7), and every wait is on state (the open screen, layout read in the page), never on
// time (rulings 9 and 13).
import { chapter } from './helpers.mjs';

const open = async (t, name) => {
  await t.game('scene', name);
  await t.page.waitForSelector('#screen:not([hidden]) .panel');
  await t.waitForAnimations();
};

// The two pack groups as laid out: which slots each holds, in how many rows and columns, their labels, and the rule.
const packLayout = (t) => t.page.evaluate(() => {
  const s = document.getElementById('screen');
  const grp = (sel) => {
    const g = s.querySelector(sel);
    if (!g) return null;
    const slots = [...g.querySelectorAll('.slot')], at = (k) => [...new Set(slots.map((b) => Math.round(b.getBoundingClientRect()[k])))].length;
    return { args: slots.map((b) => +b.dataset.arg), rows: at('top'), cols: at('left'), aria: g.getAttribute('aria-label'), text: (g.querySelector('.inv-l') || {}).textContent || null };
  };
  const hb = s.querySelector('.inv-hb'), bp = s.querySelector('.inv-bp'), cs = bp && getComputedStyle(bp);
  return { hb: grp('.inv-hb'), bp: grp('.inv-bp'), rule: cs ? `${cs.borderTopWidth} ${cs.borderTopStyle}` : null,
    below: !!(hb && bp) && bp.getBoundingClientRect().top >= hb.getBoundingClientRect().bottom - 0.5 };
});
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);

function checkPack(t, where, L, phone) {
  t.expect(L.hb && L.bp, `${where}: a Hotbar group and a Pack group (${JSON.stringify(L)})`);
  if (!L.hb || !L.bp) return;
  t.equal(L.hb.args, range(0, 8), `${where}: the Hotbar group holds slots 1-8`);
  t.equal(L.bp.args, range(8, 24), `${where}: the Pack group holds slots 9-24`);
  t.equal([L.hb.text, L.hb.aria, L.bp.text, L.bp.aria], ['Hotbar (1–8)', 'Hotbar (1–8)', 'Pack (9–24)', 'Pack (9–24)'], `${where}: both groups are labelled, on screen and for assistive tech`);
  t.equal({ hb: [L.hb.cols, L.hb.rows], bp: [L.bp.cols, L.bp.rows] }, phone ? { hb: [4, 2], bp: [4, 4] } : { hb: [8, 1], bp: [8, 2] }, `${where}: ${phone ? '4x2 + 4x4 on a phone' : '8x1 + 8x2 on desktop'}`);
  t.expect(L.below, `${where}: the Pack group sits below the Hotbar group`);
  t.equal(L.rule, phone ? '2px solid' : '1px dashed', `${where}: the rule between them`);
}

export const tests = [
  {
    name: 'W5-S3-04 Pack and Chest group the pack as a labelled Hotbar (1–8) and Pack (9–24), 4x2 + 4x4 on phones behind a 2 px rule, 8x1 + 8x2 on desktop; the bin actions get their own row',
    async run(t) {
      const phone = t.viewport === 'mobile';
      await chapter(t, 1);

      // Pack: the split, and a click on a Pack slot then a Hotbar slot still swaps them (data-act/arg unchanged).
      await open(t, 'inventory');
      checkPack(t, 'Pack', await packLayout(t), phone);
      const before = await t.page.evaluate(() => window.__vovApp.gm.S.inv.slice(0, 9).map((it) => (it ? it.id : null)));
      await t.page.click('#screen .inv-bp [data-act="slot"][data-arg="8"]');
      await t.page.waitForSelector('#screen [data-act="slot"][data-arg="8"].pick');
      await t.page.click('#screen .inv-hb [data-act="slot"][data-arg="0"]');
      await t.page.waitForFunction((b) => window.__vovApp.gm.S.inv[0]?.id !== b, before[0]);
      const after = await t.page.evaluate(() => window.__vovApp.gm.S.inv.slice(0, 9).map((it) => (it ? it.id : null)));
      t.equal([after[0], after[8]], [before[8], before[0]], 'clicking Pack slot 9 then Hotbar slot 1 swaps them');
      await t.checkLayout();
      await t.shot('w4-b19-pack');

      // Chest: its own 24-slot grid stays as it was; the pack below it is split the same way.
      await open(t, 'chest');
      checkPack(t, 'Chest', await packLayout(t), phone);
      const chest = await t.page.evaluate(() => { const g = document.querySelector('#screen .grid'); return { n: g.querySelectorAll('[data-act="cslot"]').length, inPack: !!g.closest('.packgrid') }; });
      t.equal(chest, { n: 24, inPack: false }, 'Chest: the chest grid keeps its 24 slots, outside the pack groups');
      await t.checkLayout();
      await t.shot('w4-b19-chest');

      // Bin: "Your pack" has its line to itself; Keep and Ship produce sit on the row under it, one line each.
      await open(t, 'bin');
      const bin = await t.page.evaluate(() => {
        const s = document.getElementById('screen'), h3 = [...s.querySelectorAll('h3')].find((h) => /Your pack/.test(h.textContent));
        const ship = s.querySelector('[data-act="shipall"]'), keep = s.querySelector('[data-act="keepquest"]'), r = (e) => e.getBoundingClientRect();
        return { ship: ship.textContent.trim(), focus: document.activeElement === ship, belowShip: r(ship).top >= r(h3).bottom - 0.5, belowKeep: r(keep).top >= r(h3).bottom - 0.5,
          oneLine: [ship, keep].every((b) => r(b).height <= 52), order: !!(keep.compareDocumentPosition(ship) & Node.DOCUMENT_POSITION_FOLLOWING) };
      });
      t.equal(bin, { ship: 'Ship produce', focus: true, belowShip: true, belowKeep: true, oneLine: true, order: true }, 'Bin: the bulk button keeps its words and first focus, and sits with Keep under the heading, Keep first');
      await t.checkLayout();
      await t.shot('w4-b19-bin');
    },
  },
];
