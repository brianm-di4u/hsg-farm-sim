// W4-B13 (wave 4, WF-4 state-machine feel).
// W4-S1-14 (and the look-at half of W4-S2-05): an idle named neighbour within 2.2 tiles turns to face the steward and
//   turns back when they leave (render only: n.face, NPC paths, schedules and the save never change); a tired walk
//   (energy <= 15) plays the stride at 0.7x, the sim's own speed ratio, and sheds a sweat bead every 90 anim ticks
//   (none under reduced motion).
// W4-S2-05: on exactly the 6 ticks before a bite the bobber nibbles (a 1 art-px tremor and a water ring; under reduced
//   motion one still ring); it only reads biteAt, so bite timing and the 36/54-tick reaction window are unchanged.
// Every wait below is on game state (the paused game is stepped tick by tick); nothing waits on time (ruling 13).
import { chapter } from './helpers.mjs';

// An idle, visible neighbour and the open tiles around them (the steward stands on a tile at (x+0.5, y+0.9), the
// same spot a person stands on). Runs in the page.
// People start the day hidden at home and walk to their place, so the paused game is stepped (5 ticks at a time)
// until one stands idle there. `noLook` is set first, so a run without the look-at never draws it.
const findIdle = (t, noLook = false) => t.page.evaluate((noLook) => {
  const S = window.__vovApp.gm.S, free = (x, y) => window.__game.act('blocked', x, y) === false;
  window.__vovScene.R.noLookAt = noLook;
  for (let k = 0; k < 600; k++) {
    for (const [id, n] of Object.entries(S.npcs)) {
      if (n.moving || n.hidden || n.path) continue;
      const tx = Math.floor(n.x), ty = Math.floor(n.y - 0.1);
      const near = { right: [tx + 2, ty], left: [tx - 2, ty], up: [tx, ty - 2] };
      if (!Object.values(near).every(([x, y]) => free(x, y))) continue;
      const far = [[tx + 3, ty], [tx - 3, ty], [tx, ty - 3], [tx + 5, ty], [tx - 5, ty]].find(([x, y]) => free(x, y));
      if (far) return { id, tx, ty, face: n.face, near, far, ticks: k * 5 };
    }
    window.__game.step(5);
  }
  return null;
}, noLook);
// Step the paused game one tick at a time (each step draws a frame) and read what the neighbour shows.
const faces = (t, id, n) => t.page.evaluate(([id, n]) => {
  const out = [];
  for (let i = 0; i < n; i++) { window.__game.step(1); out.push(window.__vovScene.R.gait[id].face); }
  return out;
}, [id, n]);
const simFace = (t, id) => t.page.evaluate((id) => { const n = window.__vovApp.gm.S.npcs[id]; return { face: n.face, moving: n.moving, x: n.x, y: n.y }; }, id);

