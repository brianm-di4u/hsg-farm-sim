// W4-B18 (wave 4, WF-5 input_accessibility), item W5-P-N06.
// Hotbar: every way of picking a slot (Digit1-8, Q, R, a slot click or tap, the wheel) goes through one selectSlot(),
//   which says "Slot N: Item" once in the polite #sr region (no toast, the nameplate stays aria-hidden) and shows the
//   selected-item nameplate again, even when the slot was already selected (its digit or a click on it), so a player
//   who lost track can ask. The ui_hotbar tick per actual change is pinned by tests/w4-b15.test.mjs.
// Touch: page pan and pinch stay blocked on the game view, the touch pad and buttons, the HUD and the hotbar; screens
//   and panels take vertical pans only (pan-y), so a long Help, Journal or Settings panel scrolls by a touch drag and a
//   pinch on a screen's backdrop does not zoom the page. body itself sets no touch-action.
// Nothing here is random, and every wait is on state (the selection, the panel's scrollTop, the page scale, the
// plate's animation), never on time (rulings 9 and 13).
import { chapter } from './helpers.mjs';

// Every non-empty text the #sr region takes, and every toast added, from page load on.
function srTap() {
  const log = window.__srLog = { sr: [], toasts: 0 };
  const arm = () => {
    const sr = document.getElementById('sr'), ts = document.getElementById('toasts');
    if (!sr || !ts) return requestAnimationFrame(arm);
    new MutationObserver(() => { if (sr.textContent) log.sr.push(sr.textContent); }).observe(sr, { childList: true, characterData: true, subtree: true });
    new MutationObserver((ms) => { for (const m of ms) log.toasts += m.addedNodes.length; }).observe(ts, { childList: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm); else arm();
}

// A two-finger pinch (spread from d0 to d1 px either side of the centre) through CDP touch events.
async function pinch(t, [cx, cy], d0 = 12, d1 = 90) {
  const cdp = await t.page.context().newCDPSession(t.page);
  const pts = (d) => [{ x: cx - d, y: cy, id: 1, radiusX: 4, radiusY: 4, force: 1 }, { x: cx + d, y: cy, id: 2, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 + (d1 - d0) * i / 10) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}
const pageView = (t) => t.page.evaluate(() => ({ scale: +visualViewport.scale.toFixed(3), top: Math.round(visualViewport.pageTop), left: Math.round(visualViewport.pageLeft), scrollY: Math.round(scrollY), docTop: document.scrollingElement.scrollTop }));
const unzoomed = { scale: 1, top: 0, left: 0, scrollY: 0, docTop: 0 };
// A full-screen touch-action:auto layer over everything (a pinch on it may zoom the page), on or off.
const probe = (t, on) => t.page.evaluate((on) => {
  const old = document.getElementById('b18-probe'); if (old) old.remove();
  if (on) { const d = document.createElement('div'); d.id = 'b18-probe'; d.style.cssText = 'position:fixed;inset:0;z-index:99;touch-action:auto'; document.body.append(d); }
}, on);
// Back to scale 1: ask CDP, and if a gesture still settling wins, pinch back in on the probe (the scale never goes under 1).
async function resetZoom(t) {
  const one = () => t.page.waitForFunction(() => visualViewport.scale === 1, null, { timeout: 1000 }).then(() => true, () => false);
  await probe(t, true);
  let ok = false;
  for (let i = 0; i < 5 && !ok; i++) {
    const cdp = await t.page.context().newCDPSession(t.page);
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }).catch(() => {});
    await cdp.send('Emulation.resetPageScaleFactor').catch(() => {});
    await cdp.detach();
    ok = await one();
    if (!ok) { await pinch(t, [195, 420], 160, 4); ok = await one(); }
  }
  await probe(t, false);
  if (!ok) t.fail(`could not reset the page zoom (${JSON.stringify(await pageView(t))})`);
  return ok;
}
// The page is neither scrolled nor zoomed; if it is, say so and put it back so the next check starts clean.
async function still(t, msg) {
  await t.waitFrames(3);
  const v = await pageView(t);
  t.equal(v, unzoomed, msg);
  if (v.scale !== 1) await resetZoom(t);
}

export const tests = [
  {
    name: 'W5-P-N06 every hotbar path says "Slot N: Item" once in the polite #sr region and shows the nameplate, even for the slot already selected',
    viewports: ['desktop'],
    initScript: srTap,
    async run(t) {
      await chapter(t, 1);
      await t.page.evaluate(() => { window.__vovApp.gm.S.sel = 0; });
      await t.waitFrames(2);
      t.equal(await t.page.$eval('#sr', (e) => e.getAttribute('aria-live')), 'polite', '#sr is a polite live region');
      const sel = async () => (await t.state()).sel;
      // What one input made #sr say and how many toasts it added, then the plate as drawn on the next frames.
      const said = async (fn) => {
        const n = await t.page.evaluate(() => [window.__srLog.sr.length, window.__srLog.toasts]);
        await fn();
        await t.waitFrames(2);
        return t.page.evaluate((n) => ({ sr: window.__srLog.sr.slice(n[0]), toasts: window.__srLog.toasts - n[1] }), n);
      };
      const slotLabel = (i) => t.page.$eval(`#hotbar [data-act="hot"][data-arg="${i}"]`, (b) => b.getAttribute('aria-label'));
      const plate = () => t.page.evaluate(() => {
        const p = document.getElementById('hot-name');
        if (!p) return null;
        const a = p.getAnimations()[0];
        return { text: p.textContent, hidden: p.getAttribute('aria-hidden'), marked: p.__b18 === 1, state: a ? a.playState : 'none', opacity: getComputedStyle(p).opacity };
      });
      // Let the plate fade out as if it had been read: finish its animation and mark the node.
      const fade = async () => {
        await t.page.evaluate(() => { const p = document.getElementById('hot-name'); p.__b18 = 1; p.getAnimations().forEach((a) => a.finish()); });
        const p = await plate();
        t.expect(p && p.state === 'finished' && p.opacity === '0', `the plate fades once read (${JSON.stringify(p)})`);
      };
      const once = async (what, w, slot) => {
        t.equal(await sel(), slot, `${what} selects slot ${slot + 1}`);
        t.equal(w.toasts, 0, `${what} adds no toast`);
        t.equal(w.sr.length, 1, `${what} says one line in #sr (${JSON.stringify(w.sr)})`);
        const label = await slotLabel(slot);
        t.expect(/^Slot \d: \S/.test(w.sr[0] || '') && w.sr[0].startsWith(`Slot ${slot + 1}: `) && label.startsWith(w.sr[0]), `${what}: #sr says "${w.sr[0]}", the slot's own name (${label})`);
        const p = await plate();
        if (!/empty$/.test(w.sr[0] || '')) {
          t.expect(p && w.sr[0] === `Slot ${slot + 1}: ${p.text}`, `${what}: the nameplate names the same item (${JSON.stringify(p)})`);
          t.expect(p && p.hidden === 'true' && p.opacity === '1', `${what}: the nameplate shows and is not read a second time (${JSON.stringify(p)})`);
        }
      };

      await once('Digit3', await said(() => t.page.keyboard.press('Digit3')), 2);
      await once('Q', await said(() => t.page.keyboard.press('KeyQ')), 1);
      await once('R', await said(() => t.page.keyboard.press('KeyR')), 2);
      await once('a click on slot 1', await said(() => t.page.click('[data-act="hot"][data-arg="0"]')), 0);
      await t.page.evaluate(() => { window.__vovApp.wheelAt = -1e9; });
      await once('the wheel', await said(() => t.page.evaluate(() => document.getElementById('view').dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })))), 1);

      // The selected slot asked again: its digit, then a click on it. Still one line, and the faded plate comes back.
      await fade();
      let w = await said(() => t.page.keyboard.press('Digit2'));
      await once('Digit2 on the selected slot 2', w, 1);
      let p = await plate();
      t.expect(p && (!p.marked || p.state !== 'finished') && p.opacity === '1', `Digit2 on the selected slot shows the faded nameplate again (${JSON.stringify(p)})`);
      await fade();
      w = await said(() => t.page.click('[data-act="hot"][data-arg="1"]'));
      await once('a click on the selected slot 2', w, 1);
      p = await plate();
      t.expect(p && (!p.marked || p.state !== 'finished') && p.opacity === '1', `a click on the selected slot shows the faded nameplate again (${JSON.stringify(p)})`);
      await t.shot('w4-b18-nameplate');
    },
  },
  {
    name: 'W5-P-N06 touch: long Help, Journal and Settings panels scroll by a touch drag; the game view, pad, buttons, HUD and hotbar never pan or pinch the page, nor does a screen backdrop',
    viewports: ['mobile'],
    async run(t) {
      await chapter(t, 1);
      t.expect((await t.state()).touch, 'touch controls show on a touch phone');
      const ta = () => t.page.evaluate(() => {
        const of = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).touchAction : 'missing'; };
        return { body: of('body'), view: of('#view'), touch: of('#touch'), pad: of('.pad'), tbtn: of('.tbtn'), hud: of('#hud'), hotbar: of('#hotbar'), screen: of('#screen'), panel: of('#screen .panel') };
      });
      const play = await ta();
      t.equal({ body: play.body, view: play.view, touch: play.touch, pad: play.pad, tbtn: play.tbtn, hud: play.hud, hotbar: play.hotbar },
        { body: 'auto', view: 'none', touch: 'none', pad: 'none', tbtn: 'none', hud: 'none', hotbar: 'none' }, 'in play: body sets nothing, the view, pad, buttons, HUD and hotbar block pan and pinch');
      const box = (sel) => t.page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, t: r.top, r: r.right, b: r.bottom }; });

      // A pinch that may zoom (a bare touch-action:auto probe) does zoom here, so a pinch that does not is a real block.
      await probe(t, true);
      await pinch(t, [195, 380]);
      const zoomed = await t.page.waitForFunction(() => visualViewport.scale > 1.05, null, { timeout: 3000 }).then(() => true, () => false);
      t.expect(zoomed, `control: a pinch on a touch-action:auto element zooms the page in this browser (${JSON.stringify(await pageView(t))})`);
      await resetZoom(t);

      // Steering: drags and a pinch on the game view, the pad and the hotbar leave the page where it is.
      const view = { x: 195, y: 300 };
      await t.touchDrag([view.x, view.y], [view.x, view.y - 220], { steps: 10 });
      await t.touchDrag([view.x, view.y], [view.x + 120, view.y + 160], { steps: 10 });
      await still(t, 'drags on the game view leave the page unscrolled');
      await pinch(t, [view.x, view.y]);
      await still(t, 'a pinch on the game view does not zoom the page');
      const hb = await box('#hotbar'), pad = await box('#pad');
      await pinch(t, [hb.x, hb.y]);
      await still(t, 'a pinch on the hotbar does not zoom the page');
      await pinch(t, [pad.x, pad.y]);
      await still(t, 'a pinch on the touch pad does not zoom the page');
      const hud = await box('#hud .h-btns');
      await pinch(t, [hud.x, hud.y]);
      await still(t, 'a pinch on the HUD buttons does not zoom the page');
      await t.game('step', 2);

      for (const name of ['help', 'journal', 'settings']) {
        await t.game('scene', name);
        await t.page.waitForSelector('#screen:not([hidden]) .panel');
        await t.waitForAnimations();
        const s = await ta();
        t.equal({ screen: s.screen, panel: s.panel }, { screen: 'pan-y', panel: 'pan-y' }, `${name}: the screen and its panel take vertical pans only`);
        const pan = await t.page.$eval('#screen .panel', (p) => { p.scrollTop = 0; return { can: p.scrollHeight > p.clientHeight + 40, h: p.scrollHeight, c: p.clientHeight }; });
        t.expect(pan.can, `${name}: the panel is long at 390x844 (${pan.h} > ${pan.c})`);
        const pb = await box('#screen .panel');
        await t.touchDrag([pb.x, pb.b - 60], [pb.x, pb.t + 60], { steps: 12 });
        const moved = await t.page.waitForFunction(() => document.querySelector('#screen .panel').scrollTop > 40, null, { timeout: 3000 }).then(() => true, () => false);
        const top = await t.page.$eval('#screen .panel', (p) => p.scrollTop);
        t.expect(moved, `${name}: a touch drag up scrolls the panel (scrollTop ${top})`);
        await still(t, `${name}: the page itself does not scroll or zoom`);
        await t.game('scene', 'game');
      }

      // A short screen (the pause menu) leaves a wide backdrop: a pinch on it does not zoom the page.
      await t.game('scene', 'pause');
      await t.page.waitForSelector('#screen:not([hidden]) .panel');
      await t.waitForAnimations();
      const pb = await box('#screen .panel');
      t.expect(pb.t > 120, `the pause panel leaves backdrop above it (${pb.t})`);
      await pinch(t, [195, Math.round(pb.t / 2)]);
      await still(t, 'a pinch on a screen backdrop does not zoom the page');
    },
  },
];
