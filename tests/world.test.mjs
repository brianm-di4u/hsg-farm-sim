import { chapter, holdKey } from './helpers.mjs';

export const tests = [
  {
    name: 'movement and collision',
    async run(t) {
      await chapter(t, 1);
      let s = await t.state();
      const x0 = s.player.x;
      await holdKey(t, 'ArrowRight', 40);
      s = await t.state();
      t.expect(s.player.x > x0 + 2.5, `arrow right moves (${x0} → ${s.player.x})`);
      t.equal(s.player.face, 'right', 'faces right');
      await holdKey(t, 'KeyS', 10);
      s = await t.state();
      t.equal(s.player.face, 'down', 'WASD works');
      // The creek blocks.
      await t.game('act', 'teleport', 20, 18);
      await holdKey(t, 'ArrowRight', 90);
      s = await t.state();
      t.expect(s.player.x < 22, `creek blocks walking (x = ${s.player.x})`);
      // The bridge doesn't.
      await t.game('act', 'teleport', 20, 13);
      await holdKey(t, 'ArrowRight', 90);
      s = await t.state();
      t.expect(s.player.x > 24, `bridge crosses the creek (x = ${s.player.x})`);
      // Buildings block.
      await t.game('act', 'teleport', 2, 12);
      await holdKey(t, 'ArrowUp', 40);
      s = await t.state();
      t.expect(s.player.y > 12, 'the cabin wall blocks');
      // Diagonal.
      await t.game('act', 'teleport', 10, 20);
      await t.page.keyboard.down('ArrowRight'); await t.page.keyboard.down('ArrowDown');
      await t.game('step', 20);
      await t.page.keyboard.up('ArrowRight'); await t.page.keyboard.up('ArrowDown');
      s = await t.state();
      t.expect(s.player.x > 10.9 && s.player.y > 21.1, 'diagonal moves both ways');
      // Map edge.
      await t.game('act', 'teleport', 1, 13);
      await holdKey(t, 'ArrowLeft', 60);
      s = await t.state();
      t.expect(s.player.x >= 0.3, 'stays on the map');
      await t.game('act', 'teleport', 30, 13);
      await t.shot('11-walk');
    },
  },
  {
    name: 'forage, trees and rocks',
    async run(t) {
      await chapter(t, 1);
      const find = (pred) => t.page.evaluate((src) => {
        const f = new Function('o', 'x', 'y', 'return ' + src);
        const gm = window.__vovApp.gm;
        for (const [k, o] of Object.entries(gm.S.objs)) { const [x, y] = k.split(',').map(Number); if (f(o, x, y) && !window.__game.act('blocked', x, y + 1)) return { x, y }; }
        return null;
      }, pred);
      const tree = await find("o.t === 'tree' && o.k !== 'magnolia' && y > 7 && y < 40");
      await t.game('act', 'teleport', tree.x, tree.y + 1, 'up');
      await t.game('act', 'selectItem', 'axe');
      for (let i = 0; i < 3; i++) await t.game('act', 'use');
      let s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'wood')?.n, 5, 'a tree gives 5 wood');
      t.equal((await t.game('act', 'objAt', tree.x, tree.y)).t, 'stump', 'a stump remains');
      for (let i = 0; i < 2; i++) await t.game('act', 'use');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'wood')?.n, 7, 'the stump gives 2 more');
      const out = await find("o.t === 'outcrop'");
      await t.game('act', 'teleport', out.x, out.y + 1, 'up');
      await t.game('act', 'selectItem', 'pick');
      for (let i = 0; i < 3; i++) await t.game('act', 'use');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'novaculite')?.n, 2, 'an outcrop gives 2 novaculite');
      const f = s.forage[0];
      t.expect(s.forage.length >= 4, `forage spawned (${s.forage.length})`);
      const [fx, fy] = f.k.split(',').map(Number);
      const below = await t.game('act', 'blocked', fx, fy + 1);
      await t.game('act', 'teleport', fx, below ? fy - 1 : fy + 1, below ? 'down' : 'up');
      await t.game('act', 'use');
      s = await t.state();
      t.expect(s.inv.some((i) => i.id === f.id), `picked up ${f.id}`);
      await t.game('act', 'goto', 'ridge');
      await t.shot('25-ridge');
      // Forage changes with the season.
      await t.game('setState', { day: 14 });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.expect(s.forage.every((x) => ['hickory', 'acorn', 'mushroom', 'oakleaf'].includes(x.id)), 'fall forage table');
    },
  },
  {
    name: 'north ridge trailhead and signpost clear Row A buildings in chapters 2-6',
    viewports: ['desktop'],
    async run(t) {
      // Chapter 1 keeps the x=33, y=5..12 trail clear of buildings.
      await chapter(t, 1, { at: 'town', time: 600 });
      const ch1 = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, g = gm.world.g;
        const ok = [];
        for (let y = 5; y <= 12; y++) ok.push(!window.__game.act('blocked', 33, y) && g[y * 60 + 33] === 2);
        return { allClear: ok.every(Boolean), sign38: window.__game.act('objAt', 38, 12) };
      });
      t.expect(ch1.allClear, 'Ch 1 keeps x=33, y=5..12 unblocked G.PATH');
      t.equal(ch1.sign38, null, 'Ch 1 has no Ch 2-6 signpost at (38,12)');

      // Chapters 2-6 route north along x=37, y=5..12, branch along y=5..6 to trail/ridge/quarry,
      // and anchor the Ridge Trailhead signpost on open corner (38,12).
      for (const ch of [2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 600 });
        const info = await t.page.evaluate((era) => {
          const gm = window.__vovApp.gm, g = gm.world.g, bmap = gm.bmap;
          const wantTrail = era >= 6 ? 13 : 2;
          const trunkOk = [];
          for (let y = 5; y <= 12; y++) {
            trunkOk.push(!window.__game.act('blocked', 37, y) && bmap[y * 60 + 37] === -1 && g[y * 60 + 37] === wantTrail);
          }
          const westTrailOk = [];
          for (let x = 33; x <= 37; x++) westTrailOk.push(!window.__game.act('blocked', x, 6) && g[6 * 60 + x] === wantTrail);
          const ridgeSpineOk = [];
          for (let x = 30; x <= 42; x++) ridgeSpineOk.push(!window.__game.act('blocked', x, 5) && g[5 * 60 + x] === wantTrail);
          const quarryEntryOk = !window.__game.act('blocked', 42, 4) && g[4 * 60 + 42] === 2;
          const ridgeEndOk = !window.__game.act('blocked', 30, 4) && g[4 * 60 + 30] === wantTrail;
          // BFS strictly along road/trail tiles from Central Ave (37,13) to trail (33,6), ridge (30,4), quarry (42,4).
          const walkable = (x, y) => {
            if (x < 0 || y < 0 || x >= 60 || y >= 44) return false;
            const v = g[y * 60 + x];
            return (v === 2 || v === 3 || v === 13) && !window.__game.act('blocked', x, y);
          };
          const seen = new Set(['37,13']);
          const q = [[37, 13]];
          while (q.length) {
            const [cx, cy] = q.shift();
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = cx + dx, ny = cy + dy, k = nx + ',' + ny;
              if (!seen.has(k) && walkable(nx, ny)) { seen.add(k); q.push([nx, ny]); }
            }
          }
          return {
            trunkOk: trunkOk.every(Boolean),
            westTrailOk: westTrailOk.every(Boolean),
            ridgeSpineOk: ridgeSpineOk.every(Boolean),
            quarryEntryOk,
            ridgeEndOk,
            street13Intact: g[13 * 60 + 37] === 3,
            reachesTrail: seen.has('33,6'),
            reachesRidge: seen.has('30,4'),
            reachesQuarry: seen.has('42,4'),
            sign: window.__game.act('objAt', 38, 12),
            signClearOfBld: bmap[12 * 60 + 38] === -1,
            fund: era === 6 ? window.__game.act('objAt', 36, 12) : null,
          };
        }, ch);
        t.expect(info.trunkOk, `Ch ${ch}: x=37, y=5..12 is unblocked trail clear of Row A`);
        t.expect(info.westTrailOk, `Ch ${ch}: y=6, x=33..37 connects west to places.trail`);
        t.expect(info.ridgeSpineOk && info.ridgeEndOk && info.quarryEntryOk, `Ch ${ch}: y=5 spine reaches ridge (30,4) and quarry (42,4)`);
        t.expect(info.street13Intact, `Ch ${ch}: Central Ave (37,13) stays G.STREET`);
        t.expect(info.reachesTrail && info.reachesRidge && info.reachesQuarry, `Ch ${ch}: continuous road+trail path connects Central Ave to trail, ridge, and quarry`);
        t.equal(info.sign?.t, 'sign', `Ch ${ch}: signpost anchored at (38,12)`);
        t.equal(info.sign?.k, 'ridgeTrail', `Ch ${ch}: (38,12) sign key is ridgeTrail`);
        t.expect(info.signClearOfBld, `Ch ${ch}: (38,12) signpost is outside buildings`);
        if (ch === 6) t.equal(info.fund?.t, 'fund', 'Ch 6: Restoration Fund stays at (36,12) clear of x=37 trailhead');
      }

      // Interact with the Ridge Trailhead signpost in Ch 6 and confirm sign modal + no stray spring facts.
      const beforeAlm = (await t.state()).almanac;
      await t.game('act', 'teleport', 38, 13, 'up');
      await t.shot('25c-ch6-ridge-trailhead');
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.modal, 'sign', 'interacting with (38,12) signpost opens sign modal');
      const txt = await t.page.textContent('#screen');
      t.expect(/Ridge & Quarry Trailhead/.test(txt) && /North Ridge/.test(txt) && /mountain-bike trailhead/.test(txt), 'sign modal displays Ridge & Quarry Trailhead directions');
      t.equal(s.almanac, beforeAlm, 'reading trailhead signpost does not log unrelated spring facts');
      await t.checkLayout();
      await t.game('act', 'closeAll');
    },
  },
];
