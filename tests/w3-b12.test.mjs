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

      // 3. The scythe, facing right: a low sweep, -55 -> +48 -> +28 deg, the hand never above hip height.
      await t.page.evaluate(([x, y]) => { window.__vovApp.gm.S.objs[x + ',' + y] = { t: 'tuft' }; }, [f.x, f.y]);
      await t.game('act', 'fill', [['scythe', 1]]);
      await t.game('act', 'selectItem', 'scythe');
      const sw = await useTrace(t, 16);
      const sweep = sw.filter((h) => h.st === 'ACT_SWEEP' && h.tool === 'scythe');
      t.expect(sweep.length >= 8, `the scythe enters ACT_SWEEP (${sw.map((h) => h.st).join(',')})`);
      t.equal([...new Set(sweep.map((h) => h.deg))].join(','), '-55,48,28', 'the scythe arc runs -55 -> +48 -> +28 deg');
      t.expect(sweep.every((h) => h.hy >= -0.45), `the scythe stays at the hip, clear of hats (${sweep.map((h) => h.hy.toFixed(2)).join(',')})`);
      t.expect(sw.every((h) => !h.tool || /^ACT_/.test(h.st)), 'the scythe ends with its pose');
      await t.shot('w3b12-sweep');
    },
  },
];
