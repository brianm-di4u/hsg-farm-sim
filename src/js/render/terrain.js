// Painted terrain. Each material is a tiling painted texture laid down as one smooth region per chunk:
// a field sampled every third of a tile (bilinear over the tile grid plus a little value noise) is
// contoured with marching squares, so creek banks, shorelines, paths and the tufa get natural edges
// while collision stays on whole tiles. The field is defined in world coordinates, so neighbouring
// chunks meet exactly. Used only when the painted textures have loaded; art.js draws the vector tiles
// otherwise.
import { W, H, G, FIELD } from '../sim/world.js';
import { noise } from '../sim/rng.js';
import { img, PX } from './assets.js';
import { rgba, mix, shade, MAT_LIGHT } from './palette.js';
import { cached } from './art.js';

const STEP = 1 / 3;
const lerp = (a, b, t) => a + (b - a) * t;
// Integer lattice hash for the value noise: the field sampling calls it hundreds of thousands of times per chunk
// bake, so it avoids the string-joining hash in rng.js (render-only; nothing in the simulation uses it).
function ih(x, y, k) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(k | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, y, k) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(ih(xi, yi, k), ih(xi + 1, yi, k), sx), lerp(ih(xi, yi + 1, k), ih(xi + 1, yi + 1, k), sx), sy);
}

// Texture name and repeat size (tiles) per ground material and chapter.
export const STREET_TEX = { 1: 'tex-path', 2: 'tex-road', 3: 'tex-gravel', 4: 'tex-brick', 5: 'tex-asphalt', 6: 'tex-pavers' };
const REPEAT = { 'tex-grass': 5, 'tex-forest': 5, 'tex-path': 3, 'tex-road': 4, 'tex-gravel': 3, 'tex-brick': 3, 'tex-asphalt': 4, 'tex-pavers': 2.5,
  'tex-flagstone': 3, 'tex-sand': 4, 'tex-clay': 4, 'tex-tufa': 4, 'tex-creek': 3, 'tex-lake': 6, 'tex-soil': 2, 'tex-soil-wet': 2, 'tex-snow': 4, 'tex-rock': 4 };
export const TERRAIN_TEX = Object.keys(REPEAT);
export const terrainReady = () => ['tex-grass', 'tex-forest', 'tex-path', 'tex-creek'].every((n) => img(n));

// A texture pre-scaled to its repeat size at this tile size, as a canvas pattern source.
export function texCanvas(name, u) {
  const im = img(name);
  if (!im) return null;
  const px = Math.max(8, Math.round((REPEAT[name] || 4) * u));
  return cached(`tex|${name}|${px}`, px, px, (g) => {
    // Halve in steps so the downscale stays sharp.
    let src = im, w = im.naturalWidth;
    while (w / 2 >= px) {
      const c = document.createElement('canvas'); c.width = c.height = Math.ceil(w / 2);
      const cg = c.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(src, 0, 0, c.width, c.height); src = c; w = c.width;
    }
    g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, px, px);
  });
}
const patterns = new WeakMap();
export function pattern(ctx, name, u) {
  const c = texCanvas(name, u);
  if (!c) return null;
  let p = patterns.get(c);
  if (!p) { p = ctx.createPattern(c, 'repeat'); patterns.set(c, p); }
  return p;
}

// ---------- marching squares ----------
// mask(tx, ty) -> 0..1 for a tile; the field is bilinear between tile centres, plus noise of amplitude `amp`.
function sampleField(mask, x0, y0, n, amp, k) {
  const F = new Float32Array((n + 1) * (n + 1));
  const memo = new Map();
  const m = (tx, ty) => { const key = tx * 1000 + ty; let v = memo.get(key); if (v === undefined) { v = mask(Math.max(0, Math.min(W - 1, tx)), Math.max(0, Math.min(H - 1, ty))); memo.set(key, v); } return v; };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const px = x0 + i * STEP, py = y0 + j * STEP;
    const gx = px - 0.5, gy = py - 0.5, xi = Math.floor(gx), yi = Math.floor(gy);
    let fx = gx - xi, fy = gy - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const b = lerp(lerp(m(xi, yi), m(xi + 1, yi), fx), lerp(m(xi, yi + 1), m(xi + 1, yi + 1), fx), fy);
    let v = b - 0.5;
    // Noise only in the transition band, so it bends edges but never spawns islands or holes.
    if (amp) v += ((vnoise(px * 1.1, py * 1.1, k) - 0.5) * amp + (vnoise(px * 2.9, py * 2.9, k + 7) - 0.5) * amp * 0.45 + (vnoise(px * 0.28, py * 0.28, k + 13) - 0.5) * amp * 1.2) * Math.min(1, 6 * b * (1 - b));
    F[j * (n + 1) + i] = v;
  }
  return F;
}
// Returns { fill: Path2D of the inside, edge: Path2D of the iso line } in pixels (tile * u).
function contour(F, x0, y0, n, u) {
  const fill = new Path2D(), edge = new Path2D();
  const N = n + 1;
  const X = (i) => (x0 + i * STEP) * u, Y = (j) => (y0 + j * STEP) * u;
  for (let j = 0; j < n; j++) {
    let runStart = -1;
    for (let i = 0; i <= n; i++) {
      const a = i < n ? F[j * N + i] : -1, b = i < n ? F[j * N + i + 1] : -1, c = i < n ? F[(j + 1) * N + i + 1] : -1, d = i < n ? F[(j + 1) * N + i] : -1;
      const full = a > 0 && b > 0 && c > 0 && d > 0;
      if (full) { if (runStart < 0) runStart = i; continue; }
      if (runStart >= 0) { fill.rect(X(runStart), Y(j), X(i) - X(runStart), Y(j + 1) - Y(j)); runStart = -1; }
      if (i >= n) break;
      if (a <= 0 && b <= 0 && c <= 0 && d <= 0) continue;
      const pts = [], cross = [];
      const corners = [[X(i), Y(j), a], [X(i + 1), Y(j), b], [X(i + 1), Y(j + 1), c], [X(i), Y(j + 1), d]];
      for (let q = 0; q < 4; q++) {
        const [px, py, v] = corners[q], [nx, ny, w] = corners[(q + 1) % 4];
        if (v > 0) pts.push([px, py]);
        if ((v > 0) !== (w > 0)) { const t = v / (v - w); const p = [px + (nx - px) * t, py + (ny - py) * t]; pts.push(p); cross.push(p); }
      }
      if (pts.length > 2) { fill.moveTo(pts[0][0], pts[0][1]); for (let q = 1; q < pts.length; q++) fill.lineTo(pts[q][0], pts[q][1]); fill.closePath(); }
      for (let q = 0; q + 1 < cross.length; q += 2) { edge.moveTo(cross[q][0], cross[q][1]); edge.lineTo(cross[q + 1][0], cross[q + 1][1]); }
    }
  }
  return { fill, edge };
}
// A region straight from a continuous field f(px, py) (inside where f > 0), for soft natural patches.
function fieldRegion(x0, y0, n, u, f) {
  const F = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) F[j * (n + 1) + i] = f(x0 + i * STEP, y0 + j * STEP);
  return contour(F, x0, y0, n, u);
}
function region(ctx, x0, y0, n, u, mask, amp, k) {
  return contour(sampleField(mask, x0, y0, n, amp, k), x0, y0, n, u);
}

