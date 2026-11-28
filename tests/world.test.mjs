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
  {
    name: 'solid y=8..11 era yard centerpieces with inspection memories and townsfolk prop avoidance',
    viewports: ['desktop'],
    async run(t) {
      // 1. Ch 1 has no centerpiece yard collider in x=9..11, y=9..10.
      await chapter(t, 1, { at: 'farmDoor', time: 600 });
      const ch1Yard = await t.page.evaluate(() => window.__game.act('objAt', 10, 10));
      t.equal(ch1Yard, null, 'Ch 1 has no centerpiece yard collider at (10,10)');

      // 2. Ch 2-6 register tight collidable footprints strictly inside x=9..11, y=9..10, keep y=11..13 clear,
      // and surface Vale generational inspection memories on interact.
      const EXPECT = {
        2: { k: 'wagon', prompt: /Inspect farm wagon/i, mem: /Caleb's plank farm wagon/i },
        3: { k: 'wagon', prompt: /Inspect farm wagon/i, mem: /Nora/i },
        4: { k: 'modelA', prompt: /Inspect Model A truck/i, mem: /Ray's Model A farm truck/i },
        5: { k: 'tractor', prompt: /Inspect farm tractor/i, mem: /June's red farm tractor/i },
        6: { k: 'greenhouse', prompt: /Inspect greenhouse/i, mem: /Sam's backyard greenhouse/i },
      };
      for (const ch of [2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'farmDoor', time: 600 });
        const check = await t.page.evaluate(() => {
          const inside = [], lane = [];
          for (let y = 9; y <= 10; y++) for (let x = 9; x <= 11; x++) {
            const o = window.__game.act('objAt', x, y);
            inside.push({ x, y, blocked: window.__game.act('blocked', x, y), t: o?.t, k: o?.k });
          }
          for (let y = 11; y <= 13; y++) for (let x = 9; x <= 11; x++) {
            lane.push({ x, y, blocked: window.__game.act('blocked', x, y) });
          }
          const alleyClear = !window.__game.act('blocked', 8, 9) && !window.__game.act('blocked', 8, 10);
          return { inside, lane, alleyClear };
        });
        t.expect(check.inside.every((c) => c.blocked && c.t === 'yard' && c.k === EXPECT[ch].k), `Ch ${ch}: x=9..11, y=9..10 is solid yard (${EXPECT[ch].k})`);
        t.expect(check.lane.every((c) => !c.blocked), `Ch ${ch}: y=11..13 travel lane stays 100% open`);
        t.expect(check.alleyClear, `Ch ${ch}: x=8 alley between farmhouse and yard prop stays open`);

        // Inspect from (10,11) facing up.
        await t.game('act', 'teleport', 10, 11, 'up');
        const desc = await t.game('act', 'describe');
        t.expect(EXPECT[ch].prompt.test(desc), `Ch ${ch}: prompt reads "${desc}"`);
        if (ch === 5) {
          // Real keyboard collision check: walking north into the tractor at (10,10) is blocked.
          await holdKey(t, 'ArrowUp', 40);
          const sWalk = await t.state();
          t.expect(sWalk.player.y >= 11.0, `Ch 5: tractor blocks walking north (y = ${sWalk.player.y})`);
          await t.shot('85b-yard-tractor-solid');
        }
        await t.game('act', 'interact');
        const s = await t.state();
        t.expect(s.toasts.some((m) => EXPECT[ch].mem.test(m)), `Ch ${ch}: inspection emits Vale generational memory (${s.toasts.slice(-1)[0]})`);
      }

      // 3. Townsfolk avoid STREET_PROPS, TOWN_DECO, and fixed fund/sign props across a full walking cycle.
      for (const ch of [2, 3, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 600 });
        await t.waitForStable();
        // Move player off Central Ave so passers-by aren't deflected solely by the player.
        await t.game('act', 'teleport', 37, 25, 'down');
        const violations = await t.page.evaluate((era) => {
          const gm = window.__vovApp.gm;
          const R = window.__vovScene.R;
          // Static props list matching painted.js STREET_PROPS, TOWN_DECO, and world.fixed fund/sign.
          const STREET_PROPS = {
            2: [[28.2, 15.0, 1.0], [46.0, 15.0, 1.2], [34.2, 22.0, 1.0], [40.0, 22.0, 1.2]],
            3: [[28.2, 15.0, 1.1], [46.0, 15.0, 1.0], [34.2, 22.0, 1.2], [40.0, 22.0, 1.1]],
            5: [[28.2, 15.0, 1.1], [46.0, 15.0, 0.7], [34.2, 22.0, 1.0], [40.0, 22.0, 1.1]],
            6: [[28.2, 15.0, 1.1], [46.0, 15.0, 1.0], [34.2, 22.0, 1.2], [40.0, 22.0, 1.3]],
          }[era] || [];
          const TOWN_DECO = {
            2: [[25.0, 19.4, 2.0], [25.0, 26.4, 1.2], [49.9, 26.4, 1.1]],
            3: [[25.0, 19.4, 2.0], [49.9, 26.4, 2.0], [25.0, 26.4, 1.2], [25.0, 12.5, 1.1]],
            5: [[25.0, 19.4, 2.05], [49.9, 26.4, 2.05], [25.0, 26.4, 0.7], [25.0, 12.5, 1.1]],
            6: [[25.0, 19.4, 2.0], [49.9, 26.4, 1.3], [25.0, 26.4, 1.2], [25.0, 12.5, 1.0]],
          }[era] || [];
          const props = [
            ...STREET_PROPS.map(([x, y, w]) => ({ x, y, rx: w * 0.5 + 0.25, ry: 0.55 })),
            ...TOWN_DECO.map(([x, y, w]) => ({ x, y, rx: w * 0.5 + 0.25, ry: 0.55 })),
            ...gm.world.fixed.filter((f) => f.t === 'fund' || f.t === 'sign').map((f) => ({ x: f.x + 0.5, y: f.y + 0.9, rx: 0.75, ry: 0.6 })),
          ];
          const hits = [];
          for (let ms = 0; ms <= 20000; ms += 500) {
            window.__game.act('clock', ms);
            for (const w of R.lastFolk || []) {
              for (const p of props) {
                if (Math.abs(w.x - p.x) < p.rx && Math.abs(w.y - p.y) < p.ry) {
                  hits.push({ ms, id: w.id, wx: +w.x.toFixed(2), wy: +w.y.toFixed(2), px: p.x, py: p.y });
                }
              }
            }
          }
          window.__game.act('clock', null);
          return hits;
        }, ch);
        t.equal(violations.length, 0, `Ch ${ch}: zero townsfolk overlap STREET_PROPS, TOWN_DECO, or fixed fund/sign props (${JSON.stringify(violations.slice(0, 3))})`);
      }
      await t.game('act', 'teleport', 43, 14, 'down');
      await t.game('act', 'clock', 0);
      await t.shot('47b-ch6-townsfolk-avoid');
      await t.game('act', 'clock', null);
    },
  },
];
