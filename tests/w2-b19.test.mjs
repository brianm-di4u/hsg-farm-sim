// W2-B19-hotfix (wave-2 follow-up): fixes the second verifier and the first verifier asked for before re-audit.
// 1. Pre-wave saves no longer load with the player frozen on a tile wave 2 made solid (yard centerpieces
//    x=9..11 y=9..10 from W2-S3-01 / W1-S5-01, crossroads signposts from W2-S5-01).
// 2. Plaque and nook text (W2-S5-02, W1-S5-04, W2-S5-03; CD-WF0-05): unsupported history removed, citations on topic,
//    and no in-world sign quotes a source (USGS, the Park Service, the Encyclopedia of Arkansas) before it existed.
// 3. Orphan sprites (W2-P-N02 side effect, W3-S5-04 gate): the unused deco-* dressing and icon-basket/icon-key retired.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as D from '../src/js/sim/data.js';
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
async function baseSaveAt(t, ch, x, y) {
  await chapter(t, ch);
  const st = await t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovApp.gm.S)));
  for (const k of ['chronicle', 'ripples', 'ripplePeriod', 'springDraws', 'standStock']) delete st[k];
  st.player = { ...st.player, x: x + 0.5, y: y + 0.9, face: 'down', moving: false };
  return JSON.stringify({ v: 1, savedAt: 0, state: st });
}

export const tests = [
  {
    name: 'W2-B19 pre-wave save standing on a now-solid tile loads free to walk',
    async run(t) {
      const cases = [
        { ch: 2, x: 10, y: 9, what: 'Ch 2 yard wagon' },
        { ch: 2, x: 11, y: 10, what: 'Ch 2 yard wagon (corner)' },
        { ch: 2, x: 21, y: 12, what: 'Ch 2 bridgehead signpost' },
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