// ---------- the chunk ----------
// ctx is translated so that world tile (x, y) is at pixel (x*u, y*u). Draws tiles [tx0, tx0+size) x [ty0, ty0+size).
export function bakeTerrain(ctx, world, tx0, ty0, size, u, P, opts = {}) {
  const g = world.g, ch = world.ch;
  const at = (x, y) => g[y * W + x];
  const lakeAt = (x, y) => world.lake[y * W + x];
  const M = 1; // margin tiles so strokes cross chunk borders cleanly
  const x0 = tx0 - M, y0 = ty0 - M, n = Math.round((size + 2 * M) / STEP);
  const R = (mask, amp, k) => region(ctx, x0, y0, n, u, mask, amp, k);
  const fillTex = (path, name, tint, tintA, mode = 'color') => {
    const p = pattern(ctx, name, u);
    if (!p) return false;
    ctx.fillStyle = p; ctx.fill(path);
    if (tint) { ctx.save(); ctx.globalCompositeOperation = mode; ctx.globalAlpha = tintA; ctx.fillStyle = tint; ctx.fill(path); ctx.restore(); }
    return true;
  };
  const stroke = (path, col, w, alpha = 1) => { ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(path); ctx.restore(); };
  const px0 = tx0 * u, py0 = ty0 * u, pw = size * u;
  const winter = P.sea === 'wi';

  // 1. Grass everywhere, tinted to the era and season, with soft lighter and darker patches.
  ctx.fillStyle = pattern(ctx, 'tex-grass', u); ctx.fillRect(px0, py0, pw, pw);
  ctx.save(); ctx.globalCompositeOperation = 'color'; ctx.globalAlpha = winter ? 0.62 : 0.42; ctx.fillStyle = P.grass; ctx.fillRect(px0, py0, pw, pw); ctx.restore();
  // Lighter and darker meadow patches, drawn at an eighth of the resolution and scaled up: soft edges with no
  // blur filter (a filter pass over the whole chunk is the costliest thing a bake can do).
  {
    const q = PX.on ? 2 : 8, span = size + 2 * M, pc = lowres(Math.ceil(span * u / q)), pg = pc.getContext('2d', { willReadFrequently: true });
    pg.setTransform(1, 0, 0, 1, 0, 0); pg.clearRect(0, 0, pc.width, pc.height); pg.translate(-x0 * u / q, -y0 * u / q);
    const a = fieldRegion(x0, y0, n, u / q, (px, py) => vnoise(px * 0.23, py * 0.23, 41) * 0.8 + vnoise(px * 0.9, py * 0.9, 42) * 0.2 - 0.6);
    pg.globalAlpha = 0.22; pg.fillStyle = shade(P.grass, -0.4); pg.fill(a.fill);
    const b = fieldRegion(x0, y0, n, u / q, (px, py) => vnoise(px * 0.2 + 9, py * 0.2, 47) * 0.8 + vnoise(px * 0.8, py * 0.8, 48) * 0.2 - 0.62);
    pg.globalAlpha = 0.18; pg.fillStyle = shade(P.grass, 0.4); pg.fill(b.fill);
    if (PX.on) { // hard patch edges: the fill's anti-aliased rim cells become all or nothing (the canvas is code-made, so readable)
      const im = pg.getImageData(0, 0, pc.width, pc.height), d = im.data;
      for (let i = 3; i < d.length; i += 4) if (d[i]) { const k = d[i] >= 23 ? 0.22 : d[i] >= 12 ? 0.18 : 0; d[i] = Math.round(k * 255); }
      pg.putImageData(im, 0, 0);
    }
    // Pixel style: at 2 art px per cell and unsmoothed, so the patches have crisp edges in 2x2 steps (no blurred blobs).
    ctx.save(); if (PX.on) ctx.imageSmoothingEnabled = false; else ctx.imageSmoothingQuality = 'high'; ctx.drawImage(pc, x0 * u, y0 * u, pc.width * q, pc.height * q); ctx.restore();
  }

  // Farm field: in 1807 a cleared-earth headland marks FIELD (rustic corner stakes drawn after snow/paths);
  // from 1871 the field is worked land with mown rows inside a darker headland margin.
  if (ch === 1) fieldClearing(ctx, u, P);
  else fieldRows(ctx, u, P);
  decals(ctx, world, tx0, ty0, size, u, P);

  // 2. Forest floor, stepped grassy ridge embankment along y=6, and the ridge-top rock.
  const forest = R((x, y) => (at(x, y) === G.FOREST || at(x, y) === G.QUARRY ? 1 : 0), 0.7, 3);
  stroke(forest.edge, shade(P.forest, -0.25), u * 0.2, 0.18);
  fillTex(forest.fill, 'tex-forest', P.forest, winter ? 0.45 : 0.28);
  ridgeEmbankment(ctx, world, tx0, ty0, size, u, P);
  const rock = R((x, y) => (at(x, y) === G.ROCK ? 1 : 0), 0.6, 5);
  fillTex(rock.fill, 'tex-rock');
  stroke(rock.edge, '#3a3630', u * 0.06, 0.5);

  // 3. Paths and dirt, edged with a darker grass fringe.
  const path = R((x, y) => (at(x, y) === G.PATH || at(x, y) === G.DIRT || (at(x, y) === G.STREET && ch === 1) ? 1 : 0), 0.5, 7);
  stroke(path.edge, shade(P.grass, -0.45), u * 0.09, 0.35);
  fillTex(path.fill, 'tex-path', P.path, 0.25);
  stroke(path.edge, shade(P.path, 0.25), u * 0.03, 0.25);

  // 4. Streets: man-made, so straight edges (no noise) except the 1871 dirt road; a curb from 1886 on.
  if (ch > 1) {
    const st = R((x, y) => (at(x, y) === G.STREET ? 1 : 0), ch === 2 ? 0.3 : 0, 11);
    if (ch >= 3) stroke(st.edge, ch >= 4 ? '#d8d2c4' : '#b8aa8a', u * 0.2);
    if (ch >= 3) stroke(st.edge, '#5a5246', u * 0.04, 0.6);
    fillTex(st.fill, STREET_TEX[ch], ch === 2 ? '#8a6a52' : null, 0.45);
    if (ch === 2) stroke(st.edge, shade(P.grass, -0.45), u * 0.08, 0.3);
    const plaza = R((x, y) => (at(x, y) === G.PLAZA ? 1 : 0), 0, 13);
    stroke(plaza.edge, '#6a6256', u * 0.05, 0.5);
    fillTex(plaza.fill, ch >= 6 ? 'tex-pavers' : 'tex-flagstone');
    if (ch === 5) centreLines(ctx, world, tx0, ty0, size, u);
  }

  // 5. Sand (raw red clay on the new 1931 shore).
  const sand = R((x, y) => (at(x, y) === G.SAND ? 1 : 0), 0.8, 23);
  fillTex(sand.fill, ch === 4 ? 'tex-clay' : 'tex-sand');

  // 6. The tufa slope: travertine, terraces and mineral streaks.
  const tufa = R((x, y) => (at(x, y) === G.TUFA || at(x, y) === G.POOL ? 1 : 0), 0.8, 19);
  stroke(tufa.edge, '#8a7a5a', u * 0.22, 0.35);
  if (fillTex(tufa.fill, 'tex-tufa', '#a8a296', 0.4)) {
    ctx.save(); ctx.clip(tufa.fill);
    // Porous grey tufa with creamy patches (the 1902 description), then terraces and the algae runs.
    const grey = fieldRegion(x0, y0, n, u, (px, py) => vnoise(px * 0.6, py * 0.6, 61) - 0.52);
    ctx.globalAlpha = 0.3; ctx.fillStyle = '#6e6c66'; ctx.fill(grey.fill); ctx.globalAlpha = 1;
    if (PX.on) drawTufaPx(ctx, world, tx0, ty0, size, u); // W3-S2-04: one pixel dialect
    else { terraces(ctx, world, tx0, ty0, size, u); algae(ctx, world, u); }
    ctx.restore();
  }

  // 7. Water: banks, then the lake and creek beds, depth, shallows and a foam line.
  const isW = (x, y) => (at(x, y) === G.WATER || at(x, y) === G.DEEP || at(x, y) === G.BRIDGE || at(x, y) === G.DOCK ? 1 : 0);
  const water = R(isW, 0.6, 23);
  const bank = ch >= 4 && world.lake.some((v) => v) ? (ch === 4 ? '#9a4a2a' : '#8a6a44') : '#6a5034';
  stroke(water.edge, bank, u * 0.34, 0.85);
  stroke(water.edge, shade(bank, -0.3), u * 0.16, 0.6);
  fillTex(water.fill, 'tex-lake', P.water, PX.on ? 0.15 : 0.45); // pixel style: the generated water keeps its own blues
  const creek = R((x, y) => (isW(x, y) && !lakeAt(x, y) ? 1 : 0), 0.6, 23);
  if (fillTex(creek.fill, 'tex-creek', P.water, PX.on ? 0.1 : 0.25)) {
    const deep = R((x, y) => (at(x, y) === G.DEEP ? 1 : 0), 0.9, 29);
    const WL = MAT_LIGHT.water; // W3-S2-06: depth shading and the foam line come from the MAT_LIGHT table
    ctx.save(); ctx.globalAlpha = WL.deep[0]; ctx.fillStyle = shade(P.deep, WL.deep[1]); ctx.fill(deep.fill); ctx.restore();
    const deeper = R((x, y) => { let k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (at(Math.max(0, Math.min(W - 1, x + i)), Math.max(0, Math.min(H - 1, y + j))) === G.DEEP) k++; return k >= 9 ? 1 : 0; }, 1.0, 31);
    ctx.save(); ctx.globalAlpha = WL.deeper[0]; ctx.fillStyle = shade(P.deep, WL.deeper[1]); ctx.fill(deeper.fill); ctx.restore();
    const jy = mouthY(world);
    if (jy) { // blend the creek bed into open lake water over the last three tiles
      ctx.save(); ctx.clip(creek.fill); ctx.fillStyle = pattern(ctx, 'tex-lake', u);
      for (let i = 0; i < 6; i++) { ctx.globalAlpha = (i + 1) / 7; ctx.fillRect(px0, (jy - 3 + i * 0.5) * u, pw, u * 0.5 + 1); }
      ctx.restore();
    }
    for (const [col, wd, a] of WL.foam) stroke(water.edge, col, u * wd, a);
  }

  // 8. Snow cover on snow days: a soft blanket that leaves water, streets and paths showing through at the edges.
  if (opts.snow) {
    const snow = R((x, y) => { const v = at(x, y); return v === G.GRASS || v === G.FOREST || v === G.TUFA || v === G.ROCK || v === G.SAND ? 1 : 0; }, 0.9, 37);
    ctx.save(); ctx.clip(snow.fill);
    ctx.globalAlpha = 0.95; ctx.fillStyle = pattern(ctx, 'tex-snow', u) || '#f4f6f8'; ctx.fillRect(px0, py0, pw, pw);
    ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffffff'; ctx.fillRect(px0, py0, pw, pw);
    ctx.restore();
  }
  // 9. Ch 1 non-blocking rustic wooden stakes marking FIELD corners and the (4,14) garden-gate entry.
  if (ch === 1) fieldStakes(ctx, u, !!opts.snow);
  // 10. Subtle non-blocking trailhead breadcrumbs: Cold Spring stone cairns and Ridge Trailhead novaculite spoil chips.
  trailBreadcrumbs(ctx, world, tx0, ty0, size, u, !!opts.snow);
}

