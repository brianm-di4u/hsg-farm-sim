// W3-B13 (wave 3, WF-5 UI motion graphics).
// W5-S4-06: one root reduced-motion contract: html.rm (Reduced, or Follow system under a reduce preference) and
// html.motion-full (Full); the CSS stops every UI transition and animation under either rm or the system rule (unless
// Motion is Full), and a reduced-motion era turn says so in #sr.
// W5-S4-01: the motion tokens, per-chapter --dur-mult, a 2 px press with an inverted bevel, the hover brighten and the
// refuse nudge on ui_refuse; the touch A button's pressed state and hold-repeat ring.
// W5-S4-05: toasts drop in, bump on a repeat and fade out (instant under reduced motion).
// W5-S4-02: a screen's first open settles (130 ms) and its close leaves an 80 ms inert copy fading under whatever is next.
import { chapter, click } from './helpers.mjs';

const css = (t, sel, props, pseudo = null) => t.page.evaluate(([sel, props, pseudo]) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  const cs = getComputedStyle(el, pseudo);
  return Object.fromEntries(props.map((p) => [p, cs[p]]));
}, [sel, props, pseudo]);
const root = (t) => t.page.evaluate(() => ({ rm: document.documentElement.classList.contains('rm'), full: document.documentElement.classList.contains('motion-full') }));

export const tests = [
  {
    name: 'W5-S4-06 reduced-motion bridge: html.rm and html.motion-full stop or keep UI motion',
    async run(t) {
      await chapter(t, 1);
      let r = await root(t);
      t.expect(!r.rm && !r.full, `Follow system with no preference: neither class (${JSON.stringify(r)})`);
      t.equal((await css(t, '#hot-name', ['animationName'])).animationName, 'hn-fade', 'the nameplate fades with motion on');
      await t.game('scene', 'settings');
      await click(t, 'motion', 'reduced');
      r = await root(t);
      t.expect(r.rm && !r.full, 'Reduced sets html.rm');
      t.equal((await t.state()).reduced, true, 'the scene is reduced too');
      await t.game('act', 'closeAll');
      const pad = await css(t, '.pad', ['transitionDuration']);
      t.expect(!pad || pad.transitionDuration === '0s', `the .pad fade stops (${pad && pad.transitionDuration})`);
      t.equal((await css(t, '#hot-name', ['animationName'])).animationName, 'none', 'the nameplate stays shown');
      await t.game('scene', 'settings');
      await click(t, 'motion', 'full');
      r = await root(t);
      t.expect(!r.rm && r.full, 'Full sets html.motion-full only');
      await click(t, 'motion', 'auto');
      r = await root(t);
      t.expect(!r.rm && !r.full, 'Follow system clears both');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S4-06 system reduce: html.rm under Follow system, Full lifts it, and the era turn is announced',
    reducedMotion: true,
    async run(t) {
      await chapter(t, 1);
      let r = await root(t);
      t.expect(r.rm && !r.full, `the system preference sets html.rm (${JSON.stringify(r)})`);
      t.equal((await css(t, '#hot-name', ['animationName'])).animationName, 'none', 'no nameplate fade');
      await t.game('scene', 'settings');
      await click(t, 'motion', 'full');
      r = await root(t);
      t.expect(!r.rm && r.full, 'Full overrides the system preference');
      await t.game('act', 'closeAll');
      t.equal((await css(t, '#hot-name', ['animationName'])).animationName, 'hn-fade', 'Full motion keeps the fade under the system rule');
      await t.game('scene', 'settings');
      await click(t, 'motion', 'auto');
      await t.game('act', 'closeAll');
      // The era turns at once and #sr says so.
      await t.page.evaluate(() => { const sr = document.getElementById('sr'); window.__srLog = []; new MutationObserver(() => window.__srLog.push(sr.textContent)).observe(sr, { childList: true, characterData: true, subtree: true }); });
      await t.game('act', 'completeGoals');
      await t.game('act', 'sleep', true);
      await t.game('act', 'cardNext');
      await t.game('act', 'cardNext');
      const s = await t.state();
      t.expect(!s.wipe && s.ch === 2 && s.modal === 'card', 'the era turns instantly to the next intro card');
      const log = await t.page.evaluate(() => window.__srLog);
      t.expect(log.some((x) => /^The era turns: Chapter 2, 1871\.$/.test(x)), `#sr announces the turn (${JSON.stringify(log.slice(-4))})`);
      await t.game('act', 'closeAll');
    },
  },
];
