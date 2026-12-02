// W3-B19 (wave 3, WF-3 wave-2 art carry-overs, Owner Decisions 150, 152, 153):
// W3-S5-04-R2 the deco-rocks / deco-bush strip parents live in art-src/px-parents/ and the orphan gate passes.
// W3-S2-05-R2 snow-day buildings: snow only inside each sprite's declared roof outline (px-manifest roof_outlines).
// W3-P-HYD-01 the street hydrant regenerated from an image model (closes the CD-WF3-07 interim exception).
import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const GAME = new URL('../', import.meta.url);
const readJson = (p) => JSON.parse(fs.readFileSync(new URL(p, GAME), 'utf8'));
// RGBA pixels of PNGs under the repo, decoded in the page (relative to index.html).
const PIXELS = async (paths) => {
  const load = (p) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = p; });
  const out = {};
  for (const p of paths) {
    const im = await load(p);
    if (!im) { out[p] = null; continue; }
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    out[p] = { w: c.width, h: c.height, d: Array.from(g.getImageData(0, 0, c.width, c.height).data) };
  }
  return out;
};

export const tests = [
  {
    name: 'W3-S5-04-R2 strip parents moved to art-src/px-parents: never shipped, strips still built from them, orphan gate passes',
    viewports: ['desktop'],
    async run(t) {
      const parents = ['deco-rocks', 'deco-bush'];
      const man = readJson('assets/px/manifest.json')['32'];
      const pxMan = readJson('art-src/px-manifest.json');
      for (const n of parents) {
        t.expect(fs.existsSync(new URL(`art-src/px-parents/${n}.png`, GAME)), `${n}.png lives in art-src/px-parents/`);
        t.expect(!fs.existsSync(new URL(`assets/px/32/${n}.png`, GAME)), `${n}.png is not shipped in assets/px/32/`);
        t.expect(!man[n], `${n} is not in the runtime manifest`);
        t.expect(!pxMan.assets[n] && pxMan.strip_parents?.[n]?.file === `art-src/px-parents/${n}.png`, `${n} is recorded under px-manifest strip_parents, not assets`);
      }
      // git tracks them although art-src/**/*.png is ignored (the .gitignore exception keeps new parents tracked too).
      const ign = spawnSync('git', ['check-ignore', '-q', 'art-src/px-parents/deco-rocks.png'], { cwd: fileURLToPath(GAME) });
      t.equal(ign.status, 1, 'art-src/px-parents/*.png is not git-ignored');
      // pack-px.py reads the parents there.
      const pack = fs.readFileSync(new URL('tools/pack-px.py', GAME), 'utf8');
      t.expect(/PARENTS_DIR = os\.path\.join\(GAME, 'art-src', 'px-parents'\)/.test(pack) && /STRIP_PARENTS = \{'deco-rocks', 'deco-bush'\}/.test(pack), 'pack-px.py loads the STRIPS parents from art-src/px-parents/');
      // Gates: no orphan PNG left, parity holds.
      const r = spawnSync(process.execPath, ['tools/check-pipeline.mjs', '--only', 'orphans,px32_parity', '--json'], { cwd: fileURLToPath(GAME), encoding: 'utf8' });
      const gates = Object.fromEntries(JSON.parse(r.stdout).gates.map((g) => [g.id, g]));
      t.expect(gates.orphans.passed, `check-pipeline orphan gate passes (${gates.orphans.failures.join('; ')})`);
      t.expect(gates.px32_parity.passed, `check-pipeline px32_parity passes (${gates.px32_parity.failures.join('; ')})`);
      // The strips still carry the parents' pixels: rock-v cell 2 is deco-rocks, bush-v cell 2 is deco-bush (bottom-centred).
      const px = await t.page.evaluate(async (fn) => (0, eval)(fn)(['art-src/px-parents/deco-rocks.png', 'art-src/px-parents/deco-bush.png', 'assets/px/32/rock-v.png', 'assets/px/32/bush-v.png']), PIXELS.toString());
      const cellMatches = (stripP, parentP, n) => {
        const s = px[stripP], p = px[parentP];
        if (!s || !p) return false;
        const cw = s.w / n, x0 = cw + Math.floor((cw - p.w) / 2), y0 = s.h - p.h;
        for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) for (let k = 0; k < 4; k++) {
          if (s.d[((y0 + y) * s.w + x0 + x) * 4 + k] !== p.d[(y * p.w + x) * 4 + k]) return false;
        }
        return true;
      };
      t.expect(cellMatches('assets/px/32/rock-v.png', 'art-src/px-parents/deco-rocks.png', 3), 'rock-v cell 2 is the deco-rocks parent, pixel for pixel');
      t.expect(cellMatches('assets/px/32/bush-v.png', 'art-src/px-parents/deco-bush.png', 2), 'bush-v cell 2 is the deco-bush parent, pixel for pixel');
      // The built page no longer lists them.
      const live = await t.page.evaluate(() => Object.keys(ART_MANIFEST_PX['32']));
      for (const n of parents) t.expect(!live.includes(n), `${n} not in the built page's ART_MANIFEST_PX`);
    },
  },
  {
    name: 'W3-S2-05-R2 snow-day buildings: snow only inside each declared roof outline, summer sprites and windows unchanged',
    viewports: ['desktop'],
    async run(t) {
      const man = readJson('assets/px/manifest.json')['32'];
      const pxMan = readJson('art-src/px-manifest.json');
      const outlines = pxMan.roof_outlines || {};
      const blds = Object.keys(man).filter((n) => n.startsWith('bld-') && !n.endsWith('-snow')).sort();
      t.expect(blds.length >= 54, `${blds.length} building sprites`);
      // Each building has a snow variant and an outline (its own, or its remap parent's).
      const outlineOf = (n) => outlines[n] || outlines[pxMan.assets[n]?.derived_from];
      for (const n of blds) {
        t.expect(!!man[n + '-snow'], `${n}-snow exists`);
        t.expect(!!outlineOf(n), `${n} has a roof outline in px-manifest roof_outlines`);
      }
      // Summer sprites are byte-identical to 4dbdf6c, the commit W3-B19 started from (only the -snow files were regenerated).
      // A remap added since (W4-B23's bld-hut-b, W6-S4-06) is a new file, not a changed one: added files are left out.
      const base = spawnSync('git', ['rev-parse', '--verify', '-q', '4dbdf6c^{commit}'], { cwd: fileURLToPath(GAME), encoding: 'utf8' }).stdout.trim();
      if (base) {
        const changed = spawnSync('git', ['diff', '--name-only', '--diff-filter=a', base, '--', 'assets/px/32/'], { cwd: fileURLToPath(GAME), encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
        const summer = changed.filter((f) => /\/bld-[^/]+\.png$/.test(f) && !f.endsWith('-snow.png'));
        t.equal(summer.length, 0, `no summer bld-* sprite changed since 4dbdf6c (${summer.join(', ')})`);
      }
      // The pixel test, in the page: the same even-odd rule as tools/pack-px.py point_in_poly, on pixel centres.
      const meta = await t.page.evaluate(() => window.__vovScene.PA.BUILDING_META);
      const res = await t.page.evaluate(async ({ fn, blds, outlines, meta, parents }) => {
        const SP = await (0, eval)(fn)(blds.flatMap((n) => [`assets/px/32/${n}.png`, `assets/px/32/${n}-snow.png`]));
        const inPoly = (px, py, poly) => {
          let inside = false;
          for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const [xi, yi] = poly[i], [xj, yj] = poly[j];
            if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
          }
          return inside;
        };
        const out = {};
        for (const n of blds) {
          const a = SP[`assets/px/32/${n}.png`], b = SP[`assets/px/32/${n}-snow.png`];
          const o = outlines[n] || outlines[parents[n]];
          if (!a || !b || !o) { out[n] = { missing: true }; continue; }
          const roof = (x, y) => o.in.some((p) => inPoly(x + 0.5, y + 0.5, p)) && !(o.out || []).some((p) => inPoly(x + 0.5, y + 0.5, p));
          let outside = 0, alpha = 0, roofN = 0, roofSnow = 0;
          for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
            const i = (y * a.w + x) * 4;
            const diff = a.d[i] !== b.d[i] || a.d[i + 1] !== b.d[i + 1] || a.d[i + 2] !== b.d[i + 2];
            if (a.d[i + 3] !== b.d[i + 3]) alpha++;
            const r = roof(x, y);
            if (diff && !r) outside++;
            if (r && a.d[i + 3]) { roofN++; if (diff) roofSnow++; }
          }
          const m = meta[n] || meta[n.replace(/-[bc]$/, '')];
          const winChanged = (m?.windows || []).filter(([fx, fy]) => { const i = (Math.floor(fy * a.h) * a.w + Math.floor(fx * a.w)) * 4; return [0, 1, 2, 3].some((k) => a.d[i + k] !== b.d[i + k]); }).length;
          out[n] = { size: a.w === b.w && a.h === b.h, outside, alpha, cover: roofN ? +(roofSnow / roofN).toFixed(3) : 0, winChanged };
        }
        return out;
      }, { fn: PIXELS.toString(), blds, outlines, meta, parents: Object.fromEntries(blds.map((n) => [n, pxMan.assets[n]?.derived_from])) });
      for (const n of blds) {
        const r = res[n];
        t.expect(r && !r.missing, `${n} and ${n}-snow decode with an outline`);
        if (!r || r.missing) continue;
        t.expect(r.size, `${n}-snow keeps the summer footprint`);
        t.equal(r.outside, 0, `${n}-snow: no pixel changed outside the roof outline`);
        t.equal(r.alpha, 0, `${n}-snow: silhouette (alpha) unchanged`);
        t.expect(r.cover >= 0.6, `${n}-snow: snow covers the roof (${r.cover} of the roof's opaque pixels)`);
        t.equal(r.winChanged, 0, `${n}-snow: every BUILDING_META window anchor keeps its summer pixel`);
      }
      // Tooling: the snow-only pack mode exists and refuses a building without an outline.
      const pack = fs.readFileSync(new URL('tools/pack-px.py', GAME), 'utf8');
      t.expect(pack.includes("ap.add_argument('--snow'") && pack.includes('def roof_mask(') && !pack.includes('snow_zone'), 'pack-px.py has the --snow mode and roof_mask, and no snow_zone band');
    },
  },
  {
    name: 'W3-P-HYD-01 street-hydrant regenerated from an image model: px-gen origin, prompt recorded, 16x22, <= 45% S',
    viewports: ['desktop'],
    async run(t) {
      const rec = readJson('art-src/px-manifest.json').assets['street-hydrant'];
      t.equal(rec.origin, 'px-gen', 'street-hydrant origin is px-gen again (CD-WF3-07 interim exception closed, Owner Decision 152)');
      const prompts = fs.readFileSync(new URL(rec.prompts || 'art-src/px-prompts/batch-13.md', GAME), 'utf8');
      t.expect(/`street-hydrant\.png` \(shipped/.test(prompts) && prompts.includes('fire hydrant'), `its prompt is recorded in ${rec.prompts}`);
      // Not the W2-B18 painted repack any more.
      // SHA-256 of the repack at 4dbdf6c, recorded so a shallow clone (CI) needs no git history.
      const OLD_SHA256 = '7b854732d8727c33cece34969724084ef1e648ba562e80ddb9b455f176f7e5e8';
      const cur = fs.readFileSync(new URL('assets/px/32/street-hydrant.png', GAME));
      t.expect(crypto.createHash('sha256').update(cur).digest('hex') !== OLD_SHA256, 'street-hydrant.png differs from the painted repack it replaces');
      const px = await t.page.evaluate(async (fn) => (0, eval)(fn)(['assets/px/32/street-hydrant.png']), PIXELS.toString());
      const s = px['assets/px/32/street-hydrant.png'];
      t.expect(s && s.w === 16 && s.h === 22, `street-hydrant is 16x22 (${s && s.w}x${s && s.h})`);
      let satMax = 0, red = 0, n = 0;
      for (let i = 0; i < s.d.length; i += 4) {
        if (!s.d[i + 3]) continue;
        n++;
        const r = s.d[i] / 255, g = s.d[i + 1] / 255, b = s.d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
        satMax = Math.max(satMax, mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)));
        if (r > g + 0.04 && r > b + 0.04) red++;
      }
      t.expect(satMax <= 0.45, `street-hydrant saturation <= 45% S (${satMax.toFixed(3)})`);
      t.expect(red / n >= 0.4, `it still reads as a red hydrant (${(red / n).toFixed(2)} of its pixels red)`);
      const r = spawnSync(process.execPath, ['tools/check-pipeline.mjs', '--only', 'prefixes_and_scale,px32_parity', '--json'], { cwd: fileURLToPath(GAME), encoding: 'utf8' });
      for (const g of JSON.parse(r.stdout).gates) t.expect(g.passed, `check-pipeline ${g.id} passes (${g.failures.join('; ')})`);
    },
  },
];