function trailBreadcrumbs(ctx, world, tx0, ty0, size, u, snow) {
  const q = PX.on ? PX.S : Math.max(1, Math.round(u / 16));
  const inChunk = (tx, ty) => tx >= tx0 - 1 && tx <= tx0 + size + 1 && ty >= ty0 - 1 && ty <= ty0 + size + 1;
  ctx.save();
  // 1) Subtle trailside stone cairns along the NW Cold Spring footpath (ridge-entry shoulder and spring approach).
  const cairns = [[1.92, 7.35], [7.28, 3.72]];
  for (const [cx, cy] of cairns) {
    if (!inChunk(cx, cy)) continue;
    const X = Math.round(cx * u), Y = Math.round(cy * u);
    // Flat, outline-free stacked river/ridge stones (base, middle, cap) so they read as trail cairns without fake collision outlines.
    ctx.fillStyle = '#5c5850';
    ctx.fillRect(X - 4 * q, Y - q, 8 * q, 2 * q);
    ctx.fillStyle = snow ? '#e4edf4' : '#9c968a';
    ctx.fillRect(X - 3 * q, Y - 2 * q, 6 * q, 2 * q);
    ctx.fillStyle = '#787268';
    ctx.fillRect(X - 2 * q, Y - 3 * q, 5 * q, q);
    ctx.fillStyle = snow ? '#f4f8fc' : '#d8d2c6';
    ctx.fillRect(X - 2 * q, Y - 4 * q, 4 * q, 2 * q);
    ctx.fillStyle = snow ? '#ffffff' : '#f2eee4';
    ctx.fillRect(X - q, Y - 5 * q, 2 * q, q);
  }
  // 2) Pale novaculite spoil chips flanking the Ridge Trailhead (x=37 in Ch 2-6; x=33 in Ch 1).
  const txTrail = world.ch >= 2 ? 37 : 33;
  if (txTrail >= tx0 - 1 && txTrail <= tx0 + size + 1 && ty0 <= 13 && ty0 + size >= 6) {
    const chips = [
      [txTrail + 0.16, 12.62, 3, 2], [txTrail + 0.78, 12.24, 2, 2],
      [txTrail + 0.22, 11.45, 2, 1], [txTrail + 0.76, 10.72, 3, 2],
      [txTrail + 0.18, 9.85, 3, 2],  [txTrail + 0.80, 9.15, 2, 1],
      [txTrail + 0.24, 8.32, 3, 2],  [txTrail + 0.75, 7.64, 2, 2],
      [txTrail + 0.20, 6.45, 3, 2],  [txTrail + 0.72, 5.75, 2, 2],
    ];
    for (let i = 0; i < chips.length; i++) {
      const [fx, fy, cw, ch2] = chips[i];
      if (!inChunk(fx, fy)) continue;
      const X = Math.round(fx * u), Y = Math.round(fy * u);
      ctx.fillStyle = snow ? '#d4dce2' : '#c6bfb2';
      ctx.fillRect(X, Y + q, cw * q, ch2 * q);
      ctx.fillStyle = i % 2 === 0 ? '#f2eee4' : '#e4ded2';
      ctx.fillRect(X, Y, cw * q, ch2 * q);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(X, Y, q, q);
    }
  }
  ctx.restore();
}

