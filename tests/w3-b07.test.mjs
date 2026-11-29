// W3-B07 (wave 3, WF-5 layout ergonomics).
// W5-S3-02: the portrait-phone HUD is a 2-row grid from 360 px at 100% text (date/clock, cash/energy and three 44 px
// buttons, then the full-width goals button), and stacks into aligned rows with zero overflow under 360 px, at
// 125%/150% text, or when its first row cannot fit.
// W5-S3-03: body.touch-on, the nameplate -> #prompt stack above #hotbar (lifted over the pad only with touch on), and
// one top-center toast lane under the HUD (z-index 25, at the top whenever a screen is open).
// W5-P-N02: no boot toast on the storage-blocked Title, an explicit Title note, and a saved-game Title that fits.
import { chapter, click } from './helpers.mjs';

const box = (t, sel) => t.page.evaluate((s) => {
  const e = document.querySelector(s);
  if (!e || e.hidden) return null;
  const r = e.getBoundingClientRect();
  if (!r.width || !r.height || getComputedStyle(e).display === 'none') return null;
  return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
}, sel);
const hud = (t) => t.page.evaluate(() => {
  const r = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  const q = (s) => document.querySelector(s);
  const h = q('#hud');
  return {
    stack: h.classList.contains('stack'), hud: r(h), date: r(q('.hud-l')), stats: r(q('.h-stats')), quest: r(q('#h-quest')),
    btns: [...document.querySelectorAll('#hud .hbtn')].map(r), sw: h.scrollWidth, cw: h.clientWidth, docW: document.documentElement.scrollWidth,
    dateText: q('#h-date').textContent, yr: getComputedStyle(q('#h-yr')).display, money: r(q('#h-money')),
  };
});
const viewport = async (t, width, height) => {
  await t.page.setViewportSize({ width, height });
  await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await t.game('act', 'render');
  await t.waitFrames(2);
};
const textSize = async (t, v) => {
  await t.game('scene', 'settings');
  await click(t, 'text', v);
  await t.game('act', 'closeAll');
  await t.game('act', 'render');
  await t.waitFrames(2);
};
const rowOk = (t, H, label) => {
  t.expect(H.sw <= H.cw + 1 && H.docW <= H.hud.w + 1, `${label}: no horizontal overflow (${H.sw} <= ${H.cw})`);
  for (const b of H.btns) t.expect(b.w >= 44 && b.h >= 44, `${label}: .hbtn ${b.w}x${b.h} >= 44x44`);
  t.expect(H.quest.h >= 44 && H.quest.w >= H.hud.w - 16, `${label}: #h-quest is a full-width row (${H.quest.w}/${H.hud.w}, ${H.quest.h} px tall)`);
  t.expect(H.money.r <= H.stats.r + 1 && H.stats.r <= H.btns[0].l + 1, `${label}: the purse sits wholly inside its panel, left of the buttons`);
};

export const tests = [
  {
    name: 'W5-S3-02 portrait-phone HUD: 2-row grid, stacked fallback under 360 px, at 125%/150% text and for a wide row',
    viewports: ['mobile'],
    async run(t) {
      try {
        await chapter(t, 1);
        await t.game('act', 'render');
        // 390x844 at 100%: one row of date/clock, cash/energy and the three buttons; the goals below it.
        let H = await hud(t);
        t.equal(H.stack, false, '390x844 uses the compact 2-row grid');
        t.expect(H.hud.h <= 120, `390x844 HUD is 2 rows, ${H.hud.h} px tall (was 173 as a 3-row staircase)`);
        t.expect(H.date.t === H.stats.t && H.date.r < H.stats.l && H.stats.r < H.btns[0].l, '390x844 date/clock, cash/energy and buttons share row 1, left to right');
        t.expect(H.btns.every((b) => b.t >= H.date.t && b.b <= H.date.b), '390x844 buttons sit inside row 1');
        t.expect(H.quest.t >= H.date.b, '390x844 goals form row 2');
        t.equal(H.dateText, 'Spring 1/7, 1807', '#h-date text keeps the full date');
        t.equal(H.yr, 'inline', '390x844 shows the year after the clock');
        rowOk(t, H, '390x844');
        await t.checkLayout();
        await t.shot('w3b07-hud-390');

        // 360x780: still 2 rows; the year moves to the date's title and text.
        await viewport(t, 360, 780);
        H = await hud(t);
        t.expect(!H.stack && H.hud.h <= 120, `360x780 keeps the 2-row grid (${H.hud.h} px)`);
        t.equal(H.yr, 'none', '360x780 compact row leaves the year to #h-date text and title');
        t.expect(/1807/.test(await t.page.getAttribute('#h-date', 'title')), 'the date title names the year');
        rowOk(t, H, '360x780');
        await t.checkLayout();

        // A wide first row (Summer 7/7 with $123,456) stacks instead of overflowing.
        await t.game('setState', { day: 13, money: 123456 });
        await t.game('act', 'render');
        H = await hud(t);
        t.equal(H.stack, true, '360x780 wide row stacks (#hud.stack)');
        t.expect(H.stats.t >= H.date.b && H.stats.l === H.date.l, 'stacked rows align on the left edge');
        rowOk(t, H, '360x780 wide');
        await t.checkLayout();
        await t.shot('w3b07-hud-360-stack');
        await t.game('setState', { day: 0, money: 150 });
        await t.game('act', 'render');
        t.equal((await hud(t)).stack, false, 'the grid returns to 2 rows when the row fits again');

        // 320x568: below 360 px the first row stacks into two aligned rows.
        await viewport(t, 320, 568);
        H = await hud(t);
        t.expect(H.stats.t >= H.date.b && H.stats.l === H.date.l && H.btns[0].t >= H.date.b, '320x568 stacks row 1 into two aligned rows');
        rowOk(t, H, '320x568');
        await t.checkLayout();
        await t.shot('w3b07-hud-320');

        // 125% and 150% text at 390x844: stacked, full date, no overflow, 44 px buttons.
        await viewport(t, 390, 844);
        for (const v of ['1.25', '1.5']) {
          await textSize(t, v);
          H = await hud(t);
          t.expect(H.stats.t >= H.date.b && H.stats.l === H.date.l, `${v}x text stacks row 1 into two aligned rows`);
          t.equal(H.yr, 'none', `${v}x text shows the year inside the date line`);
          rowOk(t, H, `390x844 at ${v}x`);
          await t.checkLayout();
        }
        await t.shot('w3b07-hud-390-150');
        await textSize(t, '1');
      } finally {
        await t.page.setViewportSize({ width: t.vp.width, height: t.vp.height });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
      }
    },
  },
];
