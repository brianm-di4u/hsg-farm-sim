// W3-B02 (wave 3, WF-4 state machine and feel).
// W4-S2-01: the player's gm.anim state machine (typed states, tick-0 snapshot, synced impact, movement cancel, fishing).
// W4-S2-02: the 7-tick input buffer, hold-to-repeat, tap-to-walk auto-act, the corner assist and the 2-ring touch pad.
import { chapter, freeField } from './helpers.mjs';

// Everything below runs synchronously in the page (no animation frame can tick the paused game in between).
const useTick = (t, n = 1) => t.page.evaluate((k) => { window.__vovApp.queue.push({ k: 'use' }); window.__game.step(k); }, n);
const look = (t) => t.page.evaluate(() => {
  const app = window.__vovApp, R = window.__vovScene.R, A = app.gm.anim;
  return { st: A.st, k: A.tick - A.t0, tool: A.tool, t0: A.t0, nibble: !!A.nibble, sfx: app.sfx.map((s) => ({ ...s })), tick: A.tick, act: { ...R.lastAct }, swingIcon: R.lastSwingIcon || null, rod: R.lastRod ? { ...R.lastRod } : null, rodTipPx: R.rodTipPx, refuseX: R.lastRefuseX, useT: R.useT, fxQueue: (R.fxQueue || []).map((q) => ({ ...q })), hold: app.hold ? app.hold.every : null };
});
// A free 3-wide, 2-tall patch of field (rows y..y+1, columns x-1..x+1) with nothing on it.
const patch = (t, x0 = 5, y0 = 17) => t.page.evaluate(([x0, y0]) => {
  const S = window.__vovApp.gm.S, free = (x, y) => window.__game.act('blocked', x, y) === false && !S.objs[x + ',' + y] && !S.soil[x + ',' + y] && !S.crops[x + ',' + y] && !S.forage[x + ',' + y];
  for (let y = y0; y < 30; y++) for (let x = x0; x < 19; x++) {
    let ok = true;
    for (let dy = 0; dy < 2; dy++) for (let dx = -1; dx <= 1; dx++) if (!free(x + dx, y + dy)) ok = false;
    if (ok) return { x, y };
  }
  return null;
}, [x0, y0]);
const tapTile = (t, x, y) => t.page.evaluate(([tx, ty]) => {
  const R = window.__vovScene.R, view = document.getElementById('view'), r = view.getBoundingClientRect();
  view.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + (tx + 0.5 - R.cam.x) * R.ts, clientY: r.top + (ty + 0.5 - R.cam.y) * R.ts, bubbles: true }));
  return window.__vovApp.gm.S.autoPath ? window.__vovApp.gm.S.autoPath.length : 0;
}, [x, y]);
const stepTill = async (t, pred, max = 200) => { let s = await t.state(); for (let i = 0; i < max && !pred(s); i += 2) s = await t.game('step', 2); return s; };