// Walkable stepped grassy embankment along the north ridge edge (y=6 -> y=7): preserves the north-ridge
// elevation cue (G04-P07) as two soft grassy turf terraces instead of a sheer stone cliff face, with clean
// unobstructed openings at the x=1 Cold Spring spur, Gulpha Creek (x=22..23), and the Ridge Trailhead
// (x=33 in Ch 1; x=33..37 / x=37 in Ch 2-6).
export function isRidgeOpening(world, x) {
  if (x < 0 || x >= W) return true;
  if (x === 1) return true; // Cold Spring spur opening west of farmhouse
  const v6 = world.g[6 * W + x];
  if (v6 !== G.FOREST) return true; // creek, Ch 1 x=33 trail, Ch 2-6 x=33..37 trailhead
  const v7 = world.g[7 * W + x];
  if (v7 === G.PATH || v7 === G.DIRT || v7 === G.STREET) return true;
  return false;
}
function ridgeEmbankment(ctx, world, tx0, ty0, size, u, P) {
  if (ty0 > 8 || ty0 + size < 5) return;
  const q = PX.on ? PX.S : Math.max(1, Math.round(u / 16));
  const xStart = Math.max(0, (tx0 - 1) * u);
  const xEnd = Math.min(W * u, (tx0 + size + 1) * u);
  const snap = (v) => (PX.on ? Math.round(v / q) * q : Math.round(v));
  const toeShade = shade(P.grass, -0.30);
  const lowerTurf = mix(P.grass, P.forest, 0.42);
  const lowerLip = shade(P.grass, 0.16);
  const upperTurf = mix(P.forest, P.grass, 0.36);
  const upperLip = shade(P.grass, 0.22);
  const bladeDark = shade(P.grass, -0.40);
  const bladeHi = shade(P.grass, 0.26);
  ctx.save();
  for (let px = snap(xStart); px < xEnd; px += q) {
    const wx = (px + q * 0.5) / u;
    const tx = Math.floor(wx);
    if (isRidgeOpening(world, tx)) continue;
    // Taper gently at the shoulders of trail/creek openings so entries read wide and inviting.
    let taper = 1;
    const fx = wx - tx;
    if (isRidgeOpening(world, tx - 1) && fx < 0.35) taper = Math.min(taper, fx / 0.35);
    if (isRidgeOpening(world, tx + 1) && fx > 0.65) taper = Math.min(taper, (1 - fx) / 0.35);
    if (taper <= 0.15) continue;
    const cy = snap((6.94 + (vnoise(wx * 0.55, 6.9, 3) - 0.5) * 0.26) * u);
    const hScale = 0.45 + 0.55 * taper;
    const toeH = Math.max(q, snap(u * 0.12 * hScale));
    const lowH = Math.max(q, snap(u * 0.14 * hScale));
    const upH = Math.max(q, snap(u * 0.13 * hScale));
    const lipH = q;
    // Soft grassy toe shadow (replaces sheer dark cliff shadow).
    ctx.globalAlpha = 0.34 * taper;
    ctx.fillStyle = toeShade;
    ctx.fillRect(px, cy + lowH, q, toeH);
    // Lower grassy terrace riser + sun-caught turf lip.
    ctx.globalAlpha = 0.72 * taper;
    ctx.fillStyle = lowerTurf;
    ctx.fillRect(px, cy, q, lowH);
    ctx.globalAlpha = 0.52 * taper;
    ctx.fillStyle = lowerLip;
    ctx.fillRect(px, cy, q, lipH);
    // Upper grassy terrace riser + ridge shoulder lip.
    ctx.globalAlpha = 0.62 * taper;
    ctx.fillStyle = upperTurf;
    ctx.fillRect(px, cy - upH, q, upH);
    ctx.globalAlpha = 0.48 * taper;
    ctx.fillStyle = upperLip;
    ctx.fillRect(px, cy - upH - lipH, q, lipH);
    // Subtle deterministic turf grass tufts along the terrace steps (no stone texture).
    const h = ih(Math.round(px / q), 7, 19);
    if (taper > 0.6 && h < 0.24) {
      ctx.globalAlpha = 0.58 * taper;
      ctx.fillStyle = h < 0.12 ? bladeDark : bladeHi;
      ctx.fillRect(px, cy - (h < 0.12 ? 0 : upH) - q, q, 2 * q);
    }
  }
  ctx.restore();
}

// Yellow centre lines and edge dashes on 1955 asphalt.
function centreLines(ctx, world, tx0, ty0, size, u) {
  ctx.save(); ctx.fillStyle = '#f2c84a'; ctx.globalAlpha = 0.85;
  for (let y = ty0; y < ty0 + size; y++) for (let x = tx0; x < tx0 + size; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H || world.g[y * W + x] !== G.STREET) continue;
    if (x === 37 && y > 14 && y % 2) ctx.fillRect((x + 1) * u - u * 0.05, (y + 0.15) * u, u * 0.1, u * 0.55);
    if ((y === 13 || y === 20 || y === 27) && x % 2 && x !== 37 && x !== 38) ctx.fillRect((x + 0.15) * u, (y + 1) * u - u * 0.05, u * 0.55, u * 0.1);
  }
  ctx.restore();
}

