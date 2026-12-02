#!/usr/bin/env node
// Opens the built game from file:// (no server) in the harness's Chromium at both viewports, plays into a town
// at night, waits for every painted asset to decode, and fails on console errors, failed art or any request
// that is not a local file or data: URI. Also saves a screenshot per viewport to art-src/ (git-ignored).
//   node tools/check-file-url.mjs
// The test harness cannot do this itself: it blocks every URL that is not its own server.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.resolve(HERE, '../shared/test-harness/package.json'));
const { chromium } = require('playwright');
const url = pathToFileURL(path.resolve(HERE, '..', 'index.html')).href;
const ACTIVE_PIXEL_FONTS = ['Vapors Pixel', 'DotGothic16', 'Pixelify Sans', 'Silkscreen', 'Jersey 10'];
// Simple-mode faces dropped by Owner Decision 95 (W3-S4-02) and the 3 retired pixel display faces (W5-S2-01,
// CD-WF3-04): none may still be bundled.
const DROPPED_FONTS = ['IM Fell English', 'Playfair Display', 'Josefin Sans', 'Righteous', 'Outfit', 'Alegreya', 'Nunito Sans', 'Jacquard 12', 'Jacquarda Bastarda 9', 'Micro 5'];
const browser = await chromium.launch();
let failed = 0;
for (const [name, opts] of [['desktop', { viewport: { width: 1280, height: 800 } }], ['mobile', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('page error: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`console ${m.type()}: ` + m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) problems.push('network request: ' + r.url()); });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__game);
  await page.evaluate(() => { window.__game.seed(7); window.__game.scene({ era: 4, at: 'town', time: 1250 }); });
  await page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded >= s.artTotal; }, null, { timeout: 30000 }).catch(() => problems.push('art did not finish loading'));
  await page.waitForFunction(() => document.fonts.status === 'loaded', null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(200);
  const s = await page.evaluate(() => window.__game.getState());
  const fonts = await page.evaluate((want) => want.filter((f) => document.fonts.check(`400 16px "${f}"`)).length, ACTIVE_PIXEL_FONTS);
  const dropped = await page.evaluate((gone) => [...document.fonts].map((f) => f.family.replace(/["']/g, '')).filter((f) => gone.includes(f)), DROPPED_FONTS);
  if (dropped.length) problems.push('dropped fonts still bundled: ' + [...new Set(dropped)].join(', '));
  if (s.artFailed.length) problems.push('failed art: ' + s.artFailed.join(', '));
  if (!s.painted.terrain || !s.painted.people) problems.push('painted terrain or people not in use');
  if (fonts < ACTIVE_PIXEL_FONTS.length) problems.push(`only ${fonts} of ${ACTIVE_PIXEL_FONTS.length} active pixel font families available`);
  await page.screenshot({ path: path.resolve(HERE, '..', 'art-src', `file-url-${name}.png`) });
  console.log(`${problems.length ? 'FAIL' : 'PASS'}  [${name}] file:// · ${s.artLoaded}/${s.artTotal} images · ${fonts}/${ACTIVE_PIXEL_FONTS.length} pixel fonts · ${s.painted.buildings} painted buildings`);
  for (const p of problems) console.log('      ✗ ' + p);
  failed += problems.length ? 1 : 0;
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
