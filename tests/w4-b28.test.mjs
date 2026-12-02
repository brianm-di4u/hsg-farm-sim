// W4-B28 (wave 4, WF-3 character art; Owner Decision 164, rulings 8, 12 and 17): the portrait atlas and the townsfolk.
// W4-OD164-05: assets/px/32/portraits.png ships, packed by tools/pack-chars-px.py --native from six generated portrait
//   rows (one per chapter, the steward and the three named neighbours) in the approved Chapter 1-3 style: 48x64 busts in
//   a 6x4 grid, inside the WF-3 65 KB portrait budget. The Journal People slots (48x64) and the Dialogue slot (96x128 on
//   desktop, 48x64 on phones and in compact landscape, W4-B17 5ba391d) show the whole bust at a whole zoom (1x / 2x,
//   CD-WF5-04, CD-WF3-04) instead of the zoomed map sprite, so the face is drawn large again.
// W4-OD164-04: assets/px/32/chars-folk.png ships, the muted L3 passers-by packed by the same tool from generated walk
//   sheets, with rows per era (ruling 17): manifest.json eraRows lists each chapter's rows and a passer-by draws only a
//   row of its own chapter (look.era), its looks taken in turn, so each era has its own townsfolk.
// Every check reads state or pixels; nothing is random and nothing waits on time (rulings 9 and 13).
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chapter } from './helpers.mjs';

const GAME = new URL('../', import.meta.url);
const readJson = (p) => JSON.parse(fs.readFileSync(new URL(p, GAME), 'utf8'));
const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
const CHAPTERS = [1, 2, 3, 4, 5, 6];

// A portrait canvas against the person's atlas cell (column ch - 1, row slot - 1, the steward in row 3, read straight
// from the decoded portraits.png): the slot size, its CSS box, the whole zoom k = slot width / 48, and how many of the
// cell's opaque pixels land on the canvas as exact k x k blocks, bottom-aligned and centred as ui.js portrait() draws.
const BUST_PROBE = `(c) => {
  const sc = window.__vovScene, roster = sc.CHARACTER_ICONIC_TRAITS, id = c.dataset.pid, spec = roster[id];
  const atlas = sc.ART.imgs.get('portraits');
  const cs = getComputedStyle(c), r = c.getBoundingClientRect();
  const cssW = r.width - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const cssH = r.height - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const out = { id, w: c.width, h: c.height, cssW, cssH, atlas: !!atlas, opaque: 0, hit: 0, miss: 0 };
  if (!atlas || !spec) return out;
  const cell = document.createElement('canvas'); cell.width = 48; cell.height = 64;
  const g = cell.getContext('2d'); g.drawImage(atlas, (spec.ch - 1) * 48, (spec.slot ? spec.slot - 1 : 3) * 64, 48, 64, 0, 0, 48, 64);
  const s = g.getImageData(0, 0, 48, 64).data, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const k = Math.floor(Math.min(c.width / 48, c.height / 64)), x0 = (c.width - 48 * k) >> 1, y0 = c.height - 64 * k;
  out.k = k;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 48; x++) {
    const q = (y * 48 + x) * 4; if (s[q + 3] !== 255) continue;
    out.opaque++;
    let ok = true;
    for (let dy = 0; dy < k && ok; dy++) for (let dx = 0; dx < k && ok; dx++) {
      const p = ((y0 + y * k + dy) * c.width + x0 + x * k + dx) * 4;
      if (d[p] !== s[q] || d[p + 1] !== s[q + 1] || d[p + 2] !== s[q + 2] || d[p + 3] !== 255) ok = false;
    }
    if (ok) out.hit++; else out.miss++;
  }
  out.small = matchMedia('(max-width: 699px), (max-height: 500px)').matches;
  return out;
}`;
const probeAll = (t, sel) => t.page.$$eval(sel, (cs, src) => cs.map((c) => new Function(`return ${src}`)()(c)), BUST_PROBE);

