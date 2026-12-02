import { chapter, click, contrastReport, freeField } from './helpers.mjs';

async function sweepChapter(t, ch) {
  const fails = [];
  const push = (r, sc) => { for (const f of r.fails) fails.push({ ...f, sc: `ch${ch} ${sc}` }); };
  await chapter(t, ch, { at: ch === 1 ? 'tradeCamp' : 'store', time: 600 });
  await t.game('act', 'fill', [['corn', 3], ['wood', 5]]);
  push(await contrastReport(t.page), 'hud');
  for (const sc of ['inventory', 'journal', 'settings', 'pause', 'summary', 'card', 'help']) {
    await t.game('scene', sc);
    push(await contrastReport(t.page), sc);
    await t.game('act', 'closeAll');
  }
  await t.game('act', 'face', 'up');
  await t.game('act', 'interact');
  push(await contrastReport(t.page), 'shop');
  await t.game('act', 'closeAll');
  const id = (await t.state()).npcs[0].id;
  await t.game('act', 'talk', id);
  push(await contrastReport(t.page), 'dialog');
  await t.game('act', 'closeAll');
  await t.game('act', 'toast', 'A toast for contrast');
  push(await contrastReport(t.page), 'toast');
  return fails;
}

export const tests = [
  {
    name: 'contrast in every chapter palette',
    async run(t) {
      let fails = [];
      fails = fails.concat((await contrastReport(t.page)).fails.map((f) => ({ ...f, sc: 'title' })));
      for (let ch = 1; ch <= 6; ch++) fails = fails.concat(await sweepChapter(t, ch));
      const seen = new Set();
      for (const f of fails) { const key = f.sc.split(' ')[0] + f.cls + f.text; if (seen.has(key)) continue; seen.add(key); if (seen.size <= 25) t.log(`${f.sc}: "${f.text}" ${f.ratio} < ${f.need} (${f.tag}.${f.cls})`); }
      t.equal(fails.length, 0, 'all text passes WCAG contrast in all six chapter themes');
    },
  },
  {
    name: 'text size',
    async run(t) {
      const readSizes = async () => {
        const hud = await t.page.evaluate(() => ({
          root: parseFloat(getComputedStyle(document.documentElement).fontSize),
          attr: document.documentElement.dataset.textScale,
          dpr: window.devicePixelRatio || 1,
          fallback: document.documentElement.classList.contains('px-scale-fallback'),
          date: parseFloat(getComputedStyle(document.querySelector('#h-date')).fontSize),
          dateFont: getComputedStyle(document.querySelector('#h-date')).fontFamily,
          quest: parseFloat(getComputedStyle(document.querySelector('.h-quest')).fontSize),
        }));
        await t.game('scene', 'journal');
        const panel = await t.page.evaluate(() => ({
          p: parseFloat(getComputedStyle(document.querySelector('.panel p')).fontSize),
          h2: parseFloat(getComputedStyle(document.querySelector('.panel h2')).fontSize),
        }));
        await t.checkLayout();
        await t.game('act', 'closeAll');
        return { ...hud, ...panel };
      };
      await chapter(t, 3, { at: 'town' });
      const s100 = await readSizes();
      t.equal(s100.attr, '1', '100% data-text-scale');
      t.equal(s100.root, 16, '100% root fontSize');

      await t.game('scene', 'settings');
      await click(t, 'text', '1.25');
      let s = await t.state();
      t.equal(s.settings.text, 1.25, 'text size 125%');
      await t.game('act', 'closeAll');
      await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await t.waitFrames(2);
      await t.checkLayout();
      const s125 = await readSizes();
      t.equal(s125.attr, '1.25', '125% data-text-scale survives resize');
      t.equal(s125.root, 20, '125% root fontSize survives resize');
      t.expect(s125.date > s100.date, `#h-date grows at 125% (${s100.date} -> ${s125.date})`);
      t.expect(s125.quest > s100.quest, `.h-quest grows at 125% (${s100.quest} -> ${s125.quest})`);
      t.expect(s125.p > s100.p, `.panel p grows at 125% (${s100.p} -> ${s125.p})`);
      if (s125.dpr < 2) t.expect(s125.fallback && /Pixelify Sans/i.test(s125.dateFont), `dpr=1 125% uses crisp Pixelify Sans fallback (${s125.dateFont})`);
      else t.expect(!s125.fallback && /Vapors Pixel/i.test(s125.dateFont), `dpr>=2 125% keeps exact 5-device-px Vapors Pixel (${s125.dateFont})`);
      await t.shot('58c-text-125');

      await t.game('scene', 'settings');
      await click(t, 'text', '1.5');
      s = await t.state();
      t.equal(s.settings.text, 1.5, 'text size 150%');
      await t.game('act', 'closeAll');
      await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await t.waitFrames(2);
      await t.checkLayout();
      await t.shot('58-text-150');
      const s150 = await readSizes();
      t.equal(s150.attr, '1.5', '150% data-text-scale survives resize');
      t.equal(s150.root, 24, '150% root fontSize survives resize');
      t.expect(s150.date > s125.date, `#h-date grows monotonically at 150% (${s125.date} -> ${s150.date})`);
      t.expect(s150.quest > s125.quest, `.h-quest grows monotonically at 150% (${s125.quest} -> ${s150.quest})`);
      t.expect(s150.p > s125.p, `.panel p grows monotonically at 150% (${s125.p} -> ${s150.p})`);
      t.expect(s150.h2 <= 36, `modal h2 clamped <= 36px at 150% (${s150.h2}px)`);

      await t.game('scene', 'inventory');
      await t.checkLayout();
      await t.shot('58b-text-150-pack');
      await t.game('act', 'closeAll');

      await t.game('scene', 'title');
      const h1Max = t.viewport === 'mobile' ? 48 : 56;
      const h1Fs = await t.page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.title-wrap h1')).fontSize));
      t.expect(h1Fs <= h1Max, `Title h1 clamped <= ${h1Max}px at 150% (${h1Fs}px)`);
      await t.checkLayout();

      await t.game('scene', 'settings');
      await click(t, 'text', '1');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'reduced motion',
    reducedMotion: true,
    async run(t) {
      let s = await t.state();
      t.equal(s.reduced, true, 'system preference honored');
      await chapter(t, 1, { at: 'springs' });
      await t.game('resume');
      await t.page.waitForTimeout(600);
      s = await t.state();
      t.equal(s.particles, 0, 'no drifting steam particles');
      await t.game('pause');
      await t.shot('59-reduced');
      // Era turn without the wipe animation.
      await t.game('act', 'completeGoals');
      await t.game('act', 'sleep', true);
      await t.game('act', 'cardNext');
      await t.game('act', 'cardNext');
      s = await t.state();
      t.expect(!s.wipe && s.ch === 2 && s.modal === 'card', 'era turns instantly to the next intro card');
      await t.game('scene', 'settings');
      await click(t, 'motion', 'full');
      s = await t.state();
      t.equal(s.reduced, false, 'Full motion setting overrides');
      await click(t, 'motion', 'auto');
    },
  },
  {
    name: 'rebinding keys persists',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('scene', 'settings');
      await click(t, 'rebind', 'use');
      t.expect(/Press a key/.test(await t.page.textContent('#screen')), 'waits for a key');
      await t.page.keyboard.press('KeyU');
      let s = await t.state();
      t.equal(s.settings.keys.use[0], 'KeyU', 'Use is now U');
      await t.shot('60-rebind');
      await t.game('act', 'closeAll');
      const [f] = await freeField(t);
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('act', 'select', 0);
      await t.page.keyboard.press('KeyU'); await t.game('step', 2);
      s = await t.state();
      t.equal(s.soil[f.x + ',' + f.y], 1, 'U tills');
      await t.reload();
      s = await t.state();
      t.equal(s.settings.keys.use[0], 'KeyU', 'binding survives a reload');
      await t.game('scene', 'settings');
      await click(t, 'resetkeys');
      t.equal((await t.state()).settings.keys.use[0], 'Space', 'reset restores Space');
    },
  },
  {
    name: 'sound settings persist',
    async run(t) {
      await t.game('scene', 'settings');
      await click(t, 'mute', 'on');
      await click(t, 'vol', '0.25');
      let s = await t.state();
      t.equal(s.settings.volume, 0.25, 'quiet volume');
      await click(t, 'mute', 'on');
      await t.reload();
      s = await t.state();
      t.equal(s.settings.mute, true, 'mute persists');
      t.equal(s.settings.volume, 0.25, 'volume persists');
      await t.game('scene', 'settings');
      await click(t, 'vol', '0.5');
      // A real click unlocks audio; actions then play sounds.
      await chapter(t, 1);
      await t.page.mouse.click(5, 300);
      const before = (await t.state()).audioPlayed;
      await t.page.keyboard.press('Digit2'); await t.game('step', 1);
      await t.game('act', 'select', 0);
      const [f] = await freeField(t);
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('act', 'use');
      s = await t.state();
      t.expect(s.audioPlayed > before, `sounds played (${before} → ${s.audioPlayed})`);
    },
  },
  {
    name: 'live region and high contrast',
    async run(t) {
      await chapter(t, 1);
      await t.game('act', 'toast', 'Quest complete: test');
      const s = await t.state();
      t.equal(s.srText, 'Quest complete: test', 'toasts are announced in the live region');
      t.equal(await t.page.getAttribute('#toasts', 'aria-live'), 'polite', 'toast stack is a polite live region');
      await t.game('scene', 'settings');
      await click(t, 'contrast', 'on');
      t.expect(await t.page.evaluate(() => document.body.classList.contains('hc')), 'high-contrast HUD class');
      await click(t, 'contrast', 'off');
    },
  },
  {
    // W5-S5-03: High-contrast HUD keeps each chapter's polarity at >= 7:1 and regenerates the notched pixel frames;
    // low energy, the jug, toasts and disabled buttons carry a shape or a >= 3:1 edge, not colour alone.
    name: 'W5-S5-03 high-contrast tokens, pixel frames and non-colour cues',
    async run(t) {
      const probe = () => t.page.evaluate(() => {
        const lum = (h) => { const v = h.trim().replace('#', '').match(/../g).map((x) => { x = parseInt(x, 16) / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
        const st = document.documentElement.style, v = (k) => st.getPropertyValue('--ui-' + k);
        return {
          bg: v('bg'), fg: v('fg'), frame: st.getPropertyValue('--px-frame'), well: st.getPropertyValue('--px-well'), px: document.documentElement.classList.contains('px'),
          img: getComputedStyle(document.querySelector('.hud-l')).borderImageSource, dark: lum(v('bg')) < 0.2,
          min: Math.min(cr(v('fg'), v('bg')), cr(v('muted'), v('bg')), cr(v('accent'), v('bg')), cr(v('accent-fg'), v('accent')), cr(v('border'), v('bg'))),
        };
      });
      const std = {};
      for (let ch = 1; ch <= 6; ch++) { await chapter(t, ch); std[ch] = await probe(); }
      await t.game('scene', 'settings');
      await click(t, 'contrast', 'on');
      t.expect((await probe()).fg !== std[6].fg, 'turning High-contrast HUD on changes the open screen at once');
      await t.game('act', 'closeAll');
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch);
        const p = await probe();
        t.expect(p.min >= 7, `ch${ch} high-contrast pairs are all >= 7:1 (min ${p.min})`);
        t.equal(p.dark, [1, 4, 6].includes(ch), `ch${ch} keeps its ${[1, 4, 6].includes(ch) ? 'dark' : 'light'} polarity`);
        t.expect(p.px && p.frame !== std[ch].frame && p.frame.includes(encodeURIComponent(p.fg.trim())) && p.img.includes('data:image/svg'), `ch${ch} pixel frame is regenerated with a text-colour outline and still drawn as a border image`);
        t.expect(p.well !== std[ch].well, `ch${ch} slot wells are regenerated`);
        t.equal((await contrastReport(t.page)).fails, [], `ch${ch} HUD text passes in high contrast`);
      }
      // Low energy: a '!' badge and a striped bar, not only a red fill. The jug meter has a dark edge.
      await t.game('setState', { energy: 10, inv: [{ id: 'hoe' }, { id: 'jug' }] });
      await t.game('step', 1);
      const cues = await t.page.evaluate(() => ({
        bang: getComputedStyle(document.querySelector('.h-energy.low'), '::before').content,
        stripe: getComputedStyle(document.querySelector('#h-ebar')).backgroundImage,
        jug: getComputedStyle(document.querySelector('.slot .jug')).borderTopColor,
      }));
      t.equal(cues.bang, '"!"', 'low energy shows a ! badge');
      t.expect(/repeating-linear-gradient/.test(cues.stripe), 'low energy stripes the bar');
      t.equal(cues.jug, 'rgb(10, 12, 15)', 'the jug meter has a dark backing edge');
      for (const [kind, icon] of [['info', '◇'], ['good', '✓'], ['warn', '!'], ['quest', '★']]) {
        await t.game('act', 'toast', `A ${kind} toast`, kind);
        const c = await t.page.evaluate((k) => getComputedStyle([...document.querySelectorAll('.toast.' + k)].pop(), '::before').content, kind);
        t.equal(c, `"${icon}"`, `${kind} toasts lead with ${icon}`);
      }
      await t.shot('w3b08-hc-ch6');
      await t.game('scene', 'settings');
      await click(t, 'contrast', 'off');
      await t.game('act', 'closeAll');
      t.equal((await probe()).frame, std[6].frame, 'Standard HUD restores the era frame');
    },
  },
  {
    name: 'W5-S5-03 disabled buttons keep >= 3:1 text and a dashed edge in every chapter',
    async run(t) {
      const read = () => t.page.evaluate(() => {
        const parse = (c) => { const v = c.match(/rgba?\(([^)]+)\)/)[1].split(',').map(parseFloat); return { r: v[0], g: v[1], b: v[2], a: v[3] == null ? 1 : v[3] }; };
        const lum = ({ r, g, b }) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const blend = (a, b) => ({ r: a.r * a.a + b.r * (1 - a.a), g: a.g * a.a + b.g * (1 - a.a), b: a.b * a.a + b.b * (1 - a.a), a: 1 });
        const bgOf = (el) => { const st = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.a > 0) { st.push(c); if (c.a >= 0.99) break; } } let bg = { r: 26, g: 22, b: 18, a: 1 }; for (let i = st.length - 1; i >= 0; i--) bg = blend(st[i], bg); return bg; };
        const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
        return [...document.querySelectorAll('#screen button[disabled]')].map((b) => {
          const cs = getComputedStyle(b), bg = bgOf(b.parentElement);
          return { t: b.textContent.trim(), op: +cs.opacity, dash: cs.borderTopStyle, text: cr(blend(parse(cs.color), bg), bg), edge: cr(blend(parse(cs.borderTopColor), bg), bg) };
        });
      });
      let n = 0;
      for (const hc of [false, true]) {
        if (hc) { await t.game('scene', 'settings'); await click(t, 'contrast', 'on'); await t.game('act', 'closeAll'); }
        for (let ch = 1; ch <= 6; ch++) {
          await chapter(t, ch);
          await t.game('scene', 'inventory');
          await click(t, 'invtab', 'craft');
          for (const b of await read()) {
            n++;
            t.expect(b.op === 1 && b.dash === 'dashed' && b.text >= 3 && b.edge >= 3, `ch${ch}${hc ? ' HC' : ''} disabled "${b.t}": text ${b.text}:1, edge ${b.edge}:1, ${b.dash}, opacity ${b.op}`);
          }
          await t.game('act', 'closeAll');
        }
      }
      t.expect(n >= 12, `checked ${n} disabled buttons`);
    },
  },
  {
    name: 'phone readability',
    viewports: ['mobile'],
    async run(t) {
      await chapter(t, 2, { at: 'town', time: 640 });
      const z = await t.game('act', 'spriteSizes');
      t.expect(z.tile >= 30, `tiles are ${z.tile} CSS px`);
      t.expect(z.person[0] >= 30 && z.person[1] >= 45, `people are ${z.person.join('×')} CSS px`);
      const minFont = await t.page.evaluate(() => Math.min(...[...document.querySelectorAll('#hud *')].filter((e) => e.childNodes.length && e.textContent.trim()).map((e) => parseFloat(getComputedStyle(e).fontSize))));
      t.expect(minFont >= 11, `HUD text ≥ 11 px (${minFont})`);
    },
  },
  {
    name: 'Tab navigates inside Pack and Crafting modal',
    async run(t) {
      await chapter(t, 1);
      let s = await t.state();
      t.equal(s.settings.keys.inv, ['KeyI', 'KeyB'], 'DEFAULT_KEYS.inv is KeyI + KeyB');
      await t.page.evaluate(() => localStorage.setItem('vov-farm-settings', JSON.stringify({ keys: { inv: ['KeyI', 'Tab'] } })));
      await t.reload();
      await chapter(t, 1);
      s = await t.state();
      t.equal(s.settings.keys.inv, ['KeyI', 'KeyB'], 'legacy default [KeyI, Tab] migrates to [KeyI, KeyB]');
      await t.page.keyboard.press('KeyB');
      s = await t.state();
      t.equal(s.modal, 'inventory', 'B opens Pack modal');
      const snapFocus = () => t.page.evaluate(() => {
        const ae = document.activeElement;
        const sc = document.getElementById('screen');
        return {
          inScreen: !!(sc && ae && sc.contains(ae)),
          act: ae?.dataset?.act || null,
          arg: ae?.dataset?.arg || null,
        };
      });
      const f0 = await snapFocus();
      t.expect(f0.inScreen, 'initial focus starts inside modal');
      let reachedCraft = false;
      for (let i = 0; i < 6; i++) {
        await t.page.keyboard.press('Tab');
        s = await t.state();
        t.equal(s.modal, 'inventory', `Tab #${i + 1} keeps Pack open`);
        const f = await snapFocus();
        t.expect(f.inScreen, `Tab #${i + 1} keeps focus trapped inside #screen`);
        if (f.act === 'invtab' && f.arg === 'craft') { reachedCraft = true; break; }
      }
      t.expect(reachedCraft, 'Tab reaches the Crafting tab inside Pack');
      await t.page.keyboard.press('Enter');
      await t.waitFrames(2);
      s = await t.state();
      t.equal(s.modal, 'inventory', 'Enter switches to Crafting tab inside Pack');
      t.expect(await t.page.$('[data-act="invtab"][data-arg="craft"].on'), 'Crafting tab is active');
      await t.page.keyboard.press('Shift+Tab');
      s = await t.state();
      t.equal(s.modal, 'inventory', 'Shift+Tab keeps Pack open');
      t.expect((await snapFocus()).inScreen, 'Shift+Tab keeps focus trapped inside #screen');
      await t.page.evaluate(() => { window.__vovApp.settings.keys.inv = ['Tab']; });
      await t.page.keyboard.press('Tab');
      s = await t.state();
      t.equal(s.modal, 'inventory', 'Tab never closes Pack even when rebound to inv');
      t.expect((await snapFocus()).inScreen, 'focus remains inside #screen when Tab is rebound to inv');
      await t.page.keyboard.press('Escape');
      s = await t.state();
      t.equal(s.modal, null, 'Escape closes Pack');
      await t.page.evaluate(() => localStorage.removeItem('vov-farm-settings'));
    },
  },
  {
    name: 'visibilitychange and pagehide suspend audio and pause loop',
    async run(t) {
      await chapter(t, 1);
      await t.game('resume');
      // Real user gesture unlocks AudioContext.
      await t.page.mouse.click(5, 300);
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'running', null, { timeout: 4000 });
      let s = await t.state();
      t.equal(s.audioLimiter, true, 'DynamicsCompressorNode limiter is connected');
      t.equal(s.audioContextState, 'running', 'AudioContext running after gesture');

      // Hold a movement key and touch pad, then hide the tab via visibilitychange.
      await t.page.keyboard.down('ArrowRight');
      await t.page.evaluate(() => { window.__vovApp.pad.x = 1; window.__vovApp.pad.y = -1; });
      await t.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'suspended', null, { timeout: 4000 });
      const hiddenSnap = await t.page.evaluate(() => ({
        held: window.__vovApp.held.size,
        padX: window.__vovApp.pad.x,
        padY: window.__vovApp.pad.y,
        state: window.__game.getState(),
      }));
      t.equal(hiddenSnap.state.hidden, true, 'app marks hidden on visibilitychange');
      t.equal(hiddenSnap.state.audioSuspended, true, 'audio suspended flag set');
      t.equal(hiddenSnap.held, 0, 'held keys cleared on hide');
      t.equal(hiddenSnap.padX, 0, 'pad.x cleared on hide');
      t.equal(hiddenSnap.padY, 0, 'pad.y cleared on hide');
      const timeWhileHidden = hiddenSnap.state.time;
      const xWhileHidden = hiddenSnap.state.player.x;
      await t.waitFrames(6);
      s = await t.state();
      t.equal(s.time, timeWhileHidden, 'simulation clock paused while hidden');
      t.equal(s.player.x, xWhileHidden, 'player does not move while hidden');
      await t.page.keyboard.up('ArrowRight');

      // Return to visible while unmuted: audio resumes cleanly.
      await t.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'running', null, { timeout: 4000 });
      s = await t.state();
      t.equal(s.hidden, false, 'app clears hidden on visible return');
      t.equal(s.audioSuspended, false, 'audio suspended flag cleared on visible return');
      t.equal(s.audioContextState, 'running', 'AudioContext resumed on visible return when unmuted');

      // When muted, returning to visible does not resume suspended AudioContext.
      await t.game('scene', 'settings');
      await click(t, 'mute', 'on');
      await t.game('act', 'closeAll');
      await t.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'suspended', null, { timeout: 4000 });
      await t.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await t.waitFrames(3);
      s = await t.state();
      t.equal(s.audioContextState, 'suspended', 'AudioContext stays suspended on return when muted');

      // Unmute and trigger pagehide: audio suspends and inputs clear.
      await t.game('scene', 'settings');
      await click(t, 'mute', 'off');
      await t.game('act', 'closeAll');
      await t.page.mouse.click(5, 300);
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'running', null, { timeout: 4000 });
      await t.page.keyboard.down('ArrowLeft');
      await t.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'suspended', null, { timeout: 4000 });
      const ph = await t.page.evaluate(() => ({ held: window.__vovApp.held.size, state: window.__game.getState() }));
      t.equal(ph.state.hidden, true, 'pagehide marks hidden');
      t.equal(ph.state.audioSuspended, true, 'pagehide suspends audio');
      t.equal(ph.held, 0, 'pagehide clears held keys');
      await t.page.keyboard.up('ArrowLeft');
      await t.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
      });
    },
  },
  {
    name: 'offline audio DSP graph, shared noise buffers, and async resume queue',
    async run(t) {
      await chapter(t, 1);
      const list = await t.game('audioList');
      t.equal(list.music, [], 'no looping BGM tracks (CD-WF6-02)');
      t.equal(list.ambience.length, 6, 'all 6 era ambience scenes listed');
      t.expect(list.sfx.length >= 24 && list.sfx.includes('till') && list.sfx.includes('era'), `all SFX cues listed (${list.sfx.length})`);

      // Offline renders never inflate audioState.played (explicit play() count).
      const playedBeforeRender = (await t.state()).audioPlayed;
      const amb30 = await t.game('audioRender', 'ch1-farm-day', 30, true, { volume: 0.5, seed: 42 });
      t.equal(amb30.seconds, 30, 'ambience renders full 30 seconds');
      t.equal(amb30.longestSilence, 0, '30-second ambience has zero trailing or internal silence');
      t.expect(amb30.peak > 0.005 && amb30.peak < 0.95, `30s ambience peak in range (${amb30.peak})`);
      t.equal(amb30.clipped, 0, '30s ambience has zero clipped samples');
      t.expect(amb30.stereo > 0, `30s ambience has stereo width (${amb30.stereo})`);
      t.equal(amb30.built.limiter, true, 'offline graph includes DynamicsCompressorNode limiter');
      t.equal(amb30.built.softClip, true, 'offline graph includes 0.94 soft-clip WaveShaperNode');
      t.expect(amb30.built.continuousNoiseNodes <= 2, `<= 2 continuous noise nodes (${amb30.built.continuousNoiseNodes})`);
      t.expect(typeof amb30.wav === 'string' && amb30.wav.startsWith('UklGR'), 'WAV preview starts with RIFF header');

      // Determinism: identical seed renders bit-identical peak and rms.
      const sfxA = await t.game('audioRender', 'chop', 1.0, false, { volume: 1.0, seed: 777 });
      const sfxB = await t.game('audioRender', 'chop', 1.0, false, { volume: 1.0, seed: 777 });
      t.equal(sfxA.peak, sfxB.peak, 'seeded SFX render is deterministic (peak)');
      t.equal(sfxA.rms, sfxB.rms, 'seeded SFX render is deterministic (rms)');
      t.expect(sfxA.peak > 0.05 && sfxA.peak < 0.95, `loud chop SFX stays under 0.95 (${sfxA.peak})`);
      t.equal(sfxA.clipped, 0, 'loud chop SFX has 0 clipped samples');

      // Busiest simultaneous ambience + SFX stack at Loud (1.0) stays strictly < 0.95 with 0 clips.
      const mix = await t.game('audioRender', 'mix', 3.0, false, {
        volume: 1.0,
        seed: 101,
        ambience: 'ch5-farm-rain',
        cues: ['chop', 'till', 'splash', 'quest', 'era', 'catch', 'coin'],
      });
      t.expect(mix.peak > 0.1 && mix.peak < 0.95, `loud busiest mix peak < 0.95 (${mix.peak})`);
      t.equal(mix.clipped, 0, 'loud busiest mix has 0 clipped samples');
      t.equal((await t.state()).audioPlayed, playedBeforeRender, 'offline renders do not increment audioState.played');

      // Shared pre-baked noise buffers on live AudioContext: multiple noise cues allocate 0 extra buffers.
      await t.page.mouse.click(5, 300);
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'running', null, { timeout: 4000 });
      const s0 = await t.state();
      t.equal(s0.audioLimiter, true, 'live graph has DynamicsCompressorNode');
      t.equal(s0.audioSoftClip, true, 'live graph has soft-clip WaveShaperNode');
      t.equal(s0.audioNoiseBuffers, 2, 'live graph pre-baked 2 noise buffers (white/pink)');
      const allocs0 = s0.audioNoiseAllocs;
      t.equal(allocs0, 2, 'exactly 2 noise buffers allocated at context init');
      await t.game('act', 'select', 0);
      const [f] = await freeField(t);
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('act', 'use');
      await t.game('act', 'selectItem', 'jug');
      await t.game('act', 'use');
      const s1 = await t.state();
      t.expect(s1.audioPlayed > s0.audioPlayed, 'live noise cues played');
      t.equal(s1.audioNoiseAllocs, allocs0, 'noiseBurst reuses pre-baked buffers (0 new allocations)');

      // W4-P-N01 async resume queue: clicking immediately after waking from suspended tab does not drop the cue.
      await t.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'suspended', null, { timeout: 4000 });
      const beforeWake = (await t.state()).audioPlayed;
      await t.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
        // Trigger a UI action synchronously while ac.resume() is still in flight. W4-S4-06: the digit of a slot other
        // than the selected one (here the jug's, slot 2), since the selected slot's own digit is silent.
        window.dispatchEvent(new KeyboardEvent('keydown', { code: window.__vovApp.gm.S.sel === 1 ? 'Digit1' : 'Digit2', bubbles: true }));
      });
      await t.page.waitForFunction((n) => window.__game.getState().audioPlayed > n, beforeWake, { timeout: 4000 });
      const afterWake = (await t.state()).audioPlayed;
      t.equal(afterWake, beforeWake + 1, `queued cue fired on async resume without silent drop (${beforeWake} -> ${afterWake})`);
    },
  },
];