export const tests = [
  {
    name: 'W4-S1-14 / W4-S2-05 an idle neighbour within 2.2 tiles turns to face the steward, half turns pass through the side, and they turn back when the steward leaves',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { time: 600 });
      const at = await findIdle(t);
      t.expect(!!at, `found an idle neighbour with open tiles round them (${JSON.stringify(at)})`);
      const s0 = await simFace(t, at.id);
      await t.game('act', 'teleport', at.far[0], at.far[1], 'down');
      let f = await faces(t, at.id, 10);
      t.equal(f.at(-1), s0.face, `out of range (3+ tiles) they keep their own facing (${s0.face})`);
      for (const dir of ['right', 'left']) {
        await t.game('act', 'teleport', at.near[dir][0], at.near[dir][1], 'down');
        f = await faces(t, at.id, 10);
        t.equal(f.at(-1), dir, `the steward 2 tiles to the ${dir}: they face ${dir} (${f.join(',')})`);
        if (dir === 'right') await t.shot('w4b13-look-right');
        await t.game('act', 'teleport', at.far[0], at.far[1], 'down');
        f = await faces(t, at.id, 10);
        t.equal(f.at(-1), s0.face, `the steward walks off: they turn back to ${s0.face} (${f.join(',')})`);
      }
      // A half turn (down to up) passes through the side facing the steward for 100 ms (6 ticks), never a snap.
      await t.game('act', 'teleport', at.near.up[0], at.near.up[1], 'down');
      f = await faces(t, at.id, 12);
      t.expect(s0.face !== 'down' || (f.slice(0, 5).every((x) => x === 'right') && f.at(-1) === 'up'), `down to up turns through the side for 6 ticks (${f.join(',')})`);
      t.equal(f.at(-1), 'up', 'the steward above: they face up');
      await t.shot('w4b13-look-up');
      // Reduced motion: the same turn, at once.
      await t.game('act', 'teleport', at.far[0], at.far[1], 'down');
      await faces(t, at.id, 10);
      await t.page.evaluate(() => { window.__vovScene.R.reduced = true; });
      await t.game('act', 'teleport', at.near.up[0], at.near.up[1], 'down');
      f = await faces(t, at.id, 3);
      await t.page.evaluate(() => { window.__vovScene.R.reduced = false; });
      t.equal(f[0], 'up', `under reduced motion they turn at once (${f.join(',')})`);
      // The sim never saw any of it.
      const s1 = await simFace(t, at.id);
      t.equal([s1.face, s1.moving, s1.x, s1.y], [s0.face, false, s0.x, s0.y], 'n.face and the position in the sim are untouched');
    },
  },
  {
    name: 'W4-S1-14 the look-at is render only: NPC paths, positions, schedules and the whole saved state are identical with and without it',
    viewports: ['desktop'],
    async run(t) {
      // 10:00 in Ch 1: Ezra leaves for the springs at 11:00 and Josiah for the trade camp at 11:30, so people walk
      // while the steward stands by an idle one.
      const play = async (noLook) => {
        await chapter(t, 1, { time: 600 });
        const at = await findIdle(t, noLook);
        await t.game('act', 'teleport', at.near.right[0], at.near.right[1], 'left');
        return t.page.evaluate(([noLook, id]) => {
          const app = window.__vovApp, S = app.gm.S, R = window.__vovScene.R, trace = [];
          R.noLookAt = noLook;
          let turned = 0, moved = 0;
          for (let i = 0; i < 2400; i++) {
            window.__game.step(1);
            for (const [k, n] of Object.entries(S.npcs)) {
              if (n.moving) moved++;
              // (the 180 ms arrival settle, W4-S1-04, also shows the walked facing; it is not the look-at)
              const g = R.gait[k];
              if (!n.hidden && g && g.face !== n.face && !(R.tnow - g.at < 180)) turned++;
            }
            if (i % 10 === 0) trace.push(Object.entries(S.npcs).map(([k, n]) => `${k}:${n.x.toFixed(4)},${n.y.toFixed(4)},${n.face},${n.place},${n.moving ? 1 : 0}`).join('|'));
          }
          R.noLookAt = false;
          return { id, trace, turned, moved, state: JSON.stringify(S) };
        }, [noLook, at.id]);
      };
      const off = await play(true), on = await play(false);
      t.expect(off.moved > 100, `people walked during the run (${off.moved} moving person-ticks)`);
      t.equal(off.turned, 0, 'without the look-at no idle person is drawn facing away from n.face');
      t.expect(on.turned > 100, `with it, ${on.id} turned to the steward (${on.turned} turned person-frames)`);
      t.equal(on.trace.length, off.trace.length, 'same number of samples');
      const diff = on.trace.findIndex((s, i) => s !== off.trace[i]);
      t.equal(diff, -1, `NPC positions, facings, places and moves match tick for tick (first difference at sample ${diff})`);
      t.expect(on.state === off.state, 'the whole sim state (what the save writes) is identical');
    },
  },
  {
    name: 'W4-S1-14 a tired walk (energy <= 15) plays the stride at 0.7x and sheds a sweat bead every 90 ticks; none when rested or under reduced motion',
    viewports: ['desktop'],
    async run(t) {
      const walk = async (energy, reduced = false) => {
        await chapter(t, 1);
        await t.page.evaluate(([e, r]) => { const S = window.__vovApp.gm.S; S.energy = e; S.player.walk = 0; window.__vovScene.R.reduced = r; }, [energy, reduced]);
        await t.page.keyboard.down('ArrowRight');
        const out = await t.page.evaluate(() => {
          const R = window.__vovScene.R, A = window.__vovApp.gm.anim, frames = [], sweats = [], st = new Set();
          for (let i = 0; i < 360; i++) {
            window.__game.step(1);
            frames.push(R.lastAct.frame); st.add(A.st);
            if (R.lastSweat && R.lastSweat.tick === A.tick) sweats.push({ tick: A.tick, live: R.particles.some((p) => p.drop && p.col === '#bfe4fa') });
          }
          return { frames, sweats, st: [...st] };
        });
        await t.page.keyboard.up('ArrowRight');
        await t.page.evaluate(() => { window.__vovScene.R.reduced = false; });
        out.changes = out.frames.slice(1).filter((f, i) => f !== out.frames[i]).length;
        return out;
      };
      const rested = await walk(100), tired = await walk(10);
      t.expect(rested.st.includes('WALK') && tired.st.includes('FATIGUED_WALK'), `WALK at 100 energy, FATIGUED_WALK at 10 (${rested.st} / ${tired.st})`);
      const ratio = tired.changes / rested.changes;
      t.expect(ratio >= 0.66 && ratio <= 0.74, `the tired stride plays at ~0.7x the rested cadence (${tired.changes} / ${rested.changes} frame changes = ${ratio.toFixed(3)})`);
      t.expect(tired.sweats.length >= 4, `a sweat bead every 90 ticks of a tired walk (${tired.sweats.map((s) => s.tick).join(',')})`);
      const gaps = tired.sweats.slice(1).map((s, i) => s.tick - tired.sweats[i].tick);
      // (the first bead falls as the tired walk starts, then one on each 90-tick beat of the anim clock)
      t.expect(gaps.slice(1).every((g) => g === 90) && tired.sweats.slice(1).every((s) => s.tick % 90 === 0), `90 ticks apart on the anim clock (${gaps.join(',')})`);
      t.expect(tired.sweats.every((s) => s.live), 'each bead is a live drop particle');
      t.equal(rested.sweats.length, 0, 'no sweat on a rested walk');
      const still = await walk(10, true);
      t.equal(still.sweats.length, 0, 'no sweat bead under reduced motion');
      // A capture just after a bead falls.
      await chapter(t, 1);
      await t.page.evaluate(() => { window.__vovApp.gm.S.energy = 10; });
      await t.page.keyboard.down('ArrowRight');
      await t.page.evaluate(() => { const A = window.__vovApp.gm.anim; for (let i = 0; i < 400 && !(A.tick % 90 === 8 && A.st === 'FATIGUED_WALK'); i++) window.__game.step(1); });
      await t.page.keyboard.up('ArrowRight');
      await t.shot('w4b13-sweat', { wait: false });
    },
  },
  {
    name: 'W4-S2-05 the bobber nibbles (1 art-px tremor and a water ring) on exactly the 6 ticks before a bite; a still ring under reduced motion; bite timing and f.win unchanged',
    viewports: ['desktop'],
    async run(t) {
      // Cast at the Ch 1 creek, then make this cast a bite 14 ticks on (the nibble only reads biteAt; it never sets it).
      const cast = async (reduced, assist = false) => {
        await chapter(t, 1);
        await t.game('act', 'fill', [['rod', 1]]);
        await t.game('act', 'selectItem', 'rod');
        await t.game('act', 'teleport', 21, 18, 'right');
        await t.page.evaluate(([r, a]) => { window.__vovScene.R.reduced = r; window.__vovApp.gm.S.assist = a; }, [reduced, assist]);
        return t.page.evaluate(() => {
          const app = window.__vovApp, S = app.gm.S, A = app.gm.anim, R = window.__vovScene.R;
          app.queue.push({ k: 'use' });
          for (let i = 0; i < 20 && A.st !== 'FISH_WAIT'; i++) window.__game.step(1);
          const f = S.fishing;
          if (!f) return null;
          f.empty = false; f.biteAt = f.t + 14;
          const biteAt = f.biteAt, win = f.win, out = [];
          for (let i = 0; i < 18 && S.fishing; i++) {
            window.__game.step(1);
            const b = R.lastBobber;
            out.push({ left: biteAt - S.fishing.t, phase: S.fishing.phase, nibble: !!A.nibble, cue: b.nibble, dip: b.dip, ring: b.ring });
          }
          R.reduced = false;
          return { biteAt, biteAtAfter: S.fishing ? S.fishing.biteAt : null, win, winAfter: S.fishing ? S.fishing.win : null, out };
        });
      };
      const run = await cast(false);
      t.expect(!!run, 'a cast entered FISH_WAIT');
      const cue = run.out.filter((o) => o.cue >= 0);
      t.equal(cue.map((o) => o.left), [6, 5, 4, 3, 2, 1], `the nibble shows on exactly the 6 ticks before the bite (${run.out.map((o) => o.left + ':' + o.cue).join(' ')})`);
      t.expect(cue.every((o) => o.phase === 'wait' && o.nibble), 'all six while still waiting');
      t.equal(run.out.find((o) => o.left === 0).phase, 'bite', 'the bite lands on biteAt, as before');
      t.equal(cue.map((o) => o.dip), [1, 0, 1, 0, 1, 0], 'a 1 art-px tremor, starting on the first nibble tick');
      t.expect(cue.every((o, i) => o.ring >= 3 && (i === 0 || o.ring >= cue[i - 1].ring)), `a water ring snaps out round the bobber in whole art px (${cue.map((o) => o.ring).join(',')})`);
      t.expect(run.out.filter((o) => o.left > 6).every((o) => o.cue < 0 && !o.ring && o.dip === 0), 'nothing before the nibble');
      t.equal([run.biteAtAfter, run.win, run.winAfter], [run.biteAt, 36, 36], 'biteAt untouched and the reaction window stays 36 ticks');
      // Reduced motion: no tremor, a still ring (the same size every tick) on the same 6 ticks.
      const still = await cast(true);
      const sc = still.out.filter((o) => o.cue >= 0);
      t.equal(sc.map((o) => o.left), [6, 5, 4, 3, 2, 1], 'reduced motion: the cue shows on the same 6 ticks');
      t.expect(sc.every((o) => o.dip === 0) && new Set(sc.map((o) => o.ring)).size === 1 && sc[0].ring >= 4, `reduced motion: no tremor, one still ring (${sc.map((o) => o.ring).join(',')})`);
      // The timing assist keeps its 54-tick window.
      const assist = await cast(false, true);
      t.equal([assist.win, assist.winAfter], [54, 54], 'the assist window stays 54 ticks');
      // A capture on the third nibble tick.
      await chapter(t, 1);
      await t.game('act', 'fill', [['rod', 1]]);
      await t.game('act', 'selectItem', 'rod');
      await t.game('act', 'teleport', 21, 18, 'right');
      await t.page.evaluate(() => {
        const app = window.__vovApp, A = app.gm.anim; app.queue.push({ k: 'use' });
        for (let i = 0; i < 20 && A.st !== 'FISH_WAIT'; i++) window.__game.step(1);
        const f = app.gm.S.fishing; f.empty = false; f.biteAt = f.t + 9; window.__game.step(5);
      });
      await t.shot('w4b13-nibble', { wait: false });
    },
  },
];
