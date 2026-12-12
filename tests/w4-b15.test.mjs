// W4-B15 (wave 4, WF-4 sonic_information), item W4-S4-06.
// Master gain: every volume and mute change glides on the live master (setTargetAtTime, tau <= 50 ms); nothing writes
//   master.gain.value or jumps it with setValueAtTime after the graph is built, and Mute settles to true silence (0).
//   The smoothing itself landed with the shared DSP graph (015870e); this file pins it.
// Hotbar: the era-voiced ui_hotbar tick (W3-B03, e8920f4) plays once per actual slot change on every path (Digit1-8,
//   Q, R, a slot click, the wheel) and not when the slot stays (the selected slot's digit or click, a held digit's
//   repeat); the wheel steps at most one slot per 60 ms, so a fast spin never buzzes.
// Nothing here is random, and every wait is on state (the context's state, the master's value), never on time
// (rulings 9 and 13).
import { chapter, click } from './helpers.mjs';

// Runs before the game: the first GainNode a live AudioContext creates is the master (createGraph builds it first).
// Every write to that param after it is armed is recorded: plain value writes and setValueAtTime as jumps, the
// ramp methods as glides.
function masterTap() {
  const P = AudioParam.prototype, d = Object.getOwnPropertyDescriptor(P, 'value');
  const tap = window.__masterTap = { master: null, armed: false, jumps: [], glides: [] };
  const mine = (p) => p === tap.master && tap.armed;
  const cg = BaseAudioContext.prototype.createGain;
  BaseAudioContext.prototype.createGain = function (...a) {
    const n = cg.apply(this, a);
    if (!tap.master && this instanceof AudioContext) tap.master = n.gain;
    return n;
  };
  Object.defineProperty(P, 'value', { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { if (mine(this)) tap.jumps.push({ how: 'value', v }); d.set.call(this, v); } });
  const wrap = (name, kind) => {
    const f = P[name];
    P[name] = function (v, at, tau) { if (mine(this)) tap[kind].push({ how: name, v, tau }); return f.call(this, v, at, tau); };
  };
  wrap('setValueAtTime', 'jumps');
  wrap('setTargetAtTime', 'glides');
  wrap('linearRampToValueAtTime', 'glides');
  wrap('exponentialRampToValueAtTime', 'glides');
}

