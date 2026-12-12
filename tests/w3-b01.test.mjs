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
      // Hold the wipe's clock mid-sweep: from 400 ms in, a fresh Space skips the wipe (W5-S4-04) unless a test holds
      // the clock, and on a slow machine the keys below arrive later than that.
      await t.game('act', 'animAt', 200);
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
  {
    name: 'W4-S2-03 impact feel: hit-stop, integer recoil, camera kick, refusal bump and the bite splash',
    viewports: ['desktop'],
    async run(t) {
      // Sample the scene's feel at pinned clock times after a use stamped at 1000 ms.
      const sample = async (ms) => { await t.game('act', 'clock', ms); return t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovScene.R.lastFeel))); };
      await chapter(t, 1);
      // 1. Felling a tree: a 3-tick hit-stop from the 67 ms beat, the stump shakes by whole art px, the camera kicks 1 px.
      const tree = await t.page.evaluate(() => {
        const S = window.__vovApp.gm.S;
        for (const [k, o] of Object.entries(S.objs)) {
          if (o.t !== 'tree' || o.k === 'magnolia' || o.placed) continue;
          const [x, y] = k.split(',').map(Number);
          if (x > 1 && y > 2 && window.__game.act('blocked', x - 1, y) === false) { o.hp = 1; return { x, y }; }
        }
        return null;
      });
      t.expect(!!tree, 'found a tree with open ground to its west');
      await t.game('act', 'teleport', tree.x - 1, tree.y, 'right');
      await t.game('act', 'selectItem', 'axe');
      await t.game('act', 'clock', 1000);
      await t.game('act', 'use');
      t.equal((await t.page.evaluate(([x, y]) => window.__vovApp.gm.S.objs[x + ',' + y]?.t, [tree.x, tree.y])), 'stump', 'the tree fell to a stump');
      const k = tree.x + ',' + tree.y, fell = {};
      for (const ms of [1033, 1075, 1092, 1109, 1126, 1142]) fell[ms] = await sample(ms);
      t.expect(!fell[1033].stop && !fell[1033].kick[0] && !fell[1033].shake[k], 'nothing before the 67 ms impact beat');
      t.expect(fell[1075].stop && fell[1092].stop && fell[1109].stop && !fell[1126].stop, `3-tick hit-stop from the beat (${[1075, 1092, 1109, 1126].map((m) => fell[m].stop).join(',')})`);
      t.expect(fell[1075].kick.join() === '1,0' && fell[1126].kick.join() === '1,0' && fell[1142].kick.join() === '0,0', 'a 1 art-px camera kick toward the facing for 4 ticks');
      const shakes = [1075, 1092, 1109, 1126].map((m) => fell[m].shake[k]);
      t.expect(shakes.every((v) => Number.isInteger(v) && Math.abs(v) <= 2) && shakes.some((v) => Math.abs(v) === 2), `the stump shakes by whole art px up to 2 (${shakes.join(',')})`);

      // 2. Routine tilling: no hit-stop and no camera kick (0 px on routine chores).
      const [f] = await freeField(t);
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('act', 'select', 0);
      await t.game('act', 'clock', 3000);
      await t.game('act', 'use');
      const till = [];
      for (const ms of [3050, 3067, 3084]) till.push(await sample(ms));
      t.expect(till.every((s) => !s.stop && s.kick.join() === '0,0'), 'tilling has no hit-stop and no camera kick');
      const fxAt = await t.page.evaluate(() => window.__vovScene.R.lastFxBatch.map((e) => e.delay));
      t.expect(fxAt.every((d) => d <= 67), `the soil puff lands on the unified beat, not 180 ms (${fxAt.join(',')} ms)`);

      // 3. A refusal (hoe on the path) bumps the player +/-1 art px from 33 ms.
      await t.game('act', 'teleport', 6, 12, 'down');
      await t.game('act', 'clock', 5000);
      await t.game('act', 'use');
      const bumps = [];
      for (const ms of [5025, 5040, 5058, 5075, 5092, 5142]) bumps.push((await sample(ms)).bump);
      t.equal(bumps.join(','), '0,1,-1,1,-1,0', 'refusal bump: +/-1 art px, starting on the 33 ms beat');
      await t.game('act', 'clock', null);

      // 4. A bite: the bobber plunges 5 art px then rides at 2, and a water ring snaps out at the bobber.
      await t.game('act', 'teleport', 21, 18, 'right');
      await t.page.evaluate(() => { window.__vovApp.gm.S.fishing = { phase: 'wait', t: 0, biteAt: 2, win: 36, water: 'creek', x: 22, y: 18, empty: false }; });
      await t.game('step', 3);
      const bite = await t.page.evaluate(() => { const R = window.__vovScene.R; return { bob: R.lastBobber, ring: R.particles.some((p) => p.ring && p.col === '#d8f0ff' && Math.abs(p.x - 22.5) < 0.01 && Math.abs(p.y - 18.62) < 0.01) }; });
      t.expect(bite.bob && bite.bob.phase === 'bite' && bite.bob.dip === 5, `the bobber plunges 5 art px on the bite (${JSON.stringify(bite.bob)})`);
      t.expect(bite.ring, 'a water ring snaps out at the bobber');
      await t.game('step', 4);
      t.equal(await t.page.evaluate(() => window.__vovScene.R.lastBobber.dip), 2, 'then it rides 2 art px down');
      // The strike hooks the fish: a 3-tick hit-stop and a camera kick on the catch.
      await t.page.evaluate(() => window.__vovApp.queue.push({ k: 'use' }));
      await t.game('step', 1);
      t.expect((await t.state()).fishing === null, 'the fish is hooked');
      await t.game('step', 3);
      const hook = await t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovScene.R.lastFeel)));
      t.expect(hook.stop && hook.kick.join() === '1,0', `the hook-set holds (hit-stop) and kicks the camera (${JSON.stringify(hook)})`);
    },
  },
  {
    name: 'W4-S2-03 reduced motion keeps a static impact pose and a one-frame #FFF8D0 bracket flash',
    viewports: ['desktop'],
    reducedMotion: true,
    async run(t) {
      await chapter(t, 1);
      t.equal((await t.state()).reduced, true, 'reduced motion on');
      const [f] = await freeField(t);
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('act', 'select', 0);
      await t.game('act', 'clock', 1000);
      await t.game('act', 'use');
      const at = async (ms) => {
        await t.game('act', 'clock', ms);
        return t.page.evaluate(([x, y]) => {
          const R = window.__vovScene.R, u = R.u, q = Math.max(1, Math.round(u / 32));
          const sx = Math.round((x - R.cam.x) * u) + 2 * q, sy = Math.round((y - R.cam.y) * u);
          let lit = 0;
          for (let dy = Math.round(u * 0.35); dy < Math.round(u * 0.65); dy++) { const d = R.ctx.getImageData(sx, sy + dy, 1, 1).data; if (d[0] === 255 && d[1] === 248 && d[2] === 208) lit++; }
          return { flash: R.lastFlash, pose: R.lastPose, feel: R.lastFeel, lit };
        }, [f.x, f.y]);
      };
      const a = await at(1017), b = await at(1050), c = await at(1067), d = await at(1150), e = await at(1200);
      t.expect(a.pose && a.pose.still && b.pose && b.pose.still && d.pose && d.pose.still, `a static impact pose holds through the action (${JSON.stringify(a.pose)})`);
      t.equal(e.pose, null, 'the static pose ends after 180 ms');
      t.expect(!a.flash && b.flash && b.flash.join() === `${f.x},${f.y}` && !c.flash, 'the bracket flashes for exactly one frame, on the impact beat');
      t.expect(b.lit >= 4 && c.lit === 0, `the flash is drawn in #FFF8D0 on the tile (${b.lit} px, then ${c.lit})`);
      t.expect([a, b, c, d].every((s) => !s.feel.stop && s.feel.kick.join() === '0,0' && !s.feel.bump && !Object.keys(s.feel.shake).length), 'no hit-stop, kick, bump or shake under reduced motion');
      await t.game('act', 'clock', null);
    },
  },
];
