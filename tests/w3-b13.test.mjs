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
// W4-R13-01: wait until sel's own CSS transitions and finite animations have ended (state, not a fixed time; ruling 13).
const settled = (t, sel) => t.page.waitForFunction((sel) => {
  const el = document.querySelector(sel);
  return !!el && el.getAnimations().every((a) => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity);
}, sel, { timeout: 3000 });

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
  {
    name: 'W5-S4-01 motion tokens, per-era --dur-mult, 2 px press with an inverted bevel, hover and the refuse nudge',
    async run(t) {
      await chapter(t, 1);
      const tok = await t.page.evaluate(() => { const cs = getComputedStyle(document.documentElement); return ['--px-step', '--dur-press', '--dur-hover', '--dur-snap', '--dur-panel', '--dur-toast', '--dur-refuse', '--dur-gauge', '--ease-out-crisp', '--dur-mult'].map((k) => cs.getPropertyValue(k).trim()).join(' | '); });
      t.equal(tok, '2px | 40ms | 60ms | 90ms | 130ms | 160ms | 140ms | 220ms | cubic-bezier(.2, .85, .3, 1) | 1.15', 'the token block, Ch 1 at 1.15x');
      const mult = {};
      for (const ch of [2, 3, 4, 5, 6]) { await chapter(t, ch); mult[ch] = await t.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--dur-mult').trim()); }
      t.equal(Object.values(mult).join(','), '1.1,1,0.9,0.85,0.85', 'Ch 2-6 pace 1.1 -> 0.85');
      await chapter(t, 1);
      // A mouse press on a Settings tab drops it 2 px at once and inverts its bevel; letting go springs it back.
      await t.game('scene', 'settings');
      t.expect(await t.waitForStable(), 'Settings has settled in'); // the game's isIdle(): the 130 ms open settle is over
      const sel = '#screen [data-act="motion"][data-arg="reduced"]';
      const look = () => css(t, sel, ['translate', 'boxShadow', 'filter']);
      const b = await t.page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
      await t.page.mouse.move(b[0], b[1]);
      const canHover = await t.page.evaluate(() => matchMedia('(hover: hover)').matches);
      if (canHover) await t.page.waitForFunction((s) => document.querySelector(s).matches(':hover'), sel, { timeout: 3000 });
      await settled(t, sel); // the hover tween has run its course
      const hover = await look();
      if (canHover) t.equal(hover.filter, 'brightness(1.08)', 'a desktop hover brightens the control');
      await t.page.mouse.down();
      const down = await look();
      t.equal(down.translate, '0px 2px', 'pressed: down 2 px with no tween');
      t.expect(down.boxShadow !== hover.boxShadow && /inset/.test(down.boxShadow), `pressed: the bevel inverts (${hover.boxShadow} -> ${down.boxShadow})`);
      await t.page.mouse.move(2, 2);
      await t.page.mouse.up();
      await settled(t, sel); // the release tween has run its course
      t.expect(['none', '0px', '0px 0px'].includes((await look()).translate), 'released: back to rest');
      await t.game('act', 'closeAll');
      // A refusal inside a screen (ui_refuse) nudges the focused control 2 px each way on whole pixels.
      const FILL = ['radish', 'beans', 'squash', 'wheat', 'potato', 'cabbage', 'tomato', 'strawberry', 'sweetpotato', 'pepper', 'peanut', 'collards', 'sweetcorn', 'okra', 'watermelon', 'heirloom', 'hops', 'blueberry'];
      await t.game('setState', { money: 500, inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'axe' }, { id: 'pick' }, { id: 'scythe' }, { id: 'rod' }, ...FILL.map((id) => ({ id, n: 1 }))] });
      await t.game('scene', 'shop');
      const list = await t.game('act', 'shopList');
      const ids = (list.buy || list).map((x) => x.id || x[0]).filter((id) => id && !FILL.includes(id) && id !== 'animal');
      const q = (await t.state()).audioSeq;
      const ok = await t.game('act', 'buy', ids[0], 1);
      const s = await t.state();
      const log = s.audioLog.slice(s.audioLog.length - (s.audioSeq - q));
      t.expect(!ok && log.includes('ui_refuse'), `buying into a full pack is refused with ui_refuse (${ids[0]}: ${log.join(',')})`);
      const nudged = await t.page.evaluate(() => { const e = document.querySelector('#screen .shake-refuse'); return e ? { name: getComputedStyle(e).animationName, tag: e.tagName } : null; });
      t.expect(nudged && nudged.name === 'refuse', `the control that asked carries .shake-refuse (${JSON.stringify(nudged)})`);
      const frames = await t.page.evaluate(() => { const r = [...document.styleSheets].flatMap((x) => [...x.cssRules]).find((x) => x.name === 'refuse'); return r ? [...r.cssRules].map((k) => k.style.translate).join(' / ') : ''; });
      t.equal(frames, 'calc(-1 * var(--px-step)) 0 / var(--px-step) 0', 'the nudge keyframes are whole --px-step offsets');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S4-01 touch A and B: .pressed while held, and one A ring per hold-to-repeat use',
    viewports: ['mobile'],
    async run(t) {
      await chapter(t, 1, { setup: { inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'axe' }] } });
      const tree = await t.page.evaluate(() => {
        const S = window.__vovApp.gm.S;
        for (const [k, o] of Object.entries(S.objs)) {
          if (o.t !== 'tree' || o.k === 'magnolia' || o.placed) continue;
          const [x, y] = k.split(',').map(Number);
          if (x > 1 && y > 2 && window.__game.act('blocked', x - 1, y) === false) { o.hp = 9; return { x, y }; }
        }
        return null;
      });
      await t.game('act', 'teleport', tree.x - 1, tree.y, 'right');
      await t.game('act', 'selectItem', 'axe');
      await t.game('step', 20);
      const r = await t.page.evaluate(() => {
        const a = document.getElementById('btn-a'), b = document.getElementById('btn-b'), cl = a.classList, add = cl.add.bind(cl);
        let reps = 0;
        cl.add = (...c) => { if (c.includes('rep')) reps++; return add(...c); };
        a.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, bubbles: true, cancelable: true }));
        const held = a.classList.contains('pressed'), tr = getComputedStyle(a).translate;
        for (let i = 0; i < 40; i++) window.__game.step(1);
        const ring = getComputedStyle(a).animationName;
        a.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true }));
        for (let i = 0; i < 20; i++) window.__game.step(1);
        delete cl.add;
        b.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 8, bubbles: true, cancelable: true }));
        const bHeld = b.classList.contains('pressed');
        b.dispatchEvent(new PointerEvent('pointerup', { pointerId: 8, bubbles: true }));
        return { held, tr, reps, ring, after: a.classList.contains('pressed'), bHeld, bAfter: b.classList.contains('pressed') };
      });
      t.expect(r.held && r.tr === '0px 2px' && !r.after, `A holds .pressed (2 px) while down and drops it on release (${JSON.stringify(r)})`);
      t.equal(r.reps, 2, 'two repeat uses in a 40-tick hold, one ring each (the first press is the press itself)');
      t.equal(r.ring, 'rep', 'the ring is the rep beat');
      t.expect(r.bHeld && !r.bAfter, 'B holds .pressed while down');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S4-05 toasts drop in, bump on a repeat xN and fade out in the one top lane',
    async run(t) {
      await chapter(t, 3);
      const watch = () => t.page.evaluate(() => {
        window.__tlog = [];
        new MutationObserver((ms) => { for (const m of ms) if (m.type === 'attributes' && m.target.classList.contains('out')) window.__tlog.push('out:' + m.target.dataset.n); else for (const n of m.removedNodes) if (n.nodeType === 1 && /^Motion check/.test(n.textContent)) window.__tlog.push('gone'); })
          .observe(document.getElementById('toasts'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
      });
      const toastNow = () => t.page.evaluate(() => { const e = [...document.querySelectorAll('#toasts .toast')].pop(); return e && { text: e.textContent, anim: getComputedStyle(e).animationName, cls: e.className, z: getComputedStyle(e.parentElement).zIndex }; });
      await watch();
      await t.game('act', 'toast', 'Motion check', 'good');
      let e = await toastNow();
      t.expect(e.anim === 't-in' && e.z === '25', `a new toast drops in (${JSON.stringify(e)})`);
      const kf = await t.page.evaluate(() => Object.fromEntries([...document.styleSheets].flatMap((x) => [...x.cssRules]).filter((r) => /^t-(in|bump|out)$/.test(r.name)).map((r) => [r.name, [...r.cssRules].map((k) => k.cssText).join(' ')])));
      t.expect(/translate: 0(px)? calc\(-2 \* var\(--px-step\)\)/.test(kf['t-in']) && /translate: 0(px)? calc\(-1 \* var\(--px-step\)\)/.test(kf['t-bump']) && /opacity: 0/.test(kf['t-out']), `whole-px drop, 2 px bump and a fade (${JSON.stringify(kf)})`);
      const dur = await t.page.evaluate(() => { const a = document.querySelector('#toasts .toast').getAnimations()[0]; return a && Math.round(a.effect.getComputedTiming().duration); });
      t.equal(dur, 160, 'Ch 3 drops in over 160 ms');
      await t.game('act', 'toast', 'Motion check', 'good');
      e = await toastNow();
      t.expect(/×2$/.test(e.text) && /\bbump\b/.test(e.cls) && e.anim === 't-bump', `a repeat bumps the same toast (${JSON.stringify(e)})`);
      t.equal(await t.page.$$eval('#toasts .toast', (x) => x.filter((n) => /^Motion check/.test(n.textContent)).length), 1, 'still one toast');
      await t.page.waitForFunction(() => window.__tlog.includes('gone'), null, { timeout: 8000 });
      const log = await t.page.evaluate(() => window.__tlog);
      t.expect(log.indexOf('out:2') >= 0 && log.indexOf('out:2') < log.indexOf('gone'), `it fades (.out) before it goes (${log.join(',')})`);
      // A message that repeats while the last copy fades starts a fresh toast.
      await t.game('act', 'toast', 'Second', 'warn');
      await t.page.waitForFunction(() => [...document.querySelectorAll('#toasts .toast.out')].some((n) => /^Second/.test(n.textContent)), null, { timeout: 8000 });
      await t.game('act', 'toast', 'Second', 'warn');
      t.equal(await t.page.$$eval('#toasts .toast:not(.out)', (x) => x.map((n) => n.textContent).filter((v) => /^Second/.test(v)).join('|')), 'Second', 'the fading copy is not bumped');
    },
  },
  {
    name: 'W5-S4-05 reduced motion: toasts appear and go at once',
    reducedMotion: true,
    async run(t) {
      await chapter(t, 1);
      await t.page.evaluate(() => { window.__outs = 0; new MutationObserver((ms) => { for (const m of ms) if (m.target.classList && m.target.classList.contains('out')) window.__outs++; }).observe(document.getElementById('toasts'), { subtree: true, attributes: true, attributeFilter: ['class'] }); });
      await t.game('act', 'toast', 'Still toast');
      t.equal(await t.page.$eval('#toasts .toast', (e) => getComputedStyle(e).animationName), 'none', 'no drop-in');
      await t.page.waitForFunction(() => !document.querySelector('#toasts .toast'), null, { timeout: 8000 });
      t.equal(await t.page.evaluate(() => window.__outs), 0, 'removed without a fade');
    },
  },
  {
    name: 'W5-S4-02 screens settle in on first open, refresh in place without replaying, and close with an inert 80 ms copy',
    async run(t) {
      await chapter(t, 3);
      const open = (sc) => t.page.evaluate((sc) => {
        window.__game.scene(sc);
        const s = document.getElementById('screen'), d = s.firstElementChild, an = (e) => e.getAnimations().map((a) => a.animationName + '/' + Math.round(a.effect.getComputedTiming().duration) + '/' + getComputedStyle(e).animationTimingFunction);
        d.__mark = 1;
        return { idle: window.__game.isIdle(), screen: an(s), panel: an(d), focus: document.activeElement.dataset.act || document.activeElement.tagName };
      }, sc);
      t.expect(await t.waitForStable(), 'idle before opening');
      let o = await open('settings');
      t.expect(o.screen.includes('scr-in/130/cubic-bezier(0.2, 0.85, 0.3, 1)') && o.panel.includes('rise8/130/steps(4)'), `Settings fades in and settles 8 px in 2 px steps (${JSON.stringify(o)})`);
      t.expect(!o.idle, 'isIdle() waits for the settle');
      t.expect(o.focus !== 'close', `focus starts on content, not Close (${o.focus})`);
      t.expect(await t.waitForStable(), 'then the screen is idle');
      const kf = await t.page.evaluate(() => [...document.styleSheets].flatMap((x) => [...x.cssRules]).filter((r) => /^rise(8|10)$/.test(r.name)).map((r) => r.cssRules[0].style.translate).join(' / '));
      t.equal(kf, '0px 8px / 0px 10px', 'the settle offsets');
      // A click refreshes in place: the same panel, nothing replays.
      await click(t, 'motion', 'full');
      const re = await t.page.evaluate(() => { const d = document.getElementById('screen').firstElementChild; return { same: d.__mark === 1, anims: d.getAnimations().length + document.getElementById('screen').getAnimations().length }; });
      t.expect(re.same && re.anims === 0, `the refresh patches the same panel with no replay (${JSON.stringify(re)})`);
      await click(t, 'motion', 'auto');
      // Scroll the panel, then close: the copy keeps the scroll, carries no ids, actions or roles, is inert and fades.
      const shut = await t.page.evaluate(() => {
        const p = document.querySelector('#screen .panel'); p.scrollTop = 120; const top = p.scrollTop;
        window.__game.act('closeAll');
        const g = document.querySelector('#app > .screen.out'), s = document.getElementById('screen');
        return { hidden: s.hidden, empty: !s.firstElementChild, ghost: !!g, top, gTop: g && g.querySelector('.panel').scrollTop, inert: g && g.inert, aria: g && g.getAttribute('aria-hidden'),
          refs: g && g.querySelectorAll('[id], [data-act], [role]').length + (g.id ? 1 : 0), anim: g && getComputedStyle(g).animationName, z: g && getComputedStyle(g).zIndex, pe: g && getComputedStyle(g).pointerEvents, idle: window.__game.isIdle() };
      });
      t.expect(shut.hidden && shut.empty, 'the real screen closes at once');
      t.expect(shut.ghost && shut.inert && shut.aria === 'true' && shut.refs === 0 && shut.pe === 'none' && shut.z === '19', `an inert, aria-hidden copy with no ids, actions or roles sits under the next screen (${JSON.stringify(shut)})`);
      t.expect(shut.anim === 'scr-out' && !shut.idle, 'it fades out and isIdle() waits for it');
      t.equal(shut.gTop, shut.top, 'the copy keeps the panel scroll');
      await t.page.waitForFunction(() => !document.querySelector('#app > .screen.out'), null, { timeout: 3000 });
      t.equal((await t.state()).modal, null, 'closed');
      // A conversation settles 10 px in 2 px steps.
      const id = (await t.state()).npcs[0].id;
      const dl = await t.page.evaluate((id) => { window.__game.act('talk', id); const d = document.querySelector('#screen > .dialog'); return d && d.getAnimations().map((a) => a.animationName + '/' + getComputedStyle(d).animationTimingFunction).join(); }, id);
      t.equal(dl, 'rise10/steps(5)', 'the conversation rises 10 px');
      await t.game('act', 'closeAll');
      // The Title has neither beat.
      await t.page.waitForFunction(() => !document.querySelector('#app > .screen.out'), null, { timeout: 3000 });
      await t.game('scene', 'title');
      t.equal(await t.page.evaluate(() => document.getElementById('screen').getAnimations().length + document.querySelectorAll('#app > .screen.out').length), 0, 'the Title neither settles nor leaves a copy');
    },
  },
  {
    name: 'W5-S4-02 reduced motion: screens open and close at once',
    reducedMotion: true,
    async run(t) {
      await chapter(t, 3);
      t.expect(await t.waitForStable(), 'idle before opening');
      // Wait for idle and open the screen in one task: no frame (and no background art load) can come in between.
      const r = await t.page.evaluate(async () => {
        for (let i = 0; i < 600 && !window.__game.isIdle(); i++) await new Promise((res) => setTimeout(res, 16));
        if (!window.__game.isIdle()) return { anim: 'not idle before opening', idle: false, ghost: -1 };
        window.__game.scene('settings');
        const s = document.getElementById('screen'), o = { anim: getComputedStyle(s).animationName + '/' + getComputedStyle(s.firstElementChild).animationName, idle: window.__game.isIdle() };
        window.__game.act('closeAll');
        o.ghost = document.querySelectorAll('#app > .screen.out').length;
        return o;
      });
      t.expect(r.anim === 'none/none' && r.idle && r.ghost === 0, `no settle, no copy, idle at once (${JSON.stringify(r)})`);
    },
  },
];