export const tests = [
  {
    name: 'W4-S2-01 typed states: no phantom swing, tick-0 snapshot, synced impact, movement cancel and fatigue',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('act', 'select', 0);
      // 1. A refused press (hoe on the path) bumps and shows the amber x; it never stamps a swing.
      await t.game('act', 'teleport', 6, 12, 'down');
      await useTick(t);
      let a = await look(t);
      t.equal(a.st, 'REFUSE_BUMP', 'a refused use enters REFUSE_BUMP');
      t.expect(a.useT < -1e8 && !a.act.prof && !/^use/.test(a.act.frame), `no swing pose on a refusal (${a.act.frame})`);
      await t.game('step', 2);
      a = await look(t);
      t.equal(String(a.refuseX), '6,13', 'the refused tile flashes the amber x');
      await t.game('step', 6);
      t.equal((await look(t)).refuseX, null, 'the amber x clears after the 6-tick bump');
      // 2. A modal trigger (the bed) enters no action state.
      await t.game('act', 'teleport', 4, 12, 'up');
      await useTick(t);
      let s = await t.state();
      t.equal(s.modal, 'bed', 'the bed prompt opened');
      t.expect(s.act.st !== 'ACT_STRIKE' && !/^ACT_/.test(s.act.st), `a modal trigger never swings (${s.act.st})`);
      await t.game('act', 'closeAll');

      // 3. A till: ACT_STRIKE with the hoe snapshotted; its sound and soil puff land together on tick 3 (50 ms).
      const p = await patch(t);
      t.expect(!!p, 'found open field');
      await t.game('act', 'teleport', p.x, p.y, 'down');
      await t.page.evaluate(() => { window.__vovScene.R.lastSwingIcon = null; });
      await useTick(t);
      a = await look(t);
      t.equal(`${a.st}/${a.tool}/${a.k}`, 'ACT_STRIKE/hoe/1', 'a till enters ACT_STRIKE with the hoe');
      t.equal(a.sfx.map((x) => `${x.id}@${x.at - a.t0}`).join(','), 'till@3', 'the till sound waits for the impact tick');
      const dirt = a.fxQueue.find((q) => q.kind === 'dirt');
      t.expect(dirt && Math.abs(dirt.at - a.useT - 50) < 1, `the soil puff is queued for the same 50 ms beat (${dirt && dirt.at - a.useT})`);
      t.equal((await t.state()).soil[`${p.x},${p.y + 1}`], 1, 'the sim committed the till on tick 0');
      // A hotbar switch mid-swing keeps the snapshotted hoe on screen.
      await t.game('act', 'select', 1);
      await t.game('step', 1);
      a = await look(t);
      t.expect(a.swingIcon === 'hoe' && a.act.tool === 'hoe', `the swing keeps the hoe after switching to the jug (${a.swingIcon})`);
      t.equal(a.sfx.length, 1, 'still no sound at tick 2');
      await t.game('step', 1);
      a = await look(t);
      t.equal(a.sfx.length, 0, 'the till sound played on tick 3');
      await t.game('step', 12);
      t.equal((await look(t)).st, 'IDLE', 'the 15-tick pose ends in IDLE');

      // 4. Moving never locks: the player walks from tick 1 and the recovery cancels into WALK at tick 5.
      await t.game('act', 'select', 0);
      await t.game('act', 'teleport', p.x - 1, p.y, 'down');
      await useTick(t);
      const mv = await t.page.evaluate(() => {
        const app = window.__vovApp, S = app.gm.S, x0 = S.player.x, out = [];
        app.held.add('ArrowRight');
        for (let i = 0; i < 5; i++) { window.__game.step(1); out.push({ st: app.gm.anim.st, k: app.gm.anim.tick - app.gm.anim.t0, dx: +(S.player.x - x0).toFixed(3), frame: window.__vovScene.R.lastAct.frame }); }
        app.held.delete('ArrowRight');
        return out;
      });
      t.expect(mv[0].dx > 0, `zero lockout: the player moves on the first tick (${mv[0].dx})`);
      t.equal(mv.map((m) => m.st).join(','), 'ACT_STRIKE,ACT_STRIKE,ACT_STRIKE,WALK,WALK', 'the swing holds to tick 4 and cancels into WALK at tick 5');
      t.expect(/^walk/.test(mv[3].frame), `the cancelled pose draws a walk frame (${mv[3].frame})`);

      // 5. Axe: heavier, contact on tick 4 (67 ms).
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
      await useTick(t);
      a = await look(t);
      t.equal(`${a.st}/${a.tool}/${a.sfx.map((x) => `${x.id}@${x.at - a.t0}`).join(',')}`, 'ACT_STRIKE/axe/chop@4', 'a chop is a heavy strike with its sound on tick 4');
      await t.game('step', 17);

      // 6. Fatigue: a walk at 15 energy or less is FATIGUED_WALK.
      await t.game('setState', { energy: 10 });
      await t.page.evaluate(() => { const app = window.__vovApp; app.held.add('ArrowLeft'); window.__game.step(2); app.held.delete('ArrowLeft'); });
      t.equal((await look(t)).st, 'FATIGUED_WALK', 'a tired walk is FATIGUED_WALK');
    },
  },
  {
    name: 'W4-S2-01 fishing: cast, wait (nibble), bite and reel in a forward hold from CHAR_RIG.rodTip, never overhead',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('act', 'fill', [['rod', 1]]);
      await t.game('act', 'selectItem', 'rod');
      await t.game('act', 'teleport', 21, 18, 'right');
      await t.page.evaluate(() => { window.__vovScene.R.lastSwingIcon = null; });
      await useTick(t);
      let a = await look(t);
      t.equal(a.st, 'FISH_CAST', 'casting enters FISH_CAST');
      t.expect(a.rod && a.rod.deg === -42 && a.act.tool === null && a.swingIcon === null, `the cast winds up forward (-42 deg), never an overhead tool swing (${JSON.stringify(a.rod)}, ${a.swingIcon})`);
      await t.game('step', 8);
      t.equal((await look(t)).rod.deg, 32, 'the wrist flick lands on tick 8 (+32 deg)');
      await t.game('step', 4);
      a = await look(t);
      t.equal(a.st, 'FISH_WAIT', 'then FISH_WAIT');
      const rig = await t.page.evaluate(() => {
        const R = window.__vovScene.R, S = window.__vovApp.gm.S, q = Math.max(1, Math.round(R.u / 32)), tip = window.__vovScene.CHAR_RIG.rodTip.right;
        return { want: [(Math.round(S.player.x * R.u / q) + tip.rx) * q, (Math.round(S.player.y * R.u / q) + tip.ry) * q], got: R.rodTipPx, q };
      });
      const off = Math.max(Math.abs(rig.got[0] - rig.q / 2 - rig.want[0]), Math.abs(rig.got[1] - rig.q / 2 - rig.want[1])) / rig.q;
      t.expect(off <= 2, `the line hangs from CHAR_RIG.rodTip.right (${off} art px off)`);
      await t.shot('w3b02-fish-wait');
      // A nibble in the 6 ticks before the bite, then the bite bends the rod.
      await t.page.evaluate(() => { const f = window.__vovApp.gm.S.fishing; f.empty = false; f.biteAt = f.t + 5; });
      await t.game('step', 1);
      a = await look(t);
      t.expect(a.st === 'FISH_WAIT' && a.nibble, 'FISH_WAIT nibbles before the bite');
      await t.game('step', 5);
      a = await look(t);
      t.expect(a.st === 'FISH_BITE' && a.rod.deg === 30, `FISH_BITE bends the rod (+30 deg: ${a.rod && a.rod.deg})`);
      await t.shot('w3b02-fish-bite');
      await useTick(t);
      a = await look(t);
      t.expect(a.st === 'FISH_REEL' && (await t.state()).fishing === null, 'the strike enters FISH_REEL and lands the fish');
      t.expect(a.sfx.some((x) => x.id === 'catch' && x.at - a.t0 === 3), `the catch sound lands on the reel impact (tick 3: ${JSON.stringify(a.sfx)})`);
      const pop = await t.page.evaluate(() => { const p = window.__vovScene.R.pops.at(-1); return p ? { to: p.to } : null; });
      t.expect(pop && Array.isArray(pop.to), 'the caught fish flies toward the angler');
      await t.game('step', 3);
      a = await look(t);
      t.expect(a.rod.deg === -34 && a.act.tool === null, `the reel snaps the rod up in front (-34 deg: ${a.rod.deg})`);
      await t.shot('w3b02-fish-reel');
      await t.game('step', 10);
      t.equal((await look(t)).st, 'IDLE', 'the reel pose ends');
    },
  },
  {
    name: 'W4-S2-02 input buffer and hold-to-repeat (cadence, refusal stop, rod excluded, A button, tab hide)',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('setState', { energy: 100 });
      // 1. A press 1 tick into a till commits at once (tick 0) but its pose and sound wait for the till to reach tick 4.
      const p = await patch(t);
      await t.game('act', 'teleport', p.x, p.y, 'down');
      await t.game('act', 'select', 0);
      await useTick(t);
      const buf = await t.page.evaluate(() => {
        const app = window.__vovApp, A = app.gm.anim, t0 = A.t0; app.gm.S.sel = 6; app.queue.push({ k: 'use' });
        const out = [];
        for (let i = 0; i < 4; i++) { window.__game.step(1); out.push({ st: A.st, k: A.tick - t0, crop: Object.keys(app.gm.S.crops).length, sfx: app.sfx.map((x) => x.id + '@' + (x.at - t0)).join(' ') }); }
        return out;
      });
      t.expect(buf[0].crop === 1, 'the buffered press planted on its own tick (tick-0 commit)');
      t.equal(buf.map((b) => b.st).join(','), 'ACT_STRIKE,ACT_STRIKE,ACT_PLANT_HARVEST,ACT_PLANT_HARVEST', 'the till pose plays to tick 4 before the plant pose starts');
      t.expect(buf[0].sfx.split(' ').includes('plant@6'), `the plant sound lands on its own contact tick after the buffer (tick 4 + 2: ${buf[0].sfx})`);

      // 2. Held Space with the axe chops every 17 ticks; letting go stops it.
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
      // Hold Space (or the touch A button) for 40 ticks of a 60-tick run and record the tree's hp after each tick.
      const holdRun = (btn, n, k) => t.page.evaluate(([btn, n, k]) => {
        const app = window.__vovApp, S = app.gm.S, hp = [], a = document.getElementById('btn-a');
        if (btn) a.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, bubbles: true, cancelable: true }));
        else window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
        for (let i = 0; i < n; i++) {
          window.__game.step(1); hp.push(S.objs[k] ? S.objs[k].hp : -1);
          if (i === n - 21) { if (btn) a.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true })); else window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); }
        }
        return hp;
      }, [btn, n, k]);
      const chopsAt = (hp) => hp.map((v, i) => (i === 0 ? v < 9 : v < hp[i - 1]) ? i + 1 : 0).filter(Boolean);
      let hp = await holdRun(false, 60, `${tree.x},${tree.y}`);
      t.equal(chopsAt(hp).join(','), '1,18,35', `held Space chops on a 17-tick cadence and stops on release (${chopsAt(hp).join(',')})`);
      // The touch A button repeats the same way.
      await t.game('step', 20);
      await t.page.evaluate(([x, y]) => { window.__vovApp.gm.S.objs[x + ',' + y].hp = 9; }, [tree.x, tree.y]);
      hp = await holdRun(true, 60, `${tree.x},${tree.y}`);
      t.equal(chopsAt(hp).join(','), '1,18,35', `a held A button repeats too (${chopsAt(hp).join(',')})`);
      // Hiding the tab halts a hold.
      await t.page.evaluate(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); window.__game.step(1);
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      t.equal((await look(t)).hold, null, 'a hidden tab stops hold-to-repeat');
      await t.page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      });
      await t.game('pause');
      await t.game('step', 20);

      // 3. Hoe: 15-tick cadence, and the repeat stops at its first refusal (the tile is already tilled).
      const g = await patch(t, 5, 22);
      await t.game('act', 'teleport', g.x, g.y, 'down');
      await t.game('act', 'select', 0);
      const hoe = await t.page.evaluate(() => {
        const app = window.__vovApp, out = [];
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
        for (let i = 0; i < 50; i++) { window.__game.step(1); out.push({ st: app.gm.anim.st, t0: app.gm.anim.t0, every: app.hold ? app.hold.every : null }); }
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
        return out;
      });
      t.equal(hoe[0].every, 15, 'the hoe repeats every 15 ticks');
      t.equal(hoe[15].st, 'REFUSE_BUMP', 'the repeat comes 15 ticks later and is refused on the tilled tile');
      t.expect(hoe[15].t0 - hoe[0].t0 === 15 && hoe[15].every === 0 && hoe[49].t0 === hoe[15].t0, 'a refusal stops the repeat');
      // 4. The rod never repeats: one cast, the line stays out.
      await t.game('act', 'fill', [['rod', 1]]);
      await t.game('act', 'selectItem', 'rod');
      await t.game('act', 'teleport', 21, 18, 'right');
      const rod = await t.page.evaluate(() => {
        const app = window.__vovApp;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
        for (let i = 0; i < 40; i++) window.__game.step(1);
        const r = { fishing: app.gm.S.fishing && app.gm.S.fishing.phase, every: app.hold ? app.hold.every : null, early: app.toastLog.some((x) => /Too early/.test(x)) };
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
        return r;
      });
      t.expect(rod.fishing === 'wait' && rod.every === 0 && !rod.early, `holding Space with the rod casts once and never reels early (${JSON.stringify(rod)})`);
    },
  },
  {
    name: 'W4-S2-02 tap-to-walk auto-act, corner assist and the diagonal facing latch',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('act', 'select', 0);
      // 1. A ripe crop three tiles away: walk beside it, face it, harvest on arrival.
      const p = await t.page.evaluate(() => {
        const S = window.__vovApp.gm.S, free = (x, y) => window.__game.act('blocked', x, y) === false && !S.objs[x + ',' + y] && !S.soil[x + ',' + y] && !S.crops[x + ',' + y] && !S.forage[x + ',' + y];
        for (let y = 17; y < 30; y++) for (let x = 6; x < 18; x++) if ([0, 1, 2, 3].every((d) => free(x + d, y) && free(x + d, y + 1))) return { x, y };
        return null;
      });
      t.expect(!!p, 'found a free field row');
      await t.game('setState', { crops: [{ x: p.x + 3, y: p.y, id: 'radish', age: 9 }] });
      await t.game('act', 'teleport', p.x, p.y, 'down');
      const len = await tapTile(t, p.x + 3, p.y);
      t.equal(len, 2, 'the tap walks to the tile beside the crop');
      let s = await stepTill(t, (st) => !st.crops.some((c) => c.x === p.x + 3 && c.y === p.y));
      t.expect(s.inv.some((i) => i.id === 'radish'), 'the crop was harvested on arrival');
      t.equal(`${s.player.tx},${s.player.ty},${s.player.face}`, `${p.x + 2},${p.y},right`, 'standing beside it, facing it');
      // 2. Plain grass stays walk-only (even with the hoe out).
      await t.game('act', 'teleport', p.x, p.y + 1, 'down');
      await tapTile(t, p.x + 3, p.y + 1);
      s = await stepTill(t, (st) => !st.autoPath && st.player.tx === p.x + 3);
      t.expect(s.player.tx === p.x + 3 && s.player.ty === p.y + 1 && s.soil[`${p.x + 3},${p.y + 1}`] == null, 'a plain grass tap walks onto the tile and does nothing else');
      // 3. The shipping bin from across the yard opens on arrival.
      await t.game('act', 'goto', 'farmDoor');
      const bin = await t.page.evaluate(() => { const gm = window.__vovApp.gm; for (const [k, o] of Object.entries(gm.fixed)) if (o.t === 'bin') { const [x, y] = k.split(',').map(Number); return { x, y }; } return null; });
      await tapTile(t, bin.x, bin.y);
      s = await stepTill(t, (st) => st.modal === 'bin', 300);
      t.equal(s.modal, 'bin', 'tapping the bin walks over and opens it');
      await t.game('act', 'closeAll');

      // 4. Corner assist: walking right with the top corner 0.1 tile over a rock slides around it.
      const c = await patch(t, 6, 18);
      const run = (x, y, key, n) => t.page.evaluate(([x, y, key, n]) => {
        const app = window.__vovApp, S = app.gm.S;
        S.player.x = x; S.player.y = y; app.held.add(key);
        for (let i = 0; i < n; i++) window.__game.step(1);
        app.held.delete(key); window.__game.step(1);
        return { x: S.player.x, y: S.player.y };
      }, [x, y, key, n]);
      await t.page.evaluate(([x, y]) => { const gm = window.__vovApp.gm; gm.S.objs[x + ',' + y] = { t: 'rock', hp: 3 }; gm.navVersion++; }, [c.x, c.y]);
      let r = await run(c.x - 0.6, c.y + 1.1, 'ArrowRight', 24);
      t.expect(r.x > c.x + 0.6 && r.y >= c.y + 1.2, `slid past the rock's corner (${r.x.toFixed(2)}, ${r.y.toFixed(2)})`);
      // A snag deeper than 0.24 tile stays a wall (both corners blocked: no slide).
      await t.page.evaluate(([x, y]) => { const gm = window.__vovApp.gm; gm.S.objs[x + ',' + (y + 1)] = { t: 'rock', hp: 3 }; gm.navVersion++; }, [c.x, c.y]);
      r = await run(c.x - 0.6, c.y + 1.1, 'ArrowRight', 24);
      t.expect(r.x < c.x - 0.27 && Math.abs(r.y - (c.y + 1.1)) < 1e-6, `a full block does not slide (${r.x.toFixed(2)}, ${r.y.toFixed(2)})`);
      await t.page.evaluate(([x, y]) => { const gm = window.__vovApp.gm; delete gm.S.objs[x + ',' + y]; delete gm.S.objs[x + ',' + (y + 1)]; gm.navVersion++; }, [c.x, c.y]);

      // 5. Releasing one key of a diagonal keeps its facing for 2 ticks.
      const lat = await t.page.evaluate(([x, y]) => {
        const app = window.__vovApp, S = app.gm.S, out = [];
        S.player.x = x + 0.5; S.player.y = y + 0.9;
        app.held.add('ArrowRight'); app.held.add('ArrowDown');
        window.__game.step(3); out.push(S.player.face);
        app.held.delete('ArrowDown');
        for (let i = 0; i < 3; i++) { window.__game.step(1); out.push(S.player.face); }
        app.held.delete('ArrowRight');
        return out;
      }, [c.x - 1, c.y]);
      t.equal(lat.join(','), 'down,down,down,right', 'the diagonal facing latches for 2 ticks after a key lifts');
    },
  },
  {
    name: 'W4-S2-02 touch pad: 10 px deadzone, 0.55x precision ring, full stride from 24 px',
    viewports: ['mobile'],
    async run(t) {
      await chapter(t, 1);
      const c = await patch(t);
      await t.game('act', 'teleport', c.x, c.y, 'down');
      const pad = await t.page.evaluate((offs) => {
        const el = document.getElementById('pad'), r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, app = window.__vovApp, out = [];
        el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, clientX: cx + offs[0][0], clientY: cy + offs[0][1], bubbles: true, cancelable: true }));
        const ring = () => [app.pad.x, app.pad.y, app.pad.fineAt != null ? 'fine' : app.pad.x || app.pad.y ? 'full' : '-'].join(' ');
        out.push(ring());
        for (const [dx, dy] of offs.slice(1)) { el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 3, clientX: cx + dx, clientY: cy + dy, bubbles: true })); out.push(ring()); }
        return out;
      }, [[6, 0], [18, 0], [15, 8], [40, 0], [30, 30]]);
      t.equal(pad.join(' | '), '0 0 - | 1 0 fine | 1 0 fine | 1 0 full | 0.707 0.707 full', 'deadzone, a 4-way precision ring, then the 8-way full ring');
      // A thumb resting in the precision ring walks at 0.55x of a full stride; sweeping through it does not slow down.
      // Move the thumb to dx (optional) and walk 8 ticks in the same task, so no real time passes in between.
      const walk = (dx) => t.page.evaluate((dx) => {
        const el = document.getElementById('pad'), r = el.getBoundingClientRect(), S = window.__vovApp.gm.S, x0 = S.player.x;
        if (dx != null) el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 3, clientX: r.left + r.width / 2 + dx, clientY: r.top + r.height / 2, bubbles: true }));
        window.__game.step(8); return Math.abs(S.player.x - x0);
      }, dx);
      const sweep = await walk(18); // entering the ring and walking at once: a sweep
      await walk(-18);
      // resting 80 ms+ in the ring: wait for the game's own rest test (main.js reads pad.fineAt the same way)
      await t.page.waitForFunction(() => { const p = window.__vovApp.pad; return p.fineAt != null && performance.now() - p.fineAt >= 80; }, null, { timeout: 3000 });
      const fine = await walk();
      const full = await walk(40);
      const speed = await t.page.evaluate(() => { document.getElementById('pad').dispatchEvent(new PointerEvent('pointerup', { pointerId: 3, bubbles: true })); return { pad: [window.__vovApp.pad.x, window.__vovApp.pad.y] }; });
      Object.assign(speed, { fine, full, sweep });
      t.expect(Math.abs(sweep - full) < 1e-6, `a thumb sweeping through the precision ring keeps the full stride (${sweep.toFixed(3)})`);
      t.expect(Math.abs(speed.fine / speed.full - 0.55) < 0.02, `precision walk is 0.55x (${speed.fine.toFixed(3)} vs ${speed.full.toFixed(3)})`);
      t.equal(speed.pad.join(','), '0,0', 'lifting the thumb stops');
    },
  },
];
