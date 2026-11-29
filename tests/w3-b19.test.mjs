// W3-B19 (wave 3, WF-3 wave-2 art carry-overs, Owner Decisions 150, 152, 153):
// W3-S5-04-R2 the deco-rocks / deco-bush strip parents live in art-src/px-parents/ and the orphan gate passes.
import fs from 'node:fs';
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
];
