// W4-B15 (wave 4, WF-4 sonic_information), item W4-S4-06.
// Master gain: every volume and mute change glides on the live master (setTargetAtTime, tau <= 50 ms); nothing writes
//   master.gain.value or jumps it with setValueAtTime after the graph is built, and Mute settles to true silence (0).
//   The smoothing itself landed with the shared DSP graph (015870e); this file pins it.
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
];