// Ch 1 homestead clearing: subtle cleared-earth headland around FIELD so row 14 wild grass and row 15+
// tillable ground read apart at a glance while preserving calm meadow Areas of Rest.
function fieldClearing(ctx, u, P) {
  const F = FIELD;
  ctx.save();
  // Subtle cleared-earth perimeter headland framing FIELD.
  ctx.globalAlpha = 0.26;
  ctx.strokeStyle = shade(P.path, -0.22);
  ctx.lineWidth = u * 0.34;
  ctx.lineJoin = 'round';
  ctx.strokeRect((F.x0 - 0.06) * u, (F.y0 - 0.06) * u, (F.x1 - F.x0 + 1.12) * u, (F.y1 - F.y0 + 1.12) * u);
  // Crisp inner furrow-edge contrast line so the exact y=15 / x=2..20 boundary reads clearly.
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = shade(P.grass, -0.5);
  ctx.lineWidth = Math.max(2, u * 0.08);
  ctx.strokeRect(F.x0 * u, F.y0 * u, (F.x1 - F.x0 + 1) * u, (F.y1 - F.y0 + 1) * u);
  // Gentle cleared-meadow interior lift (keeps FIELD calmer and subtly warmer than wild outer grass).
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = shade(P.path, 0.2);
  ctx.fillRect(F.x0 * u, F.y0 * u, (F.x1 - F.x0 + 1) * u, (F.y1 - F.y0 + 1) * u);
  ctx.restore();
}
// Ch 1 non-blocking rustic wooden corner & perimeter stakes (baked into chunks; purely visual).
function fieldStakes(ctx, u, snow) {
  const F = FIELD;
  const pts = [
    // Four corners of FIELD
    [F.x0 + 0.14, F.y0 + 0.14], [F.x1 + 0.86, F.y0 + 0.14],
    [F.x0 + 0.14, F.y1 + 0.86], [F.x1 + 0.86, F.y1 + 0.86],
    // Flanking the (4,14) garden-gate entry into FIELD
    [3.92, F.y0 + 0.1], [5.08, F.y0 + 0.1],
    // Mid-span perimeter stakes so long edges stay legible on phone viewports
    [9.5, F.y0 + 0.12], [15.5, F.y0 + 0.12],
    [9.5, F.y1 + 0.88], [15.5, F.y1 + 0.88],
    [F.x0 + 0.14, 21.0], [F.x0 + 0.14, 26.5],
    [F.x1 + 0.86, 21.0], [F.x1 + 0.86, 26.5],
  ];
  const q = PX.on ? PX.S : Math.max(1, Math.round(u / 16));
  ctx.save();
  for (const [tx, ty] of pts) {
    const X = Math.round(tx * u), Y = Math.round(ty * u);
    // Ground contact shadow
    ctx.fillStyle = 'rgba(20,16,12,0.34)';
    ctx.fillRect(X - 2 * q, Y, 5 * q, q);
    // Dark outline
    ctx.fillStyle = '#2e1e10';
    ctx.fillRect(X - 2 * q, Y - 5 * q, 4 * q, 6 * q);
    // Weathered wood post body + upper-left highlight
    ctx.fillStyle = '#7a5430';
    ctx.fillRect(X - q, Y - 4 * q, 2 * q, 4 * q);
    ctx.fillStyle = '#b48654';
    ctx.fillRect(X - q, Y - 4 * q, q, 3 * q);
    // Pale twine/cap top (snow-dusted on snow days)
    ctx.fillStyle = snow ? '#f4f8fc' : '#e6d4b0';
    ctx.fillRect(X - q, Y - 4 * q, 2 * q, q);
  }
  ctx.restore();
}
// Worked field: alternating mown rows and a darker headland margin round the farm field (FIELD in world.js).
function fieldRows(ctx, u, P) {
  const F = FIELD;
  ctx.save();
  ctx.globalAlpha = 0.24; ctx.strokeStyle = shade(P.grass, -0.5); ctx.lineWidth = u * 0.5; ctx.lineJoin = 'round';
  ctx.strokeRect((F.x0 - 0.1) * u, (F.y0 - 0.1) * u, (F.x1 - F.x0 + 1.2) * u, (F.y1 - F.y0 + 1.2) * u);
  // Mown stripes: lighter and darker by the same amount, so the field reads as mown, not as a pale band.
  for (let y = F.y0; y <= F.y1; y++) {
    ctx.globalAlpha = 0.13; ctx.fillStyle = y % 2 ? shade(P.grass, 0.5) : shade(P.grass, -0.5);
    ctx.fillRect(F.x0 * u, y * u, (F.x1 - F.x0 + 1) * u, u);
  }
  ctx.restore();
}
// Small things in the grass that make it read as a meadow: wildflowers by season, fallen leaves in autumn,
// darker clover and the odd pebble. Baked with the chunk; purely visual.
const BLOOM = { sp: ['#f4f0e4', '#f2d24a', '#b67ad8', '#e88aa8'], su: ['#f2d24a', '#f4f0e4', '#e8803a'], fa: ['#d8a040', '#c8642a', '#9a4a2a'], wi: [] };
function decals(ctx, world, tx0, ty0, size, u, P) {
  if (PX.on) return pxDecals(ctx, world, tx0, ty0, size, u, P);
  const g = world.g, cols = BLOOM[P.sea] || [];
  for (let y = Math.max(0, ty0); y < Math.min(H, ty0 + size); y++) for (let x = Math.max(0, tx0); x < Math.min(W, tx0 + size); x++) {
    if (g[y * W + x] !== G.GRASS) continue;
    const n = (k) => noise(x, y, 500 + k);
    if (n(0) < 0.28) { // clover and grass blades
      ctx.fillStyle = rgba(shade(P.grass, -0.45), 0.35);
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse((x + n(i + 1)) * u, (y + n(i + 4)) * u, u * 0.07, u * 0.045, n(i + 7) * 3, 0, 7); ctx.fill(); }
    }
    if (cols.length && n(10) < (P.sea === 'sp' ? 0.2 : 0.12)) {
      const fx = (x + 0.2 + n(11) * 0.6) * u, fy = (y + 0.2 + n(12) * 0.6) * u, col = cols[Math.floor(n(13) * cols.length)];
      for (let i = 0; i < 4; i++) {
        const px = fx + (n(14 + i) - 0.5) * u * 0.4, py = fy + (n(18 + i) - 0.5) * u * 0.3;
        if (P.sea === 'fa') { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(px, py, u * 0.05, u * 0.028, n(22 + i) * 3, 0, 7); ctx.fill(); continue; }
        ctx.fillStyle = rgba('#2a4a1a', 0.5); ctx.beginPath(); ctx.arc(px + u * 0.01, py + u * 0.015, u * 0.04, 0, 7); ctx.fill();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, u * 0.035, 0, 7); ctx.fill();
        ctx.fillStyle = '#f8e070'; ctx.beginPath(); ctx.arc(px, py, u * 0.012, 0, 7); ctx.fill();
      }
    }
    if (n(30) < 0.05) { ctx.fillStyle = '#9a968c'; ctx.beginPath(); ctx.ellipse((x + n(31)) * u, (y + n(32)) * u, u * 0.06, u * 0.04, 0, 0, 7); ctx.fill(); }
    // Creek banks: reeds and rounded grey and white (novaculite) stones on grass that touches flowing water.
    const wet = (dx, dy) => { const v = g[Math.max(0, Math.min(H - 1, y + dy)) * W + Math.max(0, Math.min(W - 1, x + dx))]; return (v === G.WATER || v === G.DEEP) && !world.lake[Math.max(0, Math.min(H - 1, y + dy)) * W + Math.max(0, Math.min(W - 1, x + dx))]; };
    const side = wet(1, 0) ? 1 : wet(-1, 0) ? -1 : 0;
    if (side) {
      const bx = side > 0 ? x + 0.82 : x + 0.18;
      if (n(40) < 0.55 && P.sea !== 'wi') {
        ctx.lineCap = 'round';
        for (let i = 0; i < 7; i++) {
          const rx = (bx + (n(41 + i) - 0.5) * 0.3) * u, ry = (y + 0.2 + n(48 + i) * 0.7) * u, h = u * (0.25 + n(55 + i) * 0.3), lean = (n(62 + i) - 0.5) * u * 0.12;
          ctx.strokeStyle = i % 3 ? shade(P.grass, -0.35) : (P.sea === 'fa' ? '#b08a4a' : '#7a8a3a'); ctx.lineWidth = Math.max(1, u * 0.035);
          ctx.beginPath(); ctx.moveTo(rx, ry); ctx.quadraticCurveTo(rx + lean * 0.5, ry - h * 0.6, rx + lean, ry - h); ctx.stroke();
          if (i === 2 && P.sea !== 'sp') { ctx.fillStyle = '#6a4a2a'; ctx.beginPath(); ctx.ellipse(rx + lean, ry - h - u * 0.04, u * 0.025, u * 0.07, 0, 0, 7); ctx.fill(); }
        }
      }
      for (let i = 0; i < 3; i++) if (n(70 + i) < 0.5) {
        const sx = (bx + (n(73 + i) - 0.5) * 0.25) * u, sy = (y + 0.15 + n(76 + i) * 0.7) * u, r = u * (0.06 + n(79 + i) * 0.06);
        ctx.fillStyle = 'rgba(30,24,16,0.3)'; ctx.beginPath(); ctx.ellipse(sx + r * 0.2, sy + r * 0.35, r * 1.05, r * 0.7, 0, 0, 7); ctx.fill();
        ctx.fillStyle = i % 2 ? '#d8d4ca' : '#9a968c'; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.72, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(sx - r * 0.3, sy - r * 0.3, r * 0.35, r * 0.2, 0, 0, 7); ctx.fill();
      }
    }
  }
}
// Pixel style: the same meadow things as hard-edged pixel stamps on the art grid (tiny anti-aliased ellipses
// read as soft smudges at 32 px a tile): clover tufts, 5-pixel flowers with a dark stem pixel, pebbles with a
// highlight, reed stalks and bank stones. Same noise, so they sit where the painted style puts them.
function pxDecals(ctx, world, tx0, ty0, size, u, P) {
  const g = world.g, cols = BLOOM[P.sea] || [], q = PX.S, dark = shade(P.grass, -0.3), darker = shade(P.grass, -0.5);
  const at = (fx, fy) => [Math.round(fx * u), Math.round(fy * u)];
  for (let y = Math.max(0, ty0); y < Math.min(H, ty0 + size); y++) for (let x = Math.max(0, tx0); x < Math.min(W, tx0 + size); x++) {
    if (g[y * W + x] !== G.GRASS) continue;
    const n = (k) => noise(x, y, 500 + k);
    if (n(0) < 0.28) for (let i = 0; i < 3; i++) { // a tuft: three blades, the middle one taller
      const [X, Y] = at(x + n(i + 1) * 0.85 + 0.05, y + n(i + 4) * 0.8 + 0.15);
      ctx.fillStyle = darker; ctx.fillRect(X - q, Y - q, q, q); ctx.fillRect(X + q, Y - q, q, q); ctx.fillRect(X, Y - 2 * q, q, 2 * q);
    }
    if (cols.length && n(10) < (P.sea === 'sp' ? 0.2 : 0.12)) {
      const fx = x + 0.2 + n(11) * 0.6, fy = y + 0.2 + n(12) * 0.6, col = cols[Math.floor(n(13) * cols.length)];
      for (let i = 0; i < 4; i++) {
        const [X, Y] = at(fx + (n(14 + i) - 0.5) * 0.4, fy + (n(18 + i) - 0.5) * 0.3);
        if (P.sea === 'fa') { ctx.fillStyle = col; ctx.fillRect(X, Y, 2 * q, q); continue; } // a fallen leaf
        ctx.fillStyle = darker; ctx.fillRect(X, Y + q, q, q); // stem
        ctx.fillStyle = col; ctx.fillRect(X - q, Y - q, 3 * q, q); ctx.fillRect(X, Y - 2 * q, q, 3 * q);
        ctx.fillStyle = '#f8e070'; ctx.fillRect(X, Y - q, q, q);
      }
    }
    if (n(30) < 0.05) { const [X, Y] = at(x + n(31) * 0.8 + 0.1, y + n(32) * 0.8 + 0.1); ctx.fillStyle = '#5e5a52'; ctx.fillRect(X - q, Y, 4 * q, 2 * q); ctx.fillStyle = '#9a968c'; ctx.fillRect(X - q, Y - q, 4 * q, 2 * q); ctx.fillStyle = '#c4c0b6'; ctx.fillRect(X, Y - q, q, q); }
    const wet = (dx, dy) => { const v = g[Math.max(0, Math.min(H - 1, y + dy)) * W + Math.max(0, Math.min(W - 1, x + dx))]; return (v === G.WATER || v === G.DEEP) && !world.lake[Math.max(0, Math.min(H - 1, y + dy)) * W + Math.max(0, Math.min(W - 1, x + dx))]; };
    const side = wet(1, 0) ? 1 : wet(-1, 0) ? -1 : 0;
    if (!side) continue;
    const bx = side > 0 ? x + 0.82 : x + 0.18;
    if (n(40) < 0.55 && P.sea !== 'wi') for (let i = 0; i < 7; i++) { // reed stalks, 1 art px wide, a cattail head out of spring
      const [X, Y] = at(bx + (n(41 + i) - 0.5) * 0.3, y + 0.2 + n(48 + i) * 0.7), h = Math.round(u * (0.25 + n(55 + i) * 0.3)), lean = n(62 + i) < 0.5 ? -q : q;
      ctx.fillStyle = i % 3 ? dark : (P.sea === 'fa' ? '#b08a4a' : '#7a8a3a');
      ctx.fillRect(X, Y - (h >> 1), q, h >> 1); ctx.fillRect(X + lean, Y - h, q, (h >> 1) + q);
      if (i === 2 && P.sea !== 'sp') { ctx.fillStyle = '#6a4a2a'; ctx.fillRect(X + lean, Y - h - 3 * q, q, 3 * q); }
    }
    for (let i = 0; i < 3; i++) if (n(70 + i) < 0.5) { // bank stones: dark base, body, one highlight pixel
      const [X, Y] = at(bx + (n(73 + i) - 0.5) * 0.25, y + 0.15 + n(76 + i) * 0.7), r = Math.max(2, Math.round(u * (0.06 + n(79 + i) * 0.06)));
      ctx.fillStyle = '#3e3a32'; ctx.fillRect(X - r, Y - (r >> 1) + q, 2 * r, r);
      ctx.fillStyle = i % 2 ? '#d8d4ca' : '#9a968c'; ctx.fillRect(X - r + q, Y - (r >> 1), 2 * r - 2 * q, r);
      ctx.fillStyle = i % 2 ? '#f4f2ec' : '#c4c0b6'; ctx.fillRect(X - r + 2 * q, Y - (r >> 1), q, q);
    }
  }
}
// Thermophilic algae: blue-green runs from each hot pool down the slope, edged with rusty mineral stain.
function algae(ctx, world, u) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const k of Object.keys(world.special)) {
    if (world.special[k] === 'cold') continue;
    const [x, y] = k.split(',').map(Number);
    const len = 2 + noise(x, y, 600) * 1.6;
    for (let i = 0; i < 6; i++) {
      const t = i / 5, wob = (noise(x, y, 610 + i) - 0.5) * 0.5;
      const ex = (x + 0.5 + wob * t * 1.4) * u, ey = (y + 0.9 + t * len) * u, rx = u * (0.32 + t * 0.4), ry = u * (0.22 + t * 0.12);
      ctx.fillStyle = 'rgba(176,96,40,0.16)'; ctx.beginPath(); ctx.ellipse(ex, ey, rx * 1.15, ry * 1.2, 0, 0, 7); ctx.fill();
      ctx.fillStyle = `rgba(52,150,124,${0.42 - t * 0.25})`; ctx.beginPath(); ctx.ellipse(ex, ey, rx, ry, 0, 0, 7); ctx.fill();
    }
  }
}
// Rimstone terraces on the tufa: pale lips with shadowed faces below, orange mineral streaks running downhill,
// and blue-green algae where hot water spreads.
function terraces(ctx, world, tx0, ty0, size, u) {
  for (let y = ty0 - 1; y < ty0 + size + 1; y++) for (let x = tx0 - 1; x < tx0 + size + 1; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const v = world.g[y * W + x];
    if (v !== G.TUFA && v !== G.POOL) continue;
    const n = (k) => noise(x, y, 300 + k);
    const k = n(20) < 0.45 ? 1 : n(20) < 0.8 ? 2 : 0;
    for (let r = 0; r < k; r++) {
      const cx = (x + 0.1 + n(r) * 0.8) * u, cy = (y + 0.2 + r * 0.45 + n(r + 4) * 0.2) * u, rw = u * (0.45 + n(r + 8) * 0.7), rh = u * (0.12 + n(r + 9) * 0.14), rot = (n(r + 10) - 0.5) * 0.6;
      const a0 = 0.25 + n(r + 11) * 0.4, a1 = Math.PI - 0.25 - n(r + 12) * 0.4;
      ctx.beginPath(); ctx.ellipse(cx, cy + u * 0.03, rw, rh, rot, a0, a1); ctx.strokeStyle = 'rgba(90,70,40,0.28)'; ctx.lineWidth = u * 0.08; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy, rw, rh, rot, a0, a1); ctx.strokeStyle = 'rgba(255,250,235,0.6)'; ctx.lineWidth = u * 0.04; ctx.stroke();
    }
    if (n(12) < 0.45) { ctx.fillStyle = 'rgba(176,96,40,0.22)'; ctx.fillRect((x + n(13)) * u, (y + 0.1) * u, u * 0.06, u * (0.5 + n(14) * 0.5)); }
    if (n(15) < 0.3) { ctx.fillStyle = 'rgba(40,140,120,0.28)'; ctx.beginPath(); ctx.ellipse((x + n(16)) * u, (y + n(17)) * u, u * 0.3, u * 0.14, 0, 0, 7); ctx.fill(); }
  }
}

