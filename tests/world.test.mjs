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
      t.equal(ch1.sign38?.k, 'ridgeTrail', 'Ch 1 anchors the Central Ave & Ridge Trailhead signpost at (38,12) clear of hut2 (W2-S5-01)');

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
  {
    name: 'truthful shoreline, stepped ridge berm, and placed-hut geometry',
    viewports: ['desktop'],
    async run(t) {
      const waitArt = () => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });

      // 1. Every world.places entry across all 6 chapters sits on dry, unblocked ground outside buildings;
      // Ch 4-5 places.lake sits on verified dry G.SAND clear of y=32 rail with fishable lake water immediately south.
      for (const ch of [1, 2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 600 });
        const check = await t.page.evaluate(() => {
          const gm = window.__vovApp.gm, g = gm.world.g, bmap = gm.bmap, lake = gm.world.lake;
          const BLOCKING = new Set([4, 5, 6, 9, 10]);
          const bad = [];
          for (const [name, p] of Object.entries(gm.world.places)) {
            const idx = p.y * 60 + p.x;
            if (p.x < 0 || p.x >= 60 || p.y < 0 || p.y >= 44 || BLOCKING.has(g[idx]) || bmap[idx] >= 0) {
              bad.push({ name, p, g: g[idx], bi: bmap[idx] });
            }
          }
          const lp = gm.world.places.lake;
          return {
            bad,
            lake: lp,
            lakeGround: g[lp.y * 60 + lp.x],
            lakeMask: lake[lp.y * 60 + lp.x],
            lakeBlocked: window.__game.act('blocked', lp.x, lp.y),
            southGround: lp.y + 1 < 44 ? g[(lp.y + 1) * 60 + lp.x] : -1,
            southLake: lp.y + 1 < 44 ? lake[(lp.y + 1) * 60 + lp.x] : 0,
            railRow32: g[32 * 60 + lp.x],
          };
        });
        t.equal(check.bad.length, 0, `Ch ${ch}: all world.places sit on dry unblocked ground outside buildings (${JSON.stringify(check.bad)})`);
        if (ch === 4 || ch === 5) {
          t.equal(check.lakeGround, 11, `Ch ${ch}: places.lake (${check.lake.x},${check.lake.y}) sits on dry G.SAND`);
          t.equal(check.lakeMask, 0, `Ch ${ch}: places.lake is outside lakeMask water`);
          t.equal(check.lakeBlocked, false, `Ch ${ch}: places.lake is walkable`);
          t.equal(check.lake.y, 33, `Ch ${ch}: places.lake sits on y=33 clear of y=32 rail`);
          t.equal(check.southGround, 4, `Ch ${ch}: tile south of places.lake is G.WATER`);
          t.equal(check.southLake, 1, `Ch ${ch}: tile south of places.lake is fishable lake water`);
        }
      }
      await chapter(t, 4, { at: 'lake', time: 600 });
      await waitArt();
      await t.waitFrames(3);
      const footGround = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, R = window.__vovScene.R, u = R.u;
        const lp = gm.world.places.lake;
        const cx = Math.floor(lp.x / 16), cy = Math.floor(lp.y / 16);
        let chunk = null;
        for (const [k, c] of R.chunks.entries()) if (k.includes(`|${cx},${cy}|`)) { chunk = c; break; }
        const lx = Math.round(((lp.x - cx * 16) + 0.5) * u);
        const ly = Math.round(((lp.y - cy * 16) + 0.5) * u);
        const d = chunk.getContext('2d', { willReadFrequently: true }).getImageData(lx - 4, ly - 2, 9, 5).data;
        let warmDry = 0, blueWater = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] > d[i + 2] + 20) warmDry++;
          if (d[i + 2] > d[i] + 15) blueWater++;
        }
        return { warmDry, blueWater, n: d.length / 4 };
      });
      t.expect(footGround.warmDry >= footGround.n * 0.7 && footGround.blueWater === 0, `Ch 4 places.lake renders 100% dry clay under player boots (${JSON.stringify(footGround)})`);
      await t.shot('74b-ch4-lake-dry-shore');

      // 2. Stepped grassy ridge embankment along y=6 replaces sheer stone cliff (#6e5e48 / #a89a80)
      // and leaves clean openings at x=1 (Cold Spring spur) and x=37 (Ch 2-6 Ridge Trailhead).
      await chapter(t, 6, { at: 'farmDoor', time: 600 });
      await waitArt();
      await t.game('act', 'teleport', 5, 8, 'up');
      await t.waitFrames(2);
      await t.shot('25d-ridge-coldspring-open');
      await t.game('act', 'teleport', 37, 9, 'up');
      await t.waitFrames(2);
      await t.shot('25e-ridge-trailhead-open');
      const berm = await t.page.evaluate(() => {
        const R = window.__vovScene.R, u = R.u;
        const getChunk = (cx, cy) => {
          for (const [k, c] of R.chunks.entries()) if (k.includes(`|${cx},${cy}|`)) return c;
          return null;
        };
        const sampleCol = (c, lx, y0, y1) => {
          const ctx = c.getContext('2d', { willReadFrequently: true });
          const d = ctx.getImageData(lx, y0, 1, y1 - y0).data;
          let cliffPx = 0, greenPx = 0, lumMin = 255, lumMax = 0;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            const dc1 = Math.abs(r - 0x6e) + Math.abs(g - 0x5e) + Math.abs(b - 0x48);
            const dc2 = Math.abs(r - 0xa8) + Math.abs(g - 0x9a) + Math.abs(b - 0x80);
            if (dc1 <= 12 || dc2 <= 12) cliffPx++;
            if (g >= r && g >= b) greenPx++;
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (lum < lumMin) lumMin = lum;
            if (lum > lumMax) lumMax = lum;
          }
          return { cliffPx, greenPx, n: y1 - y0, lumSpan: Math.round(lumMax - lumMin) };
        };
        const cFarm = getChunk(0, 0);
        const cTown = getChunk(2, 0);
        const y0 = Math.round(6.6 * u), y1 = Math.round(7.35 * u);
        // Closed ridge columns x=10..13 inside chunk (0,0).
        let closedCliff = 0, closedGreen = 0, closedN = 0, closedSpan = 0;
        for (let tx = 10; tx <= 13; tx++) {
          const s = sampleCol(cFarm, Math.round((tx + 0.5) * u), y0, y1);
          closedCliff += s.cliffPx; closedGreen += s.greenPx; closedN += s.n; closedSpan += s.lumSpan;
        }
        // Cold Spring opening at x=1 inside chunk (0,0): should have zero cliff pixels.
        const openCold = sampleCol(cFarm, Math.round(1.5 * u), y0, y1);
        // Ridge Trailhead opening at x=37 (local x=5 inside chunk (2,0)): path/dirt runs cleanly through y=6..7.
        const openTrail = sampleCol(cTown, Math.round((37 - 32 + 0.5) * u), y0, y1);
        // Closed town ridge at x=40 (local x=8 inside chunk (2,0)): zero cliff pixels, grassy steps present.
        const closedTown = sampleCol(cTown, Math.round((40 - 32 + 0.5) * u), y0, y1);
        // Verify opening x=37 has uniform dirt/path color across y=6.7..7.2 (no green berm bar crossing the trail).
        const trailCtx = cTown.getContext('2d', { willReadFrequently: true });
        const td = trailCtx.getImageData(Math.round((37 - 32 + 0.5) * u), Math.round(6.7 * u), 1, Math.round(0.5 * u)).data;
        let trailGreenBar = 0;
        for (let i = 0; i < td.length; i += 4) if (td[i + 1] > td[i] + 8 && td[i + 1] > td[i + 2] + 8) trailGreenBar++;
        return { closedCliff, closedGreen, closedN, avgClosedSpan: Math.round(closedSpan / 4), openCold, openTrail, closedTown, trailGreenBar };
      });
      t.equal(berm.closedCliff, 0, 'no sheer stone cliff RGB (#6e5e48 / #a89a80) along closed farm ridge');
      t.equal(berm.closedTown.cliffPx, 0, 'no sheer stone cliff RGB along closed town ridge');
      t.expect(berm.closedGreen / berm.closedN >= 0.65, `closed ridge embankment reads as grassy green (${berm.closedGreen}/${berm.closedN})`);
      t.expect(berm.avgClosedSpan >= 12, `stepped grassy embankment preserves north-ridge elevation cue (lumSpan=${berm.avgClosedSpan})`);
      t.equal(berm.openCold.cliffPx, 0, 'x=1 Cold Spring spur opening has zero cliff stroke');
      t.equal(berm.openTrail.cliffPx, 0, 'x=37 Ridge Trailhead opening has zero cliff stroke');
      t.equal(berm.trailGreenBar, 0, 'x=37 Ridge Trailhead opening has no grassy embankment bar crossing the trail');

      // 3. place() enforces !blocked(gm, x, y+1) for hut and stand, and placed hut sprite aligns within <=2 tiles.
      await chapter(t, 1, { at: 'farmDoor', time: 600 });
      await waitArt();
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hut', n: 1 }] });
      // (8,11) has BIN blocking (8,12) directly in front: place() must refuse cleanly without consuming hut.
      await t.game('act', 'teleport', 8, 10, 'down');
      await t.game('act', 'selectItem', 'hut');
      await t.game('act', 'use');
      let s = await t.state();
      t.equal(await t.game('act', 'objAt', 8, 11), null, 'hut placement refused when (x, y+1) is blocked by BIN');
      t.equal(s.inv.find((i) => i.id === 'hut')?.n, 1, 'refused hut placement does not consume the item');
      t.expect(s.toasts.some((m) => /in front/i.test(m)), 'refused hut placement emits clear front-tile toast');

      // Place hut at (18,10) where (18,11) is clear; verify <=2-tile sprite width while 5-tile town bld-hut stays intact.
      await t.game('act', 'teleport', 18, 9, 'down');
      await t.game('act', 'selectItem', 'hut');
      await t.game('act', 'use');
      t.equal((await t.game('act', 'objAt', 18, 10))?.t, 'hut', 'hut places cleanly when (x, y+1) is open');
      t.equal(await t.game('act', 'blocked', 18, 10), true, 'placed hut tile blocks movement');
      t.equal(await t.game('act', 'blocked', 18, 11), false, 'front tile (18,11) stays open');
      const hutMeta = await t.page.evaluate(() => {
        const ps = window.__vovScene.propSize('hut');
        const gm = window.__vovApp.gm;
        const townHut = gm.world.buildings.find((b) => b.id === 'ezraHome');
        return { ps, townHutW: townHut ? townHut.w : 0 };
      });
      t.expect(hutMeta.ps && hutMeta.ps.tilesW <= 2, `placed hut sprite aligns within <=2 tiles (${JSON.stringify(hutMeta.ps)})`);
      t.equal(hutMeta.townHutW, 5, 'Ch 1 town ezraHome keeps its 5-tile building footprint');
      await t.game('act', 'closeAll');
      await t.game('act', 'teleport', 18, 11, 'up');
      await t.waitFrames(2);
      await t.shot('63b-hut-aligned');

      // Ch 5 roadside stand also enforces !blocked(gm, x, y+1).
      await chapter(t, 5, { at: 'farmDoor', time: 600 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'stand', n: 1 }] });
      await t.game('act', 'teleport', 8, 10, 'down');
      await t.game('act', 'selectItem', 'stand');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(await t.game('act', 'objAt', 8, 11), null, 'stand placement refused when (x, y+1) is blocked by BIN');
      t.equal(s.inv.find((i) => i.id === 'stand')?.n, 1, 'refused stand placement does not consume the item');
      await t.game('act', 'teleport', 19, 15, 'up');
      await t.game('act', 'selectItem', 'stand');
      await t.game('act', 'use');
      t.equal((await t.game('act', 'objAt', 19, 14))?.t, 'stand', 'stand places cleanly at (19,14) when (19,15) is clear');
    },
  },
  {
    name: 'W2-S1-16 footpath spurs (Cold Spring, Creek Mill, Ch 6 Lake Dock), trailhead breadcrumbs, and Journal Quests badge',
    viewports: ['desktop'],
    async run(t) {
      const waitArt = () => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
      // 1. NW Cold Spring footpath (x=1, y=4..13 -> y=4, x=1..8, linked via y=13, x=1..4) across all 6 chapters.
      for (const ch of [1, 2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'farmDoor', time: 600 });
        const check = await t.page.evaluate(() => {
          const gm = window.__vovApp.gm, g = gm.world.g, bmap = gm.bmap;
          const tiles = [];
          for (let x = 1; x <= 4; x++) tiles.push([x, 13]);
          for (let y = 4; y <= 13; y++) tiles.push([1, y]);
          for (let x = 1; x <= 8; x++) tiles.push([x, 4]);
          const allPath = tiles.every(([x, y]) => g[y * 60 + x] === 2 && !window.__game.act('blocked', x, y) && bmap[y * 60 + x] === -1);
          // BFS strictly along G.PATH (2) from (4,13) to places.coldspring (8,4).
          const seen = new Set(['4,13']), q = [[4, 13]];
          while (q.length) {
            const [cx, cy] = q.shift();
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = cx + dx, ny = cy + dy, k = nx + ',' + ny;
              if (nx >= 0 && ny >= 0 && nx < 60 && ny < 44 && !seen.has(k) && g[ny * 60 + nx] === 2 && !window.__game.act('blocked', nx, ny)) {
                seen.add(k); q.push([nx, ny]);
              }
            }
          }
          return { allPath, reachesColdSpring: seen.has('8,4') };
        });
        t.expect(check.allPath, `Ch ${ch}: NW Cold Spring footpath is 100% unblocked G.PATH clear of HOUSE/BIN/yard`);
        t.expect(check.reachesColdSpring, `Ch ${ch}: continuous path connects cabin road (4,13) to places.coldspring (8,4)`);
      }

      // 2. Ch 2-3 Creek Mill dirt spur from y=27 south street to mill door (26,33), plus cairn & x=37 novaculite spoil chips.
      for (const ch of [2, 3]) {
        await chapter(t, ch, { at: 'mill', time: 600 });
        const millCheck = await t.page.evaluate(() => {
          const gm = window.__vovApp.gm, g = gm.world.g;
          const spurTiles = [[29, 28], [29, 29], [29, 30], [29, 31], [29, 33], [28, 33], [27, 33], [26, 33]];
          const allDirt = spurTiles.every(([x, y]) => g[y * 60 + x] === 13 && !window.__game.act('blocked', x, y));
          const walkable = (x, y) => {
            if (x < 0 || y < 0 || x >= 60 || y >= 44) return false;
            const v = g[y * 60 + x];
            return (v === 2 || v === 3 || v === 12 || v === 13) && !window.__game.act('blocked', x, y);
          };
          const seen = new Set(['24,27']), q = [[24, 27]];
          while (q.length) {
            const [cx, cy] = q.shift();
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = cx + dx, ny = cy + dy, k = nx + ',' + ny;
              if (!seen.has(k) && walkable(nx, ny)) { seen.add(k); q.push([nx, ny]); }
            }
          }
          return { allDirt, reachesMill: seen.has('26,33') };
        });
        t.expect(millCheck.allDirt, `Ch ${ch}: Creek Mill dirt spur tiles are unblocked G.DIRT`);
        t.expect(millCheck.reachesMill, `Ch ${ch}: continuous road/dirt path links y=27 south bridge to mill door (26,33)`);
      }

      await chapter(t, 2, { at: 'coldspring', time: 600 });
      await waitArt();
      await t.waitFrames(2);
      await t.shot('25f-coldspring-spur');
      const crumbs = await t.page.evaluate(() => {
        const R = window.__vovScene.R, u = R.u;
        const getChunk = (cx, cy) => {
          for (const [k, c] of R.chunks.entries()) if (k.includes(`|${cx},${cy}|`)) return c;
          return null;
        };
        const countPale = (c, x0, y0, w, h) => {
          const d = c.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, w, h).data;
          let pale = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i] >= 225 && d[i + 1] >= 220 && d[i + 2] >= 205) pale++;
          return pale;
        };
        const c00 = getChunk(0, 0), c20 = getChunk(2, 0);
        const cairnPale = countPale(c00, Math.round(7.05 * u), Math.round(3.45 * u), Math.round(0.5 * u), Math.round(0.45 * u));
        const chipPale = countPale(c20, Math.round((37 - 32 + 0.05) * u), Math.round(10.5 * u), Math.round(0.9 * u), Math.round(2.3 * u));
        return { cairnPale, chipPale };
      });
      t.expect(crumbs.cairnPale > 0, `Cold Spring stone cairn renders pale cap pixels (${crumbs.cairnPale})`);
      t.expect(crumbs.chipPale > 0, `Ch 2 x=37 Ridge Trailhead renders pale novaculite spoil chips (${crumbs.chipPale})`);

      // 3. Ch 6 lakeside path along y=32 linking x=37 street to dock (30..31,33).
      await chapter(t, 6, { at: 'lake', time: 600 });
      const ch6Dock = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, g = gm.world.g;
        const pathOk = [30, 31, 32, 33, 34, 35, 36].every((x) => g[32 * 60 + x] === 2 && !window.__game.act('blocked', x, 32));
        const walkable = (x, y) => {
          if (x < 0 || y < 0 || x >= 60 || y >= 44) return false;
          const v = g[y * 60 + x];
          return (v === 2 || v === 3 || v === 15) && !window.__game.act('blocked', x, y);
        };
        const seen = new Set(['37,32']), q = [[37, 32]];
        while (q.length) {
          const [cx, cy] = q.shift();
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy, k = nx + ',' + ny;
            if (!seen.has(k) && walkable(nx, ny)) { seen.add(k); q.push([nx, ny]); }
          }
        }
        return { pathOk, reachesDock: seen.has('30,33') && seen.has('31,33') };
      });
      t.expect(ch6Dock.pathOk, 'Ch 6: lakeside path along y=32, x=30..36 is unblocked G.PATH');
      t.expect(ch6Dock.reachesDock, 'Ch 6: continuous path links x=37 street to dock (30..31,33)');
      await t.game('act', 'teleport', 33, 32, 'down');
      await t.waitFrames(2);
      await t.shot('54b-ch6-lakeside-path');

      // 4. Open-count badge on Journal -> Quests reflects open side quests and disappears when all are complete.
      await chapter(t, 1, { at: 'farmDoor', time: 600 });
      await t.game('scene', 'journal');
      const badge3 = await t.page.textContent('[data-act="jtab"][data-arg="quests"] .q-badge');
      t.equal(badge3?.trim(), '3', 'Ch 1 Journal Quests tab shows open-count badge 3');
      await t.game('act', 'closeAll');
      await t.game('setState', { quests: { 'c1-springs': { done: true } } });
      await t.game('scene', 'journal');
      const badge2 = await t.page.textContent('[data-act="jtab"][data-arg="quests"] .q-badge');
      t.equal(badge2?.trim(), '2', 'Journal Quests badge decrements to 2 after completing one side quest');
      await t.game('act', 'closeAll');
      await t.game('setState', { quests: { 'c1-quarry': { done: true }, 'c1-friend': { done: true } } });
      await t.game('scene', 'journal');
      const badgeNone = await t.page.$('[data-act="jtab"][data-arg="quests"] .q-badge');
      t.equal(badgeNone, null, 'Journal Quests badge hides when all side quests are complete');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W2-S5-01 crossroads signposts, Journal Map tab, and People hangout hints',
    async run(t) {
      // 1. All 3 collision-free crossroads signposts across all 6 chapters: (21,14) & (38,12) in Ch 1-6; (36,26) in Ch 2-6.
      // The Farm Bridgehead moved from (21,12) to (21,14), south of the farm road, in W3-B17 (Owner Decision 154).
      for (const ch of [1, 2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 600 });
        const signs = await t.page.evaluate((era) => {
          const gm = window.__vovApp.gm, bmap = gm.bmap;
          const s21 = window.__game.act('objAt', 21, 14);
          const s38 = window.__game.act('objAt', 38, 12);
          const s36 = window.__game.act('objAt', 36, 26);
          return {
            s21, s38, s36,
            clear21: bmap[14 * 60 + 21] === -1 && !window.__game.act('blocked', 21, 13),
            clear38: bmap[12 * 60 + 38] === -1 && !window.__game.act('blocked', 38, 13),
            clear36: bmap[26 * 60 + 36] === -1 && !window.__game.act('blocked', 36, 27),
            noSign9: window.__game.act('objAt', 9, 12) === null,
            noHudMinimap: !document.querySelector('#hud canvas'),
          };
        }, ch);
        t.equal(signs.s21?.k, 'bridgehead', `Ch ${ch}: Farm Bridgehead signpost at (21,14)`);
        t.equal(signs.s38?.k, 'ridgeTrail', `Ch ${ch}: Ridge Trailhead signpost at (38,12)`);
        if (ch >= 2) t.equal(signs.s36?.k, 'southSpur', `Ch ${ch}: Avenue South Spur signpost at (36,26)`);
        t.expect(signs.clear21 && signs.clear38 && signs.clear36 && signs.noSign9, `Ch ${ch}: crossroads signposts clear buildings and road lanes`);
        t.expect(signs.noHudMinimap, `Ch ${ch}: zero permanent HUD minimap canvas (CD-WF2-01)`);
      }

      // Interact with Farm Bridgehead (21,14) in Ch 1 and Avenue South Spur (36,26) in Ch 2.
      await chapter(t, 1, { at: 'farmGate', time: 600 });
      await t.game('act', 'teleport', 21, 13, 'down');
      const beforeAlm = (await t.state()).almanac;
      await t.game('act', 'interact');
      t.equal((await t.state()).modal, 'sign', 'Farm Bridgehead (21,14) opens sign modal');
      const bhTxt = await t.page.textContent('#screen');
      t.expect(/Farm Bridgehead/.test(bhTxt) && /Era notice:/.test(bhTxt) && /Cold Spring/.test(bhTxt), 'Farm Bridgehead displays directional guide and Era notice');
      t.equal((await t.state()).almanac, beforeAlm, 'crossroads signpost does not log unrelated spring facts');
      await t.game('act', 'closeAll');

      await chapter(t, 2, { at: 'town', time: 600 });
      await t.game('act', 'teleport', 36, 27, 'up');
      await t.game('act', 'interact');
      const spTxt = await t.page.textContent('#screen');
      t.expect(/Avenue South Spur/.test(spTxt) && /Creek Mill/.test(spTxt), 'Ch 2 Avenue South Spur points south to Creek Mill');
      await t.game('act', 'closeAll');

      // 2. Journal -> Map tab renders crisp pixel schematic with player pin and live '!' / '✓' NPC pins.
      await chapter(t, 1, { at: 'farmDoor', time: 700 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'corn', n: 10 }, { id: 'squash', n: 4 }, { id: 'bream', n: 5 }] });
      await t.game('step', 400);
      await t.game('scene', 'journal');
      const tabArgs = await t.page.$$eval('[data-act="jtab"]', (els) => els.map((e) => e.dataset.arg));
      t.expect(tabArgs.includes('map'), `Journal includes 5th Map tab (${tabArgs.join(',')})`);
      await t.page.click('[data-act="jtab"][data-arg="map"]');
      await t.waitFrames(2);
      const mapCheck = await t.page.evaluate(() => {
        const c = document.querySelector('canvas.vmap');
        if (!c) return null;
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const colors = new Set();
        let redPin = 0, greenReady = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 200) continue;
          colors.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
          if (d[i] > 200 && d[i + 1] < 80 && d[i + 2] < 80) redPin++;
          if (d[i + 1] > 210 && d[i] < 150 && d[i + 2] < 160) greenReady++;
        }
        return { w: c.width, h: c.height, distinctColors: colors.size, redPin, greenReady, text: document.querySelector('#screen').textContent };
      });
      t.expect(mapCheck && mapCheck.w === 360 && mapCheck.h === 264, 'Journal Map renders 360x264 integer-scaled schematic');
      t.expect(mapCheck.distinctColors >= 8, `Journal Map draws terrain, buildings, and pins (${mapCheck.distinctColors} tones)`);
      t.expect(mapCheck.redPin > 0, `Journal Map draws player pin (${mapCheck.redPin} px)`);
      t.expect(mapCheck.greenReady > 0 && /✓/.test(mapCheck.text), 'Journal Map shows live ready ✓ pin when Margaux delivery is ready');
      await t.checkLayout();
      await t.shot('33d-journal-map');

      // 3. Journal -> People shows 1-line 'Usually at:' hangout hints derived from p.sched while keeping Loves visible.
      await t.page.click('[data-act="jtab"][data-arg="people"]');
      await t.waitFrames(2);
      const pplTxt = await t.page.textContent('#screen');
      const hintCount = (pplTxt.match(/Usually at:/g) || []).length;
      t.equal(hintCount, 3, `Journal People shows 1-line hangout hint for all 3 Ch 1 neighbors (${hintCount})`);
      t.expect(/Gulpha Creek/.test(pplTxt) && /North Ridge/.test(pplTxt), 'Josiah hangout hint reflects p.sched');
      t.expect(/Loves:/.test(pplTxt), 'Loved gifts stay visible per CD-WF6-06');
      await t.checkLayout();
      await t.game('act', 'closeAll');

      // Verify Sal's late-evening hangout hint in Ch 4.
      await chapter(t, 4, { at: 'town', time: 600 });
      await t.game('scene', 'journal');
      await t.page.click('[data-act="jtab"][data-arg="people"]');
      await t.waitFrames(2);
      const ch4Ppl = await t.page.textContent('#screen');
      t.expect(/Central Ave Club \(after 19:00\)/.test(ch4Ppl), 'Sal hangout hint shows late-evening club schedule');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W3-S5-04 world.places dry/unblocked invariant and zero duplicate lamps within 1.0 tile',
    viewports: ['desktop'],
    async run(t) {
      for (const ch of [1, 2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 600 });
        const check = await t.page.evaluate(() => {
          const gm = window.__vovApp.gm, w = gm.world, g = w.g;
          const blockingGround = new Set([5, 6, 8, 9]); // WATER, DEEP, ROCK, POOL
          const wetPlaces = [];
          for (const [name, p] of Object.entries(w.places)) {
            const gv = g[p.y * 60 + p.x];
            if (blockingGround.has(gv)) wetPlaces.push(`${name}@(${p.x},${p.y}):g=${gv}`);
            if (gm.bmap[p.y * 60 + p.x] >= 0) wetPlaces.push(`${name}@(${p.x},${p.y}):building`);
          }
          const dupLamps = [];
          for (let i = 0; i < w.lamps.length; i++) {
            for (let j = i + 1; j < w.lamps.length; j++) {
              const a = w.lamps[i], b = w.lamps[j];
              const d = Math.hypot(a.x - b.x, a.y - b.y);
              if (d < 1.0) dupLamps.push(`(${a.x},${a.y}) vs (${b.x},${b.y}) d=${d.toFixed(2)}`);
            }
          }
          return { placeCount: Object.keys(w.places).length, lampCount: w.lamps.length, wetPlaces, dupLamps };
        });
        t.expect(check.placeCount >= 18, `Ch ${ch}: inspected ${check.placeCount} world.places entries`);
        t.equal(check.wetPlaces.length, 0, `Ch ${ch}: every world.places entry satisfies !groundBlocks() and clears buildings (${check.wetPlaces.join(', ')})`);
        t.equal(check.dupLamps.length, 0, `Ch ${ch}: zero duplicate lamps within 1.0 tile (${check.dupLamps.join(', ')})`);
      }
    },
  },
];
