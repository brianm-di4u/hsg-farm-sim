// W3-B12 (wave 3, WF-4 animation craft).
// W4-S1-01: per-profile held tool poses (the jug tips forward in front of the chest, the scythe sweeps low at the
// hip), an eased strike recovery, and no tool drawn once the body's state has ended.
import { chapter, freeField } from './helpers.mjs';

// Press use, then step and render tick by tick, recording the state, the body frame and the drawn tool.
const useTrace = (t, n) => t.page.evaluate((n) => {
  const app = window.__vovApp, R = window.__vovScene.R, A = app.gm.anim, out = [];
  app.queue.push({ k: 'use' });
  for (let i = 0; i < n; i++) {
    window.__game.step(1); R.lastTool = null; window.__game.act('render');
    out.push({ st: A.st, k: A.tick - A.t0, frame: R.lastAct.frame, tool: R.lastAct.tool, deg: R.lastTool ? R.lastTool.deg : null, hy: R.lastTool ? R.lastTool.hy / R.u : null });
  }
  return out;
}, n);

export const tests = [
  {
    name: 'W4-S1-01 jug tips forward in front of the chest, scythe sweeps at the hip, strike recovery eases, no tool tail',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      const [f] = await freeField(t);
      t.expect(!!f, 'found open field');
      // 1. The hoe: wind-up, impact and recovery frames, the later ones held longer; the tool ends with the state.
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('act', 'select', 0);
      const hoe = await useTrace(t, 20);
      const frames = hoe.map((h) => h.frame);
      const n3 = frames.filter((x) => x === 'use3').length, n4 = frames.filter((x) => x === 'use4').length;
      t.expect(frames.slice(0, 2).every((x) => /^use[0-2]$/.test(x)) && n3 >= 2 && n4 >= n3, `the strike winds up, then eases out (use3 x${n3}, use4 x${n4}: ${frames.join(',')})`);
      t.expect(hoe.every((h) => !h.tool || /^ACT_/.test(h.st)), `no tool is drawn once the pose has ended (${hoe.map((h) => `${h.st}:${h.tool || '-'}`).join(' ')})`);
      t.equal(hoe[hoe.length - 1].st, 'IDLE', 'the hoe pose ends in IDLE');

      // 2. The jug, facing down then right: lifted, then tipped +32 / +38 deg in front of the body.
      await t.game('setState', { jug: 20 });
      await t.game('act', 'selectItem', 'jug');
      const down = await useTrace(t, 16);
      const dPour = down.filter((h) => h.st === 'ACT_POUR' && h.tool === 'jug' && h.k >= 3);
      t.expect(dPour.length > 0 && dPour.every((h) => h.deg === 32 || h.deg === 8), `facing down the jug pours at +32 deg (${down.map((h) => h.deg).join(',')})`);
      await t.game('act', 'teleport', f.x - 1, f.y, 'right');
      const side = await useTrace(t, 16);
      const sPour = side.filter((h) => h.st === 'ACT_POUR' && h.tool === 'jug');
      t.expect(sPour.some((h) => h.deg === 38) && sPour.every((h) => h.deg >= 0), `facing right the jug lifts, then tips forward +38 deg (${sPour.map((h) => h.deg).join(',')})`);
      t.expect(side.every((h) => !h.tool || /^ACT_/.test(h.st)), 'the jug ends with its pose');

      // 3. The scythe, facing right: a low sweep, -55 -> +51 -> +55 deg (W4-S1-05 retuned the follow-through so the blade clears the hat brim by 4 art px), the hand never above hip height.
      await t.page.evaluate(([x, y]) => { window.__vovApp.gm.S.objs[x + ',' + y] = { t: 'tuft' }; }, [f.x, f.y]);
      await t.game('act', 'fill', [['scythe', 1]]);
      await t.game('act', 'selectItem', 'scythe');
      const sw = await useTrace(t, 16);
      const sweep = sw.filter((h) => h.st === 'ACT_SWEEP' && h.tool === 'scythe');
      t.expect(sweep.length >= 8, `the scythe enters ACT_SWEEP (${sw.map((h) => h.st).join(',')})`);
      t.equal([...new Set(sweep.map((h) => h.deg))].join(','), '-55,51,55', 'the scythe arc runs -55 -> +51 -> +55 deg');
      t.expect(sweep.every((h) => h.hy >= -0.45), `the scythe stays at the hip, clear of hats (${sweep.map((h) => h.hy.toFixed(2)).join(',')})`);
      t.expect(sw.every((h) => !h.tool || /^ACT_/.test(h.st)), 'the scythe ends with its pose');
      await t.shot('w3b12-sweep');
    },
  },
  {
    name: 'W4-S1-03 each chapter steward has their own stride and breath; named people and passers-by get one of three gaits',
    viewports: ['desktop'],
    async run(t) {
      // The same 30 and 34 walking ticks and the same pinned idle moment land on different frames per steward.
      const pose = async (ch) => {
        await chapter(t, ch);
        return t.page.evaluate(() => {
          const S = window.__vovApp.gm.S, R = window.__vovScene.R, p = S.player;
          p.moving = true; const walk = [30, 34].map((w) => { p.walk = w; window.__game.act('render'); return R.lastAct.frame; }).join('+');
          p.moving = false; window.__game.act('clock', 1300); window.__game.act('render');
          const idle = R.lastAct.frame;
          window.__game.act('clock', null);
          return { walk, idle };
        });
      };
      const ada = await pose(1), caleb = await pose(2), june = await pose(5);
      t.equal(`${ada.walk}/${caleb.walk}/${june.walk}`, 'walk5+walk5/walk4+walk5/walk0+walk0', 'Ada 145 ms, Caleb 155 ms and June 125 ms strides (6-step walk over the 4-frame stride; the old 117 ms gave walk0+walk1 for all)');
      t.equal(`${ada.idle}/${june.idle}`, 'idle1/idle', 'Ada breathes every 720 ms, June every 600 ms');
      const gaits = await t.page.evaluate(() => {
        const sc = window.__vovScene, S = window.__vovApp.gm.S;
        return { npc: [...new Set(Object.keys(window.__vovApp.gm.S.npcs).map((id) => sc.gaitOf(id).join('/')))], all: Object.keys(S.npcs).length };
      });
      t.expect(gaits.npc.length >= 2 && gaits.npc.every((g) => ['140/700', '125/620', '160/820'].includes(g)), `named people walk in the three gaits (${gaits.npc.join(', ')})`);
      const folk = await t.page.evaluate(() => [...new Set((window.__vovScene.R.folk?.list || []).map((w) => w.gait))]);
      t.expect(folk.length >= 2, `passers-by take different strides per tile (${folk.join(', ')})`);
    },
  },
  {
    name: 'W4-S1-04 livestock walk every tick at their own pace off the game\'s random stream, hop when petted, people settle',
    viewports: ['desktop'],
    async run(t) {
      const PEN3 = (S) => [
        { kind: 'cow', x: 13.5, y: 9.6, tx: 17.5, ty: 9.6, petDay: -1, born: 0 },
        { kind: 'goat', x: 13.5, y: 10.2, tx: 17.5, ty: 10.2, petDay: -1, born: 0 },
        { kind: 'hen', x: 13.5, y: 10.8, tx: 17.5, ty: 10.8, petDay: -1, born: 0 },
      ];
      // 1. Every tick, at 0.65 / 1.05 / 1.35 tiles a second.
      await chapter(t, 2, { at: 'trough' });
      const walk = await t.page.evaluate((src) => {
        const S = window.__vovApp.gm.S; S.animals = eval(src)(S);
        const out = [];
        for (let i = 0; i < 12; i++) { const x = S.animals.map((a) => a.x); window.__game.step(1); out.push(S.animals.map((a, j) => +((a.x - x[j]) * 60).toFixed(4))); }
        return out;
      }, PEN3.toString());
      t.expect(walk.every((v) => v[0] === 0.65 && v[1] === 1.05 && v[2] === 1.35), `cow, goat and hen step every tick at their pace (${JSON.stringify(walk.slice(0, 3))})`);
      // 2. Their wandering never draws on the game's random stream: the same 240 ticks leave S.rs alike with or without them.
      const rsAfter = async (withPen) => {
        await chapter(t, 2, { at: 'trough' });
        return t.page.evaluate(([src, withPen]) => {
          const S = window.__vovApp.gm.S;
          S.animals = withPen ? eval(src)(S).map((a) => ({ ...a, tx: undefined, ty: undefined })) : [];
          window.__game.step(240);
          return { rs: S.rs, pen: S.animals.map((a) => [+a.x.toFixed(4), +a.y.toFixed(4)]).join(' ') };
        }, [PEN3.toString(), withPen]);
      };
      const a = await rsAfter(true), b = await rsAfter(false), c = await rsAfter(true);
      t.equal(a.rs, b.rs, 'the pen draws nothing from the game\'s random stream');
      t.equal(a.pen, c.pen, `the same seed walks the pen the same way (AC27: ${a.pen})`);
      // 3. A scratch makes them hop 2-3 art px in turn; under reduced motion they stay put.
      const hop = async (reduced) => {
        await chapter(t, 2, { at: 'trough' });
        await t.game('act', 'face', 'up');
        await t.page.evaluate(([src, reduced]) => { const S = window.__vovApp.gm.S; S.animals = eval(src)(S).map((a) => ({ ...a, tx: a.x, ty: a.y })); S.penOut = {}; S.sel = 0; window.__vovScene.R.reduced = reduced; }, [PEN3.toString(), reduced]);
        await t.game('act', 'interact');
        return t.page.evaluate(() => {
          const R = window.__vovScene.R, out = [];
          for (let i = 0; i < 16; i++) { window.__game.step(1); window.__game.act('render'); out.push((R.animDy || []).slice()); }
          R.reduced = false;
          return out;
        });
      };
      const hops = await hop(false), still = await hop(true);
      const peak = [0, 1, 2].map((j) => Math.max(...hops.map((h) => -(h[j] || 0))));
      t.expect(peak.every((p) => p >= 2 && p <= 3), `each animal hops 2-3 art px when petted (${peak.join(',')})`);
      t.expect(hops.findIndex((h) => h[2] < 0) > hops.findIndex((h) => h[0] < 0), 'the hops are staggered');
      t.expect(still.every((h) => h.every((v) => !v)), 'no hop under reduced motion');
      // 4. A person slows into the last tile, then holds the way they walked for 180 ms before turning.
      await chapter(t, 2);
      const npc = await t.page.evaluate(() => {
        const app = window.__vovApp, S = app.gm.S, R = window.__vovScene.R;
        for (let i = 0; i < 4000; i++) {
          const mv = Object.entries(S.npcs).find(([, n]) => n.path && n.path.length === 1 && Math.hypot(n.path[0].x + 0.5 - n.x, n.path[0].y + 0.9 - n.y) > 0.6);
          if (mv) {
            const [id, n] = mv, v = [], faces = [];
            let walked = n.face;
            for (let k = 0; k < 60 && (n.moving || faces.length < 16); k++) {
              const x = n.x, y = n.y; window.__game.step(1); window.__game.act('render');
              if (n.moving) { v.push(Math.hypot(n.x - x, n.y - y) * 60); walked = R.gait[id].f; } else faces.push(R.gait[id].face);
            }
            return { id, v: v.map((s) => +s.toFixed(2)), faces, walked };
          }
          window.__game.step(5);
        }
        return null;
      });
      t.expect(!!npc, 'found a person walking their last tile');
      // (the very last step only covers what is left of the tile)
      const mid = npc.v.slice(0, -1);
      t.expect(mid[0] === 3 && Math.min(...mid) < 3 && Math.min(...mid) >= 1.3, `the walk eases out into the stop (${npc.v.join(',')} tiles/s)`);
      t.expect(npc.faces.slice(0, 9).every((f) => f === npc.walked) && npc.faces[npc.faces.length - 1] === 'down', `a 180 ms settle facing the way they walked, then the turn (${npc.faces.join(',')})`);
    },
  },
];
