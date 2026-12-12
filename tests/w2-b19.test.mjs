// W2-B19-hotfix (wave-2 follow-up): fixes the second verifier and the first verifier asked for before re-audit.
// 1. Pre-wave saves no longer load with the player frozen on a tile wave 2 made solid (yard centerpieces
//    x=9..11 y=9..10 from W2-S3-01 / W1-S5-01, crossroads signposts from W2-S5-01).
// 2. Plaque and nook text (W2-S5-02, W1-S5-04, W2-S5-03; CD-WF0-05): unsupported history removed, citations on topic,
//    and no in-world sign quotes a source (USGS, the Park Service, the Encyclopedia of Arkansas) before it existed.
// 3. Orphan sprites (W2-P-N02 side effect, W3-S5-04 gate): the unused deco-* dressing and icon-basket/icon-key retired.
// 4. W3-B17 (W2-S5-01-R2, Owner Decision 154, STANDARDS ruling 5): a loaded player always lands on a tile walkable from the
//    farm door (not only one step from a solid tile), and no signpost walls off walkable ground (the bridgehead sign moved
//    from (21,12), where it closed the x=21 creek-bank strip in Ch 2-6, to (21,14)).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as D from '../src/js/sim/data.js';
import * as sim from '../src/js/sim/sim.js';
import { W as MW, H as MH } from '../src/js/sim/world.js';
import { chapter, holdKey } from './helpers.mjs';

const FACTS = JSON.parse(fs.readFileSync(new URL('../data/facts.json', import.meta.url), 'utf8')).facts;
const FACT = Object.fromEntries(FACTS.map((f) => [f.id, f]));
// A fact that quotes a source by name, and the first chapter whose year is after that source existed and is
// clear of the frontier/gilded eras (Ch 4, 1931: the Park Service dates from 1916; the Encyclopedia is present-day).
const SOURCE_FROM_CH = [[/\bUSGS says\b/, 4], [/\bNational Park Service says\b/, 4], [/\bEncyclopedia of Arkansas calls\b/, 6]];
const sourceCh = (id) => Math.max(1, ...SOURCE_FROM_CH.filter(([re]) => re.test(FACT[id]?.text || '')).map(([, ch]) => ch));
// Every in-world sign a chapter shows: building plaques, the five nooks and the hot-springs slope sign.
function signs(ch) {
  const out = Object.entries(D.BUILDING_PLAQUES[ch] || {}).map(([id, p]) => ({ where: `Ch ${ch} plaque ${id}`, ...p }));
  for (const k of Object.keys(D.NOOK_PLAQUES)) { const n = D.nookPlaque(ch, k); if (n) out.push({ where: `Ch ${ch} nook ${k}`, ...n }); }
  out.push({ where: `Ch ${ch} spring sign`, note: '', facts: D.springFactsFor(ch) });
  return out;
}

// A save as the wave-base build wrote it (v1, without the fields wave 2 added), with the player on tile (x, y).
async function baseSaveAt(t, ch, x, y, seed) {
  await chapter(t, ch, { seed });
  const st = await t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovApp.gm.S)));
  for (const k of ['chronicle', 'ripples', 'ripplePeriod', 'springDraws', 'standStock']) delete st[k];
  st.player = { ...st.player, x: x + 0.5, y: y + 0.9, face: 'down', moving: false };
  return JSON.stringify({ v: 1, savedAt: 0, state: st });
}

// 4-way flood over unblocked tiles from the farm door (row 0 is out of the player's reach), in Node against the sources.
function floodFromDoor(gm, wall) {
  const d = gm.world.places.farmDoor, seen = new Uint8Array(MW * MH), q = [d.y * MW + d.x];
  seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop(), x = i % MW, y = (i - x) / MW;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (ny < 1 || wall(nx, ny) || seen[ny * MW + nx]) continue;
      seen[ny * MW + nx] = 1; q.push(ny * MW + nx);
    }
  }
  return seen;
}
// The same flood in the running page, through the game's own collision, and the tile the player stands on.
const landing = (t) => t.page.evaluate(() => {
  const gm = window.__vovApp.gm, { W, H } = gm.world, blk = (x, y) => window.__game.act('blocked', x, y);
  const d = gm.world.places.farmDoor, seen = new Uint8Array(W * H), q = [d.y * W + d.x];
  seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop(), x = i % W, y = (i - x) / W;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (ny < 1 || blk(nx, ny) || seen[ny * W + nx]) continue;
      seen[ny * W + nx] = 1; q.push(ny * W + nx);
    }
  }
  const p = gm.S.player, tx = Math.floor(p.x), ty = Math.floor(p.y - 0.1);
  const strip = [7, 8, 9, 10, 11].every((y) => seen[y * W + 21]);
  return { x: p.x, y: p.y, tx, ty, reach: !!seen[ty * W + tx], strip };
});
// Save fields a load must leave alone (everything but the position, the clock and the fields attach() fills in).
const KEPT = ['ch', 'seed', 'day', 'totalDays', 'money', 'energy', 'inv', 'chest', 'jug', 'objs', 'crops', 'soil', 'forage', 'quests', 'almanac', 'flags', 'bin', 'cstats', 'stats', 'chaptersReached'];
const kept = (S) => JSON.stringify(KEPT.map((k) => S[k]));