export const tests = [
  {
    name: 'W4-OD164-05 the portrait atlas ships: 24 busts in 48x64 cells, packed from the generated rows, inside the 65 KB budget',
    node: true,
    async run(t) {
      const r = spawnSync(process.execPath, ['tools/check-pipeline.mjs', '--only', 'atlas_batches', '--json'], { cwd: fileURLToPath(GAME), encoding: 'utf8' });
      const gate = JSON.parse(r.stdout).gates[0];
      t.log(gate.notes.join(' | '));
      t.expect(gate.passed, `atlas_batches passes (${gate.failures.join('; ')})`);
      const pxm = readJson('art-src/px-manifest.json'), man = readJson('assets/px/manifest.json')['32'];
      const rec = pxm.assets.portraits, e = man.portraits;
      t.expect(rec && !(pxm.pending || {}).portraits, 'portraits moved from pending into assets');
      t.equal(rec.sources, CHAPTERS.map((c) => `portraits-ch${c}.png`), 'one generated row per chapter is recorded');
      t.equal([e && e.w, e && e.h, e && e.cell, e && e.grid], [288, 256, [48, 64], [6, 4]], 'manifest.json: 288x256, 48x64 cells in a 6x4 grid');
      const bytes = fs.statSync(new URL('assets/' + e.file, GAME)).size;
      t.expect(bytes <= 65 * 1024, `portraits.png ${(bytes / 1024).toFixed(1)} KB <= 65 KB (WF-3 portrait budget)`);
    },
  },
  {
    name: 'W4-OD164-05 every roster member has a full bust in its own cell, and the busts differ',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { time: 700 });
      await waitArt(t);
      await t.page.waitForFunction(() => window.__vovScene.ART.imgs.has('portraits'), null, { timeout: 15000 });
      const r = await t.page.evaluate(() => {
        const sc = window.__vovScene, roster = sc.CHARACTER_ICONIC_TRAITS, out = {};
        for (const id of Object.keys(roster)) {
          const b = sc.PA.portraitSprite(id);
          if (!b) { out[id] = null; continue; }
          const d = b.getContext('2d').getImageData(0, 0, b.width, b.height).data;
          let ink = 0, h = 0, top = -1, rowInk = 0;
          for (let i = 0; i < d.length; i += 4) {
            h = (h * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13 + d[i + 3]) | 0;
            if (d[i + 3] === 255) { ink++; const y = Math.floor(i / 4 / b.width); if (top < 0) top = y; if (y === b.height - 1) rowInk++; }
          }
          out[id] = { w: b.width, h: b.height, ink, hash: h, top, rowInk };
        }
        return out;
      });
      const ids = Object.keys(r);
      t.equal(ids.length, 24, 'the roster has 24 people');
      for (const id of ids) {
        const b = r[id];
        t.expect(b && b.w === 48 && b.h === 64, `${id}: a 48x64 bust (${JSON.stringify(b)})`);
        // a head-and-shoulders bust fills its cell: most of it is opaque, it reaches near the top, and the chest is cut
        // off by the cell's bottom edge (a wide opaque bottom row)
        t.expect(b && b.ink >= 1500 && b.top <= 12 && b.rowInk >= 24, `${id}: fills its cell (${b && b.ink} px, top row ${b && b.top}, ${b && b.rowInk} px on the bottom row)`);
      }
      t.equal(new Set(ids.map((id) => r[id] && r[id].hash)).size, 24, 'every bust is different');
    },
  },
  {
    name: 'W4-OD164-05 Dialogue and Journal People show the bust whole at 1x / 2x in the W4-B17 slots (desktop, 390x844, 844x390)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const sizes = t.vp.width >= 700 ? [[t.vp.width, t.vp.height, 'desktop']] : [[390, 844, 'portrait'], [844, 390, 'landscape']];
      for (const [width, height, label] of sizes) {
        await t.page.setViewportSize({ width, height });
        for (const ch of CHAPTERS) {
          await chapter(t, ch, { time: 700 });
          await waitArt(t);
          await t.page.waitForFunction(() => window.__vovScene.ART.imgs.has('portraits'), null, { timeout: 15000 });
          const npcs = await t.page.evaluate(() => Object.keys(window.__vovApp.gm.S.npcs));
          t.equal(npcs.length, 3, `${label} Ch ${ch}: three named neighbours (${npcs.join(', ')})`);
          for (const id of npcs) {
            await t.game('act', 'talk', id);
            await t.page.waitForSelector('.dialog .portrait');
            const [p] = await probeAll(t, '.dialog .portrait');
            const want = p.small ? '48x64' : '96x128';
            t.equal(`${p.w}x${p.h}/${Math.round(p.cssW * 100) / 100}x${Math.round(p.cssH * 100) / 100}`, `${want}/${want}`, `${label} Ch ${ch} ${id}: the Dialogue canvas is the W4-B17 slot, shown at its own size`);
            t.expect(p.k === (p.small ? 1 : 2) && p.opaque >= 1500 && p.miss === 0, `${label} Ch ${ch} ${id}: the whole bust at an exact ${p.small ? 1 : 2}x (${p.hit}/${p.opaque} px, ${p.miss} off)`);
            if (id === npcs[0]) await t.shot(`w4-b28-ch${ch}-dialogue-${label}`);
            await t.game('act', 'closeAll');
          }
          await t.game('scene', 'journal');
          await t.page.click('[data-act="jtab"][data-arg="people"]');
          await t.page.waitForSelector('canvas.pp');
          const pp = await probeAll(t, 'canvas.pp');
          t.equal(pp.length, 3, `${label} Ch ${ch}: Journal People lists the three neighbours`);
          t.expect(pp.every((p) => p.w === 48 && p.h === 64 && p.cssW === 48 && p.cssH === 64), `${label} Ch ${ch}: every Journal portrait is a 48x64 canvas in a 48x64 box`);
          t.expect(pp.every((p) => p.k === 1 && p.opaque >= 1500 && p.miss === 0), `${label} Ch ${ch}: every Journal portrait is its bust at exactly 1x (${pp.map((p) => `${p.id} ${p.hit}/${p.opaque}`).join(', ')})`);
          await t.shot(`w4-b28-ch${ch}-journal-people-${label}`);
          await t.game('act', 'closeAll');
        }
      }
    },
  },
  {
    name: 'W4-OD164-04 the townsfolk sheet ships muted, with rows per era, inside the overworld and cast budgets',
    node: true,
    async run(t) {
      const r = spawnSync(process.execPath, ['tools/check-pipeline.mjs', '--only', 'atlas_batches', '--json'], { cwd: fileURLToPath(GAME), encoding: 'utf8' });
      const gate = JSON.parse(r.stdout).gates[0];
      t.log(gate.notes.join(' | '));
      t.expect(gate.passed, `atlas_batches passes (${gate.failures.join('; ')})`);
      const pxm = readJson('art-src/px-manifest.json'), man = readJson('assets/px/manifest.json')['32'];
      const rec = pxm.assets['chars-folk'], e = man['chars-folk'];
      t.expect(rec && !(pxm.pending || {})['chars-folk'] && rec.muted === true, 'chars-folk moved from pending into assets, packed muted');
      const eras = {};
      rec.actors.forEach((a, i) => { (eras[a.ch] = eras[a.ch] || []).push(i); });
      t.equal(Object.keys(eras).map(Number), [2, 3, 4, 5, 6], 'every chapter with townsfolk (2-6) has its own rows');
      t.equal(e.eraRows, eras, 'manifest.json eraRows lists each chapter\'s rows');
      t.equal([e.rows, e.perDir, e.cell, e.tiredRow], [rec.actors.length, 13, [42, 63], undefined], 'one row per look, 13 cells per direction, no tired row');
      let ow = 0;
      for (const n of ['chars-ch1', 'chars-ch2', 'chars-ch3', 'chars-ch4', 'chars-ch5', 'chars-ch6', 'chars-folk']) ow += fs.statSync(new URL('assets/' + man[n].file, GAME)).size;
      const port = fs.statSync(new URL('assets/' + man.portraits.file, GAME)).size;
      t.expect(ow <= 320 * 1024, `overworld sheets ${(ow / 1024).toFixed(1)} KB <= 320 KB (Owner Decision 182)`);
      t.expect(ow + port <= 350 * 1024, `the cast ${((ow + port) / 1024).toFixed(1)} KB <= 350 KB (Owner Decision 182)`);
    },
  },
  {
    name: 'W4-OD164-04 passers-by draw whole muted cells of their own era\'s rows, their looks in turn, and never another era\'s',
    viewports: ['desktop'],
    async run(t) {
      for (const ch of [2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 660 });
        await waitArt(t);
        await t.page.waitForFunction(() => window.__vovScene.ART.imgs.has('chars-folk'), null, { timeout: 15000 });
        await t.game('act', 'clock', 0);
        await t.game('act', 'render');
        const r = await t.page.evaluate(() => {
          const sc = window.__vovScene, R = sc.R, PA = sc.PA, S = window.__vovApp.gm.S, man = ART_MANIFEST_PX['32'], e = man['chars-folk'];
          const out = { ch: S.ch, eraRows: e.eraRows, folk: [], maxS: 0, wrongEra: 0 };
          for (const w of (R.folk ? R.folk.list : [])) {
            const crop = sc.nativeCharCrop(w.id, w.look, 'down', 'walk1', man);
            const sp = PA.personSprite(w.id, w.look, 'down', 'walk1', 32);
            out.folk.push({ id: w.id, era: w.look.era, row: crop && crop.row, sheet: crop && crop.sheet, src: sp && sp.source });
            // the same passer-by placed in another era never draws one of this era's rows
            for (const other of [2, 3, 4, 5, 6]) if (other !== S.ch) { const c = sc.nativeCharCrop(w.id, { ...w.look, era: other }, 'down', 'walk1', man); if (c && (e.eraRows[S.ch] || []).includes(c.row)) out.wrongEra++; }
          }
          // every opaque pixel of the sheet stays in the L3 band (<= 42% S, outlines no darker than ~22% L; 0.43 and 0.2
          // allow for the 8-bit rounding of the packed colours)
          const im = sc.ART.imgs.get('chars-folk'), c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
          const g = c.getContext('2d'); g.drawImage(im, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data;
          let minL = 1;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 255) continue;
            const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2;
            const s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
            if (s > out.maxS) out.maxS = s;
            if (l < minL) minL = l;
          }
          out.minL = minL;
          return out;
        });
        t.log(JSON.stringify(r));
        const rows = r.eraRows[ch] || [];
        t.expect(r.folk.length >= 2, `Ch ${ch}: passers-by walk the streets (${r.folk.length})`);
        t.expect(r.folk.every((f) => f.era === ch && f.sheet === 'chars-folk' && f.src === 'wave3-atlas' && rows.includes(f.row)), `Ch ${ch}: every passer-by draws a chars-folk row of Chapter ${ch} [${rows}] (${r.folk.map((f) => `${f.id}:${f.row}`).join(' ')})`);
        t.equal(new Set(r.folk.map((f) => f.row)).size, Math.min(rows.length, r.folk.length), `Ch ${ch}: the era's looks are all used, in turn`);
        t.equal(r.wrongEra, 0, `Ch ${ch}: no passer-by draws a row of another era`);
        t.expect(r.maxS <= 0.43 && r.minL >= 0.2, `the sheet stays in the L3 band (max S ${r.maxS.toFixed(3)}, min L ${r.minL.toFixed(3)})`);
        await t.game('act', 'clock', null);
      }
    },
  },
  {
    name: 'W4-OD164-04 owner-look captures: the townsfolk of each era in town, desktop and 390x844 (Decision 94)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const vp = t.vp.width < 700 ? 'mobile' : 'desktop';
      for (const ch of [2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 660, weather: 'clear' });
        await waitArt(t);
        await t.page.waitForFunction(() => window.__vovScene.ART.imgs.has('chars-folk'), null, { timeout: 15000 });
        // pin the clock at the first moment (2.5 s steps) with at least two passers-by drawn, one near the player
        const T = await t.page.evaluate(() => {
          const R = window.__vovScene.R, pl = window.__vovApp.gm.S.player;
          for (let k = 0; k < 240; k++) {
            window.__game.act('clock', k * 2500); window.__game.act('render');
            const f = R.lastFolk || [];
            if (f.length >= 2 && f.some((w) => Math.abs(w.x - pl.x) < 6 && Math.abs(w.y - pl.y) < 4)) return k * 2500;
          }
          return 0;
        });
        await t.game('act', 'clock', T);
        await t.game('act', 'render');
        const n = await t.page.evaluate(() => (window.__vovScene.R.lastFolk || []).length);
        t.expect(n >= 2, `Ch ${ch}: passers-by are drawn (${n})`);
        await t.shot(`w4-b28-ch${ch}-townsfolk-${vp}`, { wait: false });
        await t.game('act', 'clock', null);
      }
    },
  },
];