// ---------- pixel style tufa (W3-S2-04, CD-WF2-03) ----------
// Hard-edged rimstone steps and dithered mineral runs on the PX.S art-pixel grid, never anti-aliased arcs or smooth
// ellipses. The marks are drawn opaque into one layer (overlaps replace, never stack) and the layer is laid over the
// travertine at TUFA_PX_MAX_ALPHA, so no overlay pixel ever passes 35% alpha and the texture reads through.
export const TUFA_PX_MAX_ALPHA = 0.35;
const TUFA_PX = { lip: '#fffaeb', face: '#5a4628', rust: '#b06028', algae: '#288c78', algaeHi: '#4aa88c' };
// A dithered block: S x S cells in a checkerboard, anchored to the world grid so neighbouring chunks agree.
function pxDither(ctx, x0, y0, w, h, S, col, phase = 0) {
  ctx.fillStyle = col;
  const gx0 = Math.round(x0 / S), gy0 = Math.round(y0 / S), gw = Math.max(1, Math.round(w / S)), gh = Math.max(1, Math.round(h / S));
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (((gx0 + i + gy0 + j + phase) & 1) === 0) ctx.fillRect((gx0 + i) * S, (gy0 + j) * S, S, S);
}
function pxTerraces(ctx, world, tx0, ty0, size, u) {
  const S = PX.S * Math.max(1, Math.round(u / 32)), snap = (v) => Math.round(v / S) * S;
  for (let y = ty0 - 1; y < ty0 + size + 1; y++) for (let x = tx0 - 1; x < tx0 + size + 1; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const v = world.g[y * W + x];
    if (v !== G.TUFA && v !== G.POOL) continue;
    const n = (k) => noise(x, y, 300 + k);
    const k = n(20) < 0.45 ? 1 : n(20) < 0.8 ? 2 : 0;
    for (let r = 0; r < k; r++) {
      // A rimstone dam: a pale lip one step tall over a shadowed face, its ends stepped up one cell (the curve of the pool edge).
      const cx = snap((x + 0.1 + n(r) * 0.8) * u), cy = snap((y + 0.2 + r * 0.45 + n(r + 4) * 0.2) * u), hw = Math.max(2 * S, snap(u * (0.4 + n(r + 8) * 0.5)));
      const seg = Math.max(S, snap(hw / 3));
      for (const [x0, x1, dy] of [[cx - hw, cx - hw + seg, -S], [cx - hw + seg, cx + hw - seg, 0], [cx + hw - seg, cx + hw, -S]]) {
        if (x1 <= x0) continue;
        ctx.fillStyle = TUFA_PX.lip; ctx.fillRect(x0, cy + dy, x1 - x0, S);
        ctx.fillStyle = TUFA_PX.face; ctx.fillRect(x0, cy + dy + S, x1 - x0, S);
      }
    }
    if (n(12) < 0.45) pxDither(ctx, snap((x + n(13)) * u), snap((y + 0.1) * u), S, snap(u * (0.5 + n(14) * 0.5)), S, TUFA_PX.rust);
    if (n(15) < 0.3) pxDither(ctx, snap((x + n(16) - 0.3) * u), snap((y + n(17) - 0.14) * u), snap(u * 0.6), snap(u * 0.28), S, TUFA_PX.algae);
  }
}
// Thermophilic algae runs down from each hot pool as dithered blue-green steps that widen downhill, rust at the edges.
function pxAlgae(ctx, world, u) {
  const S = PX.S * Math.max(1, Math.round(u / 32)), snap = (v) => Math.round(v / S) * S;
  for (const k of Object.keys(world.special)) {
    if (world.special[k] === 'cold') continue;
    const [x, y] = k.split(',').map(Number);
    const len = 2 + noise(x, y, 600) * 1.6;
    for (let i = 0; i < 6; i++) {
      const t = i / 5, wob = (noise(x, y, 610 + i) - 0.5) * 0.5;
      const ex = (x + 0.5 + wob * t * 1.4) * u, ey = (y + 0.9 + t * len) * u, rx = u * (0.32 + t * 0.4), ry = u * (0.22 + t * 0.12);
      const x0 = snap(ex - rx), y0 = snap(ey - ry), w = snap(2 * rx), h = Math.max(S, snap(2 * ry));
      ctx.fillStyle = TUFA_PX.rust; ctx.fillRect(x0 - S, y0, S, h); ctx.fillRect(x0 + w, y0, S, h);
      pxDither(ctx, x0, y0, w, h, S, t < 0.5 ? TUFA_PX.algae : TUFA_PX.algaeHi, i & 1);
    }
  }
}
// The pixel tufa overlays (terraces + algae) for one chunk, composited at TUFA_PX_MAX_ALPHA (also a test hook).
let tufaLayer = null;
export function drawTufaPx(ctx, world, tx0, ty0, size, u) {
  const cw = ctx.canvas.width, chh = ctx.canvas.height;
  if (!tufaLayer || tufaLayer.width !== cw || tufaLayer.height !== chh) { tufaLayer = document.createElement('canvas'); tufaLayer.width = cw; tufaLayer.height = chh; }
  const g = tufaLayer.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, chh); g.setTransform(ctx.getTransform());
  pxTerraces(g, world, tx0, ty0, size, u); pxAlgae(g, world, u);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = TUFA_PX_MAX_ALPHA; ctx.drawImage(tufaLayer, 0, 0); ctx.restore();
}
// Pixel style open spring (Ch 1-2, and the 1886-on display spring when its prop art is missing): an irregular
// travertine rim with an ink edge and a mineral-stained lip, then three hard steps of turquoise down to the vent.
// Whole art pixels, opaque, no gradients (replaces the double-drawn smooth radial "fried egg").
export const POOL_PX = { ink: '#5a4a30', rim: '#efe4c8', rimDk: '#d2c29a', stain: '#b08850', shallow: '#8cd7be', mid: '#3caaa0', vent: '#1a6a78', glint: '#ffffff' };
function pxPool(ctx, x, y, u) {
  const q = Math.max(1, Math.round(u / 32)), X = x * u, Y = y * u;
  const jit = (row, k) => { const v = noise(x, y, 700 + k * 40 + row); return v < 0.25 ? -1 : v > 0.75 ? 1 : 0; };
  const layer = (rx, ry, col, colLow, k, dy = 0) => {
    for (let r = -ry; r < ry; r++) {
      const fy = (r + 0.5) / ry, half = Math.round(rx * Math.sqrt(Math.max(0, 1 - fy * fy))) + (k >= 0 ? jit(r, k) : 0);
      if (half <= 0) continue;
      ctx.fillStyle = colLow && r >= 0 ? colLow : col;
      ctx.fillRect(X + (16 - half) * q, Y + (17 + dy + r) * q, half * 2 * q, q);
    }
  };
  layer(16, 13, POOL_PX.ink, null, 0);
  layer(15, 12, POOL_PX.rim, POOL_PX.rimDk, 0);
  layer(12, 9, POOL_PX.stain, null, 1);
  layer(11, 8, POOL_PX.shallow, null, 1);
  layer(8, 6, POOL_PX.mid, null, -1, 1);
  layer(4, 3, POOL_PX.vent, null, -1, 1);
  ctx.fillStyle = POOL_PX.glint; ctx.fillRect(X + 9 * q, Y + 13 * q, 3 * q, q); ctx.fillRect(X + 12 * q, Y + 12 * q, q, q);
}