export const tests = [
  {
    name: 'W4-S4-06 master gain glides on every volume and mute change, and Mute settles to true silence',
    viewports: ['desktop'],
    initScript: masterTap,
    async run(t) {
      await chapter(t, 1);
      t.equal((await t.state()).settings.mute, false, 'the run starts with sound on');
      // A real key press is the user gesture that builds and starts the live graph.
      await t.page.keyboard.press('Shift');
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'running', null, { timeout: 4000 });
      const vol = (await t.state()).settings.volume;
      const m0 = await t.page.evaluate(() => window.__masterTap.master && window.__masterTap.master.value);
      t.expect(m0 != null && Math.abs(m0 - vol * 0.72) < 1e-6, `the tap found the master at volume x 0.72 (${m0} vs ${vol * 0.72})`);

      // Each change is recorded from here on; returns what reached the master param.
      const change = async (fn) => {
        await t.page.evaluate(() => { const k = window.__masterTap; k.armed = true; k.jumps = []; k.glides = []; });
        await fn();
        return t.page.evaluate(() => { const k = window.__masterTap; return { jumps: k.jumps.slice(), glides: k.glides.slice() }; });
      };
      const settle = (target, tol) => t.page.waitForFunction(([v, e]) => Math.abs(window.__masterTap.master.value - v) <= e, [target, tol], { timeout: 4000 })
        .then(() => true, () => false);
      const glides = (w, target, what) => {
        t.equal(w.jumps, [], `${what}: nothing writes master.gain.value or jumps it`);
        const last = w.glides[w.glides.length - 1];
        t.expect(!!last && Math.abs(last.v - target) < 1e-6, `${what}: the master glides to ${target} (${JSON.stringify(w.glides)})`);
        t.expect(w.glides.every((g) => g.how !== 'setTargetAtTime' || (g.tau > 0 && g.tau <= 0.05)), `${what}: the glide's time constant is a short de-click, 0 < tau <= 50 ms (${JSON.stringify(w.glides)})`);
      };

      // M mutes: a glide to 0 that settles to true silence, not a residue.
      let w = await change(() => t.page.keyboard.press('KeyM'));
      t.equal((await t.state()).settings.mute, true, 'M mutes');
      glides(w, 0, 'Mute');
      t.expect(await settle(0, 0), `Mute settles to exactly 0 (${await t.page.evaluate(() => window.__masterTap.master.value)})`);

      // M again: back to the volume x 0.72.
      w = await change(() => t.page.keyboard.press('KeyM'));
      t.equal((await t.state()).settings.mute, false, 'M again unmutes');
      glides(w, vol * 0.72, 'Unmute');
      t.expect(await settle(vol * 0.72, 1e-4), 'Unmute settles at the volume x 0.72');

      // Settings > Loud, then Muted, then Sound on: the same glides.
      await t.game('scene', 'settings');
      w = await change(() => click(t, 'vol', '1'));
      glides(w, 0.72, 'Loud');
      t.expect(await settle(0.72, 1e-4), 'Loud settles at 0.72');
      w = await change(() => click(t, 'mute', 'on'));
      glides(w, 0, 'Settings > Muted');
      t.expect(await settle(0, 0), 'Settings > Muted settles to exactly 0');
      w = await change(() => click(t, 'mute', 'off'));
      glides(w, 0.72, 'Settings > Sound on');
      t.expect(await settle(0.72, 1e-4), 'Sound on settles at 0.72');
      await t.page.evaluate(() => localStorage.removeItem('vov-farm-settings'));
    },
  },
  {
    name: 'W4-S4-06 one hotbar tick per actual slot change (Digit1-8, Q, R, slot clicks, the wheel), none when the slot stays, a fast wheel spin debounced',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.page.evaluate(() => { window.__vovApp.gm.S.sel = 0; });
      // The cue ids an input requested (logged whether or not a context is running).
      const cues = async (fn) => { const q = (await t.state()).audioSeq; await fn(); const s = await t.state(); return s.audioLog.slice(s.audioLog.length - Math.min(16, s.audioSeq - q)).join(','); };
      const sel = async () => (await t.state()).sel;
      t.equal(await cues(() => t.page.keyboard.press('Digit1')), '', 'Digit1 on slot 1 stays silent');
      for (let k = 2; k <= 8; k++) {
        t.equal(await cues(() => t.page.keyboard.press('Digit' + k)), 'ui_hotbar', `Digit${k} ticks once`);
        t.equal(await sel(), k - 1, `Digit${k} selects slot ${k}`);
        t.equal(await cues(() => t.page.keyboard.press('Digit' + k)), '', `Digit${k} again (slot unchanged) stays silent`);
      }
      t.equal(await cues(() => t.page.keyboard.press('KeyQ')), 'ui_hotbar', 'Q ticks once');
      t.equal(await sel(), 6, 'Q steps back to slot 7');
      t.equal(await cues(() => t.page.keyboard.press('KeyR')), 'ui_hotbar', 'R ticks once');
      t.equal(await cues(() => t.page.keyboard.press('KeyR')), 'ui_hotbar', 'R wraps to slot 1 with one tick');
      t.equal(await sel(), 0, 'R wrapped to slot 1');
      t.equal(await cues(() => t.page.click('[data-act="hot"][data-arg="0"]')), '', 'clicking the selected slot stays silent');
      t.equal(await cues(() => t.page.click('[data-act="hot"][data-arg="3"]')), 'ui_hotbar', 'clicking slot 4 ticks once');
      t.equal(await sel(), 3, 'the click selected slot 4');

      // Six wheel notches inside one frame: one step, one tick; once the debounce window has passed, the next notch steps.
      const spin = (dys) => t.page.evaluate((dys) => {
        const v = document.getElementById('view');
        for (const dy of dys) v.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true }));
      }, dys);
      t.equal(await cues(() => spin([100, 100, 100, 100, 100, 100])), 'ui_hotbar', 'a burst of six notches ticks once');
      t.equal(await sel(), 4, 'the burst stepped one slot');
      await t.page.waitForFunction(() => performance.now() - window.__vovApp.wheelAt >= 60, null, { timeout: 2000 });
      t.equal(await cues(() => spin([-100])), 'ui_hotbar', 'the next notch after the window ticks once');
      t.equal(await sel(), 3, 'and steps back one slot');
      // A real wheel notch through the browser.
      const box = await t.page.$eval('#view', (v) => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await t.page.mouse.move(box.x, box.y);
      await t.page.waitForFunction(() => performance.now() - window.__vovApp.wheelAt >= 60, null, { timeout: 2000 });
      t.equal(await cues(async () => { await t.page.mouse.wheel(0, 120); await t.page.waitForFunction(() => window.__game.getState().sel === 4, null, { timeout: 2000 }); }), 'ui_hotbar', 'a real wheel notch ticks once');
    },
  },
];
