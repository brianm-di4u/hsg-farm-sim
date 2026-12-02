// W3-B14 (wave 3, WF-5 UI motion graphics).
// W5-S4-03: HUD and hotbar feedback that stays still when all is well: the cash chip and balance roll, the energy ease,
// ghost drain and restore flash, the low-energy and empty-jug cadence, the goal ring and 5/5 gold rim, the prompt pop and
// the gold bite hop, the 2 px selected-slot lift and the 1400/200 ms nameplate; reduced motion keeps the static forms.
// W5-S4-04: the era wipe skips on a fresh Space/Enter, click or tap from 400 ms in (never under the test clock, never
// earlier, and the skip never presses the intro card's button); the Morning Summary's rows come in 60 ms apart with
// Earned counting up, the Chronicle's six stewards 120 ms apart, and both buttons are focused and live at once.
import { chapter, click } from './helpers.mjs';

const css = (t, sel, props, pseudo = null) => t.page.evaluate(([sel, props, pseudo]) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  const cs = getComputedStyle(el, pseudo);
  return Object.fromEntries(props.map((p) => [p, cs[p]]));
}, [sel, props, pseudo]);
// Change the purse directly (setState resets the HUD on purpose) and record every text #h-money shows.
const spend = (t, d) => t.page.evaluate((d) => {
  const el = document.getElementById('h-money');
  window.__mLog = [];
  window.__mObs?.disconnect();
  window.__mObs = new MutationObserver(() => window.__mLog.push(el.textContent));
  window.__mObs.observe(el, { childList: true, characterData: true, subtree: true });
  window.__vovApp.gm.S.money += d;
}, d);
const chipGone = (t) => t.page.waitForFunction(() => !document.querySelector('.m-chip'), null, { timeout: 3000 });
const SUM = { date: 'Spring 1, 1886', shipped: [{ id: 'radish', n: 2, total: 30 }], total: 30, rent: 8, wilted: 0 };
const motion = async (t, v) => { await t.game('scene', 'settings'); await click(t, 'motion', v); await t.game('act', 'closeAll'); };

