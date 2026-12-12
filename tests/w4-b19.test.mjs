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
  {
    name: 'W5-S3-05 at 320x568, 390x844, 844x390, 1280x800 and 2560x1080: the HUD keeps within 1440 px, centred; a long panel keeps its head and Close in view, Tab never hides a control under the head, keys and touch still scroll it, and the bottom fade shows only while more sits below',
    async run(t) {
      const sizes = t.viewport === 'mobile' ? [[390, 844], [320, 568], [844, 390]] : [[1280, 800], [2560, 1080]];
      await chapter(t, 1);
      let longSeen = 0;
      for (const [w, h] of sizes) {
        const vp = `${w}x${h}`;
        await t.page.setViewportSize({ width: w, height: h });
        await t.game('scene', 'game');
        await t.page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [w, h]);
        await t.waitFrames(3);

        // HUD: never wider than 1440 px, and centred when the window is wider.
        const hud = await t.page.$eval('#hud', (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right) }; });
        const hw = Math.min(w, 1440), hl = Math.round((w - hw) / 2);
        t.equal(hud, { l: hl, r: hl + hw }, `${vp}: the HUD spans ${hw} px, centred`);
        const off = await t.page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth + 1); }).map((b) => `${b.id || b.className}:${b.getAttribute('aria-label') || b.textContent.trim()}@${Math.round(b.getBoundingClientRect().left)}..${Math.round(b.getBoundingClientRect().right)}`));
        t.equal(off, [], `${vp} in play: every button stays on screen`);
        await t.checkLayout();
        if (w < 360) {
          // Owner Decision 179 (ruling 18): below 360 px the in-game hotbar shows 2 rows of 4 >= 44 px slots, fully on screen and clear of touch controls, nameplate, prompt and HUD.
          const narrow = await t.page.evaluate(() => {
            const box = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), ol: e.offsetLeft, ot: e.offsetTop }; };
            const hit = (a, b) => a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
            const hb = document.getElementById('hotbar'), slots = [...hb.querySelectorAll('.slot')].map(box);
            const cols = new Set(slots.map((s) => s.ol)).size, rows = new Set(slots.map((s) => s.ot)).size;
            const minSlot = Math.min(...slots.map((s) => Math.min(s.w, s.h)));
            const hot = box(hb), pad = document.getElementById('pad'), abtns = document.querySelector('.abtns'), hud = box(document.getElementById('hud'));
            const padB = pad && !pad.closest('[hidden]') ? box(pad) : null;
            const abB = abtns && !abtns.closest('[hidden]') ? box(abtns) : null;
            const hn = document.getElementById('hot-name'), pr = document.getElementById('prompt');
            const hnB = hn ? box(hn) : null, prB = pr && !pr.hidden ? box(pr) : null;
            return { n: slots.length, cols, rows, minSlot, onScreen: hot.l >= 0 && hot.r <= innerWidth + 1 && hot.b <= innerHeight + 1,
              padClear: !hit(padB, hot) && !hit(padB, abB), abtnsClear: !hit(abB, hot),
              nameClear: !hnB || (!hit(hnB, hot) && !hit(hnB, padB) && !hit(hnB, hud)),
              promptClear: !prB || (!hit(prB, hot) && !hit(prB, padB) && !hit(prB, abB) && !hit(prB, hud)) };
          });
          t.equal(narrow, { n: 8, cols: 4, rows: 2, minSlot: narrow.minSlot >= 44 ? narrow.minSlot : -1, onScreen: true, padClear: true, abtnsClear: true, nameClear: true, promptClear: true }, `${vp}: 2x4 hotbar with >=44 px slots, on screen and clear of touch/HUD/prompt (${JSON.stringify(narrow)})`);
          await t.shot(`w4-b19-${vp}-hud`);
        } else if (w === 390) {
          const single = await t.page.evaluate(() => {
            const slots = [...document.querySelectorAll('#hotbar .slot')].map((e) => ({ ol: e.offsetLeft, ot: e.offsetTop }));
            return { cols: new Set(slots.map((s) => s.ol)).size, rows: new Set(slots.map((s) => s.ot)).size };
          });
          t.equal(single, { cols: 8, rows: 1 }, `${vp}: hotbar stays 1 row of 8 at >= 360 px`);
        }
        if (w > 1440) await t.shot(`w4-b19-${vp}-hud`);

        for (const name of ['inventory', 'chest', 'bin', 'settings', 'help', 'journal']) {
          await open(t, name);
          await t.checkLayout();
          // Where the panel is, the head and its Close, the first row under the head, the last live control, the fade.
          const geo = () => t.page.evaluate(() => {
            const p = document.querySelector('#screen > .panel'), hd = p.querySelector(':scope > .panel-head'), c = hd && hd.querySelector('[data-act="close"]');
            const box = (e) => e.getBoundingClientRect(), pr = box(p), inTop = pr.top + p.clientTop, inBot = inTop + p.clientHeight;
            const hit = (e) => { const r = box(e); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); };
            // The last live control in the panel's final half-screen of content (a panel whose end is plain text has none).
            const btns = [...p.querySelectorAll('button:not([disabled])')].filter((b) => (!hd || !hd.contains(b)) && b.getClientRects().length && b.getBoundingClientRect().height > 0), lastB = btns[btns.length - 1];
            const last = lastB && box(lastB).top - pr.top + p.scrollTop >= p.scrollHeight - p.clientHeight / 2 ? lastB : null;
            const fade = getComputedStyle(p, '::after');
            return { top: p.scrollTop, max: p.scrollHeight - p.clientHeight, head: !!hd && getComputedStyle(hd).position, headAt: hd ? Math.round(box(hd).top - inTop) : null,
              closeIn: !!c && box(c).top >= inTop - 0.5 && box(c).bottom <= inBot + 0.5, closeHit: !!c && hit(c), firstBelow: !!hd && box(hd.nextElementSibling).top >= box(hd).bottom - 0.5,
              lastHit: last ? hit(last) && box(last).bottom <= inBot + 0.5 : null, lastWhat: last ? (() => { const r = box(last), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return `${last.outerHTML.slice(0, 120)} @${Math.round(r.top)}..${Math.round(r.bottom)} in ${Math.round(inTop)}..${Math.round(inBot)} hit ${e ? e.outerHTML.slice(0, 120) : null}`; })() : null, more: p.classList.contains('more'), scrolled: p.classList.contains('scrolled'), fade: fade.opacity, fadeTaps: fade.pointerEvents !== 'none' };
          });
          const at0 = await geo();
          t.equal([at0.head, at0.headAt, at0.closeHit, at0.firstBelow, at0.scrolled, at0.fadeTaps], ['sticky', 0, true, true, false, false], `${vp} ${name}: at the top the head sits at the top, its Close is clear, the first row starts under it, and the fade never takes a tap`);
          if (at0.max <= 1) {
            t.equal([at0.more, at0.fade], [false, '0'], `${vp} ${name}: a panel that fits shows no bottom fade`);
            await t.shot(`w4-b19-${vp}-${name}`);
            continue;
          }
          longSeen++;
          t.equal([at0.more, at0.fade], [true, '1'], `${vp} ${name}: a long panel shows the bottom fade while more sits below`);
          await t.shot(`w4-b19-${vp}-${name}`);
          // Halfway, then at the end: the head stays at the top with Close clear; at the end the fade is gone and the
          // last row's controls take their own taps.
          await t.page.$eval('#screen > .panel', (p) => { p.scrollTop = Math.round((p.scrollHeight - p.clientHeight) / 2); });
          await t.page.waitForFunction(() => document.querySelector('#screen > .panel.scrolled'), null, { timeout: 3000 }).catch(() => {});
          const mid = await geo();
          t.equal([mid.headAt, mid.closeIn, mid.closeHit, mid.more], [0, true, true, true], `${vp} ${name}: halfway down the head is still at the top with Close clear, and more sits below`);
          await t.page.$eval('#screen > .panel', (p) => { p.scrollTop = p.scrollHeight; });
          await t.page.waitForFunction(() => !document.querySelector('#screen > .panel.more'), null, { timeout: 3000 }).catch(() => {});
          const end = await geo();
          t.equal([end.headAt, end.closeIn, end.closeHit, end.scrolled, end.more, end.fade, end.lastHit === false ? false : true], [0, true, true, true, false, '0', true], `${vp} ${name}: at the end the head and Close are still in view, the fade is gone and the last row's controls are clear (${end.lastWhat})`);
          await t.shot(`w4-b19-${vp}-${name}-end`);
        }

        // Keyboard, on Settings: Tab and Shift+Tab walk every control in page order, and each one focused lies fully
        // in view under the head; Page Down from Close scrolls the panel.
        await open(t, 'settings');
        const long = await t.page.$eval('#screen > .panel', (p) => p.scrollHeight - p.clientHeight > 1);
        if (!long) { t.log(`${vp}: Settings fits, keyboard scroll check skipped`); continue; }
        const order = await t.page.evaluate(() => {
          const s = document.getElementById('screen');
          const f = [...s.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')].filter((e) => e.offsetParent !== null);
          f.forEach((e, i) => { e.dataset.b19 = i; });
          return { n: f.length, at: f.indexOf(document.activeElement) };
        });
        const focused = () => t.page.evaluate(() => {
          const a = document.activeElement, p = document.querySelector('#screen > .panel'), hd = p.querySelector(':scope > .panel-head');
          const r = a.getBoundingClientRect(), inTop = p.getBoundingClientRect().top + p.clientTop, hb = hd ? hd.getBoundingClientRect().bottom : inTop, inBot = inTop + p.clientHeight;
          return { i: a.dataset.b19 == null ? -1 : +a.dataset.b19, clear: (!!hd && hd.contains(a)) || (r.top >= hb - 0.5 && r.bottom <= inBot + 0.5) };
        });
        const walk = async (key, step) => {
          const seen = [], hidden = [];
          let cur = (await focused()).i;
          for (let k = 0; k < order.n; k++) {
            await t.page.keyboard.press(key);
            const want = (cur + step + order.n) % order.n;
            await t.page.waitForFunction((w) => document.activeElement && document.activeElement.dataset.b19 === String(w), want, { timeout: 2000 }).catch(() => {});
            const f = await focused();
            seen.push(f.i); if (!f.clear) hidden.push(f.i);
            cur = f.i;
          }
          return { seen, hidden };
        };
        const fwd = await walk('Tab', 1);
        t.equal(fwd.seen, Array.from({ length: order.n }, (_, k) => (order.at + 1 + k) % order.n), `${vp}: Tab walks every Settings control in page order`);
        t.equal(fwd.hidden, [], `${vp}: no control reached by Tab is hidden under the head or below the panel`);
        const back = await walk('Shift+Tab', -1);
        t.equal(back.hidden, [], `${vp}: no control reached by Shift+Tab is hidden under the head or below the panel`);
        await t.page.$eval('#screen > .panel', (p) => { p.scrollTop = 0; p.querySelector('[data-act="close"]').focus(); });
        await t.page.waitForFunction(() => !document.querySelector('#screen > .panel.scrolled'), null, { timeout: 3000 }).catch(() => {});
        await t.page.keyboard.press('PageDown');
        const paged = await t.page.waitForFunction(() => document.querySelector('#screen > .panel').scrollTop > 40, null, { timeout: 3000 }).then(() => true, () => false);
        t.expect(paged, `${vp}: Page Down with Close focused scrolls the panel`);
        // The key scroll glides: wait until scrollTop holds for 5 frames.
        await t.page.evaluate(() => new Promise((r) => { const p = document.querySelector('#screen > .panel'); let last = -1, same = 0; const f = () => { if (p.scrollTop === last) { if (++same >= 5) return r(); } else { same = 0; last = p.scrollTop; } requestAnimationFrame(f); }; f(); }));
        // Touch: a drag that starts on the stuck head still scrolls the panel (the head is part of it).
        if (t.viewport === 'mobile') {
          const hb = await t.page.$eval('#screen > .panel h2', (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
          const top0 = await t.page.$eval('#screen > .panel', (p) => p.scrollTop);
          await t.touchDrag(hb, [hb[0], hb[1] + Math.min(200, h / 3)], { steps: 10 });
          const up = await t.page.waitForFunction((y) => document.querySelector('#screen > .panel').scrollTop < y - 20, top0, { timeout: 3000 }).then(() => true, () => false);
          t.expect(up, `${vp}: a touch drag down on the head scrolls the panel back up`);
        }
      }
      t.expect(longSeen >= (t.viewport === 'mobile' ? 6 : 1), `long panels were checked (${longSeen})`);
      // A short screen keeps its plain look: no fade, no rule.
      await t.page.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
      await t.page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, sizes[0]);
      await open(t, 'pause');
      const pause = await t.page.$eval('#screen > .panel', (p) => [p.classList.contains('more'), p.classList.contains('scrolled'), getComputedStyle(p, '::after').opacity]);
      t.equal(pause, [false, false, '0'], 'the short Pause panel shows no fade and no head rule');
    },
  },
];
