#!/usr/bin/env node
// Review sheet for the live T=32 Pixel character atlases (W3-S5-04):
// Composes protagonists & chapter cast using live src/js/render/sprites.js composePx() over
// assets/px/32/chars-*.png and renders BOTH color sprites (1x & 2x nearest-neighbor) and a
// 2-tone monochrome silhouette gate sheet (W2-S2-01 / G03-P01).
//   node tools/preview-sprites.mjs   ->  art-src/preview-chars.png (git-ignored)
import { chromium } from '../shared/test-harness/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, '..');
const spritesSrc = fs.readFileSync(path.join(GAME, 'src/js/render/sprites.js'), 'utf8').replace(/^export /gm, '');
const D = await import(pathToFileURL(path.join(GAME, 'src/js/sim/data.js')).href);
const pxMan = JSON.parse(fs.readFileSync(path.join(GAME, 'assets/px/manifest.json'), 'utf8'))['32'];
const [cw, chh] = pxMan['chars-trousers'].cell;
const perDir = pxMan['chars-trousers'].perDir || 13;
const uri = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(GAME, 'assets/px/32', f)).toString('base64');

const cast = [
  ...D.CHAPTERS.slice(1).map((c) => ({ label: `Ch${c.n} ${c.steward.split(' ')[0]}`, look: c.look, skin: D.SKINS[c.look.skin ?? 0] })),
  ...Object.values(D.PEOPLE).slice(0, 12).map((p) => ({ label: p.name.split(' ')[0], look: p.look, skin: D.SKINS[p.look.skin ?? 0] })),
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1520, height: 920 } });
await page.setContent('<!doctype html><body style="margin:0;background:#5f8f3e"><canvas id="c" width="1520" height="920"></canvas></body>');
await page.addScriptTag({ content: spritesSrc + '\nwindow.composePx = composePx;' });
await page.evaluate(async ({ atl, cast, cw, chh, perDir }) => {
  const load = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; };
  const imgs = { trousers: await load(atl.trousers), dress: await load(atl.dress), overlay: await load(atl.overlay) };
  const g = document.getElementById('c').getContext('2d');
  g.imageSmoothingEnabled = false;
  const toSilhouette = (src) => {
    const s = document.createElement('canvas'); s.width = src.width; s.height = src.height;
    const sg = s.getContext('2d'); sg.imageSmoothingEnabled = false;
    sg.drawImage(src, 0, 0);
    sg.globalCompositeOperation = 'source-in';
    sg.fillStyle = '#141210';
    sg.fillRect(0, 0, s.width, s.height);
    return s;
  };
  const frames = ['idle', 'walk0', 'walk1', 'walk2', 'walk3', 'use0', 'use1'];
  // Band 1: Live Pixel color sprites — Ada (Ch 1) & Ray (Ch 4) across directions, plus 18-cast 2x and 1x strips.
  let x = 12;
  for (const face of ['down', 'left', 'up', 'right']) {
    for (const f of frames.slice(0, 5)) {
      const sp = window.composePx(imgs, cast[0].look, cast[0].skin, face, f, cw, chh, perDir);
      g.drawImage(sp, x, 12, sp.width * 1.5 | 0, sp.height * 1.5 | 0);
      x += (sp.width * 1.5 | 0) + 6;
    }
  }
  cast.forEach((a, i) => {
    const sp = window.composePx(imgs, a.look, a.skin, 'down', 'idle', cw, chh, perDir);
    const spUp = window.composePx(imgs, a.look, a.skin, 'up', 'idle', cw, chh, perDir);
    const dx = 12 + i * 82;
    g.drawImage(sp, dx, 130, sp.width * 2, sp.height * 2);
    g.drawImage(sp, dx + 4, 274, sp.width, sp.height);
    g.drawImage(spUp, dx + 4 + sp.width, 274, sp.width, sp.height);
  });

  // Band 2: 2-tone monochrome silhouette gate sheet (#141210 ink on #f2efe8 parchment, W2-S2-01 / G03-P01).
  g.fillStyle = '#f2efe8';
  g.fillRect(0, 360, 1520, 560);
  g.fillStyle = '#141210';
  g.font = 'bold 16px monospace';
  g.fillText('2-TONE MONOCHROME SILHOUETTE SHEET (FRONT / SIDE / REAR, 2x PIXEL)', 16, 388);
  cast.forEach((a, i) => {
    const dx = 12 + i * 82;
    const fDown = toSilhouette(window.composePx(imgs, a.look, a.skin, 'down', 'idle', cw, chh, perDir));
    const fSide = toSilhouette(window.composePx(imgs, a.look, a.skin, 'left', 'walk1', cw, chh, perDir));
    const fUp = toSilhouette(window.composePx(imgs, a.look, a.skin, 'up', 'idle', cw, chh, perDir));
    g.drawImage(fDown, dx, 404, fDown.width * 2, fDown.height * 2);
    g.drawImage(fSide, dx, 550, fSide.width * 2, fSide.height * 2);
    g.drawImage(fUp, dx, 696, fUp.width * 2, fUp.height * 2);
    g.fillStyle = '#141210';
    g.font = '11px monospace';
    g.fillText(a.label.slice(0, 10), dx + 2, 850);
  });
}, {
  atl: { trousers: uri('chars-trousers.png'), dress: uri('chars-dress.png'), overlay: uri('chars-overlay.png') },
  cast,
  cw,
  chh,
  perDir,
});
const out = path.join(GAME, 'art-src', 'preview-chars.png');
await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1520, height: 880 } });
await browser.close();
console.log('wrote', out);