export const tests = [
  {
    name: 'W5-S4-03 cash chip and balance roll, energy ease, ghost drain, restore flash and the low cadence',
    async run(t) {
      await chapter(t, 3, { money: 100 });
      await t.game('step', 1);
      t.equal(await t.page.$('.m-chip'), null, 'no chip for the first value after a new game');
      await spend(t, 25);
      await t.game('step', 1);
      let c = await t.page.evaluate(() => { const e = document.querySelector('.m-chip'); return e && { text: e.textContent, anim: getComputedStyle(e).animationName, dur: getComputedStyle(e).animationDuration, timing: getComputedStyle(e).animationTimingFunction, hidden: e.getAttribute('aria-hidden') }; });
      t.expect(c && c.text === '+$25' && c.anim === 'm-rise' && c.dur === '0.65s' && /steps\(5/.test(c.timing) && c.hidden === 'true', `a +$25 chip rises in 2 px steps over 650 ms at Ch 3 (${JSON.stringify(c)})`);
      await t.waitIdle();
      // The roll runs on wall-clock frames, so on a slow runner it can still be going after idle: wait for it to land.
      await t.page.waitForFunction(() => window.__mLog.length > 1 && window.__mLog[window.__mLog.length - 1] === '$125', null, { timeout: 5000 }).catch(() => {});
      const log = await t.page.evaluate(() => window.__mLog);
      t.equal(await t.page.textContent('#h-money'), '$125', 'the balance settles on the new value');
      t.expect(log[0] === '$125' && log[log.length - 1] === '$125' && log.some((x) => x !== '$125') && log.every((x) => /^\$1[0-2]\d$/.test(x)), `the balance shows its final value first, then rolls up through whole dollars to it (${log.join(' ')})`);
      await spend(t, -10);
      await t.game('step', 1);
      t.equal(await t.page.textContent('.m-chip'), '+$15', 'a change while the chip shows adds to it');
      await chipGone(t);
      await spend(t, -40);
      await t.game('step', 1);
      t.equal(await t.page.textContent('.m-chip'), '-$40', 'a spend shows -$40');
      await chipGone(t);

      // Energy: the fill eases over a ghost that drains behind it; a restore flashes; only low energy rings.
      const bar = await css(t, '#h-ebar', ['transitionProperty', 'transitionDuration', 'animationName']);
      t.expect(/width/.test(bar.transitionProperty) && bar.transitionDuration === '0.22s', `the energy fill eases its width over 220 ms (${JSON.stringify(bar)})`);
      t.equal((await css(t, '.h-energy .bar .eg', ['transitionDuration'])).transitionDuration, '0.38s', 'the ghost drains over 380 ms');
      t.equal((await css(t, '.h-energy .bar', ['animationName'])).animationName, 'none', 'a healthy bar has no idle motion');
      await t.page.evaluate(() => { window.__vovApp.gm.S.energy = 40; });
      await t.game('step', 1);
      const g = await t.page.evaluate(() => ({ eg: document.querySelector('.h-energy .bar .eg').style.width, fill: document.getElementById('h-ebar').style.width, flash: document.getElementById('h-ebar').classList.contains('flash') }));
      t.expect(g.eg === g.fill && !g.flash, `the ghost follows the fill on a drain, with no flash (${JSON.stringify(g)})`);
      await t.page.evaluate(() => { window.__vovApp.gm.S.energy = 60; });
      await t.game('step', 1);
      t.equal((await css(t, '#h-ebar', ['animationName'])).animationName, 'flash', 'a restore flashes the fill');
      await t.page.evaluate(() => { window.__vovApp.gm.S.energy = 10; });
      await t.game('step', 1);
      const low = await t.page.evaluate(() => { const b = document.querySelector('.h-energy.low .bar'), cs = b && getComputedStyle(b); return b && { anim: cs.animationName, dur: cs.animationDuration, it: cs.animationIterationCount, outline: cs.outlineStyle }; });
      t.expect(low && low.anim === 'cad' && low.dur === '1.4s' && low.it === 'infinite' && low.outline === 'solid', `low energy rings on a 1.4 s outline cadence (${JSON.stringify(low)})`);
      await t.page.evaluate(() => { window.__vovApp.gm.S.energy = 60; });
      await t.game('step', 1);
      t.equal((await css(t, '.h-energy .bar', ['animationName'])).animationName, 'none', 'the cadence stops once energy is back above 15');
      await t.checkLayout();
    },
  },
  {
    name: 'W5-S4-03 goal ring and 5/5 gold rim, prompt pop and gold bite hop, slot lift, empty jug and the nameplate',
    async run(t) {
      await chapter(t, 3);
      await t.game('step', 1);
      t.equal((await css(t, '#h-quest', ['animationName'])).animationName, 'none', 'the tracker is still on arrival');
      const goal = (await t.state()).quests.find((x) => x.goal && !x.done).id;
      await t.page.evaluate((id) => { window.__vovApp.gm.S.quests[id].done = true; }, goal);
      await t.game('step', 1);
      const q = await css(t, '#h-quest', ['animationName', 'animationDuration']);
      t.expect(q.animationName === 'q-up' && q.animationDuration === '0.3s', `a goal step rings the tracker for 300 ms (${JSON.stringify(q)})`);
      await t.game('act', 'completeGoals');
      await t.game('step', 1);
      await t.waitForAnimations();
      const rim = await css(t, '#h-quest.goals-ready', ['boxShadow']);
      t.expect(rim && /rgb\(212, 175, 55\) 0px 0px 0px 2px/.test(rim.boxShadow), `5/5 ready adds a gold rim (${rim && rim.boxShadow})`);

      // The prompt pops in when it appears; a bite turns it gold with a '!' and hops it twice.
      await t.game('act', 'teleport', 21, 18, 'right');
      await t.game('act', 'selectItem', 'rod');
      await t.game('scene', 'pause');
      await t.game('act', 'closeAll');
      await t.game('step', 1);
      let p = await t.page.evaluate(() => { const e = document.getElementById('prompt'), cs = getComputedStyle(e); return { hidden: e.hidden, text: e.textContent, cls: e.className, anim: cs.animationName, dur: cs.animationDuration }; });
      t.expect(!p.hidden && /\bpop\b/.test(p.cls) && p.anim === 'pop' && p.dur === '0.09s', `the prompt pops in over 90 ms (${JSON.stringify(p)})`);
      await t.page.evaluate(() => { window.__vovApp.gm.S.fishing = { phase: 'wait', t: 0, biteAt: 2, win: 36, water: 'creek', x: 22, y: 18, empty: false }; });
      await t.game('step', 3);
      p = await t.page.evaluate(() => { const e = document.getElementById('prompt'), cs = getComputedStyle(e); return { text: e.textContent, bite: e.classList.contains('bite'), anim: cs.animationName, it: cs.animationIterationCount, bg: cs.backgroundColor, bang: getComputedStyle(e, '::before').content }; });
      t.expect(p.bite && /BITE! Reel now$/.test(p.text) && p.anim === 'hop' && p.it === '2' && p.bg === 'rgb(242, 193, 78)' && p.bang === '"!"', `a bite is a gold '!' prompt that hops twice (${JSON.stringify(p)})`);
      await t.shot('w3b14-bite-prompt', { wait: false });
      await t.page.evaluate(() => { window.__vovApp.gm.S.fishing = null; });
      await t.game('step', 1);
      t.expect(!(await t.page.evaluate(() => document.getElementById('prompt').classList.contains('bite'))), 'the gold goes when the bite ends');

      // The selected slot sits 2 px up; an empty jug says so and rings its meter; the nameplate holds 1400 ms and fades 200 ms.
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'jug' }], jug: 0 });
      await t.game('act', 'select', 0);
      await t.game('step', 1);
      t.equal((await css(t, '#hotbar .slot.sel', ['transform'])).transform, 'matrix(1, 0, 0, 1, 0, -2)', 'the selected slot lifts 2 px');
      t.equal((await css(t, '#hotbar .slot:not(.sel)', ['transform'])).transform, 'none', 'other slots stay down');
      const jug = await t.page.evaluate(() => { const b = document.querySelector('#hotbar .slot.jug-empty'), m = b && getComputedStyle(b.querySelector('.jug')); return b && { label: b.getAttribute('aria-label'), anim: m.animationName, outline: m.outlineStyle, edge: m.borderTopColor }; });
      t.expect(jug && /Watering jug \(empty\)$/.test(jug.label) && jug.anim === 'cad' && jug.outline === 'solid' && jug.edge === 'rgb(10, 12, 15)', `an empty jug is labelled and rings, its dark edge kept (${JSON.stringify(jug)})`);
      await t.game('setState', { jug: 10 });
      await t.game('step', 1);
      t.equal(await t.page.$('#hotbar .jug-empty'), null, 'a filled jug is still');
      const hn = await css(t, '#hot-name', ['animationName', 'animationDuration']);
      t.expect(hn.animationName === 'hn-fade' && hn.animationDuration === '1.6s', `the nameplate holds and fades over 1.6 s (${JSON.stringify(hn)})`);
      t.equal(await t.page.evaluate(() => [...document.styleSheets].flatMap((s) => [...s.cssRules]).find((r) => r.name === 'hn-fade')?.cssRules[0].keyText), '0%, 87.5%', 'it holds for 1400 of its 1600 ms');
      await t.checkLayout();
    },
  },
  {
    name: 'W5-S4-03 reduced motion: a still (+$N) for 900 ms, no roll, a still low outline and a solid gold bite',
    async run(t) {
      await chapter(t, 3, { money: 100 });
      await motion(t, 'reduced');
      await t.game('step', 1);
      await spend(t, 30);
      await t.game('step', 1);
      // W4-R13-01: the chip's life is read on the page clock (seen now, removed later), not sampled after a fixed wait.
      const c = await t.page.evaluate(() => {
        const e = document.querySelector('.m-chip');
        if (!e) return null;
        window.__chip = { seen: performance.now(), gone: null };
        new MutationObserver((rs, o) => { if (!e.isConnected) { window.__chip.gone = performance.now(); o.disconnect(); } }).observe(e.parentNode, { childList: true });
        return { text: e.textContent, anim: getComputedStyle(e).animationName, op: getComputedStyle(e).opacity };
      });
      t.expect(c && c.text === '(+$30)' && c.anim === 'none' && c.op === '1', `a still (+$30) chip (${JSON.stringify(c)})`);
      // A roll would run on animation frames and hold the game's isIdle() hook until it ends; wait for that state.
      t.expect(await t.waitForStable(), 'the HUD is idle');
      t.equal(await t.page.evaluate(() => [...new Set(window.__mLog)]), ['$130'], 'the balance changes at once, with no roll');
      await chipGone(t);
      const life = await t.page.evaluate(() => window.__chip.gone - window.__chip.seen);
      t.expect(life > 650, `the still chip stays past 650 ms (${Math.round(life)} ms from first seen to gone)`);
      await t.page.evaluate(() => { window.__vovApp.gm.S.energy = 10; });
      await t.game('step', 1);
      const low = await css(t, '.h-energy.low .bar', ['animationName', 'outlineStyle']);
      t.expect(low && low.animationName === 'none' && low.outlineStyle === 'solid', `low energy keeps a still outline (${JSON.stringify(low)})`);
      t.equal((await css(t, '.h-energy.low', ['content'], '::before')).content, '"!"', 'and its ! badge');
      await t.game('act', 'teleport', 21, 18, 'right');
      await t.page.evaluate(() => { window.__vovApp.gm.S.fishing = { phase: 'wait', t: 0, biteAt: 2, win: 36, water: 'creek', x: 22, y: 18, empty: false }; });
      await t.game('step', 3);
      const p = await css(t, '#prompt', ['animationName', 'backgroundColor']);
      t.expect(p.animationName === 'none' && p.backgroundColor === 'rgb(242, 193, 78)', `the bite prompt is solid gold and still (${JSON.stringify(p)})`);
      await t.page.evaluate(() => { window.__vovApp.gm.S.fishing = null; });
      await motion(t, 'auto');
    },
  },
  {
    name: 'W5-S4-04 the era wipe skips on a fresh Space/Enter, click or tap from 400 ms, never under the test clock',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      const turn = async () => { await t.game('act', 'completeGoals'); await t.game('act', 'turnEra'); t.expect((await t.state()).wipe, 'the wipe runs'); };
      const after400 = () => t.page.waitForFunction(() => { const w = window.__vovApp.fx.wipe; return w && performance.now() - w.t0 >= 420; }, null, { timeout: 3000 });
      await turn();
      const early = await t.page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true })); const w = window.__vovApp.fx.wipe; return { wipe: !!w, ms: w && Math.round(performance.now() - w.t0) }; });
      t.expect(early.wipe && early.ms < 400, `Space in the first 400 ms does not skip (${early.ms} ms)`);
      await after400();
      t.expect(await t.page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true, cancelable: true })); return !!window.__vovApp.fx.wipe; }), 'a held (repeating) Space does not skip');
      await t.page.keyboard.press('Enter');
      await t.game('step', 2);
      let s = await t.state();
      t.expect(!s.wipe && s.ch === 2 && s.modal === 'card', `Enter skips to the Chapter 2 intro card (${s.modal})`);
      await t.game('act', 'closeAll');
      await turn();
      await after400();
      await t.page.keyboard.press('Space');
      await t.game('step', 2);
      s = await t.state();
      t.expect(!s.wipe && s.ch === 3 && s.modal === 'card', `Space skips and its key-up does not press the card's button (${s.modal})`);
      await t.game('act', 'closeAll');
      await turn();
      await after400();
      const v = t.page.viewportSize();
      await t.page.mouse.click(v.width / 2, v.height / 2);
      await t.game('step', 2);
      s = await t.state();
      t.expect(!s.wipe && s.ch === 4 && s.modal === 'card', `a click skips, and lands on nothing behind (${s.modal})`);
      await t.game('act', 'closeAll');
      await turn();
      await after400();
      await t.game('act', 'animAt', 900);
      await t.page.keyboard.press('Space');
      t.expect((await t.state()).wipe, 'under the test clock (animAt) Space does not skip, so frame 900 stays deterministic');
      await t.game('act', 'endWipe');
      t.equal((await t.state()).modal, 'card', 'endWipe still ends it');
    },
  },
  {
    name: 'W5-S4-04 Morning Summary rows stagger 60 ms with an Earned roll, the Chronicle stewards 120 ms; both buttons live on frame 0',
    async run(t) {
      await chapter(t, 3, { money: 500 });
      await t.game('setState', { summary: SUM });
      const f0 = await t.page.evaluate(() => {
        window.__game.scene('summary');
        const s = document.getElementById('screen'), b = s.querySelector('[data-act="cardnext"]'), row = b.closest('.row'), e = s.querySelector('.earned');
        const rows = [...s.querySelectorAll('.cer > :not(.row)')].map((r) => { const cs = getComputedStyle(r); return cs.animationName + '@' + cs.animationDelay; });
        window.__eLog = [];
        new MutationObserver(() => window.__eLog.push(e.textContent)).observe(e, { childList: true, characterData: true, subtree: true });
        return { focus: document.activeElement === b, text: b.textContent, rowAnim: getComputedStyle(row).animationName, btnOp: getComputedStyle(b).opacity, earned: e.textContent, rows };
      });
      t.expect(f0.focus && f0.text === 'Start the day' && f0.rowAnim === 'none' && f0.btnOp === '1', `'Start the day' is drawn and focused on frame 0, with no stagger (${JSON.stringify(f0)})`);
      t.equal(f0.earned, '$38', 'Earned holds its final value before the first frame');
      const delays = f0.rows.map((r) => parseFloat(r.split('@')[1]));
      t.expect(f0.rows.every((r) => r.startsWith('row-in@')) && delays[0] === 0 && delays[1] === 0.06 && Math.max(...delays) <= 0.42, `rows come in 60 ms apart, the last by 420 ms (${f0.rows.join(' ')})`);
      await t.waitIdle();
      const log = await t.page.evaluate(() => window.__eLog);
      t.expect(log.length >= 2 && log[log.length - 1] === '$38' && log.some((x) => x !== '$38'), `Earned counts up to $38 (${log.join(' ')})`);
      await t.shot('w3b14-summary');
      await t.game('act', 'closeAll');
      // Enter and a click dismiss it on frame 0.
      await t.page.evaluate(() => window.__game.scene('summary'));
      await t.page.keyboard.press('Enter');
      t.equal((await t.state()).modal, null, 'Enter dismisses the summary at once');
      await t.page.evaluate(() => window.__game.scene('summary'));
      await t.page.click('[data-act="cardnext"]', { noWaitAfter: true });
      t.equal((await t.state()).modal, null, 'a click dismisses it at once');

      // The Vale Family Chronicle: six stewards 120 ms apart, 'Keep farming' live at once.
      await chapter(t, 6);
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      const ch = await t.page.evaluate(() => {
        const s = document.getElementById('screen'), b = s.querySelector('[data-act="cardnext"]');
        return { focus: document.activeElement === b, text: b.textContent, eras: [...s.querySelectorAll('.chron-era')].map((r) => parseFloat(getComputedStyle(r).animationDelay)), anim: getComputedStyle(s.querySelector('.chron-era')).animationName, k: +getComputedStyle(document.documentElement).getPropertyValue('--dur-mult') };
      });
      t.expect(ch.focus && ch.text === 'Keep farming', `'Keep farming' is focused at once (${ch.text})`);
      t.expect(ch.anim === 'row-in' && ch.k === 0.85 && ch.eras.join() === [0, 1, 2, 3, 4, 5].map((i) => +(i * 0.12 * ch.k).toFixed(3)).join(), `the six stewards come in 120 ms x the Ch 6 pace (0.85) apart (${ch.eras.join()})`);
      await t.page.keyboard.press('Enter');
      const st = await t.state();
      t.expect(st.modal === null && st.finished, 'Enter keeps farming at once');
    },
  },
  {
    name: 'W5-S4-04 reduced motion: rows at once, no Earned roll, no closing-copy replay',
    async run(t) {
      await chapter(t, 3, { money: 500 });
      await motion(t, 'reduced');
      await t.game('setState', { summary: SUM });
      const r = await t.page.evaluate(() => {
        window.__game.scene('summary');
        const s = document.getElementById('screen'), e = s.querySelector('.earned');
        window.__eLog = [];
        new MutationObserver(() => window.__eLog.push(e.textContent)).observe(e, { childList: true, characterData: true, subtree: true });
        return [...s.querySelectorAll('.cer > :not(.row)')].map((x) => getComputedStyle(x).animationName);
      });
      t.expect(r.every((x) => x === 'none'), `rows appear at once (${r.join()})`);
      t.expect(await t.waitForStable(), 'the summary is idle'); // a roll would hold the game's isIdle() hook until it ends
      t.equal(await t.page.evaluate(() => window.__eLog), [], 'Earned does not roll');
      await t.game('act', 'closeAll');
      await motion(t, 'auto');
      await t.page.evaluate(() => window.__game.scene('summary'));
      await t.page.keyboard.press('Enter');
      const out = await t.page.evaluate(() => { const g = document.querySelector('#app > .screen.out'); return g && [...g.querySelectorAll('.cer > :not(.row)')].map((x) => getComputedStyle(x).animationName); });
      t.expect(!out || out.every((x) => x === 'none'), `the closing copy does not replay the rows (${out && out.join()})`);
    },
  },
];
