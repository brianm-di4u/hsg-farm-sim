// W4-B23 (wave 4, WF-6 visual_world_clarity).
// W6-S5-12: on a portrait phone (under 700 px) the HUD's top row is one even band: the date/clock panel, the purse/
//   energy panel and the three buttons are all 44 px tall at 100% text, and the goals button below them is 44 px too.
//   The goals tracker (#h-quest) was already a <button> opening Journal Goals (W1-S3-06 72ecdec); it now shows a
//   chevron at its right end, and is reached by Tab and opened with Enter.
// Seeded (7), paused, and every wait is on state (layout read in the page, the open screen), never on time (rulings 9, 13).
import { chapter } from './helpers.mjs';

const hudGeo = (t) => t.page.evaluate(() => {
  const r = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  const q = (s) => document.querySelector(s), hq = q('#h-quest'), cs = getComputedStyle(hq), ch = getComputedStyle(hq, '::after');
  const mask = ch.maskImage && ch.maskImage !== 'none' ? ch.maskImage : ch.webkitMaskImage;
  const hb = r(hq);
  return {
    hud: r(q('#hud')), stack: q('#hud').classList.contains('stack'), date: r(q('.hud-l')), stats: r(q('.h-stats')), btns: [...document.querySelectorAll('#hud .hbtn')].map(r), quest: hb,
    chev: { content: ch.content, mask: /^url\(/.test(mask || '') ? 'url' : String(mask), w: parseFloat(ch.width), h: parseFloat(ch.height), right: parseFloat(ch.right), padR: parseFloat(cs.paddingRight), bg: ch.backgroundColor, fg: cs.color },
  };
});
const size = async (t, w, h) => {
  await t.page.setViewportSize({ width: w, height: h });
  await t.page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [w, h]);
  await t.game('act', 'render');
  await t.waitFrames(2);
};

export const tests = [
  {
    name: 'W6-S5-12 portrait phone HUD: date, purse and buttons share one 44 px row, the goals button is 44 px with a chevron, and Tab + Enter opens Journal Goals',
    async run(t) {
      const phone = t.viewport === 'mobile';
      await chapter(t, 1);
      await t.game('act', 'render');
      try {
        const sizes = phone ? [[390, 844], [360, 780], [320, 568]] : [[1280, 800]];
        for (const [w, h] of sizes) {
          const vp = `${w}x${h}`;
          await size(t, w, h);
          const H = await hudGeo(t);
          // The chevron: a whole-pixel mask in the text colour, inside the button's own right padding (clear of the text).
          t.equal([H.chev.content, H.chev.mask, H.chev.w, H.chev.h], ['""', 'url', 10, 14], `${vp}: #h-quest draws a 10x14 chevron`);
          t.expect(H.chev.padR >= H.chev.right + H.chev.w, `${vp}: the chevron sits in the button's right padding (${H.chev.right}+${H.chev.w} <= ${H.chev.padR})`);
          t.equal(H.chev.bg, H.chev.fg, `${vp}: the chevron is in the button's text colour`);
          if (phone) {
            const row1 = w >= 360 ? [H.date, H.stats, ...H.btns] : [H.date];
            const row2 = w >= 360 ? [] : [H.stats, ...H.btns];
            t.equal(row1.map((b) => b.h), row1.map(() => 44), `${vp}: every top-row box is 44 px tall`);
            t.equal(new Set(row1.map((b) => b.t)).size, 1, `${vp}: the top row's boxes share one top edge (${row1.map((b) => b.t)})`);
            if (row2.length) {
              t.equal(row2.map((b) => b.h), row2.map(() => 44), `${vp}: the stacked second row is 44 px tall too`);
              t.equal(new Set(row2.map((b) => b.t)).size, 1, `${vp}: the stacked second row shares one top edge`);
            }
            t.equal(H.quest.h, 44, `${vp}: the goals button is 44 px tall`);
            t.expect(H.quest.w >= H.hud.w - 16, `${vp}: the goals button spans the HUD (${H.quest.w}/${H.hud.w})`);
            if (w >= 390) await t.checkLayout(); // under 390 px the 8-slot in-play hotbar is wider than the window (ruling 18, not this batch)
            await t.page.screenshot({ path: `${t.shotDir}/w4-b23-hud-${vp}.png`, clip: { x: 0, y: 0, width: w, height: Math.min(h, H.hud.b + 8) } });
          }
        }
        if (phone) {
          // Landscape phones keep their own single-row HUD (not part of this item): still one row, 44 px buttons.
          await size(t, 844, 390);
          const L = await hudGeo(t);
          t.expect(L.hud.h <= 64 && L.btns.every((b) => b.h >= 44), `844x390: the landscape HUD is still one compact row (${L.hud.h} px)`);
          await t.checkLayout();
          await size(t, 390, 844);
        }
        await t.shot('w4-b23-hud-quest');

        // Keyboard: Tab reaches the goals button (its name says what it opens) and Enter opens Journal on Goals, even
        // when the Journal was last left on another tab.
        await t.game('scene', 'journal');
        await t.page.click('[data-act="jtab"]:not([data-arg="goals"])');
        await t.page.waitForSelector('[data-act="jtab"]:not([data-arg="goals"]).on');
        await t.game('act', 'closeAll');
        await t.game('act', 'render');
        await t.page.evaluate(() => { document.activeElement && document.activeElement.blur(); });
        let hit = false;
        for (let k = 0; k < 12 && !hit; k++) {
          await t.page.keyboard.press('Tab');
          hit = await t.page.evaluate(() => document.activeElement && document.activeElement.id === 'h-quest');
        }
        t.expect(hit, 'Tab reaches #h-quest');
        const name = await t.page.getAttribute('#h-quest', 'aria-label');
        t.expect(/^Chapter 1 goals: .*Open Journal goals\.$/.test(name || ''), `#h-quest has an accessible name that says it opens Journal goals (${name})`);
        await t.page.keyboard.press('Enter');
        await t.page.waitForSelector('#screen:not([hidden]) [data-act="jtab"][data-arg="goals"].on', { timeout: 3000 }).catch(() => {});
        const s = await t.state();
        t.equal(s.modal, 'journal', 'Enter on #h-quest opens the Journal');
        t.expect(!!(await t.page.$('[data-act="jtab"][data-arg="goals"].on')), 'on its Goals tab');
        await t.game('act', 'closeAll');
      } finally {
        await t.page.setViewportSize({ width: t.vp.width, height: t.vp.height });
      }
    },
  },
];
