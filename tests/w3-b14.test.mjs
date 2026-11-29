// W3-B14 (wave 3, WF-5 UI motion graphics).
// W5-S4-03: HUD and hotbar feedback that stays still when all is well: the cash chip and balance roll, the energy ease,
// ghost drain and restore flash, the low-energy and empty-jug cadence, the goal ring and 5/5 gold rim, the prompt pop and
// the gold bite hop, the 2 px selected-slot lift and the 1400/200 ms nameplate; reduced motion keeps the static forms.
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
      const c = await t.page.evaluate(() => { const e = document.querySelector('.m-chip'); return e && { text: e.textContent, anim: getComputedStyle(e).animationName, op: getComputedStyle(e).opacity }; });
      t.expect(c && c.text === '(+$30)' && c.anim === 'none' && c.op === '1', `a still (+$30) chip (${JSON.stringify(c)})`);
      await t.page.waitForTimeout(80);
      t.equal(await t.page.evaluate(() => [...new Set(window.__mLog)]), ['$130'], 'the balance changes at once, with no roll');
      await t.page.waitForTimeout(500);
      t.expect(!!(await t.page.$('.m-chip')), 'the still chip stays past 650 ms');
      await chipGone(t);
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
];