export const tests = [
  {
    name: 'W3-B17 pre-wave saves at the bridgehead, the creek mouth and the Maple-Leaf Oak land on a tile walkable from the farm door',
    async run(t) {
      // Seed 24 is a Ch 5 game whose trees close the (20..21,33) creek-mouth island; on seed 7 trees close the Maple-Leaf
      // Oak clearing round (16,3) in Ch 2 and Ch 5. The old nearest-free-tile rule left the player sealed in all of these.
      const cases = [
        { ch: 2, x: 21, y: 12, what: 'Ch 2 old bridgehead signpost tile' },
        { ch: 4, x: 21, y: 12, what: 'Ch 4 old bridgehead signpost tile' },
        { ch: 2, x: 21, y: 9, what: 'Ch 2 x=21 creek-bank strip' },
        { ch: 5, x: 22, y: 33, seed: 24, what: 'Ch 5 creek mouth', moves: true, viaTitle: true },
        { ch: 5, x: 21, y: 33, seed: 24, what: 'Ch 5 creek-mouth island (walkable, cut off)', moves: true },
        { ch: 2, x: 16, y: 3, what: 'Ch 2 Maple-Leaf Oak marker', moves: true },
        { ch: 5, x: 16, y: 3, what: 'Ch 5 Maple-Leaf Oak marker', moves: true },
        { ch: 2, x: 4, y: 13, what: 'Ch 2 wake tile (4,13)' },
      ];
      for (const c of cases) {
        const raw = await baseSaveAt(t, c.ch, c.x, c.y, c.seed);
        if (c.viaTitle) {
          // Through the title's Continue, the way a player meets it.
          await t.page.evaluate((r) => localStorage.setItem('vov-farm-save', r), raw);
          await t.reload();
          await t.page.click('[data-act="continue"]');
          await t.game('pause');
        } else {
          // Load and read the state in one page turn, before any tick, so the comparison sees only what loading did.
          const r = await t.page.evaluate((s) => ({ ok: window.__game.act('loadRaw', s), S: JSON.parse(JSON.stringify(window.__vovApp.gm.S)) }), raw);
          t.equal(r.ok, true, `${c.what}: save loads`);
          t.equal(kept(r.S), kept(JSON.parse(raw).state), `${c.what}: the rest of the save is unchanged`);
        }
        const L = await landing(t);
        const moved = Math.hypot(L.x - (c.x + 0.5), L.y - (c.y + 0.9));
        t.expect(L.reach, `${c.what}: lands on (${L.tx},${L.ty}), ${moved.toFixed(2)} tiles away, walkable from the farm door`);
        if (c.moves) t.expect(moved > 0, `${c.what}: the player leaves the sealed tile (moved ${moved.toFixed(2)})`);
        else t.expect(moved === 0, `${c.what}: a player already connected to the farm is not moved (moved ${moved.toFixed(2)})`);
      }
      // The gameplay spawn point is unchanged.
      const p = sim.newGame({ seed: 7, era: 2 }).S.player;
      t.equal(`${p.x},${p.y}`, '4.5,13.9', 'new games still start at (4.5,13.9)');
    },
  },
  {
    name: 'W3-B17 no signpost walls off walkable ground; forage on the farm and creek banks is reachable from the farm door',
    viewports: ['desktop'],
    async run(t) {
      // a) In the running build: the bridgehead sign stands at (21,14) and the x=21 strip is open in Ch 2-6.
      for (let ch = 2; ch <= 6; ch++) {
        await chapter(t, ch);
        const L = await landing(t);
        t.expect(L.strip, `Ch ${ch}: the x=21 creek-bank strip (21,7..11) is walkable from the farm door`);
        t.equal(await t.game('act', 'blocked', 21, 12), false, `Ch ${ch}: (21,12) is open ground again`);
        t.equal((await t.game('act', 'objAt', 21, 14))?.k, 'bridgehead', `Ch ${ch}: the Farm Bridgehead sign stands at (21,14)`);
      }
      // b) Over many new games (sources, in Node): the ground the farm door reaches is the same with and without the fixed
      //    props (signposts, yard, bin, fund), apart from the prop tiles themselves. The pen fence and trough stay: the pen
      //    is closed by design. Days 0..21 include three weekly ridge-rock spawns.
      const KEEP = new Set(['pen', 'trough']);
      const CLEAR = new Set(['tree', 'stump', 'rock', 'outcrop', 'crystal']);
      const lost = [], farForage = [], toolForage = [];
      let forage = 0;
      for (let ch = 1; ch <= 6; ch++) for (let seed = 1; seed <= 12; seed++) {
        const gm = sim.newGame({ seed, era: ch });
        for (let day = 0; day < 22; day++) {
          if (day) sim.sleep(gm);
          const blk = (x, y) => sim.blocked(gm, x, y);
          const withProps = floodFromDoor(gm, blk);
          const fixed = gm.fixed;
          gm.fixed = Object.fromEntries(Object.entries(fixed).filter(([, f]) => KEEP.has(f.t)));
          const noProps = floodFromDoor(gm, blk);
          gm.fixed = fixed;
          for (let i = 0; i < MW * MH; i++) {
            const k = `${i % MW},${(i - (i % MW)) / MW}`;
            if (noProps[i] && !withProps[i] && !fixed[k]) lost.push(`Ch ${ch} seed ${seed} day ${day} (${k})`);
          }
          // c) Today's forage: on the farm and creek banks (y >= 7) it is walkable from the door as the map stands. On the
          //    wooded ridge (y <= 6) it may sit behind trees and rocks, which the axe and pick clear, but never behind a prop.
          const clearable = (x, y) => { const o = gm.S.objs[`${x},${y}`]; return !gm.fixed[`${x},${y}`] && !!o && CLEAR.has(o.t) && (o.hp ?? 0) < 99; };
          const withTools = floodFromDoor(gm, (x, y) => blk(x, y) && !clearable(x, y));
          for (const k of Object.keys(gm.S.forage)) {
            const [x, y] = k.split(',').map(Number);
            forage++;
            if (y >= 7 && !withProps[y * MW + x]) farForage.push(`Ch ${ch} seed ${seed} day ${day} (${k})`);
            if (!withTools[y * MW + x]) toolForage.push(`Ch ${ch} seed ${seed} day ${day} (${k})`);
          }
        }
      }
      t.equal(lost.slice(0, 12).join('; '), '', `no signpost or other prop closes off walkable ground (6 chapters x 12 seeds x 22 days; ${lost.length} tile-days lost)`);
      t.equal(farForage.slice(0, 12).join('; '), '', `every farm and creek-bank forage tile is walkable from the farm door (${forage} forage tiles; ${farForage.length} out of reach)`);
      t.equal(toolForage.slice(0, 12).join('; '), '', `every forage tile is reachable from the farm door once trees and rocks are cleared (${toolForage.length} out of reach)`);
    },
  },
  {
    name: 'W2-B19 pre-wave save standing on a now-solid tile loads free to walk',
    async run(t) {
      const cases = [
        { ch: 2, x: 10, y: 9, what: 'Ch 2 yard wagon' },
        { ch: 2, x: 11, y: 10, what: 'Ch 2 yard wagon (corner)' },
        { ch: 2, x: 21, y: 14, what: 'Ch 2 bridgehead signpost (at (21,14) since W3-B17)' },
        { ch: 2, x: 38, y: 12, what: 'Ch 2 ridge-trail signpost' },
        { ch: 3, x: 36, y: 26, what: 'Ch 3 south-spur signpost' },
        { ch: 5, x: 9, y: 9, what: 'Ch 5 yard tractor' },
      ];
      for (const c of cases) {
        const raw = await baseSaveAt(t, c.ch, c.x, c.y);
        t.equal(await t.game('act', 'blocked', c.x, c.y), true, `${c.what}: (${c.x},${c.y}) is solid on this build`);
        // Through the title's Continue, the way a player meets it.
        await t.page.evaluate((r) => localStorage.setItem('vov-farm-save', r), raw);
        await t.reload();
        await t.page.click('[data-act="continue"]');
        await t.game('pause');
        let s = await t.state();
        t.equal(s.ch, c.ch, `${c.what}: save loaded`);
        const moved = Math.hypot(s.player.x - (c.x + 0.5), s.player.y - (c.y + 0.9));
        t.expect(moved > 0 && moved <= 2.3, `${c.what}: player moved to a nearby free tile (${s.player.tx},${s.player.ty}, ${moved.toFixed(2)} tiles)`);
        t.equal(await t.game('act', 'blocked', s.player.tx, s.player.ty), false, `${c.what}: player tile (${s.player.tx},${s.player.ty}) is walkable`);
        // Walk: each arrow held 40 ticks; the player must get away in at least one direction.
        let best = 0;
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
          const a = await t.state();
          await holdKey(t, k, 40);
          const b = await t.state();
          best = Math.max(best, Math.hypot(b.player.x - a.player.x, b.player.y - a.player.y));
        }
        t.expect(best >= 1, `${c.what}: player walks away after load (best ${best.toFixed(2)} tiles in 40 ticks)`);
      }
    },
  },
  {
    name: 'W2-B19 a save on a free tile loads exactly where it was',
    async run(t) {
      // The lane just below the yard, a farm tile and the Day-1 gate: unstick must not touch a player who already fits.
      for (const [ch, x, y] of [[2, 10, 12], [4, 8, 13], [1, 4, 14]]) {
        const raw = await baseSaveAt(t, ch, x, y);
        t.equal(await t.game('act', 'blocked', x, y), false, `Ch ${ch} (${x},${y}) is walkable`);
        t.equal(await t.game('act', 'loadRaw', raw), true, `Ch ${ch} save loads`);
        const s = await t.state();
        t.equal(s.player.x, x + 0.5, `Ch ${ch} player x unchanged`);
        t.equal(s.player.y, y + 0.9, `Ch ${ch} player y unchanged`);
      }
    },
  },
  {
    name: 'W2-B19 plaques and nooks: no source quoted before it existed, corrected notes and citations pinned',
    viewports: ['desktop'],
    async run(t) {
      // a) No in-world sign quotes USGS / the Park Service before Ch 4, or the Encyclopedia of Arkansas before Ch 6.
      let attributed = 0;
      for (let ch = 1; ch <= 6; ch++) {
        for (const sg of signs(ch)) for (const id of sg.facts) {
          if (sourceCh(id) > 1) attributed++;
          t.expect(ch >= sourceCh(id), `${sg.where}: ${id} quotes a source that did not exist in Ch ${ch} ("${FACT[id]?.text}")`);
        }
      }
      t.expect(attributed > 0, `the attributed facts still show where they fit (${attributed} sign citations from Ch 4/6)`);
      // b) The corrected notes no longer state the unsupported history, and their citations stay on topic.
      const P = D.BUILDING_PLAQUES;
      t.expect(!/fire|rebuil/i.test(P[4].bath4.note) && /1890s/.test(P[4].bath4.note), `Ch 4 Hale note: built in the early 1890s, not rebuilt after the fire ("${P[4].bath4.note}")`);
      t.expect(!/gristmill|settlement/i.test(P[3].mill.note), `Ch 3 mill note claims no historical gristmill ("${P[3].mill.note}")`);
      const pinned = {
        '2.stage': ['f-percival', 'f-belding'], '2.bath1': ['f-reservation'],
        '3.mill': ['f-calfait'], '3.bath3': ['f-143', 'f-temp-1804'], '3.bath4': ['f-yellowstone'], '3.bathhouse': ['f-great-american-spa', 'f-malvern-rail'],
        '4.bath4': ['f-lamar', 'f-buckstaff'], '4.club': ['f-great-american-spa'], '4.radio': ['f-arlington-1875'],
      };
      for (const [k, want] of Object.entries(pinned)) {
        const [ch, id] = k.split('.');
        t.equal(JSON.stringify(P[ch][id].facts), JSON.stringify(want), `Ch ${ch} ${id} cites ${want.join(', ')}`);
      }
      const offTopic = [['2.stage', 'f-capital-1862'], ['2.stage', 'f-prudhomme'], ['3.mill', 'f-prudhomme'], ['4.club', 'f-white-stockings'], ['4.radio', 'f-lamar']];
      for (const [k, id] of offTopic) { const [ch, b] = k.split('.'); t.expect(!P[ch][b].facts.includes(id), `Ch ${ch} ${b} no longer cites the off-topic ${id}`); }
      // c) Every fact a plaque or nook dropped is still collectable somewhere (Almanac X/84 stays reachable).
      const used = new Set();
      for (let ch = 1; ch <= 6; ch++) {
        for (const sg of signs(ch)) sg.facts.forEach((id) => used.add(id));
        const C = D.CHAPTERS[ch];
        [...(C.introFacts || []), ...(C.closing || [])].forEach((id) => used.add(id));
      }
      for (const q of D.QUESTS) (q.facts || []).forEach((id) => used.add(id));
      for (const p of Object.values(D.PEOPLE)) for (const l of p.lines || []) [l.fact, l.ref].filter(Boolean).forEach((id) => used.add(id));
      for (const id of ['f-fire-1913', 'f-shingle-ban', 'f-white-stockings', 'f-capital-1862', 'f-prudhomme', 'f-garland-county', 'f-47-springs', 'f-700000', 'f-first-reservation']) {
        t.expect(used.has(id), `${id} is still shown somewhere in the game`);
      }

      // d) In the game: the 1807 vent and the 1871 slope sign quote no agency; Ch 4 and Ch 6 do.
      const readAt = async (ch, x, y, face) => {
        await chapter(t, ch, { at: 'springs', time: 600 });
        await t.game('act', 'teleport', x, y, face);
        await t.game('act', 'interact');
        const s = await t.state();
        await t.game('act', 'closeAll');
        return s;
      };
      let s = await readAt(1, 55, 11, 'right');
      t.equal(s.modal, 'sign', 'Ch 1 East Upper Vent opens its marker');
      t.expect(!s.almanacIds.includes('f-47-springs'), 'Ch 1 East Upper Vent does not log the USGS count');
      s = await readAt(6, 55, 11, 'right');
      t.expect(s.almanacIds.includes('f-47-springs') && s.almanacIds.includes('f-143'), 'Ch 6 East Upper Vent logs f-143 and the USGS f-47-springs');
      s = await readAt(2, 51, 13, 'up');
      t.expect(s.almanacIds.includes('f-143') && !s.almanacIds.includes('f-700000'), 'Ch 2 slope sign logs f-143 but not the Park Service f-700000');
      s = await readAt(4, 51, 13, 'up');
      t.expect(s.almanacIds.includes('f-700000'), 'Ch 4 slope sign logs the Park Service f-700000');
    },
  },
  {
    name: 'W2-B19 orphan sprites retired: only the pack-time strip parents remain unreferenced at runtime',
    viewports: ['desktop'],
    async run(t) {
      const game = new URL('../', import.meta.url);
      const RETIRED = ['deco-barrow', 'deco-flowers', 'deco-milkcans', 'deco-plow', 'deco-rowboat', 'icon-basket', 'icon-key'];
      const man = JSON.parse(fs.readFileSync(new URL('assets/px/manifest.json', game), 'utf8'))['32'];
      const pxMan = JSON.parse(fs.readFileSync(new URL('art-src/px-manifest.json', game), 'utf8')).assets;
      for (const n of RETIRED) {
        t.expect(!fs.existsSync(new URL(`assets/px/32/${n}.png`, game)) && !man[n] && !pxMan[n], `${n} is gone from assets/px/32, manifest.json and art-src/px-manifest.json`);
      }
      // check-pipeline: parity holds, and every PNG still flagged unreferenced is a STRIPS cell pack-px.py builds from.
      const { spawnSync } = await import('node:child_process');
      const r = spawnSync(process.execPath, ['tools/check-pipeline.mjs', '--only', 'orphans,px32_parity', '--json'], { cwd: fileURLToPath(game), encoding: 'utf8' });
      const gates = Object.fromEntries(JSON.parse(r.stdout).gates.map((g) => [g.id, g]));
      t.expect(gates.px32_parity.passed, `px32_parity passes (${gates.px32_parity.failures.join('; ')})`);
      const left = ((gates.orphans.failures[0] || '').split(': ')[1] || '').split(', ').filter(Boolean);
      const pack = fs.readFileSync(new URL('tools/pack-px.py', game), 'utf8');
      const strips = (pack.match(/^STRIPS = \{[\s\S]*?\}\s*(#.*)?$/m) || [''])[0];
      t.expect(left.length <= 2, `at most 2 unreferenced PNGs left (was 9; wave base 6): ${left.join(', ') || 'none'}`);
      for (const n of left) t.expect(strips.includes(`'${n}'`), `${n} is a pack-time STRIPS parent in tools/pack-px.py`);
      // The running game's manifest no longer lists them.
      const live = await t.page.evaluate(() => Object.keys(ART_MANIFEST_PX['32']));
      for (const n of RETIRED) t.expect(!live.includes(n), `${n} not in the built page's ART_MANIFEST_PX`);
    },
  },
];
