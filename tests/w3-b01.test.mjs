// W3-B01 (wave 3, WF-4 state machine and feel).
// W4-S2-04: animation, NPC, bobber and queued tool-FX timers run on the sim's pausable 60 Hz gm.anim tick.
import { chapter, freeField } from './helpers.mjs';

const standAbove = (t, x, y) => t.game('act', 'teleport', x, y - 1, 'down');
// Queue a tool use the way a key press does and play one tick (synchronous: no frame can run in between).
const useTick = (t) => t.page.evaluate(() => { window.__vovApp.queue.push({ k: 'use' }); window.__game.step(1); });
// Step a paused game until pred(state) holds (pred runs here, so it may close over test values).
const stepTill = async (t, pred, max = 160) => { let s = await t.state(); for (let i = 0; i < max && !pred(s); i += 2) s = await t.game('step', 2); return s; };
const fx = (t) => t.page.evaluate(() => ({ queue: (window.__vovScene.R.fxQueue || []).map((q) => ({ ...q })), useT: window.__vovScene.R.useT, anim: window.__vovApp.gm.anim.tick }));

export const tests = [
  {
    name: 'W4-S2-04 animation clock steps with the sim and freezes behind modals and a hidden tab',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      const [f] = await freeField(t);
      await standAbove(t, f.x, f.y);
      await t.game('act', 'select', 0);
      let s = await t.state();
      const a0 = s.anim;
      await t.game('step', 3);
      s = await t.state();
      t.equal(s.anim, a0 + 3, 'gm.anim.tick advances one per sim tick');
      await t.waitFrames(10);
      t.equal((await t.state()).anim, a0 + 3, 'a paused game keeps its animation clock still');

      // A hoe swing queues its soil puff on the animation clock, then a modal opens mid-swing.
      await useTick(t);
      let q = await fx(t);
      t.equal(q.queue.length, 1, 'the till queues one impact');
      t.expect(q.queue[0].at > q.useT && q.queue[0].at - q.useT <= 200, `impact is stamped on the animation clock (${q.queue[0].at - q.useT} ms after the press)`);
      await t.game('scene', 'inventory');
      await t.waitFrames(30);
      await t.game('act', 'render');
      const held = await fx(t);
      t.equal(held.anim, q.anim, 'the animation clock does not move behind the modal');
      t.equal(held.queue.length, 1, 'the queued impact is still waiting behind the modal (it does not expire on the wall clock)');
      await t.game('act', 'closeAll');
      await t.game('step', 12);
      q = await fx(t);
      t.equal(q.queue.length, 0, 'the impact lands once the game plays on');

      // A running game animates; a hidden tab freezes it and drops held input.
      await t.game('resume');
      const r0 = (await t.state()).anim;
      await t.waitFrames(12);
      const r1 = (await t.state()).anim;
      t.expect(r1 > r0, `a running game advances the clock (${r0} -> ${r1})`);
      await t.page.evaluate(() => {
        window.__vovApp.held.add('ArrowLeft'); window.__vovApp.pad.x = 1;
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      const h0 = (await t.state()).anim;
      await t.waitFrames(12);
      const hid = await t.page.evaluate(() => ({ anim: window.__vovApp.gm.anim.tick, held: window.__vovApp.held.size, pad: window.__vovApp.pad.x }));
      t.equal(hid.anim, h0, 'a hidden tab freezes the animation clock');
      t.equal(hid.held + hid.pad, 0, 'hiding clears held keys and the pad');
      await t.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await t.game('pause');

      // The clock is monotonic across a new game, and a hook action on a frozen clock shows its result settled.
      const before = (await t.state()).anim;
      await chapter(t, 2);
      t.expect((await t.state()).anim >= before, 'a new game keeps one monotonic animation clock');
      const [g] = await freeField(t);
      await standAbove(t, g.x, g.y);
      await t.game('act', 'select', 0);
      await t.game('act', 'use');
      q = await fx(t);
      t.equal(q.queue.length, 0, 'a test-hook use on a paused clock lands at once (no soil left hidden)');
      t.expect(q.useT < -1e8, 'and the pose is back to idle');
    },
  },
  {
    name: 'W4-P-N03 the era wipe takes no input, and F eats inside the tick',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('act', 'fill', [['blackberry', 3]]);
      await t.game('act', 'selectItem', 'blackberry');
      await t.game('setState', { energy: 40 });
      // F only queues the meal; the tick eats it (a DOM handler never changes the sim).
      const f = await t.page.evaluate(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f' }));
        const r = { energy: window.__vovApp.gm.S.energy, queue: window.__vovApp.queue.map((a) => a.k) };
        window.__game.step(1);
        r.after = window.__vovApp.gm.S.energy;
        return r;
      });
      t.equal(f.energy, 40, 'pressing F does not eat inside the key handler');
      t.equal(f.queue.join(','), 'eat', 'F queues an eat action');
      t.equal(f.after, 50, 'the next tick eats the blackberries (+10)');

      // Input pressed before the wipe is dropped when it starts.
      await t.game('act', 'completeGoals');
      await t.page.evaluate(() => { window.__vovApp.queue.push({ k: 'use' }); window.__vovApp.held.add('ArrowLeft'); window.__vovApp.pad.x = 1; });
      await t.game('act', 'turnEra');
      let s = await t.state();
      t.expect(s.wipe, 'the era wipe is running');
      const pre = await t.page.evaluate(() => ({ q: window.__vovApp.queue.length, held: window.__vovApp.held.size, pad: window.__vovApp.pad.x }));
      t.equal(pre.q + pre.held + pre.pad, 0, 'starting the wipe clears the queue, held keys and the pad');

      // Every input during the wipe is ignored: keys, canvas taps, the wheel and the touch buttons.
      const during = await t.page.evaluate(() => {
        const app = window.__vovApp, S = app.gm.S, sel0 = S.sel, e0 = S.energy, inv0 = JSON.stringify(S.inv);
        const opened = [];
        for (const code of ['KeyI', 'KeyL', 'Escape', 'KeyF', 'Digit3', 'KeyR', 'KeyQ', 'Space', 'KeyE', 'ArrowLeft']) {
          window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }));
          if (app.ui.modal) { opened.push(code + ':' + app.ui.modal); app.ui.modal = null; }
        }
        const view = document.getElementById('view'), r = view.getBoundingClientRect();
        view.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + r.width * 0.7, clientY: r.top + r.height * 0.4, bubbles: true }));
        view.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
        for (const id of ['btn-a', 'btn-b']) document.getElementById(id).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        return { modal: opened.join(' ') || app.ui.modal, queue: app.queue.length, held: app.held.size, autoPath: !!S.autoPath, sel: S.sel === sel0, energy: S.energy === e0, inv: JSON.stringify(S.inv) === inv0 };
      });
      t.equal(during.modal, null, 'no modal opens behind the wipe');
      t.equal(during.queue + during.held, 0, 'no action or movement is queued during the wipe');
      t.expect(!during.autoPath, 'a canvas tap does not start a walk during the wipe');
      t.expect(during.sel && during.energy && during.inv, 'the hotbar, energy and pack are untouched during the wipe');
      await t.game('act', 'endWipe');
      s = await t.state();
      t.equal(s.modal, 'card', 'the next chapter opens on its intro card');
    },
  },
  {
    name: 'W4-P-N02 a tap reels a biting fish, and a diagonal tap walks beside the tile and acts along the facing',
    viewports: ['desktop'],
    async run(t) {
      // Tap the canvas at a tile (screen centre of that tile), the way canvasPointer reads it.
      const tapTile = (x, y) => t.page.evaluate(([tx, ty]) => {
        const R = window.__vovScene.R, view = document.getElementById('view'), r = view.getBoundingClientRect();
        view.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + (tx + 0.5 - R.cam.x) * R.ts, clientY: r.top + (ty + 0.5 - R.cam.y) * R.ts, bubbles: true }));
        const app = window.__vovApp;
        return { queue: app.queue.map((a) => ({ k: a.k, at: a.at ? a.at.x + ',' + a.at.y : null })), autoPath: app.gm.S.autoPath ? app.gm.S.autoPath.map((n) => n.x + ',' + n.y) : null };
      }, [x, y]);
      await chapter(t, 1);
      // 1. A bite is on: a tap far from the player hooks the fish instead of walking off and dropping the line.
      await t.game('act', 'teleport', 21, 18, 'right');
      await t.page.evaluate(() => { window.__vovApp.gm.S.fishing = { phase: 'bite', t: 100, biteAt: 90, win: 36, water: 'creek', x: 22, y: 18, empty: false }; });
      let tap = await tapTile(17, 14);
      t.equal(tap.queue.map((a) => a.k + (a.at ? '@' + a.at : '')).join(','), 'use', 'a tap while fishing queues a plain use (reel)');
      t.equal(tap.autoPath, null, 'a tap while fishing never starts a walk');
      await t.game('step', 1);
      let s = await t.state();
      t.equal(s.fishing, null, 'the line is in');
      t.expect(s.inv.some((i) => ['bream', 'catfish', 'drum', 'gar'].includes(i.id)), 'the tap caught the fish');
      t.expect(!s.toasts.some((x) => /reel in your line/.test(x)), 'the line was not dropped by a walk');

      // 2. Field: a 4-way neighbour is used in place; a diagonal one is walked beside, faced, then used.
      const [f] = await freeField(t, 6, 17, 1);
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('act', 'select', 0);
      const px = f.x, py = f.y - 1;
      tap = await tapTile(px, py + 1);
      t.equal(tap.queue.map((a) => a.k + '@' + a.at).join(','), `use@${px},${py + 1}`, 'a 4-way neighbour tap uses that tile directly');
      await t.page.evaluate(() => { window.__vovApp.queue.length = 0; });
      // Pick a diagonal tile that can be tilled.
      const diag = await t.page.evaluate(([x0, y0]) => {
        for (const [dx, dy] of [[1, 1], [-1, 1]]) if (window.__game.act('blocked', x0 + dx, y0 + dy) === false && window.__vovApp.gm.S.soil[(x0 + dx) + ',' + (y0 + dy)] == null) return { x: x0 + dx, y: y0 + dy };
        return null;
      }, [px, py]);
      t.expect(!!diag, 'found a tillable diagonal tile');
      tap = await tapTile(diag.x, diag.y);
      t.equal(tap.queue.length, 0, 'a diagonal tap does not swing at once');
      t.expect(tap.autoPath && tap.autoPath.length === 1, `a diagonal tap walks one step beside the tile (${JSON.stringify(tap.autoPath)})`);
      s = await stepTill(t, (st) => st.soil[diag.x + ',' + diag.y] === 1);
      t.equal(s.soil[diag.x + ',' + diag.y], 1, 'the diagonal tile was tilled after the walk');
      t.equal(s.target.x + ',' + s.target.y, `${diag.x},${diag.y}`, 'the player faces the tile it tilled (cardinal)');
      t.equal(Math.abs(s.player.tx - diag.x) + Math.abs(s.player.ty - diag.y), 1, 'the player stands 4-way beside it');
      // Moving cancels a pending tap action.
      const [g] = await freeField(t, 10, 20, 1);
      await t.game('act', 'teleport', g.x - 1, g.y - 1, 'down');
      tap = await tapTile(g.x, g.y);
      await t.page.keyboard.down('ArrowUp'); await t.game('step', 6); await t.page.keyboard.up('ArrowUp'); await t.game('step', 20);
      s = await t.state();
      t.expect(s.soil[g.x + ',' + g.y] == null, 'walking away cancels the diagonal tap\'s action');

      // 3. Ch 5 garden tiller: a diagonal tap tills a 3-tile line that runs from the tapped tile along the facing.
      await chapter(t, 5, { at: 'field', time: 600 });
      await t.game('act', 'select', 0);
      const c5 = await t.page.evaluate(() => {
        const S = window.__vovApp.gm.S, free = (x, y) => window.__game.act('blocked', x, y) === false && S.soil[x + ',' + y] == null && !S.crops[x + ',' + y];
        for (let y = 17; y < 26; y++) for (let x = 6; x < 16; x++) if (free(x, y) && free(x + 1, y + 1) && free(x + 2, y + 1) && free(x + 3, y + 1) && free(x, y + 1)) return { px: x, py: y };
        return null;
      });
      t.expect(!!c5, 'found open Ch 5 field rows');
      await t.game('act', 'teleport', c5.px, c5.py, 'down');
      await tapTile(c5.px + 1, c5.py + 1);
      s = await stepTill(t, (st) => st.soil[(c5.px + 1) + ',' + (c5.py + 1)] === 1);
      const tilled = Object.keys(s.soil).filter((k) => { const [x, y] = k.split(',').map(Number); return y === c5.py + 1 && x >= c5.px + 1; }).sort();
      t.expect(s.player.face === 'right' && ['1', '2', '3'].every((i) => s.soil[(c5.px + +i) + ',' + (c5.py + 1)] === 1), `the tiller line runs right from the tapped tile along the facing (${s.player.face}: ${tilled.join(' ')})`);
    },
  },
];
