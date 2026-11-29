// W3-B02 (wave 3, WF-4 state machine and feel).
// W4-S2-01: the player's gm.anim state machine (typed states, tick-0 snapshot, synced impact, movement cancel, fishing).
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
];