// Hot-spring pools on the tufa: a cream rim, turquoise water deepening to the centre, a glint.
// From 1886 the springs were piped and covered; one stays open as a display spring (game choice of which).
export function drawPool(ctx, x, y, u, ch = 1, kind = 'soak', at = null) {
  const cx = (x + 0.5) * u, cy = (y + 0.5) * u;
  if (ch >= 3 && kind === 'soak' && at) {
    // From 1886 the soaking pool is built: one stone-rimmed basin across its tiles, steaming turquoise water.
    const pool = (dx, dy) => at(x + dx, y + dy) === G.POOL;
    ctx.fillStyle = '#3aa7a0'; ctx.fillRect(x * u, y * u, u, u);
    const gr = ctx.createLinearGradient(0, y * u, 0, (y + 1) * u); gr.addColorStop(0, 'rgba(20,90,100,0.45)'); gr.addColorStop(1, 'rgba(120,220,200,0.2)');
    ctx.fillStyle = gr; ctx.fillRect(x * u, y * u, u, u);
    const r = u * 0.16; ctx.fillStyle = '#cfc6b0';
    if (!pool(0, -1)) ctx.fillRect(x * u, y * u, u, r * 1.4);
    if (!pool(0, 1)) ctx.fillRect(x * u, (y + 1) * u - r, u, r);
    if (!pool(-1, 0)) ctx.fillRect(x * u, y * u, r, u);
    if (!pool(1, 0)) ctx.fillRect((x + 1) * u - r, y * u, r, u);
    ctx.fillStyle = 'rgba(80,66,44,0.4)';
    if (!pool(0, -1)) ctx.fillRect(x * u, y * u + r * 1.4, u, u * 0.05);
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x * u + u * 0.25, y * u + u * 0.45, u * 0.3, u * 0.04);
    return;
  }
  if (ch >= 3 && kind === 'hotspring' && !(x === 52 && y === 9)) {
    // A tufa-masonry spring box with an iron lid, weeping a little warm water.
    ctx.fillStyle = 'rgba(40,30,20,0.35)'; ctx.fillRect(cx - u * 0.36, cy - u * 0.2, u * 0.76, u * 0.62);
    ctx.fillStyle = '#b8ae98'; ctx.fillRect(cx - u * 0.4, cy - u * 0.3, u * 0.8, u * 0.6);
    ctx.fillStyle = '#d8d0bc'; ctx.fillRect(cx - u * 0.4, cy - u * 0.3, u * 0.8, u * 0.12);
    ctx.strokeStyle = 'rgba(70,60,44,0.6)'; ctx.lineWidth = Math.max(1, u * 0.025);
    for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx - u * 0.4, cy - u * 0.3 + i * u * 0.2); ctx.lineTo(cx + u * 0.4, cy - u * 0.3 + i * u * 0.2); ctx.stroke(); }
    ctx.fillStyle = '#3a3836'; ctx.fillRect(cx - u * 0.22, cy - u * 0.24, u * 0.44, u * 0.3);
    ctx.strokeStyle = '#6a6660'; ctx.strokeRect(cx - u * 0.22, cy - u * 0.24, u * 0.44, u * 0.3);
    ctx.beginPath(); ctx.arc(cx, cy - u * 0.09, u * 0.06, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(52,150,124,0.5)'; ctx.beginPath(); ctx.ellipse(cx + u * 0.1, cy + u * 0.38, u * 0.24, u * 0.1, 0, 0, 7); ctx.fill();
    return;
  }
  // An open pool: an irregular travertine rim, clear water over green-blue algae, deepening to the vent.
  if (PX.on) { pxPool(ctx, x, y, u); return; }
  const rim = (r, k) => { ctx.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI * 2, rr = r * (0.86 + noise(x, y, 700 + i + k) * 0.28); ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.82 + u * 0.03); } ctx.closePath(); };
  ctx.fillStyle = '#efe4c8'; rim(u * 0.58, 0); ctx.fill();
  ctx.fillStyle = 'rgba(150,110,60,0.35)'; rim(u * 0.5, 0); ctx.fill();
  ctx.fillStyle = '#5ab89a'; rim(u * 0.45, 0); ctx.fill();
  if (ch >= 3 && kind === 'hotspring') { ctx.strokeStyle = '#8a7a5a'; ctx.lineWidth = u * 0.07; rim(u * 0.56, 0); ctx.stroke(); }
  {
  ctx.fillStyle = '#efe6cf'; ctx.beginPath(); ctx.ellipse(cx, cy + u * 0.04, u * 0.54, u * 0.47, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(120,90,50,0.35)'; ctx.beginPath(); ctx.ellipse(cx, cy + u * 0.08, u * 0.46, u * 0.38, 0, 0, 7); ctx.fill();
  const gr = ctx.createRadialGradient(cx, cy, u * 0.03, cx, cy, u * 0.4);
  gr.addColorStop(0, 'rgba(24,96,110,0.95)'); gr.addColorStop(0.6, 'rgba(60,170,160,0.75)'); gr.addColorStop(1, 'rgba(140,215,190,0.3)');
  ctx.fillStyle = gr; rim(u * 0.42, 0); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(cx - u * 0.12, cy - u * 0.1, u * 0.12, u * 0.035, -0.3, 0, 7); ctx.fill();
  }
}

let lowC = null;
function lowres(w) { if (!lowC || lowC.width < w) { lowC = document.createElement('canvas'); lowC.width = lowC.height = w; } return lowC; }
function mouthY(world) {
  if (!world.lake.some((v) => v)) return 0;
  for (let y = 0; y < H; y++) if (world.lake[y * W + 22]) return y;
  return 0;
}
export function mixGrass(P, t) { return mix(P.grass, P.forest, t); }
export { rgba };
