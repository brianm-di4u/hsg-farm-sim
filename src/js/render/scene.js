// Frame rendering: chunk-cached ground and buildings, a y-sorted dynamic layer, particles,
// weather and night lighting.
import { W, H, G, FIELD } from '../sim/world.js';
import * as sim from '../sim/sim.js';
import { PEOPLE, CHAPTERS, QUESTS, ITEMS, itemIconId, TOOL_ARCHETYPES, ERA_COHESION } from '../sim/data.js';
import { palette, MAT_LIGHT, SIGN_FONT, rgba, mix, shade, CONTRAST_LAYERS, SEMANTIC_ACCENTS, PROTECTED_SPIKES, SILHOUETTE_GATE, STYLE_FENCE } from './palette.js';
export { CONTRAST_LAYERS, SEMANTIC_ACCENTS, PROTECTED_SPIKES, SILHOUETTE_GATE, STYLE_FENCE, TOOL_ARCHETYPES, ERA_COHESION };
import { cached, drawGround, drawBuilding, signText, personSprite, animalSprite, treeSprite, objSprite, cropSprite, soilSprite, iconCanvas, clearArt, lruCache, artCache } from './art.js';
import { ART, PX, img as artImg } from './assets.js';
import { bakeTerrain, terrainReady, drawPool, drawTufaPx, pattern } from './terrain.js';
import * as PA from './painted.js';
import { muteColor, sameHueFamily, outlineOf, colorHsl, HAT_COL, EYE_INK, CHARACTER_ICONIC_TRAITS, WAVE3_CHAR_SPEC, CHAR_RIG, TOOL_GRIP, nativeCharCrop } from './sprites.js';
export { PA, ART, EYE_INK, CHARACTER_ICONIC_TRAITS, WAVE3_CHAR_SPEC, CHAR_RIG, TOOL_GRIP, nativeCharCrop }; // nativeCharCrop: a test hook (W4-B28)
import { noise } from '../sim/rng.js';
import { pxLabel, pxText, pxTextWidth, PX_FONT_H, pxSmall, pxSmallWidth, PX_SMALL_H, pxSmallLabel } from './pxfont.js';

const CHUNK = 16;
const CHUNK_CACHE = () => (PX.on ? 26 : 10);
export const R = {
  canvas: null, ctx: null, dpr: 1, cssW: 0, cssH: 0, ts: 40, u: 40, cam: { x: 0, y: 0 }, chunks: new Map(),
  cu: 40, fallback: new Set(), particles: [], pops: [], night: null, useT: -1e9, petAt: -1e9, gait: {}, tnow: 0, artFlushT: 0, reduced: false, mobile: false, offsetY: 0, frames: 0, chunkBakes: 0, lastT: null, hover: null, textScale: 1,
};

export function setup(canvas) {
  R.canvas = canvas; R.ctx = canvas.getContext('2d');
  R.nightEl = document.getElementById('nightfx');
  R.pixel = PX.on;
  // pixel-art icons in the DOM UI scale without smoothing
  document.documentElement.classList.toggle('px', PX.on);
  if (PX.on) snapDraws(R.ctx);
  resize();
}
export function resize() {
  const c = R.canvas;
  if (PX.on) return resizePixel(c);
  R.cssW = c.clientWidth || window.innerWidth; R.cssH = c.clientHeight || window.innerHeight;
  const shortSide = Math.min(R.cssW, R.cssH);
  R.mobile = R.cssW < 700 || shortSide < 520;
  // Phones get a 1.5× canvas: sharp enough for 34 px tiles, 44% fewer pixels to fill each frame.
  R.dpr = Math.min(R.mobile ? 1.5 : 2, window.devicePixelRatio || 1);
  c.width = Math.round(R.cssW * R.dpr); c.height = Math.round(R.cssH * R.dpr);
  // Desktop is zoomed in (the review found the old 44 px view too far out); phones keep a close view
  // (34 CSS px/tile in landscape yields ~11.5 vertical tiles while preserving >=30x45 chibi readability).
  const ts = R.mobile ? (R.cssW > R.cssH ? 34 : 38) : (R.cssW >= 1100 ? 64 : 56);
  if (ts !== R.ts || Math.round(ts * R.dpr) !== R.u) {
    R.ts = ts; R.u = Math.round(ts * R.dpr);
    // Terrain chunks are baked at no more than 1.5x the CSS tile size, which caps their memory on 2x screens.
    R.cu = Math.min(R.u, Math.round(ts * 1.5));
    R.chunks.clear(); clearArt();
  }
  R.offsetY = R.mobile && R.cssH >= R.cssW ? -R.cssH * 0.1 : 0;
  R.night = null;
}
// Pixel style. The view canvas holds one pixel per art pixel (R.u = PX.T per tile) and the browser scales it up
// by a whole number k of device pixels with `image-rendering: pixelated`. k is picked so a tile lands near the
// painted style's size (64 / 56 CSS px on desktop, 30–38 on phones, never under the 30 px phone minimum).
// R.ts stays CSS px per tile and R.dpr canvas px per CSS px, so screen <-> tile maths and the tests are unchanged.
// The canvas is sized up to the next whole canvas pixel; the leftover (under k device px) falls off the
// right and bottom edges of the fixed #app, which clips it.
function resizePixel(c) {
  R.cssW = window.innerWidth; R.cssH = window.innerHeight;
  const dpr = window.devicePixelRatio || 1, T = PX.T;
  const shortSide = Math.min(R.cssW, R.cssH);
  R.mobile = R.cssW < 700 || shortSide < 520;
  const target = R.mobile ? 34 : (R.cssW >= 1100 ? 64 : 56);
  let k = Math.max(1, Math.round(target * dpr / T));
  while (T * k / dpr < 30) k++;
  const w = Math.ceil(R.cssW * dpr / k), h = Math.ceil(R.cssH * dpr / k);
  const cssW = w * k / dpr + 'px', cssH = h * k / dpr + 'px';
  for (const el of [c, R.nightEl]) { if (!el) continue; el.style.width = cssW; el.style.height = cssH; el.style.imageRendering = 'pixelated'; }
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  R.ctx.imageSmoothingEnabled = false;
  R.k = k; R.dpr = dpr / k;
  updateUiFont(R.textScale);
  if (T !== R.u || R.ts !== T * k / dpr) { R.ts = T * k / dpr; R.u = R.cu = T; R.chunks.clear(); R.bakedKey = null; clearArt(); }
  R.offsetY = R.mobile && R.cssH >= R.cssW ? -R.cssH * 0.1 : 0;
  R.night = null;
}
// UI typography scale: honors app.settings.text (1 / 1.25 / 1.5) across both Simple and Pixel modes without
// resizePixel() clobbering it. On dpr=1 screens, 125% (20px/25px) switches Pixel body text off 5x7 Vapors Pixel
// to crisp Pixelify Sans/DotGothic16 so 125% never collapses into 150% or smears 2.5px bitmap dots.
export function updateUiFont(textScale = R.textScale || 1) {
  const scale = textScale === 1.25 || textScale === 1.5 ? textScale : 1;
  R.textScale = scale;
  const de = document.documentElement, rs = de.style;
  de.dataset.textScale = String(scale);
  rs.fontSize = Math.round(16 * scale) + 'px';
  if (!PX.on) {
    de.classList.remove('px-scale-fallback');
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const fs = scale === 1.5 ? 24 : scale === 1.25 ? 20 : 16;
  const lh = scale === 1.5 ? 30 : scale === 1.25 ? 25 : 20;
  rs.setProperty('--px-fs', fs + 'px');
  rs.setProperty('--px-lh', lh + 'px');
  de.classList.toggle('px-scale-fallback', dpr < 2 && scale === 1.25);
}
// Pixel style: every image lands on whole canvas pixels (the transform's offset is already whole), so sprites
// moving by fractions of a pixel step cleanly instead of resampling.
function snapDraws(ctx) {
  const di = ctx.drawImage.bind(ctx), r = Math.round;
  ctx.drawImage = (im, a, b, c, d, ...rest) => (c === undefined ? di(im, r(a), r(b)) : d !== undefined && rest.length === 0 ? di(im, r(a), r(b), r(c), r(d)) : rest.length ? di(im, a, b, c, d, r(rest[0]), r(rest[1]), r(rest[2]), r(rest[3])) : di(im, a, b, c, d));
}

function chunkCanvas(gm, cx, cy, P) {
  const S = gm.S;
  const painted = terrainReady();
  const snow = painted && S.weather === 'snow';
  const k = `${S.ch}|${P.sea}|${S.houseStyle || ''}|${cx},${cy}|${R.cu}|${painted ? 1 : 0}|${snow ? 1 : 0}`;
  let c = R.chunks.get(k);
  if (c) { R.chunks.delete(k); R.chunks.set(k, c); return c; }
  // LRU: 10 painted chunks (up to 1.5x 64 px per tile: about 40 MB). Pixel-style chunks are 256 px (about 256 KB), so
  // the cache holds the whole map (12 chunks) twice over, and walking never re-bakes.
  if (R.chunks.size > CHUNK_CACHE()) { const first = R.chunks.keys().next().value; R.chunks.delete(first); }
  const u = R.cu;
  const t0 = performance.now();
  c = document.createElement('canvas');
  c.width = CHUNK * u; c.height = CHUNK * u;
  const ctx = c.getContext('2d', PX.on && painted ? { willReadFrequently: true } : undefined);
  ctx.translate(-cx * CHUNK * u, -cy * CHUNK * u);
  const g = gm.world.g;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : g[y * W + x]);
  if (painted) {
    bakeTerrain(ctx, gm.world, cx * CHUNK, cy * CHUNK, CHUNK, u, P, { snow });
    for (let y = cy * CHUNK - 1; y < Math.min(H, (cy + 1) * CHUNK + 1); y++) for (let x = cx * CHUNK - 1; x < Math.min(W, (cx + 1) * CHUNK + 1); x++) {
      const v = at(x, y);
      if (v === G.POOL && !springProp(S.ch, x, y, gm.world.special[x + ',' + y])) drawPool(ctx, x, y, u, S.ch, gm.world.special[x + ',' + y], at);
      else if (v === G.BRIDGE || v === G.DOCK || v === G.RAIL || v === G.QUARRY) tileOverlay(ctx, v, x, y, u, P, at);
      else if (v === G.STREET && (at(x, y + 1) === G.WATER || at(x, y + 1) === G.DEEP)) boatRamp(ctx, x, y, u, P);
    }
    if (!snow) for (const p of wearPads(S.ch, gm.world.fixed)) wearPad(ctx, p, u);
    if (PX.on && S.ch === 3) backRowTroughs(ctx, u);
  } else {
    for (let y = cy * CHUNK; y < Math.min(H, (cy + 1) * CHUNK); y++) for (let x = cx * CHUNK; x < Math.min(W, (cx + 1) * CHUNK); x++) {
      drawGround(ctx, at(x, y), x, y, u, P, { n: at(x, y - 1), s: at(x, y + 1), w: at(x - 1, y), e: at(x + 1, y) });
    }
  }
  // Buildings that overlap this chunk (clipped to it).
  ctx.save();
  ctx.beginPath(); ctx.rect(cx * CHUNK * u, cy * CHUNK * u, CHUNK * u, CHUNK * u); ctx.clip();
  for (const b of gm.world.buildings) {
    if (b.x + b.w + 2 < cx * CHUNK || b.x - 2 > (cx + 1) * CHUNK || b.y + b.h + 1 < cy * CHUNK || b.y - 1 > (cy + 1) * CHUNK) continue;
    // painted buildings are drawn in the sorted layer
    if (PA.buildingSprite(S.ch, b, u)) footing(ctx, b, u, P);
    else drawBuilding(ctx, b, u, P);
  }
  ctx.restore();
  if (PX.on && painted) { const t1 = performance.now(); crispify(c); (R.crispLog || (R.crispLog = [])).push(Math.round(performance.now() - t1)); if (R.crispLog.length > 20) R.crispLog.shift(); }
  R.chunks.set(k, c);
  R.chunkBakes++; R.bakedFrame = R.frames;
  R.bakeMs = Math.max(R.bakeMs || 0, performance.now() - t0);
  (R.bakeLog || (R.bakeLog = [])).push(Math.round(performance.now() - t0)); if (R.bakeLog.length > 20) R.bakeLog.shift();
  return c;
}
export function invalidateChunks() { R.chunks.clear(); R.bakedKey = null; }
// Pixel style: the terrain bake fills smooth paths, whose anti-aliased edges leave one-off blend colours between
// materials. A colour that is rare in the chunk AND lies on the line between two frequent neighbouring colours is
// such a blend: it takes the nearer of the two, so edges become hard pixel steps. Rare colours that aren't blends
// (flowers, pebbles, sparkles) stay. The chunk is readable because its textures come from data URLs (assets.js);
// if it isn't, the chunk is left as it is.
function crispify(c) {
  let im;
  try { im = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); } catch { return; }
  const d = new Uint32Array(im.data.buffer), n = d.length, Wc = c.width;
  // Colour frequency in 15-bit buckets (a flat table: far faster than a Map over 65k pixels on a slow phone).
  const key = (v) => ((v >> 3) & 31) | (((v >> 11) & 31) << 5) | (((v >> 19) & 31) << 10), count = new Uint32Array(32768);
  for (let i = 0; i < n; i++) count[key(d[i])]++;
  const min = Math.max(6, n / 6000), freq = (v) => count[key(v)] >= min;
  const out = new Uint32Array(d), nb = [];
  const ch = (v, k) => (v >> k) & 255;
  for (let i = 0; i < n; i++) {
    const v = d[i]; if (freq(v)) continue;
    const x = i % Wc; nb.length = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const j = i + dy * Wc + dx; if ((dx || dy) && j >= 0 && j < n && x + dx >= 0 && x + dx < Wc && freq(d[j]) && !nb.includes(d[j])) nb.push(d[j]);
    }
    // squared RGB distance from v to the segment a-b (about 12 levels)
    let best = -1, bd = 150;
    for (let p = 0; p < nb.length; p++) for (let q = p + 1; q < nb.length; q++) {
      const a = nb[p], b = nb[q];
      const ab = [ch(b, 0) - ch(a, 0), ch(b, 8) - ch(a, 8), ch(b, 16) - ch(a, 16)], av = [ch(v, 0) - ch(a, 0), ch(v, 8) - ch(a, 8), ch(v, 16) - ch(a, 16)];
      const L = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2]; if (!L) continue;
      const t = Math.max(0, Math.min(1, (av[0] * ab[0] + av[1] * ab[1] + av[2] * ab[2]) / L));
      const e = (av[0] - ab[0] * t) ** 2 + (av[1] - ab[1] * t) ** 2 + (av[2] - ab[2] * t) ** 2;
      if (e < bd) { bd = e; best = t < 0.5 ? a : b; }
    }
    if (best !== -1) out[i] = best;
  }
  d.set(out);
  c.getContext('2d').putImageData(im, 0, 0);
}

export function camera(gm) {
  const p = gm.S.player;
  const vw = R.cssW / R.ts, vh = R.cssH / R.ts;
  let cx = p.x - vw / 2, cy = p.y - 0.75 - vh / 2 - R.offsetY / R.ts;
  const fx = cx, fy = cy;
  cx = vw >= W ? (W - vw) / 2 : Math.max(0, Math.min(W - vw, cx));
  cy = vh >= H ? (H - vh) / 2 : Math.max(0, Math.min(H - vh, cy));
  if (PX.on) return pixelCamera(cx, cy, p, cx === fx, cy === fy);
  if (!R.reduced && R.camInit) { R.cam.x += (cx - R.cam.x) * 0.25; R.cam.y += (cy - R.cam.y) * 0.25; if (Math.abs(cx - R.cam.x) < 0.01) R.cam.x = cx; if (Math.abs(cy - R.cam.y) < 0.01) R.cam.y = cy; }
  else { R.cam.x = cx; R.cam.y = cy; R.camInit = true; }
  return R.cam;
}
// Pixel style: the camera sits on whole canvas pixels. While it follows the player it is locked to the
// player's rounded pixel, so the player never shimmers against the ground; it eases only when it has
// far to go (a teleport, a map edge) and then snaps back to the lock.
function pixelCamera(cx, cy, p, followX, followY) {
  const T = PX.T, F = R.camF || (R.camF = { x: cx, y: cy });
  // While following, the target is re-expressed against the player's rounded pixel (the same place to within a
  // pixel); against a map edge it stays put.
  const lx = followX ? (Math.round(p.x * T) - Math.round((p.x - cx) * T)) / T : cx;
  const ly = followY ? (Math.round(p.y * T) - Math.round((p.y - cy) * T)) / T : cy;
  if (!R.reduced && R.camInit && (Math.abs(lx - F.x) > 1 || Math.abs(ly - F.y) > 1)) { F.x += (lx - F.x) * 0.25; F.y += (ly - F.y) * 0.25; }
  else { F.x = lx; F.y = ly; R.camInit = true; }
  R.cam.x = Math.round(F.x * T) / T; R.cam.y = Math.round(F.y * T) / T;
  return R.cam;
}
export const snapCamera = (gm) => { R.camInit = false; camera(gm); };
export function propSize(t, u = R.u) {
  const sp = PA.propSprite(t, u);
  return sp ? { w: sp.c.width, h: sp.c.height, tilesW: +(sp.c.width / u).toFixed(3), tilesH: +(sp.c.height / u).toFixed(3) } : null;
}
export function screenToTile(sx, sy) { return { x: Math.floor(R.cam.x + sx / R.ts), y: Math.floor(R.cam.y + sy / R.ts) }; }
export function tileToScreen(x, y) { return { x: (x - R.cam.x) * R.ts, y: (y - R.cam.y) * R.ts }; }

// Codified mobile safe-framing bounds (WF-2 W2-S3-09, CD-WF2-08, CD-WF6-03).
export const SAFE_FRAME = Object.freeze({
  shortSideThreshold: 520,
  widthThreshold: 700,
  landscapeTileRange: Object.freeze([32, 36]),
  landscapeMinVerticalTiles: 10.5,
  chibiMinCss: Object.freeze([30, 45]),
  portraitOffsetYRatio: -0.1,
  landscapeOffsetY: 0,
});
export function safeFrame() {
  const landscape = R.cssW > R.cssH;
  const hudEl = typeof document !== 'undefined' ? document.getElementById('hud') : null;
  const hotEl = typeof document !== 'undefined' ? document.getElementById('hotbar') : null;
  const padEl = typeof document !== 'undefined' ? document.getElementById('pad') : null;
  const abtnsEl = typeof document !== 'undefined' ? document.querySelector('.abtns') : null;
  const visRect = (el) => {
    if (!el || el.hidden) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  };
  const hud = visRect(hudEl), hot = visRect(hotEl), pad = visRect(padEl), abtns = visRect(abtnsEl);
  const top = hud ? hud.bottom : (R.mobile ? (landscape ? 52 : 168) : 84);
  let bottom = R.cssH;
  if (hot) bottom = Math.min(bottom, hot.top);
  if (!landscape) {
    if (pad) bottom = Math.min(bottom, pad.top);
    if (abtns) bottom = Math.min(bottom, abtns.top);
  }
  const left = landscape && pad ? pad.right : 0;
  const right = landscape && abtns ? abtns.left : R.cssW;
  return {
    mobile: R.mobile,
    landscape,
    cssW: R.cssW,
    cssH: R.cssH,
    ts: R.ts,
    offsetY: R.offsetY,
    verticalTiles: +(R.cssH / R.ts).toFixed(2),
    chibiCss: [+(R.ts).toFixed(1), +(R.ts * 1.5).toFixed(1)],
    clearRect: { top: Math.round(top), bottom: Math.round(bottom), left: Math.round(left), right: Math.round(right) },
  };
}

// ---------- particles ----------
// Animation time in ms (W4-S2-04): the sim's 60 Hz gm.anim tick, or a capture's pinned act('clock', ms).
export const TICK_MS = 1000 / 60;
export function animNow(gm) { return (R.tnow = R.clockAt != null ? R.clockAt : gm && gm.anim ? gm.anim.tick * TICK_MS : R.tnow); }
// A test-hook action on a frozen clock: its hit has landed (pending soil reveals show, no particles) and the pose is idle.
export function settle() { R.fxQueue = []; R.useT = -1e9; R.feel = []; }
// W4-P-N04: nothing from one scene carries into the next (a new or loaded game, the title, an era turn, a night's sleep).
// Render caches (W3-S4-05): cleared at each start and era turn with clearArt() (main.js), so the last chapter's lights,
// shadows and silhouettes don't stay in memory; each is also a bounded LRU between turns. The fog and gradient sprites
// are a handful of fixed-size canvases and stay.
export function clearRenderCaches() { pxLights.clear(); pxEllipses.clear(); tintSils.clear(); }
// Test hook: the bounded caches themselves (art, lights, ellipses), for their sizes and caps.
export const renderCaches = () => ({ art: artCache, lights: pxLights, ellipses: pxEllipses });
export function clearFx() { for (const p of R.particles.splice(0)) if (p.tier) FREE.push(p); LIVE.fill(0); R.pops.length = 0; settle(); R.lastT = R.biteAt = null; R.petAt = -1e9; R.gait = {}; R.sweatK = R.lastSweat = null; }
// ---------- the particle pool (W4-S3-03, CD-WF4-04) ----------
// 160 slots made once: 96 Tier-1 ambient (steam, smoke, mist), 48 Tier-2 action, 16 Tier-3 climax. R.particles lists
// the live ones; a dead one is swap-removed and its slot goes back to the free list, so no frame allocates or filters.
const CAP = [0, 96, 48, 16], FREE = Array.from({ length: 160 }, () => ({})), LIVE = [0, 0, 0, 0];
const BLANK = { vx: 0, vy: 0, max: 0, col: '', s: 0, ring: 0, steam: 0, smoke: 0, dust: 0, heart: 0, spark: 0, round: 0, ground: 0, g: 0, drop: 0, w2: 0, pet: 0 };
function spawn(tier, o) {
  if (LIVE[tier] >= CAP[tier] || !FREE.length) return null;
  const p = Object.assign(FREE.pop(), BLANK, o);
  LIVE[p.tier = tier]++; p.max = p.max || p.life;
  R.particles.push(p);
  return p;
}
// Live particles: all of them, or one tier's.
export const activeParticleCount = (tier) => (tier ? LIVE[tier] : R.particles.length);
// A modal opening mid-swing shows the soil the swing has tilled; its puff still lands once play resumes.
export function revealSoil() { for (const q of R.fxQueue || []) q.shown = 1; }
// ---------- impact feel (W4-S2-03) ----------
// Contact lands on one beat after the press (CD-WF4-02): brisk verbs 33-50 ms, heavy strikes 67 ms, never 180 ms.
export const IMPACT_MS = { water: 33, dirt: 50, chip: 67, spark: 67, reach: 33, reel: 50 };
// Visual only (sim.tick never stops): hit-stop ticks, +/-2 art-px target shake, a 1 art-px crop bounce, a 1 art-px
// camera kick on heavy breaks and catches, a +/-1 art-px refusal bump. Reduced motion zeroes all of them and instead
// holds a 180 ms static impact pose and flashes the target bracket #FFF8D0 for one frame.
const SHAKE = [2, -2, 1, -1, 1, 0], BOUNCE = [-1, -1, -1, 0, 0], BUMP = [1, -1, 1, -1, 0, 0];
export function impact(o) { (R.feel || (R.feel = [])).push(o); }
export function feelAt(now) {
  const o = { stop: false, held: 0, kick: [0, 0], shake: {}, bounce: {}, bump: 0, flash: null, refuse: null };
  R.feel = (R.feel || []).filter((f) => now - f.at < 500 && f.at - now < 1000);
  for (const f of R.feel) {
    const k = Math.floor((now - f.at) / TICK_MS), key = f.x + ',' + f.y;
    if (k < 0) continue;
    // REFUSE_BUMP's amber x on the refused tile (6 ticks)
    if (f.bump && k < BUMP.length) o.refuse = [f.x, f.y];
    if (R.reduced) { if (f.flash && k === 0) o.flash = [f.x, f.y]; continue; }
    if (f.stop) { if (k < f.stop) o.stop = true; if (f.at >= R.useT) o.held += Math.min(now - f.at, f.stop * TICK_MS); }
    if (f.shake && k < SHAKE.length) o.shake[key] = SHAKE[k];
    if (f.bounce && k < BOUNCE.length) o.bounce[key] = BOUNCE[k];
    if (f.kick && k < 4) o.kick = f.kick;
    if (f.bump && k < BUMP.length) o.bump = BUMP[k] * f.bump;
  }
  return o;
}
// A bite: the bobber plunges and a water ring snaps out around it.
export function fishBite(x, y) { R.biteAt = R.tnow; addFx('water', x, y); }
// Pixel pose frame for a use `since` ms ago: the wind-up runs up to the impact beat, so the strike pose, its FX and
// its hit-stop land together; then the impact and recovery frames ease out, each held longer (45, 55, 65 ms, then the
// rest pose to the end of the state's length), W4-S1-01.
const useFrame = (since) => { const b = R.useBeat || 60, d = since - b; return d < 0 ? Math.floor(since / b * 3) : d < 45 ? 3 : d < 100 ? 4 : d < 165 ? 5 : 6; };
// `to`: a caught fish flies on an arc from the bobber to the angler (forward_pour_hold reel, W4-S2-01).
export function addPop(x, y, item, n, to) { R.pops.push({ x: x + 0.5, y: y + 0.2, ox: x + 0.5, oy: y + 0.2, to, item, n, t: 0 }); }
// A pop's icon: pixel art larger than 24 art px is reduced once, nearest-neighbour, into a 24 px box (no smoothing).
function popIcon(item, u) {
  const n = PX.on ? 24 : Math.round(u * 0.6), im = PA.iconSprite(item, n);
  if (!im) return iconCanvas(item, n);
  return im.width <= n && im.height <= n ? im : cached(`pop|${item}|${n}`, n, n, (g) => {
    const k = n / Math.max(im.width, im.height), w = Math.round(im.width * k), h = Math.round(im.height * k);
    g.imageSmoothingEnabled = false; g.drawImage(im, (n - w) >> 1, (n - h) >> 1, w, h);
  });
}
// Tool feedback: soil puffs and clods for the hoe, a splash ring and droplets for the jug, chips for the axe,
// sparks and grit for the pick. Reduced motion keeps a single short ring and no flying particles.
// `delay` ms: tool hits land on the swing's impact frame (pixel style: 180 ms in), not on the button press.
export function addFx(kind, x, y, delay = 0) {
  if (delay > 0) { (R.fxQueue || (R.fxQueue = [])).push({ kind, x, y, at: R.tnow + delay }); return; }
  const cx = x + 0.5, cy = y + 0.62;
  if (VFX[kind]) return verbFx(kind, cx, cy);
  if (kind === 'water' || kind === 'dirt') spawn(2, { ring: true, w2: kind === 'water', x: cx, y: cy, vx: 0, vy: 0, life: 22, max: 22, col: kind === 'water' ? '#d8f0ff' : '#c8a87a' });
  if (R.reduced) return;
  const spec = { dirt: [['#6a4a2e', '#8a6a48', '#4a3422'], 9, 0.07, 0.065], water: [['#bfe4fa', '#8cc8ec', '#ffffff'], 10, 0.05, 0.07], chip: [['#d8b07a', '#a87a48', '#f0d8a8'], 8, 0.08, 0.07], spark: [['#ffffff', '#ffe6a0', '#c8c4ba'], 9, 0.06, 0.09] }[kind] || [['#fff'], 6, 0.06, 0.06];
  const [cols, n, s, v] = spec;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, sp = v * (0.4 + Math.random() * 0.8);
    spawn(2, { x: cx, y: cy - 0.1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 26 + Math.random() * 10, col: cols[i % cols.length], s: s * (0.6 + Math.random() * 0.8), round: kind !== 'chip', ground: cy + 0.1 + Math.random() * 0.2, spark: kind === 'spark' });
  }
  if (kind === 'dirt') for (let i = 0; i < (PX.on ? 5 : 3); i++) spawn(2, { x: cx + (Math.random() - 0.5) * (PX.on ? 0.7 : 0.4), y: cy + (PX.on ? (Math.random() - 0.5) * 0.3 : 0), vx: (Math.random() - 0.5) * (PX.on ? 0.016 : 0.01), vy: PX.on ? -0.004 - Math.random() * 0.006 : -0.006, life: PX.on ? 54 : 40, max: PX.on ? 54 : 40, col: i % 2 ? '#c8a87a' : '#b89870', s: PX.on ? 0.15 : 0.22, dust: true });
}
// W4-S3-01 Three-Read verb FX: a primary glyph or ring (all that reduced motion keeps of a verb, held still), then a few restrained
// secondary bits. [primary glyph or 'ring', its colour, secondary count, their colours, their kind]
const VFX = {
  sweep: ['cres', '#f0f4dc', 4, ['#7ab84a', '#5a9a3a', '#a8d070'], 'chip'],
  leaf: ['star', '#f4c542', 4, ['#6ab04a', '#8ac858', '#4a8a32'], 'chip'],
  plant: ['ring', '#c8a87a', 3, ['#b89870', '#c8a87a'], 'dust'],
  cast: ['ring', '#d8f0ff', 3, ['#58e0ff', '#d8f0ff'], 'drop'],
  catch: ['ring', '#d8f0ff', 6, ['#58e0ff', '#d8f0ff', '#ffffff'], 'drop'],
  plus: ['plus', '#7ee88a', 1, ['#7ee88a'], 'plus'],
  glint: ['star', '#fff8d0', 0],
  burst: ['star', '#f4c542', 8, ['#f4c542', '#fff8d0'], 'star'],
};
// The restore, the glint and the goal burst (Tier 3) rise over the player's head; the rest sit on the tile.
const OVER_HEAD = { plus: 1, glint: 1, burst: 1 };
function verbFx(kind, cx, cy) {
  const [g, col, n, cols, sk] = VFX[kind], t = kind === 'burst' ? 3 : 2, y = OVER_HEAD[kind] ? cy - 1.9 : cy - 0.35;
  // reduced motion keeps no climax burst: the quest toast and its sound confirm it
  if (R.reduced && t === 3) return;
  spawn(t, g === 'ring' ? { ring: 1, w2: col === '#d8f0ff', x: cx, y: cy, life: 20, col } : { g, x: cx, y, life: 30, col, vy: g === 'plus' && !R.reduced ? -0.01 : 0 });
  if (R.reduced) return;
  for (let i = 0; i < n; i++) {
    const a = sk === 'star' ? i / n * 6.283 : -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = (sk === 'drop' ? 0.08 : 0.05) * (0.6 + Math.random() * 0.6), c = cols[i % cols.length];
    spawn(t, sk === 'dust' ? { dust: 1, x: cx + (Math.random() - 0.5) * 0.5, y: cy, vx: (Math.random() - 0.5) * 0.01, vy: -0.005, life: 30, col: c, s: 0.12 }
      : sk === 'plus' || sk === 'star' ? { g: sk, x: cx + (sk === 'plus' ? 0.3 : 0), y, vx: sk === 'star' ? Math.cos(a) * v : 0, vy: sk === 'star' ? Math.sin(a) * v : -0.014, life: 26 + i * 4, col: c }
        : { x: cx, y: cy - 0.1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 24 + Math.random() * 10, col: c, s: 0.05 + Math.random() * 0.03, drop: sk === 'drop', round: sk === 'drop', ground: cy + 0.1 + Math.random() * 0.2 });
  }
}
export const fxOverHead = (k) => !!OVER_HEAD[k];
// Hearts rising over a neighbour whose friendship just grew.
export function addHearts(x, y) {
  const n = R.reduced ? 1 : 5;
  for (let i = 0; i < n; i++) spawn(3, { x: x + (Math.random() - 0.5) * 0.5, y: y - 1.6, vx: (Math.random() - 0.5) * 0.01, vy: -0.016 - Math.random() * 0.01, life: 60 + i * 6, max: 60 + i * 6, heart: true, s: 0.2 + Math.random() * 0.08 });
}
// W6-S4-11: a scratch behind the ears lifts one small pixel heart (the gift heart, same size) over each animal in the
// pen, in turn with its hop (3 ticks apart), on the action tier. It is motion, so none under reduced motion; the pen's
// hay mound and waiting-product bubble (W2-S1-03) stay the still cues there.
export function addPetHearts(animals) {
  if (R.reduced) return 0;
  let n = 0;
  animals.forEach((a, i) => { if (spawn(2, { x: a.x, y: a.y - (a.kind === 'hen' ? 0.7 : 1.2), vx: 0, vy: -0.011, life: 42 + i * 3, heart: true, s: 0.16, pet: 1 })) n++; });
  return n;
}
// Live pet hearts (tests count only these: ambient and other hearts are not theirs, ruling 9).
export const petHeartCount = () => R.particles.filter((p) => p.pet).length;
// W4-S3-04: a Loved gift that doesn't raise a heart level. A compact burst on the action tier: 2 hearts side by side
// (1 under reduced motion), the same pixel heart, rising slower and fading sooner than the level-up's climax burst.
export function addGiftHearts(x, y) {
  const n = R.reduced ? 1 : 2;
  for (let i = 0; i < n; i++) spawn(2, { x: x + (n > 1 ? (i - 0.5) * 0.4 : 0), y: y - 1.5, vx: 0, vy: R.reduced ? -0.006 : -0.011, life: 42 + i * 6, heart: true, s: 0.16 });
}

// ---------- the frame ----------
export function draw(gm, ui) {
  const S = gm.S, ctx = R.ctx, ts = R.ts, u = R.u, dpr = R.dpr;
  // Animation runs on the sim's pausable tick (W4-S2-04); captures can pin it (act('clock', ms)).
  const now = animNow(gm), wall = performance.now();
  // art px
  const fe = R.lastFeel = feelAt(now), q = Math.max(1, Math.round(u / 32));
  const dt = fe.stop ? 0 : R.lastT == null ? 1 : Math.max(0, Math.min(3, (now - R.lastT) / 16.67)); R.lastT = now;
  R.frames++;
  if (PA.SIZES) PA.SIZES.u = u;
  const sea = sim.season(S);
  const P = palette(S.ch, sea);
  const cam = camera(gm);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = P.forest; ctx.fillRect(0, 0, R.canvas.width, R.canvas.height);
  const sx0 = Math.floor(cam.x), sy0 = Math.floor(cam.y), sx1 = Math.ceil(cam.x + R.cssW / ts), sy1 = Math.ceil(cam.y + R.cssH / ts);
  const ox = -cam.x * u + fe.kick[0] * q, oy = -cam.y * u + fe.kick[1] * q;
  // Painted art arriving: rebake once things settle (not once per image).
  // Only textures and this chapter's buildings live in the baked chunks; other images need no rebake.
  if (ART.dirty && (ART.pending === 0 || wall - R.artFlushT > 600)) {
    ART.dirty = false; R.artFlushT = wall;
    const mine = PA.buildingNames(S.ch);
    // (A building's snow-day variant never lives in a chunk, so its arrival needn't rebake.)
    if (ART.fresh.some((n) => n.startsWith('tex-') || n.startsWith('prop-') || (mine.has(n) && !n.endsWith('-snow')))) { R.chunks.clear(); R.bakedKey = null; }
    ART.fresh.length = 0;
  }
  // Pixel style: when the chapter, season, house or weather changes (or textures arrive), the whole map's 12 chunks
  // are baked in one go: a single pause at a scene change (behind the chapter card or the wipe), so walking never
  // bakes. At 32 px per tile a chunk is 512 x 512, too costly to meet for the first time mid-walk on a phone.
  if (PX.on && terrainReady()) {
    const key = `${S.ch}|${P.sea}|${S.houseStyle || ''}|${S.weather === 'snow' ? 1 : 0}|${R.cu}`;
    if (key !== R.bakedKey) { R.bakedKey = key; for (let cy = 0; cy * CHUNK < H; cy++) for (let cx = 0; cx * CHUNK < W; cx++) chunkCanvas(gm, cx, cy, P); }
  }
  // Chunks (baked at R.cu px per tile, drawn at R.u).
  const cs = CHUNK * u;
  for (let cy = Math.max(0, Math.floor(sy0 / CHUNK)); cy <= Math.min(Math.floor((H - 1) / CHUNK), Math.floor(sy1 / CHUNK)); cy++)
    for (let cx = Math.max(0, Math.floor(sx0 / CHUNK)); cx <= Math.min(Math.floor((W - 1) / CHUNK), Math.floor(sx1 / CHUNK)); cx++)
      ctx.drawImage(chunkCanvas(gm, cx, cy, P), Math.round(ox + cx * cs), Math.round(oy + cy * cs), cs, cs);
  ctx.setTransform(1, 0, 0, 1, Math.round(ox), Math.round(oy));
  // Soil.
  drawSoil(ctx, S, sx0, sy0, sx1, sy1, u);
  waterFx(ctx, gm, sx0, sy0, sx1, sy1, u, now);
  // Dynamic layer: every entry has a sort key (its base row), a draw function and optionally a shadow.
  const list = [];
  const inView = (x, y) => x >= sx0 - 3 && x <= sx1 + 2 && y >= sy0 - 1 && y <= sy1 + 4;
  const pl = S.player;
  if (!gm.world._fences) gm.world._fences = new Set(gm.world.fixed.filter((f) => f.t === 'pen').map((f) => f.x + ',' + f.y));
  R.fenceAt = (x, y) => gm.world._fences.has(x + ',' + y) || (S.objs[x + ',' + y] && S.objs[x + ',' + y].t === 'fence');
  const snow = S.weather === 'snow';
  // test hook: tree sprite names drawn this frame (W3-S2-05)
  R.lastTreeArt = new Set();
  R.lastTroughState = null;
  for (const [k, o] of Object.entries(S.objs)) {
    const [x, y] = k.split(',').map(Number); if (!inView(x, y)) continue;
    const e = objEntry(ctx, o, x, y, P, u, pl, snow, S, now), sx = fe.shake[k];
    if (e && sx) { const d0 = e.d; e.d = () => { ctx.translate(sx * q, 0); d0(); ctx.translate(-sx * q, 0); }; }
    list.push(e);
  }
  for (const f of gm.world.fixed) if (f.t !== 'yard' && inView(f.x, f.y)) list.push(objEntry(ctx, f, f.x, f.y, P, u, pl, snow, S, now));
  // W2-S4-02: First harvest open and crops in the pack: a small gold glint over the shipping bin's lid.
  R.lastBinGlint = null;
  if (sim.binGlint(S)) {
    const bf = gm.world.fixed.find((f) => f.t === 'bin');
    if (bf && inView(bf.x, bf.y)) { R.lastBinGlint = { x: bf.x, y: bf.y }; list.push({ y: bf.y + 0.96, d: () => drawBinGlint(ctx, bf.x, bf.y, u, now) }); }
  }
  for (const l of gm.world.lamps) {
    if (l.door && l.k === 'lantern' && inView(Math.floor(l.x), Math.floor(l.y))) {
      // the small bracket lantern, at its own size (no 0.62 sub-draw)
      const sp = PA.lampSprite('door', u);
      if (sp) { const lx = (l.x + 0.75) * u, ly = (l.y + 0.55) * u; list.push({ y: l.y + 0.55, d: () => ctx.drawImage(sp.c, lx + sp.ox, ly + sp.oy) }); }
    }
    if (!(l.post || l.k === 'fire') || !inView(Math.floor(l.x), Math.floor(l.y))) continue;
    const sp = PA.lampSprite(l.k, u);
    // A lamp post is thin, so it simply stands in front of the player (a see-through checker over the face read as a
    // mesh); the painted style's 45% see-through post went with that style (W3-S5-12).
    if (sp) list.push({ y: l.y + 0.05, sil: l.k === 'fire' ? null : { c: sp.c, bx: l.x * u, by: (l.y + 0.05) * u, ox: sp.ox, oy: sp.oy }, d: () => { ctx.drawImage(sp.c, l.x * u + sp.ox, (l.y + 0.05) * u + sp.oy); if (l.k === 'fire') fireFlicker(ctx, l, u, now, sim.darkness(S), S.weather); } });
    else if (l.post) list.push({ y: l.y, d: () => ctx.drawImage(objSprite({ t: 'lamp' }, P, u), (l.x - 0.5) * u, (l.y - 1.5) * u) });
  }
  // Pixel style, 1886 on: the springs as drawn props (stone spring boxes, the open display spring, the built soaking
  // pool) in the sorted layer; the chunk bake leaves those tiles to them.
  // test hooks (W3-S3-03)
  R.lastColdSpring = null; R.lastMillrace = null;
  for (const k of Object.keys(gm.world.special)) {
    const [x, y] = k.split(',').map(Number), kind = gm.world.special[k], name = springProp(S.ch, x, y, kind);
    if (!name || !inView(x, y) || (kind === 'soak' && (gm.world.special[(x - 1) + ',' + y] === 'soak' || gm.world.special[x + ',' + (y - 1)] === 'soak'))) continue;
    // one basin over the spring's two tiles
    if (kind === 'cold' && gm.world.special[(x - 1) + ',' + y] === 'cold') continue;
    const sp = PA.decoSprite(name, 1, u); if (!sp) continue;
    const bx = kind === 'soak' || kind === 'cold' ? (x + 1) * u : (x + 0.5) * u, by = kind === 'soak' ? (y + 2) * u : (y + 0.95) * u;
    if (kind === 'cold') R.lastColdSpring = { name, x, y };
    list.push({ y: by / u, d: () => ctx.drawImage(sp.c, bx + sp.ox, by + sp.oy) });
  }
  R.lastShoreDebris = [];
  if (PX.on) for (const [name, dx, dy, sink] of PA.SHORE_DEBRIS[S.ch] || []) {
    const tx = Math.floor(dx), ty = Math.floor(dy - 0.05);
    // only ever standing in shallow water
    if (!inView(tx, ty) || gm.world.g[ty * W + tx] !== G.WATER) continue;
    const sp = PA.sunkSprite(name, sink); if (!sp) continue;
    R.lastShoreDebris.push({ name, x: tx, y: ty });
    list.push({ y: dy, d: () => ctx.drawImage(sp.c, Math.round(dx * u + sp.ox), Math.round(dy * u + sp.oy)) });
  }
  for (const [name, dx, dy, dw] of [...(PA.DECO[S.ch] || []), ...(PX.on ? PA.STREET_PROPS[S.ch] || [] : [])]) {
    const tx = Math.floor(dx), ty = Math.floor(dy - 0.05), k = tx + ',' + ty;
    if (!inView(tx, ty) || S.objs[k] || S.crops[k]) continue;
    const sp = PA.decoSprite(name, dw, u);
    if (sp) list.push({ y: dy, sh: [dx, dy + 0.02, dw * 0.46], d: () => ctx.drawImage(sp.c, dx * u + sp.ox, dy * u + sp.oy) });
  }
  R.lastScatter = [];
  if (PX.on) scatter(gm, list, ctx, sx0, sy0, sx1, sy1, u);
  const labels = { buildings: [], bubbles: [], tags: [] };
  R.lastLabels = labels;
  // test hook (W3-S4-04): art drawn per building and corner bush
  R.lastVariety = { buildings: [], bushes: [] };
  for (const b of gm.world.buildings) {
    if (b.x + b.w < sx0 - 1 || b.x > sx1 + 1 || b.y > sy1 + 1 || b.y + b.h < sy0 - 1) continue;
    const sp = PA.buildingSprite(S.ch, b, u, S.weather === 'snow');
    if (sp) { const a = PA.buildingArt(S.ch, b); R.lastVariety.buildings.push({ id: b.id, art: a.name, flip: a.flip }); }
    // A building drawn over the player (its upper storeys rise above its footprint) leaves the player hidden:
    // the player is redrawn as a see-through silhouette on top (below), so the building stays solid.
    if (sp && pl.y < b.y + b.h - 0.02 && pl.y * u > sp.y + u * 0.5 && pl.x * u > sp.x + u * 0.3 && pl.x * u < sp.x + sp.w - u * 0.3) R.playerHidden = true;
    if (sp) {
      const cls = buildingClass(S.ch, b);
      const open = isBuildingOpen(S, b);
      if (cls === 'A') list.push({ y: b.y + b.h - 0.15, d: () => drawWelcomeMat(ctx, b, u, open) });
      list.push({ y: b.y + b.h - 0.02, d: () => { ctx.drawImage(sp.c, sp.x, sp.y); drawBuildingCues(ctx, b, sp, u, S, cls, open); if (b.label) buildingLabel(ctx, b, sp, u, P, labels, S); } });
    }
    if (b.id === 'farmhouse' && sim.goalsDone(S) && !S.finished) list.push({ y: b.y + b.h + 0.01, d: () => drawDoorBeacon(ctx, b, u, now) });
    if (PX.on && sp && b.id === 'mill') { const a = PA.buildingArt(S.ch, b); R.lastMillrace = { flip: a.flip, x0: MILLRACE.fromX, x1: (a.flip ? sp.x + MILLRACE.chute : sp.x + sp.w - MILLRACE.chute) / u }; list.push({ y: b.y + b.h - 0.03, d: () => drawMillrace(ctx, b, sp, a.flip, u) }); }
    // Corner bushes planted asymmetrically (W3-S4-04): one corner, the other, or both at different insets, picked per
    // building, and each bush a variant of its own (propSprite's strip cell), so the street never mirrors itself.
    const hb = (((b.x * 7 + b.y * 13) % 4) + 4) % 4;
    const corners = hb === 0 ? [b.x + 0.35] : hb === 1 ? [b.x + b.w - 0.35] : hb === 2 ? [b.x + 0.35, b.x + b.w - 0.85] : [b.x + 0.85, b.x + b.w - 0.35];
    if (sp && S.ch >= 3 && b.id !== 'farmhouse' && b.w === 5 && !(PX.on && (sea === 'wi' || S.weather === 'snow'))) for (const [ci, fx] of corners.entries()) {
      // Variant key: neighbouring keys for the two corners, so a pair never repeats one cell (the strip's N is 2-3).
      const vx = b.x + ci;
      const bs = PA.propSprite('bush', u * 0.8, vx, b.y);
      R.lastVariety.bushes.push({ id: b.id, x: fx, cell: (PA.variantIndex('bush', vx, b.y) || {}).i ?? null });
      if (bs) list.push({ y: b.y + b.h + 0.01, d: () => ctx.drawImage(bs.c, fx * u + bs.ox, (b.y + b.h - 0.02) * u + bs.oy) });
    }
  }
  R.lastRipeDithered = 0;
  for (const [k, c] of Object.entries(S.crops)) {
    const [x, y] = k.split(',').map(Number); if (!inView(x, y)) continue;
    const by = (fe.bounce[k] || 0) * q;
    list.push({ y: y + 0.9, d: () => {
      if (by) ctx.translate(0, by);
      const st = sim.cropStage(c), sp = PA.cropSprite(c.id, st, u);
      // Exempt stage-4 ripe crops from seeThrough() dithering so harvestable produce always reads solid and crisp.
      const front = y + 0.9 > pl.y && y < pl.y + 1.2 && Math.abs(x + 0.5 - pl.x) < 0.8 && st === 3;
      if (front && !(PX.on && sp)) ctx.globalAlpha = 0.5;
      if (sp && front && PX.on) seeThrough(ctx, sp.c, (x + 0.5) * u + sp.ox, (y + 0.86) * u + sp.oy);
      else if (sp) ctx.drawImage(sp.c, (x + 0.5) * u + sp.ox, (y + 0.86) * u + sp.oy); else ctx.drawImage(cropSprite(c.id, st, u), x * u, (y - 0.4) * u);
      ctx.globalAlpha = 1;
      if (st === 4) ripeBadge(ctx, x, y, u, now);
      if (by) ctx.translate(0, -by);
    } });
  }
  for (const [k, id] of Object.entries(S.forage)) {
    const [x, y] = k.split(',').map(Number); if (!inView(x, y)) continue;
    list.push({ y: y + 0.6, d: () => {
      const cx = (x + 0.5) * u, cy = (y + 0.8) * u;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(cx, cy, u * 0.25, u * 0.08, 0, 0, 7); ctx.fill();
      if (PX.on) {
        const s = PX.S, rx = Math.round(u * 0.28), ry = Math.round(u * 0.11);
        const gx = Math.round(cx), gy = Math.round(cy);
        ctx.fillStyle = 'rgba(244,218,148,0.68)';
        ctx.fillRect(gx - rx, gy + ry, rx * 2, s);
        ctx.fillRect(gx - rx + s, gy - ry, rx * 2 - s * 2, s);
      } else {
        ctx.strokeStyle = 'rgba(244,218,148,0.55)'; ctx.lineWidth = Math.max(1, u * 0.03);
        ctx.beginPath(); ctx.ellipse(cx, cy, u * 0.28, u * 0.10, 0, 0, 7); ctx.stroke();
      }
      const ic = PA.iconSprite(id, Math.round(u * 0.7)) || iconCanvas(id, Math.round(u * 0.7));
      // Pixel icons are up to a tile (32 px box, W3-P-N02): centre them on the drop and stand them on its shadow.
      if (PX.on && ic.width > u * 0.75) ctx.drawImage(ic, Math.round(cx - ic.width / 2), Math.round(cy + u * 0.06 - ic.height));
      else ctx.drawImage(ic, (x + 0.15) * u, (y + 0.05) * u);
    } });
  }
  // W4-S1-04: livestock lift 1 art px on every other step while they walk (cow 380, goat 240, hen 160 ms a step) and
  // hop 2-3 art px in turn when petted, all on whole art px; still under reduced motion.
  // W3-S1-05: each animal plays its 2-frame strip (painted.js animalSprite): the step cell on the lifted step while it
  // walks, and a short weight shift while it stands (the step cell for the last quarter of IDLE_MS, offset per animal
  // so a pen never shifts in unison). Reduced motion holds the standing cell.
  R.animDy = []; R.animFrame = [];
  S.animals.forEach((a, i) => list.push({ y: a.y, sh: [a.x, a.y, a.kind === 'hen' ? 0.2 : 0.45], d: () => {
    const walking = !!a.tx && (a.x !== a.tx || a.y !== a.ty), stepUp = Math.floor(now / STEP_MS[a.kind]) % 2 === 1;
    const fr = R.reduced ? 0 : walking ? (stepUp ? 1 : 0) : (now / IDLE_MS[a.kind] + i * 0.37) % 1 >= 0.75 ? 1 : 0;
    const sp = PA.animalSprite(a.kind, a.face || 'right', u, fr), k = Math.floor((now - R.petAt) / TICK_MS) - i * 3;
    const dy = R.reduced ? 0 : -(HOP[k] || 0) - (walking && stepUp ? 1 : 0);
    R.animDy[i] = dy; R.animFrame[i] = sp ? sp.frame : null;
    if (sp) ctx.drawImage(sp.c, Math.round(a.x * u / q) * q + sp.ox, Math.round(a.y * u / q + dy) * q + sp.oy); else ctx.drawImage(animalSprite(a.kind, a.face || 'right', u), (a.x - 0.5) * u, (a.y - 0.95) * u + dy * q);
  } }));
  // The pixel style's atlases have a 6-step walk, a 5-frame tool swing and a 2-frame idle breath.
  const pxPeople = PX.on && !!PA.pxPeople();
  // `t` counts frames of the 4-frame stride; the 6-step pixel walk plays the same cycle.
  const walkFrame = (t) => 'walk' + (Math.floor(pxPeople ? t * 1.5 : t) % (pxPeople ? 6 : 4));
  const idleFrame = (seed, breath = 650) => (pxPeople && !R.reduced && Math.floor(now / breath + seed) % 2 ? 'idle1' : 'idle');
  for (const [id, n] of Object.entries(S.npcs)) {
    // W4-S1-04: on arriving a person settles 180 ms, still facing the way they walked, before turning.
    const g = R.gait[id] || (R.gait[id] = { mv: false, f: n.face, at: -1e9 });
    if (g.mv && !n.moving) g.at = now;
    g.mv = n.moving; if (n.moving) g.f = n.face;
    const settling = !R.reduced && now >= g.at && now - g.at < 180;
    const look = lookFace(g, n, pl, now, !settling);
    g.face = settling ? g.f : look || n.face || 'down';
    if (n.hidden || !inView(Math.floor(n.x), Math.floor(n.y))) continue;
    const p = PEOPLE[id], [step, breath] = gaitOf(id), face = R.gait[id].face;
    list.push({ y: n.y, sh: [n.x, n.y, 0.3], d: () => {
      const moving = n.moving && !R.reduced;
      const sp = PA.personSprite(id, p.look, face, moving ? walkFrame(now / step) : idleFrame(n.x * 0.7, breath), u);
      if (sp) ctx.drawImage(sp.c, n.x * u + sp.ox, n.y * u + sp.oy);
      else ctx.drawImage(personSprite(id, p.look, face, moving ? (Math.floor(now / step) % 2) : 0, u), (n.x - 0.5) * u, (n.y - 1.5) * u);
    } });
  }
  if (PX.on && pxPeople && S.ch > 1) for (const w of townsfolk(gm, now)) {
    if (!inView(Math.floor(w.x), Math.floor(w.y))) continue;
    list.push({ y: w.y, sh: [w.x, w.y, 0.3], d: () => { const sp = PA.personSprite(w.id, w.look, w.face, R.reduced ? 'idle' : walkFrame(w.step), u); if (sp) ctx.drawImage(sp.c, w.x * u + sp.ox, w.y * u + sp.oy); } });
  }
  const look = CHAPTERS[S.ch].look;
  R.rodTipPx = null;
  list.push({ y: pl.y + 0.001, sh: [pl.x, pl.y, 0.3], d: () => {
    // W4-S2-01: the pose comes from gm.anim's state and its tick-0 snapshot (tool, facing), never from the live hotbar.
    // A use stamped on a different clock (captures pin it) counts as long ago; hit-stop holds the pose (W4-S2-03).
    const A = gm.anim || {}, prof = ACT_PROFILE[A.st], beat = R.useBeat || 50, end = (A.len || 15) * TICK_MS;
    let since = prof && now >= R.useT ? now - R.useT - fe.held : 1e9;
    // Reduced motion: no swing, but a crisp 180 ms static impact pose confirms the action.
    const still = R.reduced && since < 180;
    if (still) since = beat + 1;
    const acting = R.reduced ? still : since < end, uf = useFrame(since), rest = since < beat ? 0 : since < beat + 100 ? 1 : 2;
    const fishing = S.fishing || (acting && prof === 'fish');
    // W4-S1-03: the chapter's steward sets the stride and the breath; a tired walk is 0.7x the cadence.
    const G = GAIT[S.ch] || GAIT[1];
    let frame = pl.moving && !R.reduced ? walkFrame(pl.walk * TICK_MS / G[0] / (A.st === 'FATIGUED_WALK' ? 10 / 7 : 1)) : idleFrame(0, G[1]);
    // W4-S1-14: a tired walk sheds a sweat bead from the brow every 90 ticks of the anim clock (none under reduced motion).
    if (A.st === 'FATIGUED_WALK' && !R.reduced && Math.floor(A.tick / 90) !== R.sweatK) {
      R.sweatK = Math.floor(A.tick / 90);
      const sx = pl.x + (pl.face === 'left' ? -0.26 : 0.26), sy = pl.y - 1.08;
      if (spawn(1, { x: sx, y: sy, vx: (pl.face === 'left' ? -1 : 1) * 0.008, vy: -0.012, life: 26, col: '#bfe4fa', s: 0.05, drop: true, round: true, ground: pl.y - 0.15 })) R.lastSweat = { tick: A.tick, x: sx, y: sy };
    }
    if (!pxPeople) { if (acting || fishing) frame = since < 110 && prof === 'strike' ? 'use0' : 'use1'; }
    else if (fishing) frame = A.st === 'FISH_WAIT' || (A.st === 'FISH_CAST' && rest === 2) ? 'use4' : A.st === 'FISH_BITE' ? 'use3' : ['use2', 'use3', 'use4'][A.st === 'FISH_REEL' ? [1, 0, 2][rest] : rest];
    else if (acting) frame = prof === 'strike' ? (uf < 5 ? 'use' + uf : frame)
      : prof === 'reach' ? (rest === 2 ? frame : ['use4', 'use3'][rest]) : prof === 'pour' ? ['use4', 'use3', 'use3'][rest] : ['use2', 'use3', 'use4'][rest];
    // W4-B27 (ruling 17): a tired walk draws the sheet's tired row (shoulders sagged, head down) where it ships one.
    const tired = A.st === 'FATIGUED_WALK' && !acting && !fishing;
    if (tired && (!R.tiredLook || R.tiredLook.base !== look)) R.tiredLook = { base: look, look: { ...look, tired: true } };
    const sp = PA.personSprite('player' + S.ch, tired ? R.tiredLook.look : look, pl.face, frame, u);
    R.tiredDrawn = tired;
    // A native Wave 3 sheet (Decision 94) blits its own use frames intact: no 62% slice, no body offset (CD-WF3-01).
    R.nat = !!sp && sp.source === 'wave3-atlas';
    const tool = acting && prof !== 'reach' && prof !== 'fish' ? A.tool : null;
    // W4-S1-05: every held tool sits in the drawn fists, CHAR_RIG.handSocket on a native Wave 3 sheet (W3-S1-04) and
    // CHAR_RIG.fallbackSocket on the Blender-px cells; the socket also sets the tool's angle and whether it goes behind.
    const sock = tool ? heldSocket(R.nat, pl.face, prof, prof === 'strike' ? 'use' + Math.max(0, Math.min(6, uf)) : frame) : null;
    const behind = sock ? sock.zBehind : pl.face === 'up';
    // Ch 5-6 tiller: a 1 art-px chassis shudder on its churn pulses (ticks 3, 5, 7).
    const shud = prof === 'tiller' && !R.reduced && [3, 5, 7].includes(Math.floor(since / TICK_MS)) ? q : 0;
    R.lastPose = still ? { frame, still: true } : null;
    R.lastAct = { st: A.st || 'IDLE', frame, tool, prof: acting ? prof : null };
    if (fe.bump || shud) ctx.translate(fe.bump * q + shud, 0);
    if (tool && behind) toolSwing(ctx, S, pl, since, u, tool, sock, prof);
    if (fishing && pl.face === 'up') R.rodTipPx = drawRod(ctx, pl, rodAngle(A, since, rest, now), u);
    // Drawn whole: the 62% crouch slice (pxCrouch) is retired; the sheets' use cells carry the crouch (CD-WF4-03).
    if (sp) ctx.drawImage(sp.c, pl.x * u + sp.ox, pl.y * u + sp.oy);
    if (sp) R.playerSprite = { c: sp.c, x: pl.x * u + sp.ox, y: pl.y * u + sp.oy };
    else ctx.drawImage(personSprite('player' + S.ch, look, pl.face, pl.moving && !R.reduced ? (Math.floor(pl.walk / 8) % 2) : 0, u), (pl.x - 0.5) * u, (pl.y - 1.5) * u);
    if (tool && !behind) toolSwing(ctx, S, pl, since, u, tool, sock, prof);
    if (fishing && pl.face !== 'up') R.rodTipPx = drawRod(ctx, pl, rodAngle(A, since, rest, now), u);
    if (fe.bump || shud) ctx.translate(-fe.bump * q - shud, 0);
  } });
  if (R.bench) benchActors(list, ctx, cam, u, now);
  // Shadows first (under everything in the sorted layer), then the layer.
  const sun = sunShadow(S);
  if (sun.a > 0.01) {
    ctx.save();
    for (const b of gm.world.buildings) {
      if (b.x + b.w < sx0 - 4 || b.x > sx1 + 4 || b.y > sy1 + 2 || b.y + b.h < sy0 - 3) continue;
      const sp = PA.buildingSprite(S.ch, b, u, S.weather === 'snow');
      if (sp) { ctx.globalAlpha = sun.a * 1.15; ctx.drawImage(silhouette(sp.c), sp.x + sun.sx * u * 0.55, sp.y + u * 0.18); ctx.globalAlpha = 1; }
    }
    for (const it of list) if (it.sh) blobShadow(ctx, it.sh[0], it.sh[1], it.sh[2], u, sun);
    for (const it of list) if (it.sil) silShadow(ctx, it.sil, u, sun);
    ctx.restore();
    ctx.setTransform(1, 0, 0, 1, Math.round(ox), Math.round(oy));
  }
  list.sort((a, b) => a.y - b.y);
  // Target highlight under the dynamic layer's top (3-tile preview for Ch 5-6 Garden Tiller over FIELD).
  R.lastTargetTiles = [];
  R.lastMisfireX = null;
  if (ui.showTarget) {
    const t = ui.targetOverride || sim.target(gm);
    const sel = sim.selected(S);
    const isTiller = !ui.targetOverride && S.ch >= 5 && sel && sel.id === 'hoe' && sim.inField(t.x, t.y);
    const isBrassJug = !ui.targetOverride && !!(S.flags && S.flags.brassJug) && sel && sel.id === 'jug' && !!S.soil[sim.key(t.x, t.y)];
    const targetTiles = isTiller
      ? sim.lineTiles(S, t.x, t.y, 3).filter(([tx, ty], i) => i === 0 || sim.inField(tx, ty))
      : isBrassJug
        ? sim.lineTiles(S, t.x, t.y, 2).filter(([tx, ty], i) => i === 0 || !!S.soil[sim.key(tx, ty)])
        : [[t.x, t.y]];
    // W2-S1-12: with the hoe out, bare grass outside the field gets an amber bracket and an x (a press there only
    // answers "Till inside your field"), so the first Day-1 press is never a silent miss.
    const misfire = !ui.targetOverride && !isTiller && sel && sel.id === 'hoe' && sim.hoeMisfire(gm, t.x, t.y);
    R.lastTargetTiles = targetTiles.map(([tx, ty]) => ({ x: tx, y: ty, canTill: isTiller ? sim.canTill(gm, tx, ty) : null, misfire }));
    if (misfire) R.lastMisfireX = [t.x, t.y];
    for (const [tx, ty] of targetTiles) {
      const dim = misfire || (isTiller && !sim.canTill(gm, tx, ty));
      const inner = dim ? 'rgba(224,158,72,0.88)' : 'rgba(255,250,235,0.95)';
      // corner brackets on whole pixels: light inner line, dark outer line
      if (PX.on) {
        const x0 = tx * u, y0 = ty * u, L = Math.max(3, u >> 2), q = PX.S;
        for (const [col, o] of [['rgba(20,16,12,0.85)', 0], [inner, q]]) {
          ctx.fillStyle = col;
          for (const [cx, cy, sx, sy] of [[x0 + o, y0 + o, 1, 1], [x0 + u - q - o, y0 + o, -1, 1], [x0 + o, y0 + u - q - o, 1, -1], [x0 + u - q - o, y0 + u - q - o, -1, -1]]) {
            ctx.fillRect(sx > 0 ? cx : cx - L + q, cy, L, q); ctx.fillRect(cx, sy > 0 ? cy : cy - L + q, q, L);
          }
        }
      } else {
        ctx.lineWidth = Math.max(2, u * 0.06);
        ctx.strokeStyle = 'rgba(20,16,12,0.85)'; ctx.strokeRect(tx * u + u * 0.06, ty * u + u * 0.06, u * 0.88, u * 0.88);
        ctx.strokeStyle = inner; ctx.lineWidth = Math.max(1, u * 0.03); ctx.strokeRect(tx * u + u * 0.06, ty * u + u * 0.06, u * 0.88, u * 0.88);
      }
    }
  }
  for (const it of list) it.d();
  R.lastFlash = null;
  // reduced motion: a one-frame #FFF8D0 inner bracket on the tile the action landed on
  if (fe.flash) {
    const [fx, fy] = R.lastFlash = fe.flash, x0 = fx * u + 2 * q, y0 = fy * u + 2 * q, w = u - 4 * q;
    ctx.fillStyle = '#FFF8D0'; ctx.fillRect(x0, y0, w, q); ctx.fillRect(x0, y0 + w - q, w, q); ctx.fillRect(x0, y0, q, w); ctx.fillRect(x0 + w - q, y0, q, w);
  }
  if (R.lastMisfireX) drawMisfireX(ctx, R.lastMisfireX[0], R.lastMisfireX[1], u);
  R.lastRefuseX = fe.refuse && fe.refuse[0] != null ? fe.refuse : null;
  if (R.lastRefuseX && String(R.lastRefuseX) !== String(R.lastMisfireX)) drawMisfireX(ctx, R.lastRefuseX[0], R.lastRefuseX[1], u);
  // X-ray: a player hidden behind a building shows through as a faint copy (the Stardew / SNES convention).
  if (R.playerHidden && R.playerSprite) { const p0 = R.playerSprite; seeThrough(ctx, p0.c, p0.x, p0.y); }
  R.playerHidden = false;
  // Unified collision-free world overlay pass: quest bubbles centered above NPC heads, then NPC name tags
  // stacked cleanly above bubbles, peer tags, and building signboards using exact pixel measurements.
  // Hide background world NPC tags while a dialogue modal is open.
  const occupied = labels.buildings.map((r) => ({ ...r }));
  const pad = PX.on ? PX.S : Math.max(1, Math.round(u * 0.04));
  const stepGap = PX.on ? 2 * PX.S : Math.max(2, Math.round(u * 0.08));
  const overlapsAny = (x, y, w, h) => occupied.some((r) => x < r.x + r.w + pad && r.x < x + w + pad && y < r.y + r.h + pad && r.y < y + h + pad);
  const npcBubbleTop = {};
  for (const [id, n] of Object.entries(S.npcs)) {
    if (n.hidden || !inView(Math.floor(n.x), Math.floor(n.y))) continue;
    const qb = questBubbleInfo(gm, id, n);
    if (!qb) continue;
    const dim = bubbleSize(qb.text, u);
    const cx = Math.round(n.x * u);
    let topY = Math.round((n.y - 1.76) * u - dim.h / 2);
    const leftX = Math.round(cx - dim.w / 2);
    for (let k = 0; k < 6 && overlapsAny(leftX, topY, dim.w, dim.h); k++) topY -= dim.h + stepGap;
    const cy = Math.round(topY + dim.boxH / 2 + dim.border);
    bubble(ctx, cx, cy, qb.text, u, qb.bg, qb.fg, qb.outline);
    const rect = { id, kind: qb.kind, text: qb.text, x: leftX, y: topY, w: dim.w, h: dim.h };
    occupied.push(rect);
    labels.bubbles.push(rect);
    npcBubbleTop[id] = topY;
  }
  if (ui.modal !== 'dialog') {
    if (!PX.on) { ctx.font = `bold ${Math.round(u * 0.3)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; }
    for (const [id, n] of Object.entries(S.npcs)) {
      if (n.hidden || Math.hypot(n.x - pl.x, n.y - pl.y) > 3.2) continue;
      const name = PEOPLE[id].name.split(' ')[0];
      if (PX.on) {
        const up = name.toUpperCase();
        const l = pxSmallLabel(up, undefined, undefined, PX.S);
        const w = (pxSmallWidth(up) + 2) * PX.S, h = (PX_SMALL_H + 2) * PX.S;
        const x = Math.round(n.x * u - w / 2);
        let y = npcBubbleTop[id] != null ? npcBubbleTop[id] - h - stepGap : Math.round((n.y - 1.88) * u - h);
        for (let k = 0; k < 8 && overlapsAny(x, y, w, h); k++) y -= h + stepGap;
        ctx.drawImage(l, x, y);
        const rect = { id, name: up, x, y, w, h };
        occupied.push(rect);
        labels.tags.push(rect);
      } else {
        const w = Math.ceil(ctx.measureText(name).width + u * 0.3), h = Math.ceil(u * 0.38);
        const x = Math.round(n.x * u - w / 2);
        let y = npcBubbleTop[id] != null ? Math.round(npcBubbleTop[id] - h - stepGap) : Math.round((n.y - 2.38) * u);
        for (let k = 0; k < 8 && overlapsAny(x, y, w, h); k++) y -= h + stepGap;
        ctx.fillStyle = 'rgba(16,14,12,0.82)'; ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#ffffff'; ctx.fillText(name, x + w / 2, y + h / 2 + u * 0.01);
        const rect = { id, name, x, y, w, h };
        occupied.push(rect);
        labels.tags.push(rect);
      }
    }
  }
  // Fishing line.
  if (S.fishing) {
    const f = S.fishing;
    // A bite plunges the bobber 5 art px, then it rides 2 art px down until the strike (W4-S2-03).
    // FISH_WAIT nibbles on the 6 ticks before a bite (W4-S2-01, W4-S2-05): counted on the sim's own f.t, so it shows
    // on exactly those ticks and only reads biteAt (bite timing, odds and f.win are the sim's). A 1 art-px tremor on
    // every other tick, from the first, and a water ring that snaps out round the bobber in whole art px; reduced
    // motion keeps one still ring and no tremor.
    const sb = R.biteAt != null && now >= R.biteAt ? now - R.biteAt : 1e9;
    const nk = gm.anim && gm.anim.nibble && f.phase === 'wait' ? f.t - (f.biteAt - 6) : -1;
    const nib = nk >= 0 && !R.reduced && nk % 2 === 0 ? q : 0, ring = nk < 0 ? 0 : R.reduced ? 5 : Math.round(3 + 4 * snapOut((nk + 1) / 6));
    const dip = f.phase === 'bite' ? (sb < 50 ? 5 : 2) * q : nib;
    R.lastBobber = { phase: f.phase, dip: dip / q, nibble: nk, ring };
    const bx = (f.x + 0.5) * u, by = (f.y + 0.5) * u + (f.phase === 'bite' || nk >= 0 ? dip : PX.on ? 0 : Math.sin(now / 300) * u * 0.04);
    const [tx, ty] = R.rodTipPx || [pl.x * u + u * 0.25, (pl.y - 1.0) * u], my = Math.min(by, ty) - u * 0.3;
    if (ring) {
      ctx.globalAlpha = R.reduced ? 0.9 : 0.95 - nk * 0.08; ctx.fillStyle = ctx.strokeStyle = '#d8f0ff';
      if (PX.on) pxRing(ctx, Math.floor(bx / q) * q + q, Math.floor(((f.y + 0.5) * u) / q) * q + 2 * q, ring * q, Math.max(1, Math.round(ring * 0.4)) * q);
      else { ctx.lineWidth = Math.max(1, u * 0.03); ctx.beginPath(); ctx.ellipse(bx, (f.y + 0.5) * u + u * 0.06, ring * u / 32, ring * u / 80, 0, 0, 7); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    // 1 art-px line in five Bresenham spans that sag between the rod tip and the bobber, a pixel bobber
    if (PX.on) {
      let p0 = [Math.floor(tx / q), Math.floor(ty / q)];
      for (let i = 1; i <= 5; i++) { const s = i / 5, p1 = [Math.floor(((1 - s) * (1 - s) * tx + 2 * s * (1 - s) * (tx + bx) / 2 + s * s * bx) / q), Math.floor(((1 - s) * (1 - s) * ty + 2 * s * (1 - s) * my + s * s * by) / q)]; pxLine(ctx, p0[0], p0[1], p1[0], p1[1], q, 'rgba(255,255,255,0.85)'); p0 = p1; }
      const X = Math.floor(bx / q) * q, Y = Math.floor(by / q) * q;
      ctx.fillStyle = '#1a1612'; ctx.fillRect(X - 2 * q, Y - 2 * q, 6 * q, 6 * q);
      ctx.fillStyle = '#e03a3a'; ctx.fillRect(X - q, Y - q, 4 * q, 2 * q); ctx.fillStyle = '#fff'; ctx.fillRect(X - q, Y + q, 4 * q, 2 * q);
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, u * 0.025);
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo((tx + bx) / 2, my, bx, by); ctx.stroke();
      ctx.fillStyle = '#e03a3a'; ctx.beginPath(); ctx.arc(bx, by, u * 0.1, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(bx - u * 0.1, by - u * 0.02, u * 0.2, u * 0.04);
    }
    if (f.phase === 'bite') bubble(ctx, pl.x * u, (pl.y - 2.15) * u, '!', u, '#f4c542');
  }
  // Particles and pops.
  // A hit lands on its impact frame; one stamped more than a second ahead came from another clock (a pinned capture,
  // an earlier game) and lands now, so a pending soil reveal can never hide tilled soil for long.
  if (R.fxQueue && R.fxQueue.length) R.fxQueue = R.fxQueue.filter((q) => (now >= q.at || q.at - now > 1000 ? (addFx(q.kind, q.x, q.y), false) : true));
  steamFor(gm, sx0, sy0, sx1, sy1, dt);
  if (R.bench && R.bench.particles) while (R.particles.length < R.bench.particles) R.particles.push({ x: cam.x + Math.random() * R.cssW / R.ts, y: cam.y + Math.random() * R.cssH / R.ts, vx: (Math.random() - 0.5) * 0.02, vy: -0.01, life: 60, max: 60, col: '#ffffff', s: 0.12, dust: true });
  drawParticles(ctx, u, dt);
  // Reduced motion: still steam over the springs; pixel style, two Bayer-dithered wisps (no smooth ellipse).
  if (R.reduced) for (const k of Object.keys(gm.world.special)) {
    if (gm.world.special[k] === 'cold') continue;
    const [x, y] = k.split(',').map(Number);
    if (PX.on) {
      ctx.globalAlpha = 0.35;
      for (const [dx, dy, r] of [[0.5, -0.1, 0.32], [0.66, -0.5, 0.18]]) { const c = pxLight(r * u, r * u * 0.7, '#ffffff', 2); ctx.drawImage(c, Math.round((x + dx) * u - c.width / 2), Math.round((y + dy) * u - c.height / 2)); }
      ctx.globalAlpha = 1; R.lastSteamWisp = 'dither';
    } else { ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.ellipse((x + 0.5) * u, (y - 0.1) * u, u * 0.35, u * 0.25, 0, 0, 7); ctx.fill(); }
  }
  // dt is 0 through a hit-stop
  R.pops = R.pops.filter((p) => (p.t += dt) < 50);
  for (const p of R.pops) {
    if (p.to) { const k = R.reduced ? 1 : Math.min(1, p.t / 14); p.x = p.ox + (p.to[0] - p.ox) * k; p.y = p.oy + (p.to[1] - 0.4 - p.oy) * k - Math.sin(k * Math.PI) * 1.2; }
    const a = Math.min(1, (50 - p.t) / 15);
    const k = Math.min(1, p.t / 16), lift = R.reduced ? 0.5 : (p.t < 16 ? Math.sin(k * Math.PI) * 0.7 + k * 0.45 : 0.45 + (p.t - 16) * 0.012);
    // W4-S3-03: the icon hops at its own size on whole pixels (24 art px in pixel style), never scaled per frame
    const ic = popIcon(p.item, u), X = Math.round(p.x * u - ic.width / 2), Y = Math.round((p.y - 0.9 - lift) * u - ic.height / 2);
    ctx.globalAlpha = a;
    ctx.drawImage(ic, X, Y);
    R.lastPop = { item: p.item, x: X, y: Y, w: ic.width, h: ic.height };
    if (p.n > 1 && PX.on) { const l = pxLabel('×' + p.n, undefined, undefined, PX.S); ctx.drawImage(l, (p.x + 0.35) * u - l.width / 2, (p.y - 0.75 - lift) * u - l.height / 2); }
    else if (p.n > 1) { ctx.font = `bold ${Math.round(u * 0.3)}px system-ui, sans-serif`; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = u * 0.06; ctx.strokeText('×' + p.n, (p.x + 0.35) * u, (p.y - 0.75 - lift) * u); ctx.fillText('×' + p.n, (p.x + 0.35) * u, (p.y - 0.75 - lift) * u); }
    ctx.globalAlpha = 1;
  }
  // Screen-space overlays.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  weather(ctx, S, now, dt, gm, ox, oy, sx0, sy0, sx1, sy1);
  nightPass(gm, P, cam, now);
  prefetch(gm, P, sx0, sy0, sx1, sy1);
}

// Chunks just outside the view are baked ahead on quiet frames (at most one every third frame, never on a frame
// that already baked) and drawn once into a 1-pixel canvas, so the browser rasterises them now rather than on
// the frame the camera reaches them.
let pre = null;
function prefetch(gm, P, sx0, sy0, sx1, sy1) {
  if (R.bakedFrame === R.frames || R.frames % 3) return;
  // Pixel style: the whole map is only 12 small chunks, so all of them are baked ahead on quiet frames after a scene
  // starts (first-visit bakes never land on a walking frame); the painted style looks 6 tiles ahead.
  const m = PX.on ? 99 : 6, out = [];
  for (let cy = Math.max(0, Math.floor((sy0 - m) / CHUNK)); cy <= Math.min(Math.floor((H - 1) / CHUNK), Math.floor((sy1 + m) / CHUNK)); cy++)
    for (let cx = Math.max(0, Math.floor((sx0 - m) / CHUNK)); cx <= Math.min(Math.floor((W - 1) / CHUNK), Math.floor((sx1 + m) / CHUNK)); cx++) out.push([cx, cy]);
  // more than the LRU holds
  if (out.length > CHUNK_CACHE()) return;
  const k0 = R.chunkBakes;
  for (const [cx, cy] of out) {
    const c = chunkCanvas(gm, cx, cy, P);
    if (R.chunkBakes !== k0) { if (!pre) { pre = document.createElement('canvas'); pre.width = pre.height = 1; } pre.getContext('2d').drawImage(c, 0, 0, 1, 1); return; }
  }
}

// ---------- painted-layer helpers ----------
// 3-Class Functional-Visual Building Taxonomy (W2-S1-01):
//   A = Active Service Doors (store, tradeCamp, Ch 2 mill) -> warm brass-cream fascia, trade bracket, welcome mat, open/closed lantern
//   B = Historic Heritage & Civic Facades (Bathhouse Row, historic venues) -> calmer etched bronze/slate plaques (preserving 1931 Deco neon & 1955 Kodachrome Drive-In/Motor Hotel)
//   C = Residences -> unlabeled
export function buildingClass(ch, b) {
  if (!b) return 'C';
  if (b.place === 'store' || b.place === 'tradeCamp' || (b.place === 'mill' && ch === 2)) return 'A';
  if (b.label) return 'B';
  return 'C';
}
const isShopBuilding = (b) => b && (b.place === 'store' || b.place === 'tradeCamp');
const isBuildingOpen = (S, b) => !isShopBuilding(b) || sim.shopOpen(S);
const DECO_NEON_IDS = new Set(['club', 'court', 'radio']);
const KODACHROME_IDS = new Set(['drivein', 'motel']);
const LABEL_STYLE = { 1: ['#2a2420', '#e8dcc0'], 2: ['#2a2420', '#e6d8bc'], 3: ['#e8b84a', '#1f2a24'], 4: ['#f3e9d2', '#1f1c2e'], 5: ['#fff6e0', '#20726c'], 6: ['#f6f3ec', '#183f63'] };
function buildingLabelStyle(ch, b, cls, open) {
  if (cls === 'A') {
    return open
      ? { fg: '#1f1810', bg: '#fff2c2', rim: '#d49e38', out: '#1a1612', variant: 'active-open' }
      : { fg: '#c4cad0', bg: '#484e56', rim: '#6a7078', out: '#1e2228', variant: 'active-closed' };
  }
  if (ch === 4 && DECO_NEON_IDS.has(b.id)) {
    return { fg: '#f3e9d2', bg: '#1c182a', rim: '#b89438', out: '#100e18', variant: 'deco-marquee' };
  }
  if (ch === 5 && KODACHROME_IDS.has(b.id)) {
    return { fg: '#fff6e0', bg: '#20726c', rim: '#d47a6a', out: '#162426', variant: 'kodachrome-marquee' };
  }
  // Class B Historic Heritage Facades: calm etched bronze/slate plaque (zero crimson slabs on Bathhouse Row).
  return { fg: '#dad2be', bg: '#3a4044', rim: '#7c6c50', out: '#1b1d20', variant: 'heritage' };
}
function drawWelcomeMat(ctx, b, u, open) {
  if (!b.door) return;
  const x = Math.round((b.door.x + 0.14) * u), y = Math.round((b.y + b.h - 0.06) * u);
  const w = Math.max(8, Math.round(u * 0.72)), h = Math.max(4, Math.round(u * 0.22));
  const q = PX.on ? 1 : Math.max(1, Math.round(u / 32));
  ctx.fillStyle = '#1e1610';
  ctx.fillRect(x - q, y - q, w + 2 * q, h + 2 * q);
  ctx.fillStyle = open ? '#b88848' : '#66625a';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = open ? '#d8b06a' : '#807c72';
  ctx.fillRect(x + q, y + q, Math.max(1, w - 2 * q), q);
  ctx.fillStyle = open ? '#7a5426' : '#4a4844';
  ctx.fillRect(x + 2 * q, y + h - 2 * q, Math.max(1, w - 4 * q), q);
}
function drawBuildingCues(ctx, b, sp, u, S, cls, open) {
  const q = PX.on ? 1 : Math.max(1, Math.round(u / 32));
  if (cls === 'A' && b.door) {
    // Live open-hours doorway lantern beside Class A active doors (warm gold open, muted slate closed).
    const lx = Math.round((b.door.x + 1.06) * u), ly = Math.round((b.y + b.h - 0.62) * u);
    ctx.fillStyle = '#1a1612';
    // iron bracket arm
    ctx.fillRect(lx - 3 * q, ly - 2 * q, 4 * q, q);
    // lantern housing
    ctx.fillRect(lx - q, ly - q, 5 * q, 7 * q);
    ctx.fillStyle = open ? '#f4c542' : '#4c545e';
    ctx.fillRect(lx, ly, 3 * q, 5 * q);
    ctx.fillStyle = open ? '#fff8d0' : '#6c7480';
    ctx.fillRect(lx + q, ly + q, q, 3 * q);
  } else if (cls === 'B' && b.door && b.id !== 'market' && b.id !== 'drivein') {
    // Recessed wall-mounted bronze heritage plaque emblem beside historic doorways.
    const px = Math.round((b.door.x - 0.68) * u), py = Math.round((b.y + b.h - 0.56) * u);
    ctx.fillStyle = '#1a1814';
    ctx.fillRect(px - q, py - q, 7 * q, 5 * q);
    ctx.fillStyle = '#7e6a46';
    ctx.fillRect(px, py, 5 * q, 3 * q);
    ctx.fillStyle = '#c8ae74';
    ctx.fillRect(px + q, py + q, 3 * q, q);
  }
}
// gm.anim state -> motion profile (WF-4 contract §1): overhead strike (hoe, axe, pick), horizontal sweep (scythe),
// the Ch 5-6 tiller push, forward pour (jug), a brisk reach (plant, harvest, forage, interact) and the rod.
// W4-S1-03 (WF-4 contract §1): each chapter's steward walks and breathes at their own pace, [ms per frame of the
// 4-frame stride, ms per idle breath]: Ada grounded, Caleb sturdy, Nora brisk, Ray wiry, June lively, Sam relaxed.
const GAIT = [, [145, 720], [155, 760], [135, 660], [130, 620], [125, 600], [130, 650]];
// W4-S1-14 / W4-S2-05 proximity look-at (G06-P05), render only: n.face, the paths and the save never change. A person
// standing idle within 2.2 tiles of the steward turns to face them and turns back when the steward leaves; a half turn
// passes through the side facing the steward for 100 ms, so it never snaps front to back. The axis only changes
// when the other one leads by 0.2 tile, so a diagonal approach doesn't flicker.
const LOOK_R = 2.2, OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
function lookFace(g, n, pl, now, free) {
  if (!free || n.moving) { g.to = n.face || 'down'; g.look = null; return null; }
  let want = null;
  if (!R.noLookAt && !n.hidden && Math.hypot(pl.x - n.x, pl.y - n.y) <= LOOK_R) {
    const dx = pl.x - n.x, dy = pl.y - n.y, ax = Math.abs(dx), ay = Math.abs(dy), side = g.look === 'left' || g.look === 'right';
    want = (g.look ? (side ? ay > ax + 0.2 : ax <= ay + 0.2) : ay >= ax) ? (dy > 0 ? 'down' : 'up') : (dx > 0 ? 'right' : 'left');
  }
  const shown = want || n.face || 'down';
  if (shown !== g.to) { g.from = g.to || n.face || 'down'; g.to = shown; g.turnAt = now; }
  g.look = want;
  // the in-between side looks toward the steward (it is the side they stand on, or were standing on)
  if (!R.reduced && OPP[g.from] === g.to && now >= g.turnAt && now - g.turnAt < 100) return pl.x >= n.x ? 'right' : 'left';
  return want;
}
// Named people get one of three gaits, fixed by name: steady, brisk, stately.
const NPC_GAIT = [[140, 700], [125, 620], [160, 820]];
const HOP = [1, 2, 3, 3, 2, 1], STEP_MS = { cow: 380, goat: 240, hen: 160 }, IDLE_MS = { cow: 2600, goat: 1900, hen: 1300 };
export const gaitOf = (id) => NPC_GAIT[noise(id.length, id.charCodeAt(0), 31) * 3 | 0];
const ACT_PROFILE = { ACT_STRIKE: 'strike', ACT_SWEEP: 'sweep', ACT_TILLER: 'tiller', ACT_POUR: 'pour', ACT_PLANT_HARVEST: 'reach', FISH_CAST: 'fish', FISH_REEL: 'fish' };
// Rod angle (deg) per fishing state: a wrist-flick cast (-42 -> +32 -> +18), held at +16 with a breath sway while
// waiting, bent to +30 on the bite, and an upward front snap (-34) on the reel. Never an overhead strike (CD-WF4-01).
function rodAngle(A, since, rest, now) {
  if (A.st === 'FISH_CAST' && rest < 2) return R.reduced ? 18 : rest ? 32 : -42;
  if (A.st === 'FISH_REEL') return rest || R.reduced ? -34 : 30;
  if (A.st === 'FISH_BITE') return 30;
  return A.st === 'FISH_CAST' ? 18 : 16 + (!R.reduced && Math.floor(now / 700) % 2 ? 4 : 0);
}
// The rod is a 1 art-px line from the hand socket to CHAR_RIG.rodTip[face], turned by the state's angle; returns the
// tip in world px, where the fishing line starts (never the chest).
function drawRod(ctx, pl, deg, u) {
  const q = Math.max(1, Math.round(u / 32)), h = CHAR_RIG.hand[pl.face], tp = CHAR_RIG.rodTip[pl.face];
  const a = (deg - 16) * (pl.face === 'left' || pl.face === 'up' ? -1 : 1) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const X = Math.round(pl.x * u / q) + h.hx, Y = Math.round(pl.y * u / q) + h.hy, vx = tp.rx - h.hx, vy = tp.ry - h.hy;
  const x1 = X + Math.round(vx * c - vy * s), y1 = Y + Math.round(vx * s + vy * c);
  pxLine(ctx, X, Y, x1, y1, q, '#5a3a1e');
  R.lastRod = { deg, tip: [x1 - X + h.hx, y1 - Y + h.hy] };
  return [x1 * q + q / 2, y1 * q + q / 2];
}
// Bresenham on the art-pixel grid (q screen px per art px).
function pxLine(ctx, x0, y0, x1, y1, q, col) {
  ctx.fillStyle = col;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  for (let e = dx + dy, n = 0; n < 400; n++) {
    ctx.fillRect(x0 * q, y0 * q, q, q);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
}
function toolSwing(ctx, S, pl, since, u, id, sock, prof) {
  if (!id || !ITEMS[id] || ITEMS[id].kind !== 'tool') return;
  const iconId = itemIconId(id, S);
  R.lastSwingIcon = iconId;
  if (PX.on && sock) return drawHeldTool(ctx, Math.round(pl.x * u), Math.round(pl.y * u), pl.face, sock, iconId, u);
  const t = Math.min(1, since / 260), e = t < 0.35 ? t / 0.35 : 1, side = pl.face === 'left' ? -1 : 1;
  const a = sock && prof !== 'strike' ? sock.angleDeg * Math.PI / 180 : (-2.3 + e * 2.5) * side, s = u * 0.62;
  const hx = pl.x * u + (pl.face === 'left' ? -0.28 : pl.face === 'right' ? 0.28 : 0.18) * u, hy = (pl.y - 0.72 + (pl.face === 'up' ? -0.1 : 0)) * u;
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(a); if (side < 0) ctx.scale(-1, 1);
  ctx.globalAlpha = Math.min(1, (1 - t) * 4);
  ctx.drawImage(PA.iconSprite(iconId, Math.round(s)) || iconCanvas(iconId, Math.round(s)), -s * 0.2, -s * 0.85, s, s);
  ctx.restore();
}
// W4-S1-05: the socket for a held tool: the profile's frame, on the native or the Blender-px rig. Every profile covers
// its own use frames; a frame outside them (an older sheet's 2-cell use) takes the profile's use3 hold.
export function heldSocket(nat, face, prof, key) {
  const P = (nat ? CHAR_RIG.handSocket : CHAR_RIG.fallbackSocket)[face]?.[prof];
  return P ? P[key] || P.use3 || null : null;
}
// Pixel style (W4-S1-05): the tool's grip (TOOL_GRIP: the handle end, never the blade) goes in the socket's fists, turned
// to the socket's angle, in whole art px; `fx, fy` is the feet pivot in canvas px. Shared with the clearance tests.
export function drawHeldTool(ctx, fx, fy, face, sock, iconId, u) {
  const q = Math.max(1, Math.round(u / 32)), ic = PA.iconSprite(iconId, u) || iconCanvas(iconId, u);
  const [gx, gy, turn, own] = TOOL_GRIP[iconId] || [6, 27, 0, 0];
  const hx = fx + sock.hx * q, hy = fy + sock.hy * q, flip = (face === 'left') !== !!own;
  R.lastTool = { deg: sock.angleDeg, hx: sock.hx * q, hy: sock.hy * q, sock: true, icon: iconId, flip };
  ctx.save(); ctx.translate(hx, hy); ctx.rotate((sock.angleDeg + turn) * Math.PI / 180); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(ic, -gx, -gy);
  ctx.restore();
}
// Campfire light. Pixel style (W3-S2-04, W4-S3-02, CD-WF4-03): a 2-band Bayer-dithered pxLight() halo flickering only
// once the light is dim (darkness > 0.1: dusk, night, a dark rainy dawn), never a smooth additive gradient over the
// pixel grass; and always 1-2 rising 1-px embers (one in rain or snow). Steady under reduced motion.
function fireFlicker(ctx, l, u, now, dark = 0, weather = 'clear') {
  if (PX.on) {
    const f = R.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(now / 90) * Math.sin(now / 37 + 1), q = Math.max(1, Math.round(u / 32)), X = Math.round(l.x * u), Y = Math.round((l.y - 0.62) * u);
    R.lastFireLight = dark > 0.1 ? 'dither' : 'ember';
    if (dark > 0.1) {
      const c = pxLight(0.62 * u, 0.48 * u, '#ff9a40', 2);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, dark / 0.5) * (0.32 + f * 0.18);
      ctx.drawImage(c, Math.round(l.x * u - c.width / 2), Math.round((l.y - 0.32) * u - c.height / 2));
      ctx.restore();
    }
    R.lastEmbers = weather === 'rain' || weather === 'snow' ? 1 : 2;
    for (let i = 0; i < R.lastEmbers; i++) {
      const ph = R.reduced ? 0.3 + i * 0.3 : (now / 700 + i * 0.5) % 1;
      ctx.fillStyle = ph < 0.5 ? '#ffe080' : '#ff9a40'; ctx.fillRect(X + (i ? 2 : -2) * q, Y - Math.floor(ph * 7) * q, q, q);
    }
    return;
  }
  if (R.reduced) return;
  const f = 0.5 + 0.5 * Math.sin(now / 90) * Math.sin(now / 37 + 1);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + f * 0.2;
  ctx.drawImage(gradSprite('#ff9a40'), (l.x - 0.6) * u, (l.y - 0.85) * u, 1.2 * u, 1.0 * u);
  ctx.restore();
}
// Shared cornice/eave/marquee signboard anchor for both daytime buildingLabel() and nightPass().
export function buildingSignPos(b, sp, ch = 0) {
  const meta = ch ? PA.buildingMeta(ch, b) : null;
  const f = meta && meta.signY != null ? meta.signY : (b.w >= 10 ? 0.44 : 0.47);
  return { x: Math.round(sp.x + sp.w / 2), y: Math.round(sp.y + sp.h * f), f };
}
function buildingLabel(ctx, b, sp, u, P, labels, S = null) {
  const cls = buildingClass(P.ch, b);
  const open = S ? isBuildingOpen(S, b) : true;
  const st = buildingLabelStyle(P.ch, b, cls, open);
  const pos = buildingSignPos(b, sp, P.ch);
  if (PX.on) {
    const S2 = PX.S, text = b.label.toUpperCase(), tw = pxSmallWidth(text) * S2;
    // Class A fascia boards carry a richer brass bevel + hanging trade-icon bracket; Class B heritage plaques stay calmer.
    const padX = cls === 'A' ? 3 * S2 : 2 * S2;
    const padY = 2 * S2;
    const bw = tw + padX * 2, bh = PX_SMALL_H * S2 + padY * 2;
    const extraW = cls === 'A' ? 7 * S2 : 0;
    const c = cached(`pxlbl3|${text}|${st.variant}|${b.place || ''}|${S2}`, bw + extraW, bh, (g) => {
      g.fillStyle = st.out; g.fillRect(0, 0, bw, bh);
      g.fillStyle = st.rim; g.fillRect(S2, S2, bw - 2 * S2, bh - 2 * S2);
      g.fillStyle = st.bg; g.fillRect(2 * S2, 2 * S2, bw - 4 * S2, bh - 4 * S2);
      pxSmall(g, text, padX, padY, st.fg, S2);
      if (cls === 'A') {
        // Hanging brass trade-icon bracket on the right edge of Class A fascia boards.
        const bx = bw, by = S2;
        g.fillStyle = st.out; g.fillRect(bx, by, 6 * S2, S2);
        g.fillRect(bx + S2, by + S2, 5 * S2, 6 * S2);
        g.fillStyle = open ? '#d49e38' : '#5e656e';
        g.fillRect(bx + 2 * S2, by + 2 * S2, 3 * S2, 4 * S2);
        g.fillStyle = open ? '#fff6cf' : '#9aa2ac';
        if (b.place === 'mill') {
          g.fillRect(bx + 3 * S2, by + 2 * S2, S2, 4 * S2);
          g.fillRect(bx + 2 * S2, by + 3 * S2, 3 * S2, S2);
        } else {
          g.fillRect(bx + 3 * S2, by + 3 * S2, S2, 2 * S2);
        }
      }
    });
    const dx = Math.round(pos.x - bw / 2), dy = Math.round(pos.y - bh / 2);
    ctx.drawImage(c, dx, dy);
    let totalH = bh;
    if (cls === 'A' && !open) {
      const ct = 'CLOSED', cw = (pxSmallWidth(ct) + 4) * S2, ch2 = (PX_SMALL_H + 3) * S2;
      const cc = cached(`pxclosed|${S2}`, cw, ch2, (g) => {
        g.fillStyle = '#1e2228'; g.fillRect(0, 0, cw, ch2);
        g.fillStyle = '#484e56'; g.fillRect(S2, S2, cw - 2 * S2, ch2 - 2 * S2);
        pxSmall(g, ct, 2 * S2, Math.round(1.5 * S2), '#d6dce2', S2);
      });
      ctx.drawImage(cc, Math.round(pos.x - cw / 2), dy + bh);
      totalH += ch2;
    }
    if (labels) labels.buildings.push({ id: b.id, label: b.label, cls, open, variant: st.variant, bg: st.bg, x: dx, y: dy, w: bw + extraW, h: totalH, signY: pos.f });
    return;
  }
  const style = SIGN_FONT[P.ch];
  const mw = Math.min(sp.w * 0.62, u * 4.2), lh = Math.ceil(u * 0.82 * 0.6);
  const txt = cls === 'A' && !open ? `${b.label} (CLOSED)` : b.label;
  // Rendered once per label and size: text drawing every frame is costly on phones.
  const c = cached(`lbl3|${txt}|${st.variant}|${P.ch}|${u}`, mw + 4, lh + 4, (g) => signText(g, txt, (mw + 4) / 2, (lh + 4) / 2, mw, u * 0.82, st.fg, st.bg, style));
  const dx = Math.round(pos.x - c.width / 2), dy = Math.round(pos.y - c.height / 2);
  ctx.drawImage(c, dx, dy);
  if (labels) labels.buildings.push({ id: b.id, label: b.label, cls, open, variant: st.variant, bg: st.bg, x: dx, y: dy, w: c.width, h: c.height, signY: pos.f });
}
// Sun: shadows swing from west (morning) to east (evening), always falling a little south; faint under cloud.
function sunShadow(S) {
  const SH = MAT_LIGHT.shadow, h = S.time / 60, f = Math.max(0, Math.min(1, (h - 6) / 14));
  const sx = (f - 0.5) * SH.swing, sy = SH.south + Math.abs(sx) * SH.southSwing;
  const day = 1 - sim.darkness(S);
  const wx = SH.weather[S.weather] ?? 1;
  return { sx, sy, a: SH.a * day * day * wx };
}
const sils = new WeakMap();
function silhouette(c) {
  let s = sils.get(c);
  if (!s) { s = document.createElement('canvas'); s.width = c.width; s.height = c.height; const g = s.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0c1410'; g.fillRect(0, 0, s.width, s.height); sils.set(c, s); }
  return s;
}
const tintSils = new Map();
function tintSilhouette(c, col) {
  let m = tintSils.get(col); if (!m) tintSils.set(col, (m = new WeakMap()));
  let t = m.get(c);
  if (!t) { t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const g = t.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, t.width, t.height); m.set(c, t); }
  return t;
}
// Pixel style see-through: half the sprite's pixels in a checkerboard, drawn opaque (the 16-bit way to show what is
// behind; a 45% alpha blend makes off-palette ghost colours over the pixel art).
const halfC = new WeakMap();
function ditherHalf(c) {
  let d = halfC.get(c);
  if (!d) {
    d = document.createElement('canvas'); d.width = c.width; d.height = c.height;
    const g = d.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
    for (let y = 0; y < d.height; y++) for (let x = y & 1; x < d.width; x += 2) g.fillRect(x, y, 1, 1);
    halfC.set(c, d);
  }
  return d;
}
// Draw a sprite see-through: half its pixels in a checkerboard (ditherHalf). Every caller draws a loaded pixel sprite,
// so the painted style's 45% alpha branch went in W3-S5-12.
function seeThrough(ctx, c, x, y) { ctx.drawImage(ditherHalf(c), x, y); }
function silShadow(ctx, it, u, sun) {
  const m = ctx.getTransform();
  ctx.setTransform(1, 0, -sun.sx * 0.85, -sun.sy * 0.85, m.e + it.bx, m.f + it.by);
  ctx.globalAlpha = sun.a;
  ctx.drawImage(silhouette(it.c), it.ox, it.oy);
  ctx.globalAlpha = 1;
  ctx.setTransform(m);
}
function blobShadow(ctx, x, y, r, u, sun) {
  ctx.globalAlpha = Math.min(0.5, sun.a * 1.6);
  ctx.fillStyle = '#0c1410';
  // Pixel style: wider and a little lower, so the contact shadow shows round the feet instead of hiding under them.
  if (PX.on) { const e = pxEllipse(r * 1.4 * u, r * u * 0.42); ctx.drawImage(e, Math.round((x + sun.sx * 0.12) * u - e.width / 2), Math.round((y + 0.02) * u - e.height / 2)); }
  else { ctx.beginPath(); ctx.ellipse((x + sun.sx * 0.12) * u, (y - 0.04) * u, r * u, r * u * 0.38, 0, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}
// Pixel style: shadowless shoreline reeds along creek and lake edges outside FIELD and snow/winter.
// All dark-outlined/cast-shadowed walk-through props (stumps, rocks, logs, yard tools, rowboats, bushes,
// flowers) are stripped so outlines and shadows belong strictly to physical/interactive entities (CD-WF2-05);
// quiet meadow texture stays in flat, outline-free terrain.js pxDecals() (snow-gated).
const SCATTER_W = { 'deco-reeds': 0.75 };
function scatter(gm, list, ctx, sx0, sy0, sx1, sy1, u) {
  const S = gm.S;
  if (S.weather === 'snow' || sim.season(S) === 'wi') return;
  const g = gm.world.g, at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : g[y * W + x]);
  const water = (v) => v === G.WATER || v === G.DEEP;
  // Keep-out round each yard/town prop (W3-S3-02): its whole width plus a tile each side, two rows above its base row
  // (a parked car or cart rises up to a tile and a half) and one below, so shore reeds never spear a car.
  const taken = new Set([...(PA.DECO[S.ch] || []), ...(PA.STREET_PROPS[S.ch] || [])].flatMap(([, dx, dy, dw]) => {
    const out = [], by = Math.floor(dy - 0.05);
    for (let ty = by - 2; ty <= by + 1; ty++) for (let tx = Math.floor(dx - dw / 2) - 1; tx <= Math.floor(dx + dw / 2) + 1; tx++) out.push(tx + ',' + ty);
    return out;
  }));
  for (let y = Math.max(1, sy0); y <= Math.min(H - 2, sy1); y++) for (let x = Math.max(1, sx0); x <= Math.min(W - 2, sx1); x++) {
    if (at(x, y) !== G.GRASS) continue;
    if (x >= FIELD.x0 - 1 && x <= FIELD.x1 + 1 && y >= FIELD.y0 - 1 && y <= FIELD.y1 + 1) continue;
    const k = x + ',' + y;
    if (S.objs[k] || S.crops[k] || S.soil[k] || gm.world.special[k] || taken.has(k)) continue;
    const n = noise(x, y, 731);
    if (!((water(at(x + 1, y)) || water(at(x - 1, y)) || water(at(x, y + 1))) && n < 0.4)) continue;
    const name = 'deco-reeds';
    if (!artImg(name)) continue;
    const w = SCATTER_W[name] || 1, sp = PA.decoSprite(name, w, u); if (!sp) continue;
    const bx = x + 0.3 + noise(x, y, 733) * 0.4, by = y + 0.75 + noise(x, y, 734) * 0.2;
    R.lastScatter.push({ name, x, y, sh: false });
    list.push({ y: by, sh: null, d: () => ctx.drawImage(sp.c, Math.round(bx * u + sp.ox), Math.round(by * u + sp.oy)) });
  }
}
// Which generated prop stands on a spring tile in the pixel style (1886 on, once its art has loaded), or null.
function springProp(ch, x, y, kind) {
  if (!PX.on) return null;
  // The Cold Spring on the north ridge (8..9, 3), walled up as a fieldstone bottling basin from 1871 on (W3-S3-03).
  if (kind === 'cold') return ch >= 2 && artImg('prop-coldspring') ? 'prop-coldspring' : null;
  if (ch < 3) return null;
  const name = kind === 'soak' ? 'prop-pool' : kind === 'hotspring' ? (x === 52 && y === 9 ? 'prop-springdisplay' : 'prop-springbox') : null;
  return name && artImg(name) ? name : null;
}
// Pixel style: a hard-edged ellipse (no anti-aliasing), set pixel by pixel in a code-made canvas. Bounded LRU (W3-S4-05).
const pxEllipses = lruCache(64);
function pxEllipse(rx, ry, col = '#0c1410') {
  rx = Math.max(1, Math.round(rx)); ry = Math.max(1, Math.round(ry));
  const k = `${rx}|${ry}|${col}`;
  let c = pxEllipses.get(k);
  if (c) return c;
  c = document.createElement('canvas'); c.width = rx * 2; c.height = ry * 2;
  const g = c.getContext('2d'); g.fillStyle = col;
  for (let y = 0; y < ry * 2; y++) { const dy = (y + 0.5 - ry) / ry, half = Math.round(rx * Math.sqrt(Math.max(0, 1 - dy * dy))); if (half > 0) g.fillRect(rx - half, y, half * 2, 1); }
  pxEllipses.set(k, c);
  return c;
}
function buildingShadow(ctx, b, u, sun) {
  const H = b.w >= 10 ? 3.2 : b.type.startsWith('farm') ? 1.9 : 2.4;
  const dx = sun.sx * H, dy = sun.sy * H;
  const x0 = (b.x + 0.15) * u, x1 = (b.x + b.w - 0.15) * u, y0 = (b.y + 1.2) * u, y1 = (b.y + b.h) * u, ex = dx * u, ey = dy * u;
  const pts = sun.sx >= 0 ? [[x0, y0], [x1, y0], [x1 + ex, y0 + ey], [x1 + ex, y1 + ey], [x0 + ex, y1 + ey], [x0, y1]]
    : [[x0, y0], [x1, y0], [x1, y1], [x1 + ex, y1 + ey], [x0 + ex, y1 + ey], [x0 + ex, y0 + ey]];
  // Two passes, the second pulled in toward the footprint: a cheap soft penumbra.
  ctx.fillStyle = '#0c1410';
  for (const [k, a] of [[1, 0.45], [0.72, 0.4]]) {
    ctx.globalAlpha = sun.a * a;
    ctx.beginPath(); pts.forEach(([px, py], i) => { const qx = px - (px === x0 || px === x1 ? 0 : (1 - k) * ex), qy = py - (py === y0 || py === y1 ? 0 : (1 - k) * ey); return i ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy); }); ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
// Millrace (W3-S3-03): the mirrored Ch 2-3 gristmill's overshot wheel takes its water from a short timber flume that
// leaves Gulpha Creek mid-channel (x 22.7) and runs east to the chute over the wheel (the sprite's top chute sits at
// `fy` of its height, `chute` px in from its edge), on two trestle bents standing in the creek. Whole pixels on the
// art grid, like the span kits; static, so reduced motion changes nothing.
export const MILLRACE = Object.freeze({ fromX: 22.7, fy: 0.4, chute: 3, ink: '#2c1e14', side: '#8a6640', sideHi: '#b48c5e', post: '#5e4228', water: '#7fb6d0', waterDk: '#5d93b4' });
function drawMillrace(ctx, b, sp, flip, u) {
  const m = MILLRACE, q = Math.max(1, Math.round(u / 32));
  const x0 = Math.round(m.fromX * u), x1 = flip ? sp.x + m.chute * q : sp.x + sp.w - m.chute * q, y0 = sp.y + Math.round(sp.h * m.fy);
  const ground = (b.y + b.h) * u - 3 * q, L = Math.min(x0, x1), R2 = Math.max(x0, x1);
  const r = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  // trestle bents: a post and a cross brace down into the creek
  for (const bx of [L + 4 * q, Math.round((L + R2) / 2)]) {
    r(bx - q, y0 + 6 * q, 4 * q, ground - y0 - 6 * q, m.ink); r(bx, y0 + 6 * q, 2 * q, ground - y0 - 6 * q, m.post);
    const yb = Math.round((y0 + ground) / 2); r(bx - 3 * q, yb, 8 * q, 2 * q, m.ink); r(bx - 2 * q, yb, 6 * q, q, m.side);
  }
  // the trough: water on top, a plank side with a lit edge
  r(L, y0, R2 - L, 7 * q, m.ink);
  r(L, y0 + q, R2 - L, q, m.water); r(L, y0 + 2 * q, R2 - L, q, m.waterDk);
  r(L, y0 + 3 * q, R2 - L, q, m.sideHi); r(L, y0 + 4 * q, R2 - L, 2 * q, m.side);
  // the head gate
  r(x0 - 3 * q, y0 - 4 * q, 6 * q, 12 * q, m.ink); r(x0 - 2 * q, y0 - 3 * q, 4 * q, 10 * q, m.side); r(x0 - 2 * q, y0 - 3 * q, 4 * q, q, m.sideHi);
}
// Back of Bathhouse Row, 1886 (W3-S3-03, research/visual-eras.md §2: "mazes of above-ground pipes and wooden troughs to
// their rear"): a low wooden hot-water trough on short legs runs along y 7.3 behind Row A, from the spring slope (x 50)
// west to x 26, with a downspout to each bathhouse and an elevated pipe over the Ridge Trailhead (x 37..38). Baked into
// the Ch 3 pixel terrain chunks under everything else, so it stays a quiet background detail.
export const BACK_ROW = Object.freeze({ y: 7.3, runs: [[26.2, 36.4], [38.6, 50.2]], spouts: [28.5, 33.5, 41.5, 46.5], ink: '#2c1e14', side: '#7a5634', sideHi: '#a37a4c', water: '#8ec5cc', pipe: '#4a3a2c' });
function backRowTroughs(ctx, u) {
  const m = BACK_ROW, q = Math.max(1, Math.round(u / 32)), y0 = Math.round(m.y * u);
  const r = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  for (const [a, b] of m.runs) {
    const x0 = Math.round(a * u), x1 = Math.round(b * u);
    // legs
    for (let x = x0 + 3 * q; x < x1 - q; x += 24 * q) { r(x, y0 + 5 * q, 3 * q, 6 * q, m.ink); r(x + q, y0 + 5 * q, q, 5 * q, m.side); }
    r(x0, y0, x1 - x0, 6 * q, m.ink); r(x0, y0 + q, x1 - x0, q, m.water); r(x0, y0 + 2 * q, x1 - x0, q, m.sideHi); r(x0, y0 + 3 * q, x1 - x0, 2 * q, m.side);
  }
  const px0 = Math.round(m.runs[0][1] * u), pw = Math.round((m.runs[1][0] - m.runs[0][1]) * u);
  // the pipe carried over the trail
  r(px0, y0 - 3 * q, pw, 3 * q, m.ink); r(px0, y0 - 2 * q, pw, q, m.pipe);
  for (const sx of m.spouts) { const x = Math.round(sx * u); r(x - q, y0 + 6 * q, 4 * q, 14 * q, m.ink); r(x, y0 + 6 * q, 2 * q, 13 * q, m.pipe); }
  // a cooling tank where the trough leaves the spring slope
  const tx = Math.round(m.runs[1][1] * u) - 10 * q;
  r(tx, y0 - 9 * q, 14 * q, 12 * q, m.ink); r(tx + q, y0 - 8 * q, 12 * q, 10 * q, m.side); r(tx + q, y0 - 8 * q, 12 * q, q, m.sideHi);
}
// Ground-contact wear pads (W3-S3-09): the shipping bin, the trough and the parked town vehicles (TOWN_DECO) sit on
// a patch of worn ground baked into the chunk, so props read as standing on the ground rather than pasted over it.
// Outline-free and two-tone (an outer worn band and a deeper inner patch), hard-edged on the art-pixel grid; hidden
// under snow. Render-only: nothing blocks.
const WEAR_VEHICLES = new Set(['street-buggy', 'street-carriage', 'street-sedan31', 'street-coupe31', 'street-car55a', 'street-car55b', 'street-car26a']);
export const WEAR_PAD = { outer: 'rgba(52,38,22,0.16)', inner: 'rgba(52,38,22,0.16)' };
export function wearPads(ch, fixed) {
  const pads = [];
  for (const f of fixed) if (f.t === 'bin' || f.t === 'trough') pads.push({ id: f.t, x: f.x + 0.5, y: f.y + 0.9, w: f.t === 'trough' ? 1.5 : 1.0 });
  for (const [name, dx, dy, dw] of PA.TOWN_DECO[ch] || []) if (WEAR_VEHICLES.has(name)) pads.push({ id: name, x: dx, y: dy, w: dw });
  return pads;
}
function wearPad(ctx, p, u) {
  const S = PX.on ? PX.S * Math.max(1, Math.round(u / 32)) : Math.max(1, Math.round(u / 16)), snap = (v) => Math.round(v / S) * S;
  const w = Math.max(4 * S, snap(p.w * u * 1.05)), h = Math.max(3 * S, snap(u * 0.28)), x0 = snap(p.x * u - w / 2), y0 = snap(p.y * u - h * 0.7);
  // notched corners, no overlapping fills: exactly two tones
  ctx.fillStyle = WEAR_PAD.outer;
  ctx.fillRect(x0 + S, y0, w - 2 * S, S); ctx.fillRect(x0, y0 + S, w, h - 2 * S); ctx.fillRect(x0 + S, y0 + h - S, w - 2 * S, S);
  ctx.fillStyle = WEAR_PAD.inner; ctx.fillRect(x0 + 2 * S, y0 + S, w - 4 * S, h - 2 * S);
}
// Baked under a painted building: a soft dark contact band where the walls meet the ground.
function footing(ctx, b, u) {
  // Three stacked, slightly smaller bands: a soft edge without a blur filter.
  ctx.fillStyle = 'rgba(12,16,10,0.12)';
  for (let i = 0; i < 3; i++) ctx.fillRect((b.x + 0.02 + i * 0.06) * u, (b.y + b.h - 0.6 + i * 0.04) * u, (b.w - 0.04 - i * 0.12) * u, (0.74 - i * 0.08) * u);
}
function drawTroughOverlay(ctx, S, bx, by, sp, u, now) {
  if (!S) return;
  const hay = S.trough || 0;
  const outEntry = Object.entries(S.penOut || {}).find(([, n]) => n > 0) || null;
  R.lastTroughState = { trough: hay, penOut: outEntry ? { id: outEntry[0], n: outEntry[1] } : null };
  const q = PX.on ? 1 : Math.max(1, Math.round(u / 32));
  const left = Math.round(bx + sp.ox), top = Math.round(by + sp.oy);
  const sw = sp.c.width, sh = sp.c.height;
  // 1. Golden hay-fill mound tucked inside the trough basin when S.trough > 0.
  if (hay > 0) {
    const f = Math.min(1, hay / 20);
    const mw = Math.max(8 * q, Math.round(sw * (0.58 + 0.14 * f)));
    const mh = Math.max(3 * q, Math.round(sh * (0.18 + 0.14 * f)));
    const mx = Math.round(bx - mw / 2);
    const my = Math.round(top + sh * 0.44 - mh);
    ctx.fillStyle = '#2e2010';
    ctx.fillRect(mx - q, my - q, mw + 2 * q, mh + 2 * q);
    ctx.fillStyle = '#c89a38';
    ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = '#f2d464';
    ctx.fillRect(mx + q, my, Math.max(2 * q, mw - 2 * q), Math.max(q, mh >> 1));
    ctx.fillStyle = '#fff2a8';
    for (let hx = mx + 2 * q; hx < mx + mw - 2 * q; hx += 4 * q) ctx.fillRect(hx, my, 2 * q, q);
  }
  // 2. Floating waiting S.penOut product badge above the trough when produce is ready to collect.
  if (outEntry) {
    const [prodId] = outEntry;
    const bob = R.reduced ? 0 : Math.round(Math.sin(now / 360) * (PX.on ? 1.5 : u * 0.04));
    const icSz = PX.on ? 16 : Math.max(14, Math.round(u * 0.45));
    const pad = PX.on ? 3 : Math.max(2, Math.round(u * 0.08));
    const bw = icSz + pad * 2, bh = icSz + pad * 2;
    const cx = Math.round(bx), cy = Math.round(top - bh / 2 - 4 * q + bob);
    const rx = Math.round(cx - bw / 2), ry = Math.round(cy - bh / 2);
    ctx.fillStyle = '#1a1612';
    ctx.fillRect(rx - q, ry - q, bw + 2 * q, bh + 2 * q);
    ctx.fillStyle = '#f4c542';
    ctx.fillRect(rx, ry, bw, bh);
    ctx.fillStyle = '#fff8dc';
    ctx.fillRect(rx + q, ry + q, bw - 2 * q, bh - 2 * q);
    // Pointer tail down toward trough.
    ctx.fillStyle = '#1a1612';
    ctx.fillRect(cx - 2 * q, ry + bh + q, 4 * q, 2 * q);
    ctx.fillStyle = '#f4c542';
    ctx.fillRect(cx - q, ry + bh, 2 * q, 2 * q);
    const ic = PA.iconSprite(prodId, icSz) || iconCanvas(prodId, icSz);
    if (ic) {
      const iw = Math.min(icSz, ic.width || icSz), ih = Math.min(icSz, ic.height || icSz);
      const scale = Math.min(icSz / (ic.width || icSz), icSz / (ic.height || icSz));
      const dw = Math.max(1, Math.round((ic.width || icSz) * scale));
      const dh = Math.max(1, Math.round((ic.height || icSz) * scale));
      ctx.drawImage(ic, Math.round(cx - dw / 2), Math.round(cy - dh / 2), dw, dh);
    }
  }
}
function objEntry(ctx, o, x, y, P, u, pl, snow = false, S = null, now = 0) {
  if (PX.on && (o.t === 'pen' || o.t === 'fence')) return { y: y + 0.95, d: () => pxFence(ctx, x, y, u, P.ch) };
  if (o.t === 'tree') {
    const sp = PA.treeSprite(o.k || 'pine', P.sea, u, x, y, snow);
    if (sp) {
      if (R.lastTreeArt) R.lastTreeArt.add(sp.name);
      const bx = (x + 0.5) * u, by = (y + 0.92) * u;
      // See-through when the player walks behind the canopy.
      const px = pl.x * u, py = (pl.y - 0.6) * u;
      const behind = pl.y < y + 0.92 && px > bx + sp.ox + u * 0.2 && px < bx + sp.ox + sp.c.width - u * 0.2 && py > by + sp.oy && py < by;
      return { y: y + 0.95, sil: { c: sp.c, bx, by, ox: sp.ox, oy: sp.oy }, d: () => { if (behind) seeThrough(ctx, sp.c, bx + sp.ox, by + sp.oy); else ctx.drawImage(sp.c, bx + sp.ox, by + sp.oy); } };
    }
  } else if (o.t !== 'pen') {
    const sp = PA.propSprite(o.t, u, x, y, snow);
    if (sp) {
      const bx = (x + 0.5) * u, by = (y + 0.9) * u;
      return { y: y + 0.95, sil: o.t === 'tuft' ? null : { c: sp.c, bx, by, ox: sp.ox, oy: sp.oy }, d: () => { ctx.drawImage(sp.c, bx + sp.ox, by + sp.oy); if (o.t === 'trough') drawTroughOverlay(ctx, S, bx, by, sp, u, now); } };
    }
  }
  if (ART.on && ART.pending === 0 && ART.loaded > 0) R.fallback.add(o.t);
  return { y: y + 0.95, d: () => drawObj(ctx, o, x, y, P, u) };
}
// Pixel style fences (the pen and placed fences): a post per tile and two rails that run to each neighbouring
// fence tile, so runs join up; drawn pixel by pixel in an era wood (or, from 1955, white-painted) ramp.
const FENCE_WOOD = { 1: ['#3e2a1a', '#6e4c2e', '#9a7048'], 2: ['#3e2a1a', '#74512f', '#a07650'], 3: ['#3a2a1e', '#7a5636', '#a8805a'], 4: ['#38281c', '#7e5a3a', '#ae8a60'], 5: ['#5a5a5e', '#d8d8d4', '#f4f4f0'], 6: ['#3a3430', '#8a7a68', '#b8a88e'] };
function pxFence(ctx, x, y, u, ch) {
  const [ink, mid, hi] = FENCE_WOOD[ch] || FENCE_WOOD[2], at = R.fenceAt || (() => false);
  const X = x * u, Y = y * u, cx = X + (u >> 1), base = Y + Math.round(u * 0.9), postH = Math.round(u * 0.7), r1 = base - Math.round(u * 0.55), r2 = base - Math.round(u * 0.3);
  // line widths keep their screen size at the larger tiers
  const q = PX.S;
  const rail = (x0, x1, yy) => { ctx.fillStyle = ink; ctx.fillRect(x0, yy - q, x1 - x0, 4 * q); ctx.fillStyle = mid; ctx.fillRect(x0, yy, x1 - x0, 2 * q); ctx.fillStyle = hi; ctx.fillRect(x0, yy, x1 - x0, q); };
  if (at(x - 1, y)) { rail(X, cx, r1); rail(X, cx, r2); }
  if (at(x + 1, y)) { rail(cx, X + u, r1); rail(cx, X + u, r2); }
  if (at(x, y - 1)) { const top = Y - Math.round(u * 0.3); ctx.fillStyle = ink; ctx.fillRect(cx - 2 * q, top, 4 * q, base - postH - top + q); ctx.fillStyle = mid; ctx.fillRect(cx - q, top, 2 * q, base - postH - top); }
  ctx.fillStyle = ink; ctx.fillRect(cx - 2 * q, base - postH - q, 5 * q, postH + q);
  ctx.fillStyle = mid; ctx.fillRect(cx - q, base - postH, 3 * q, postH - q);
  ctx.fillStyle = hi; ctx.fillRect(cx - q, base - postH, q, postH - q);
}
// Tilled soil: painted soil in one world-anchored pattern fill, dry and watered, with a darker rim where it
// meets untilled ground and a droplet mark on watered tiles (a shape, not just a colour).
function drawSoil(ctx, S, sx0, sy0, sx1, sy1, u) {
  const dry = pattern(ctx, 'tex-soil', u), wet = pattern(ctx, 'tex-soil-wet', u);
  const tiles = [];
  // A tile the hoe is still swinging at stays untilled until the impact frame (its soil puff is still queued).
  const pend = R.fxQueue && R.fxQueue.length ? new Set(R.fxQueue.filter((q) => q.kind === 'dirt' && !q.shown).map((q) => q.x + ',' + q.y)) : null;
  // test hook (W4-P-N04): tilled tiles still hidden under a queued puff
  R.soilPend = pend ? pend.size : 0;
  for (const [k, st] of Object.entries(S.soil)) {
    if (pend && pend.has(k)) continue;
    const [x, y] = k.split(',').map(Number);
    if (x < sx0 - 1 || x > sx1 || y < sy0 - 1 || y > sy1) continue;
    tiles.push([x, y, st]);
  }
  if (!dry || !wet) { for (const [x, y, st] of tiles) ctx.drawImage(soilSprite(st, u), x * u, y * u); return; }
  const pd = new Path2D(), pw = new Path2D();
  for (const [x, y, st] of tiles) (st === 2 ? pw : pd).rect(x * u, y * u, u, u);
  ctx.fillStyle = dry; ctx.fill(pd); ctx.fillStyle = wet; ctx.fill(pw);
  const has = (x, y) => S.soil[x + ',' + y] != null && !(pend && pend.has(x + ',' + y));
  const e = PX.on ? PX.S : Math.max(1, u * 0.07);
  for (const [x, y, st] of tiles) {
    // pixel style: a solid rim colour, never a blend (W6-S4-07: the watered rim stays darker than the deeper wet soil)
    ctx.fillStyle = PX.on ? (st === 2 ? '#1e120a' : '#4e3420') : 'rgba(30,18,8,0.35)';
    if (!has(x, y - 1)) ctx.fillRect(x * u, y * u, u, e);
    if (!has(x, y + 1)) ctx.fillRect(x * u, (y + 1) * u - e * 1.6, u, e * 1.6);
    if (!has(x - 1, y)) ctx.fillRect(x * u, y * u, e, u);
    if (!has(x + 1, y)) ctx.fillRect((x + 1) * u - e, y * u, e, u);
    // Watered (W2-S2-07, WF-2 contract: south-rim moisture highlight + droplet, thermal accent #58E0FF / #1C4A5C).
    // Every crop sprite stands on y + 0.86, so the tile's front 2 art px are never under its own crop: the cue lives
    // there, as cool-blue glints along the south furrow rim and a droplet whose body sits in the lower-left corner.
    if (st === 2 && PX.on) {
      const q = PX.S, x0 = x * u, by = (y + 1) * u, th = SEMANTIC_ACCENTS.thermal;
      ctx.fillStyle = th.col;
      for (let dx = 5 * q; dx + 2 * q <= u - q; dx += 3 * q) ctx.fillRect(x0 + dx, by - 2 * q, 2 * q, q);
      // the droplet: 3 art px wide, 4 tall, tip up (its tip may sit behind leaves; its round body never does)
      ctx.fillStyle = th.ink;
      ctx.fillRect(x0 + 2 * q, by - 4 * q, q, q); ctx.fillRect(x0 + q, by - 3 * q, 3 * q, 2 * q); ctx.fillRect(x0 + 2 * q, by - q, q, q);
      ctx.fillStyle = th.col; ctx.fillRect(x0 + 2 * q, by - 3 * q, q, q);
      ctx.fillStyle = '#d8f0ff'; ctx.fillRect(x0 + 2 * q, by - 2 * q, q, q);
    } else if (st === 2) {
      const x0 = x * u, by = (y + 1) * u, th = SEMANTIC_ACCENTS.thermal;
      ctx.fillStyle = th.col;
      for (let i = 0; i < 4; i++) ctx.fillRect(x0 + u * (0.3 + i * 0.17), by - u * 0.09, u * 0.1, Math.max(1, u * 0.035));
      ctx.fillStyle = th.ink;
      ctx.beginPath(); ctx.moveTo(x0 + u * 0.14, by - u * 0.26); ctx.quadraticCurveTo(x0 + u * 0.25, by - u * 0.06, x0 + u * 0.14, by - u * 0.02); ctx.quadraticCurveTo(x0 + u * 0.03, by - u * 0.06, x0 + u * 0.14, by - u * 0.26); ctx.fill();
      ctx.fillStyle = th.col;
      ctx.beginPath(); ctx.moveTo(x0 + u * 0.14, by - u * 0.2); ctx.quadraticCurveTo(x0 + u * 0.21, by - u * 0.07, x0 + u * 0.14, by - u * 0.045); ctx.quadraticCurveTo(x0 + u * 0.07, by - u * 0.07, x0 + u * 0.14, by - u * 0.2); ctx.fill();
    }
  }
}
// Bridges, docks, rails and quarry pits on top of the painted terrain, styled by era.
function boatRamp(ctx, x, y, u, P) {
  const px = x * u, py = (y + 0.85) * u;
  // solid planks or concrete in two tones, stepping down to a dark waterline (no fade into the water)
  if (PX.on) {
    const top = P.ch >= 5 ? '#b8b4aa' : '#9a8a70', q = PX.S, x0 = Math.round(px + u * 0.08), w = Math.round(u * 0.84), y0 = Math.round(py), h = Math.round(u * 0.62);
    ctx.fillStyle = shade(top, -0.45); ctx.fillRect(x0 - q, y0, w + 2 * q, h + 2 * q);
    ctx.fillStyle = top; ctx.fillRect(x0, y0, w, Math.round(h * 0.55));
    ctx.fillStyle = shade(top, -0.18); ctx.fillRect(x0, y0 + Math.round(h * 0.55), w, h - Math.round(h * 0.55));
    ctx.fillStyle = shade(top, 0.25); for (let i = 1; i < 4; i++) ctx.fillRect(x0, y0 + Math.round(h * i / 4), w, q);
    ctx.fillStyle = '#1e3a48'; ctx.fillRect(x0 - q, y0 + h + q, w + 2 * q, q);
    return;
  }
  const gr = ctx.createLinearGradient(0, py, 0, py + u * 0.9);
  gr.addColorStop(0, P.ch >= 5 ? '#b8b4aa' : '#9a8a70'); gr.addColorStop(1, 'rgba(120,140,140,0)');
  ctx.fillStyle = gr; ctx.fillRect(px + u * 0.05, py, u * 0.9, u * 0.9);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(px + u * 0.05, py + u * 0.55, u * 0.9, Math.max(1, u * 0.03));
}
// Pixel style span kits (W3-S3-12): bridges, the lake dock and rails are drawn from neighbour-aware modular pieces
// (shore/endcap and mid) on the art-pixel grid, like pxFence. Patterns (logs, planks, ties, joints) follow absolute
// pixel coordinates, so a run of tiles reads as one structure with no seam where two tiles meet, and the ends get
// abutments, an end board with pilings and a cleat, or buffer stops. Era materials: 1807 log, 1871-1886 timber,
// 1931 on concrete.
const KIT = {
  log: { ink: '#2a1c12', dark: '#5a3e24', mid: '#7c5634', hi: '#a37a4c', stone: ['#5e5a52', '#857f72', '#aaa496'] },
  plank: { ink: '#2c1e14', dark: '#5e4228', mid: '#8a6640', hi: '#b48c5e', stone: ['#5e5a52', '#857f72', '#aaa496'] },
  concrete: { ink: '#3a3a3c', dark: '#7c7a74', mid: '#b4b0a6', hi: '#d8d4ca', stone: ['#6a6862', '#8e8a80', '#b0aca0'] },
  dock: { ink: '#2a1e16', dark: '#5a4430', mid: '#9a7a54', hi: '#c09a6c', pile: '#3a2c20', cleat: '#2e3236' },
  rail: { ballast: ['#6a645c', '#8a8378', '#a49c8e'], tie: '#4a3424', tieHi: '#6a4c34', steel: '#c8ccd2', steelDk: '#5a5e64', stop: '#8e3b2b', stopHi: '#c0563c', ink: '#24201c' },
};
export const SPAN_KITS = Object.freeze({ bridge: ['shore', 'mid'], dock: ['shore', 'mid', 'endcap'], rail: ['mid', 'bumper'] });
function pxKit(ctx, v, x, y, u, ch, at) {
  const q = Math.max(1, Math.round(u / 32)), X = x * u, Y = y * u;
  const r = (fx, fy, fw, fh, col) => { ctx.fillStyle = col; ctx.fillRect(X + fx * q, Y + fy * q, fw * q, fh * q); };
  // absolute art-pixel origin of the tile: patterns run across tile seams
  const ax = x * 32, ay = y * 32;
  // spans run west-east across the creek
  if (v === G.BRIDGE) {
    const W = at(x - 1, y) !== G.BRIDGE, E = at(x + 1, y) !== G.BRIDGE;
    const m = ch === 1 ? KIT.log : ch >= 4 ? KIT.concrete : KIT.plank;
    // shadow on the water
    r(0, 27, 32, 4, 'rgba(0,0,0,0.28)');
    // round logs laid across the stringers, each 6 px with a lit crown and a dark gap
    if (ch === 1) {
      r(0, 5, 32, 22, m.ink);
      for (let i = 0; i < 32; i++) { const k = (ax + i) % 6; r(i, 6, 1, 20, k === 5 ? m.ink : k === 1 ? m.hi : k < 4 ? m.mid : m.dark); }
    // poured slab with parapets and an expansion joint every 2 tiles
    } else if (ch >= 4) {
      r(0, 7, 32, 18, m.mid); r(0, 7, 32, 1, m.hi);
      for (let i = 0; i < 32; i++) if ((ax + i) % 64 === 0) r(i, 8, 1, 17, m.dark);
      for (const py of [3, 23]) { r(0, py, 32, 5, m.ink); r(0, py + 1, 32, 3, m.hi); r(0, py + 3, 32, 1, m.dark); }
    // timber deck: cross planks between dark stringers, a handrail with posts on each side
    } else {
      r(0, 6, 32, 20, m.ink);
      for (let i = 0; i < 32; i++) { const k = (ax + i) % 5; if (k !== 4) r(i, 7, 1, 18, k === 0 ? m.hi : Math.floor((ax + i) / 5) % 3 === 0 ? m.dark : m.mid); }
      for (const py of [3, 24]) { r(0, py, 32, 3, m.ink); r(0, py + 1, 32, 1, m.hi); }
      for (let i = 0; i < 32; i++) if ((ax + i) % 16 === 8) { r(i - 1, 1, 3, 5, m.ink); r(i, 2, 1, 3, m.hi); r(i - 1, 22, 3, 5, m.ink); r(i, 23, 1, 3, m.hi); }
    }
    // shore piece: a stone footing reaching onto the bank and heavy end posts
    for (const [end, sx] of [[W, 0], [E, 1]]) {
      if (!end) continue;
      const bx = sx ? 26 : -4, px = sx ? 27 : 1;
      r(bx, 4, 10, 25, m.stone[0]); r(bx + 1, 5, 8, 22, m.stone[1]);
      for (let j = 0; j < 4; j++) r(bx + 1 + (j % 2) * 4, 6 + j * 6, 3, 2, m.stone[2]);
      for (const py of [0, 21]) { r(px, py, 4, 9, m.ink); r(px + 1, py + 1, 2, 7, ch >= 4 ? m.hi : m.mid); }
    }
  // the pier runs north-south from the shore; planks cross its full width
  } else if (v === G.DOCK) {
    const Wo = at(x - 1, y) !== G.DOCK, Eo = at(x + 1, y) !== G.DOCK, S = at(x, y + 1) !== G.DOCK, N = at(x, y - 1) !== G.DOCK;
    const m = KIT.dock;
    if (Eo) r(32, 2, 3, 30, 'rgba(0,0,0,0.25)');
    if (S) r(0, 32, Eo ? 35 : 32, 3, 'rgba(0,0,0,0.25)');
    r(0, 0, 32, 32, m.ink);
    for (let j = 0; j < 32; j++) { const k = (ay + j) % 5; if (k !== 4) r(0, j, 32, 1, k === 0 ? m.hi : Math.floor((ay + j) / 5) % 3 === 1 ? m.dark : m.mid); }
    // nail heads
    for (let j = 0; j < 32; j++) if ((ay + j) % 5 === 2) for (let i = 0; i < 32; i++) if ((ax + i) % 16 === 3) r(i, j, 1, 1, m.ink);
    // Stringers only on the pier's outer edges: two dock tiles side by side share one deck with no split.
    if (Wo) { r(0, 0, 2, 32, m.ink); r(2, 0, 1, 32, m.dark); }
    if (Eo) { r(30, 0, 2, 32, m.ink); r(29, 0, 1, 32, m.dark); }
    // pilings on the outer edges, one per tile, and the far corners
    for (const side of [Wo ? 0 : null, Eo ? 1 : null]) {
      if (side === null) continue;
      const pxx = side ? 28 : 0;
      r(pxx, 13, 4, 6, m.pile); r(pxx + (side ? 0 : 1), 14, 3, 1, m.hi);
      if (S) { r(pxx, 26, 4, 8, m.pile); r(pxx + (side ? 0 : 1), 27, 3, 1, m.hi); }
    }
    // end board and mooring cleat
    if (S) { r(0, 29, 32, 3, m.ink); r(0, 29, 32, 1, m.dark); if (Eo) { r(20, 25, 6, 2, m.cleat); r(22, 24, 2, 4, m.cleat); } }
    if (N) r(0, 0, 32, 1, m.dark);
  // track runs west-east; a buffer stop wherever it ends
  } else if (v === G.RAIL) {
    const W = at(x - 1, y) !== G.RAIL, E = at(x + 1, y) !== G.RAIL, m = KIT.rail;
    for (let j = 6; j < 27; j++) for (let i = 0; i < 32; i++) r(i, j, 1, 1, m.ballast[Math.floor(noise(ax + i, ay + j, 7) * 3) % 3]);
    r(0, 5, 32, 1, m.ballast[0]); r(0, 27, 32, 1, m.ballast[0]);
    for (let i = 0; i < 32; i++) if ((ax + i) % 8 === 2) { r(i, 8, 4, 17, m.tie); r(i, 8, 4, 1, m.tieHi); }
    const x0 = W ? 6 : 0, x1 = E ? 26 : 32;
    for (const ry of [11, 19]) { r(x0, ry, x1 - x0, 1, m.steel); r(x0, ry + 1, x1 - x0, 1, m.steelDk); }
    for (const [end, sx] of [[W, 0], [E, 1]]) {
      if (!end) continue;
      const bx = sx ? 26 : 1;
      r(bx, 7, 5, 19, m.ink); r(bx + 1, 8, 3, 17, m.stop); r(bx + 1, 8, 3, 2, m.stopHi);
      // buffer beams meet the rails
      r(sx ? bx - 2 : bx + 5, 10, 2, 3, m.ink); r(sx ? bx - 2 : bx + 5, 18, 2, 3, m.ink);
    }
  }
}
// Pixel style old quarry pit (W3-S2-04): a hard-edged hollow on the art-pixel grid, an ink rim, leaf-littered floor
// and white novaculite spoil chips round the lip; opaque whole pixels, no smooth ellipses or alpha.
export const QUARRY_PX = { ink: '#3a2c1c', wall: '#6a4a2c', floor: '#8a6234', leaf: ['#a8642e', '#c8902e', '#7a4a26'], chip: '#f2eee4', chipDk: '#c8c0b0' };
function pxQuarry(ctx, x, y, u) {
  const q = Math.max(1, Math.round(u / 32)), X = x * u, Y = y * u, m = QUARRY_PX;
  const rx0 = 13 + Math.round(noise(x, y, 40) * 2), ry0 = 10 + Math.round(noise(x, y, 41) * 2);
  const oval = (rx, ry, col, dy = 0) => {
    ctx.fillStyle = col;
    for (let r = -ry; r < ry; r++) { const fy = (r + 0.5) / ry, half = Math.round(rx * Math.sqrt(Math.max(0, 1 - fy * fy))); if (half > 0) ctx.fillRect(X + (16 - half) * q, Y + (16 + dy + r) * q, half * 2 * q, q); }
  };
  oval(rx0 + 1, ry0 + 1, m.ink);
  oval(rx0, ry0, m.wall);
  oval(rx0 - 3, ry0 - 3, m.floor, 2);
  // fallen leaves on the floor: 2x1 flecks
  for (let i = 0; i < 9; i++) {
    const lx = Math.round(16 + (noise(x, y, i + 50) - 0.5) * (rx0 - 4) * 1.4), ly = Math.round(18 + (noise(x, y, i + 60) - 0.4) * (ry0 - 4));
    ctx.fillStyle = m.leaf[i % 3]; ctx.fillRect(X + lx * q, Y + ly * q, 2 * q, q);
  }
  // spoil chips round the lip
  for (let i = 0; i < 8; i++) {
    const a = noise(x, y, i) * 6.28, cx = Math.round(16 + Math.cos(a) * (rx0 + 1)), cy = Math.round(16 + Math.sin(a) * (ry0 + 1));
    ctx.fillStyle = m.chipDk; ctx.fillRect(X + cx * q, Y + (cy + 1) * q, 2 * q, q);
    ctx.fillStyle = m.chip; ctx.fillRect(X + cx * q, Y + cy * q, 2 * q, q);
  }
}
// Test hook: draw one span-kit tile of the given world (kind 'bridge' | 'dock' | 'rail') into any canvas.
export function drawSpanKit(ctx, kind, x, y, u, ch, g) {
  const at = (xx, yy) => (xx < 0 || yy < 0 || xx >= W || yy >= H ? -1 : g[yy * W + xx]);
  pxKit(ctx, { bridge: G.BRIDGE, dock: G.DOCK, rail: G.RAIL }[kind], x, y, u, ch, at);
}
// Test hook (W3-S2-04): one pixel tile of kind 'pool' (open spring) or 'quarry', or a chunk's tufa overlays ('tufa').
export function drawTileKit(ctx, kind, x, y, u, ch, world) {
  if (kind === 'pool') drawPool(ctx, x, y, u, ch, 'soak', null);
  else if (kind === 'quarry') pxQuarry(ctx, x, y, u);
  else if (kind === 'tufa') drawTufaPx(ctx, world, x, y, 16, u);
  else if (kind === 'wear') wearPad(ctx, { x: x + 0.5, y: y + 0.9, w: 1 }, u);
}
function tileOverlay(ctx, v, x, y, u, P, at) {
  const px = x * u, py = y * u;
  if (PX.on && (v === G.BRIDGE || v === G.DOCK || v === G.RAIL)) { pxKit(ctx, v, x, y, u, P.ch, at); return; }
  if (PX.on && v === G.QUARRY) { pxQuarry(ctx, x, y, u); return; }
  if (v === G.BRIDGE) {
    const left = at(x - 1, y) !== G.BRIDGE, right = at(x + 1, y) !== G.BRIDGE;
    const concrete = P.ch >= 4;
    const deck = concrete ? '#b8b2a6' : P.ch === 1 ? '#8a6a44' : '#9a7a52';
    const x0 = px - (left ? u * 0.18 : 0), w = u + (left ? u * 0.18 : 0) + (right ? u * 0.18 : 0);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x0, py + u * 0.86, w, u * 0.16);
    ctx.fillStyle = deck; ctx.fillRect(x0, py + u * 0.06, w, u * 0.84);
    if (concrete) { ctx.fillStyle = shade(deck, -0.2); for (let i = 0; i < 2; i++) ctx.fillRect(x0, py + u * (0.33 + i * 0.27), w, Math.max(1, u * 0.02)); }
    else if (P.ch === 1) { for (let i = 0; i < 4; i++) { ctx.fillStyle = shade(deck, i % 2 ? -0.14 : 0.06); ctx.fillRect(x0, py + u * (0.08 + i * 0.205), w, u * 0.19); } }
    else { ctx.fillStyle = shade(deck, -0.28); for (let i = 0; i < 7; i++) ctx.fillRect(x0 + i * w / 7, py + u * 0.06, Math.max(1, u * 0.025), u * 0.84); }
    ctx.fillStyle = concrete ? '#ddd7ca' : '#5a4028';
    ctx.fillRect(x0, py + u * 0.02, w, u * 0.1); ctx.fillRect(x0, py + u * 0.84, w, u * 0.1);
    for (const sx of [0.15, 0.85]) { ctx.fillRect(px + sx * u - u * 0.05, py - u * 0.05, u * 0.1, u * 0.2); ctx.fillRect(px + sx * u - u * 0.05, py + u * 0.8, u * 0.1, u * 0.2); }
  } else if (v === G.DOCK) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(px + u * 0.1, py + u * 0.1, u * 0.9, u);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = shade('#a8845c', i % 2 ? -0.1 : 0.05); ctx.fillRect(px + u * 0.04, py + i * u / 4, u * 0.92, u / 4 - Math.max(1, u * 0.02)); }
    ctx.fillStyle = '#5e4630'; ctx.fillRect(px + u * 0.02, py, u * 0.08, u); ctx.fillRect(px + u * 0.9, py, u * 0.08, u);
  } else if (v === G.RAIL) {
    ctx.fillStyle = '#7a7268'; ctx.fillRect(px, py + u * 0.12, u, u * 0.76);
    for (let i = 0; i < 3; i++) { ctx.fillStyle = '#4a3424'; ctx.fillRect(px + (i + 0.12) * u / 3, py + u * 0.1, u * 0.14, u * 0.8); }
    ctx.fillStyle = '#c8ccd2'; ctx.fillRect(px, py + u * 0.28, u, u * 0.07); ctx.fillRect(px, py + u * 0.64, u, u * 0.07);
    ctx.fillStyle = '#5a5e64'; ctx.fillRect(px, py + u * 0.35, u, u * 0.02); ctx.fillRect(px, py + u * 0.71, u, u * 0.02);
  } else if (v === G.QUARRY) {
    const cx = px + u / 2, cy = py + u / 2, rx = u * (0.5 + noise(x, y, 40) * 0.12), ry = u * (0.4 + noise(x, y, 41) * 0.1);
    // Old pits are shallow, soft-edged hollows half full of leaves, ringed by white spoil chips.
    ctx.save();
    ctx.fillStyle = 'rgba(30,24,16,0.18)'; ctx.beginPath(); ctx.ellipse(cx, cy, rx * 1.12, ry * 1.12, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(30,24,16,0.3)'; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(122,92,56,0.85)'; ctx.beginPath(); ctx.ellipse(cx + u * 0.03, cy + u * 0.06, rx * 0.78, ry * 0.7, 0, 0, 7); ctx.fill();
    ctx.restore();
    for (let i = 0; i < 9; i++) { ctx.fillStyle = ['#a8642e', '#c8902e', '#7a4a26'][i % 3]; ctx.beginPath(); ctx.ellipse(cx + (noise(x, y, i + 50) - 0.5) * rx * 1.3, cy + (noise(x, y, i + 60) - 0.4) * ry, u * 0.05, u * 0.025, noise(x, y, i + 70) * 3, 0, 7); ctx.fill(); }
    for (let i = 0; i < 8; i++) { const a = noise(x, y, i) * 6.28; ctx.fillStyle = i % 2 ? '#f2eee4' : '#d8d0c0'; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * rx * 1.05, cy + Math.sin(a) * ry * 1.05); ctx.lineTo(cx + Math.cos(a) * rx * 1.05 + u * 0.07, cy + Math.sin(a) * ry * 1.05 + u * 0.02); ctx.lineTo(cx + Math.cos(a) * rx * 1.05 + u * 0.02, cy + Math.sin(a) * ry * 1.05 + u * 0.05); ctx.fill(); }
  }
}

function drawObj(ctx, o, x, y, P, u) {
  if (o.t === 'tree') ctx.drawImage(treeSprite(o.k || 'pine', P, u), (x - 0.2) * u, (y - 1.2) * u);
  else ctx.drawImage(objSprite(o, P, u), x * u, (y - 0.5) * u);
}
// W2-S1-12: the amber x in an invalid hoe target (SEMANTIC_ACCENTS.warning 'amber-x-bracket'): a 5x5 art-px
// diagonal cross with a dark 1 px outline, drawn above the dynamic layer so the player never hides it.
function drawMisfireX(ctx, tx, ty, u) {
  if (PX.on) {
    const q = PX.S, X = tx * u + Math.floor(u / 2 / q) * q, Y = ty * u + Math.floor(u / 2 / q) * q;
    ctx.fillStyle = '#1a1612';
    for (let i = -3; i <= 3; i++) { ctx.fillRect(X + i * q - q, Y + i * q, 3 * q, q); ctx.fillRect(X - i * q - q, Y + i * q, 3 * q, q); }
    ctx.fillStyle = 'rgb(224,158,72)';
    for (let i = -2; i <= 2; i++) { ctx.fillRect(X + i * q, Y + i * q, q, q); ctx.fillRect(X - i * q, Y + i * q, q, q); }
    return;
  }
  const cx = (tx + 0.5) * u, cy = (ty + 0.5) * u, r = u * 0.14;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [col, w] of [['rgba(20,16,12,0.85)', Math.max(3, u * 0.1)], ['rgb(224,158,72)', Math.max(1.5, u * 0.05)]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r); ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r); ctx.stroke();
  }
  ctx.restore();
}
// W2-S4-02: a 4-point gold glint (SEMANTIC_ACCENTS.opportunity) twinkling over the bin lid; steady under reduced motion.
function drawBinGlint(ctx, x, y, u, now) {
  const ph = R.reduced ? 1 : 0.5 + 0.5 * Math.sin(now / 320);
  // the twinkle's off-beat
  if (ph < 0.2) return;
  if (PX.on) {
    const q = PX.S, X = x * u + Math.round(u * 0.78 / q) * q, Y = y * u + Math.round(u * 0.12 / q) * q, L = ph > 0.6 ? 2 : 1;
    ctx.fillStyle = '#1a1612';
    ctx.fillRect(X - (L + 1) * q, Y - q, (2 * L + 3) * q, 3 * q); ctx.fillRect(X - q, Y - (L + 1) * q, 3 * q, (2 * L + 3) * q);
    ctx.fillStyle = '#f4c542';
    ctx.fillRect(X - L * q, Y, (2 * L + 1) * q, q); ctx.fillRect(X, Y - L * q, q, (2 * L + 1) * q);
    ctx.fillStyle = '#fff8d0'; ctx.fillRect(X, Y, q, q);
    return;
  }
  const s = u * (0.08 + 0.05 * ph);
  ctx.save();
  ctx.translate((x + 0.8) * u, (y + 0.14) * u);
  ctx.fillStyle = '#1a1612'; star(ctx, s * 1.35);
  ctx.fillStyle = '#f4c542'; star(ctx, s);
  ctx.fillStyle = '#fff8d0'; star(ctx, s * 0.5);
  ctx.restore();
}
function drawDoorBeacon(ctx, b, u, now) {
  const cx = (b.x + b.w / 2) * u;
  const bob = R.reduced ? 0 : Math.sin(now / 420) * (PX.on ? 1.5 : u * 0.05);
  const cy = (b.door.y - 0.18) * u + bob;
  if (PX.on) {
    const X = Math.round(cx), Y = Math.round(cy), q = PX.S;
    const glow = pxLight(Math.round(u * 0.45), Math.round(u * 0.42), '#f4c542', 3);
    ctx.save();
    ctx.globalAlpha = R.reduced ? 0.5 : 0.42 + 0.16 * Math.sin(now / 360);
    ctx.drawImage(glow, X - (glow.width >> 1), Y - (glow.height >> 1));
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#1a1612';
    ctx.fillRect(X - 4 * q, Y - q, 9 * q, 3 * q);
    ctx.fillRect(X - q, Y - 4 * q, 3 * q, 9 * q);
    ctx.fillRect(X - 2 * q, Y - 2 * q, 5 * q, 5 * q);
    ctx.fillStyle = '#f4c542';
    ctx.fillRect(X - 3 * q, Y, 7 * q, q);
    ctx.fillRect(X, Y - 3 * q, q, 7 * q);
    ctx.fillRect(X - q, Y - q, 3 * q, 3 * q);
    ctx.fillStyle = '#fff8d0';
    ctx.fillRect(X, Y - q, q, 3 * q);
    ctx.fillRect(X - q, Y, 3 * q, q);
    ctx.restore();
    return;
  }
  const ph = R.reduced ? 0.8 : 0.65 + 0.35 * Math.sin(now / 360);
  const s = u * (0.2 + 0.05 * ph);
  ctx.save();
  ctx.globalAlpha = 0.45 * ph;
  ctx.drawImage(gradSprite('#f4c542'), cx - u * 0.55, cy - u * 0.55, u * 1.1, u * 1.1);
  ctx.globalAlpha = 1;
  ctx.translate(cx, cy);
  ctx.fillStyle = '#1a1612'; star(ctx, s * 1.32);
  ctx.fillStyle = '#f4c542'; star(ctx, s);
  ctx.fillStyle = '#fff8d0'; star(ctx, s * 0.52);
  ctx.restore();
}
// Crisp 9x9 art-px dark-outlined gold ring + bright cream 4-point star badge over ripe produce
// (grayscale-readable shape, steady under reduced motion, synced with Help "Ripe crops wear a ring badge").
const RIPE_RING = [
  '..#####..',
  '.#GGGGG#.',
  '#G##W##G#',
  '#G#WWW#G#',
  '#GWWWWWG#',
  '#G#WWW#G#',
  '#G##W##G#',
  '.#GGGGG#.',
  '..#####..',
];
function ripeBadgePx(bright) {
  return cached(`ripeRing|${bright ? 1 : 0}`, 9, 9, (g) => {
    const pal = { '#': '#1a1612', G: '#f4c542', W: bright ? '#ffffff' : '#fff8c8' };
    for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
      const col = pal[RIPE_RING[y][x]];
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
  });
}
function ripeBadge(ctx, x, y, u, now) {
  if (PX.on) {
    const bob = R.reduced ? 0 : Math.round(Math.sin(now / 360 + x * 1.7 + y));
    const bright = R.reduced ? true : Math.sin(now / 280 + x * 2.1 + y) > 0;
    const sp = ripeBadgePx(bright);
    ctx.drawImage(sp, Math.round((x + 0.72) * u) - 4, Math.round((y + 0.04) * u) - 4 + bob);
    return;
  }
  const cx = (x + 0.76) * u, cy = (y - 0.34) * u + (R.reduced ? 0 : Math.sin(now / 360 + x * 1.7 + y) * u * 0.04);
  const r = u * 0.18;
  ctx.save();
  ctx.fillStyle = '#1a1612'; ctx.beginPath(); ctx.arc(cx, cy, r * 1.22, 0, 7); ctx.fill();
  ctx.fillStyle = '#f4c542'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#2a1e10'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.68, 0, 7); ctx.fill();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#fffbe0'; star(ctx, r * 0.62);
  ctx.restore();
}
function star(ctx, s) {
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(0, 0, s, 0); ctx.quadraticCurveTo(0, 0, 0, s); ctx.quadraticCurveTo(0, 0, -s, 0); ctx.quadraticCurveTo(0, 0, 0, -s); ctx.fill();
}
function bubbleSize(text, u) {
  if (PX.on) {
    const S2 = PX.S, boxW = (pxTextWidth(text) + 6) * S2, boxH = (PX_FONT_H + 4) * S2;
    return { w: boxW + 2 * S2, h: boxH + 5 * S2, boxW, boxH, border: S2 };
  }
  const d = Math.ceil(u * 0.44);
  return { w: d, h: d, boxW: d, boxH: d, border: 0 };
}
function bubble(ctx, x, y, text, u, col, fg = '#1a1612', outline = '#1a1612') {
  // a square speech badge with a 1-px outline and a bitmap glyph
  if (PX.on) {
    const S2 = PX.S, w = (pxTextWidth(text) + 6) * S2, h = (PX_FONT_H + 4) * S2, bx = Math.round(x - w / 2), by = Math.round(y - h / 2);
    ctx.fillStyle = outline; ctx.fillRect(bx - S2, by - S2, w + 2 * S2, h + 2 * S2); ctx.fillStyle = col; ctx.fillRect(bx, by, w, h);
    ctx.fillRect(Math.round(x) - S2, by + h + S2, 2 * S2, 2 * S2); ctx.fillStyle = outline; ctx.fillRect(Math.round(x) - S2, by + h + 3 * S2, 2 * S2, S2);
    pxText(ctx, text, bx + 3 * S2, by + 2 * S2, fg, S2);
    return;
  }
  ctx.fillStyle = col; ctx.strokeStyle = outline; ctx.lineWidth = Math.max(2, u * 0.05);
  ctx.beginPath(); ctx.arc(x, y, u * 0.22, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = fg; ctx.font = `bold ${Math.round(u * 0.32)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + u * 0.02);
}
export function questBubbleState(S, id) {
  const n = S.npcs && S.npcs[id];
  if (!n) return null;
  const met = !!(n.met || (n.talkDay != null && n.talkDay >= 0));
  const openGiver = QUESTS.filter((q) => q.ch === S.ch && q.giver === id && S.quests[q.id] && !S.quests[q.id].done);
  if (openGiver.length) {
    const ready = openGiver.some((q) => (q.type === 'deliver' || q.type === 'variety') && sim.canDeliver(S, q) && (!q.at || S.time >= q.at));
    if (ready) return { kind: 'ready', text: '✓', bg: '#7ee88a', fg: '#142618', outline: '#1a1612' };
    if (!met) return { kind: 'new', text: '!', bg: '#f4c542', fg: '#1a1612', outline: '#1a1612' };
    return { kind: 'progress', text: '…', bg: '#d4ccb8', fg: '#463f34', outline: '#524a3e' };
  }
  const heartGoal = QUESTS.find((q) => q.ch === S.ch && q.goal && q.type === 'hearts' && S.quests[q.id] && !S.quests[q.id].done && (q.npc === id || q.npc === '*'));
  if (heartGoal && sim.hearts(n.pts) < heartGoal.n && (n.talkDay !== S.day || n.giftDay !== S.day)) {
    return { kind: 'heart', text: '♥', bg: '#f2d4dc', fg: '#9e2644', outline: '#4a202c' };
  }
  return null;
}
function questBubbleInfo(gm, id) {
  return questBubbleState(gm.S, id);
}

// Rain streaks and splash rings at full resolution; the colour of the weather goes in the atmosphere pass.
function weather(ctx, S, now, dt, gm, ox, oy, sx0, sy0, sx1, sy1) {
  const w = R.canvas.width, h = R.canvas.height;
  if (R.lastSplash) for (const sp of SPLASH) sp.f = -1;
  R.lastSplash = 0;
  if (S.weather === 'rain' || S.weather === 'snow') {
    const rain = S.weather === 'rain';
    const n = R.reduced ? 40 : rain ? 140 : 110;
    if (rain && PX.on) ctx.fillStyle = 'rgba(215,230,255,0.62)';
    else if (rain) { ctx.strokeStyle = 'rgba(215,230,255,0.62)'; ctx.lineWidth = Math.max(1, 1.4 * R.dpr); ctx.beginPath(); }
    else ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < n; i++) {
      const sp = rain ? 0.9 : 0.1;
      const x = (noise(i, 1) * w + (R.reduced ? 0 : now * 0.05 * (rain ? 0.3 : 0.4) + (rain ? 0 : Math.sin(now / 900 + i) * 12 * R.dpr))) % w;
      const y = (noise(i, 2) * h + (R.reduced ? 0 : now * sp)) % h;
      // a slanted 1-px streak
      if (rain && PX.on) { const X = Math.round(x), Y = Math.round(y), q = PX.S; ctx.fillRect(X, Y, q, 3 * q); ctx.fillRect(X - q, Y + 3 * q, q, 2 * q); }
      else if (rain) { ctx.moveTo(x, y); ctx.lineTo(x - 4 * R.dpr, y + 18 * R.dpr); }
      // flakes are 1-2 px squares (x the pixel scale)
      else if (PX.on) { const r = (noise(i, 3) < 0.5 ? 1 : 2) * PX.S; ctx.fillRect(Math.round(x), Math.round(y), r, r); }
      else { const r = (1.4 + noise(i, 3) * 1.6) * R.dpr; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    }
    if (rain) {
      if (!PX.on) ctx.stroke();
      // splash rings where drops land
      if (!R.reduced && !PX.on) {
        ctx.strokeStyle = 'rgba(220,235,255,0.55)'; ctx.lineWidth = Math.max(1, R.dpr * 0.8);
        for (let i = 0; i < 44; i++) {
          const ph = (now / 420 + noise(i, 7)) % 1, cyc = Math.floor(now / 420 + noise(i, 7));
          const x = noise(i, cyc % 97) * w, y = noise(i + 50, cyc % 89) * h, r = (2 + ph * 7) * R.dpr;
          ctx.globalAlpha = 1 - ph; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.4, 0, 0, 7); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (!R.reduced && PX.on) rainTicks(ctx, gm, now, ox, oy, sx0, sy0, sx1, sy1);
    }
  }
}
// W4-S3-04: pixel rain lands. A fixed pool of 20 splash spots, each a 2-frame tick made of the rain streak's own
// blocks, a little brighter (a 3-block crown, then 2 blocks spreading), then idle for the rest of its 360 ms cycle on the anim clock.
// Each cycle re-places the spot from noise() on an open ground tile in view: not water, not under a building, a tree's
// canopy or an object, so the ticks never sit on a roof. A pinned clock draws the same ticks; none under reduced motion.
const SPLASH_MS = 360;
export const SPLASH = Array.from({ length: 20 }, () => ({ cyc: -1, tx: 0, ty: 0, x: 0, y: 0, ok: false, f: -1 }));
function splashGround(gm, x, y) {
  if (x < 0 || y < 0 || x >= W || y + 2 >= H) return false;
  const t = gm.world.g[y * W + x];
  if (t === G.WATER || t === G.DEEP || t === G.POOL || sim.objAt(gm, x, y)) return false;
  for (let k = 0; k <= 2; k++) { if (gm.bmap[(y + k) * W + x] >= 0) return false; const o = k && sim.objAt(gm, x, y + k); if (o && o.t === 'tree') return false; }
  return true;
}
function rainTicks(ctx, gm, now, ox, oy, sx0, sy0, sx1, sy1) {
  const u = R.u, q = PX.S, vw = sx1 - sx0, vh = sy1 - sy0;
  let drawn = 0;
  ctx.fillStyle = 'rgba(225,236,255,0.82)';
  SPLASH.forEach((sp, i) => {
    const ph = now / SPLASH_MS + noise(i, 3, 41), cyc = Math.floor(ph), t = ph - cyc;
    if (sp.cyc !== cyc) {
      sp.cyc = cyc; sp.ok = false;
      for (let k = 0; k < 4 && !sp.ok; k++) {
        const tx = sx0 + Math.floor(noise(i * 4 + k, cyc % 9973, 43) * vw), ty = sy0 + Math.floor(noise(i * 4 + k, cyc % 9973, 47) * vh);
        if (splashGround(gm, tx, ty)) { sp.ok = true; sp.tx = tx; sp.ty = ty; sp.x = tx * u + 4 * q + Math.floor(noise(i, cyc % 9973, 53) * (u - 8 * q)); sp.y = ty * u + 3 * q + Math.floor(noise(i, cyc % 9973, 59) * (u - 5 * q)); }
      }
    }
    sp.f = sp.ok && t < 1 / 3 ? (t < 1 / 6 ? 0 : 1) : -1;
    if (sp.f < 0) return;
    const X = sp.x + Math.round(ox), Y = sp.y + Math.round(oy);
    if (sp.f === 0) { ctx.fillRect(X, Y, q, q); ctx.fillRect(X - q, Y - q, q, q); ctx.fillRect(X + q, Y - q, q, q); }
    else { ctx.fillRect(X - 2 * q, Y - q, q, q); ctx.fillRect(X + 2 * q, Y - q, q, q); }
    drawn++;
  });
  R.lastSplash = drawn;
}

// Sparkles on open water and slow flow lines down the creek (south), in world space.
// Ambient sparkles stay calm (<= 0.35 alpha, W2-S1-04) so WF-1's concentric turquoise fishing ripples read instantly.
export const WATER_SPARKLE_MAX_ALPHA = MAT_LIGHT.water.sparkleMaxAlpha; // min(0.32, L4's 0.35)
function waterFx(ctx, gm, sx0, sy0, sx1, sy1, u, now) {
  const g = gm.world.g, lake = gm.world.lake, ripples = gm.S.ripples, WL = MAT_LIGHT.water;
  let sparklesDrawn = 0, ripplesDrawn = 0;
  ctx.save();
  for (let y = Math.max(0, sy0); y <= Math.min(H - 1, sy1); y++) for (let x = Math.max(0, sx0); x <= Math.min(W - 1, sx1); x++) {
    const v = g[y * W + x];
    if (v !== G.WATER && v !== G.DEEP) continue;
    const n = noise(x, y, 77);
    if (!lake[y * W + x] && !R.reduced) {
      const ph = (now / 1600 + n) % 1;
      ctx.globalAlpha = WL.flowAlpha * Math.sin(ph * Math.PI);
      ctx.fillStyle = WL.flowCol;
      if (PX.on) ctx.fillRect(Math.round((x + 0.15 + noise(x, y, 78) * 0.6) * u), Math.round((y + ph) * u), 1, Math.round(u * 0.26));
      else ctx.fillRect((x + 0.15 + noise(x, y, 78) * 0.6) * u, (y + ph) * u, Math.max(1, u * 0.04), u * 0.26);
    }
    if (n < 0.45 && !(ripples && ripples[x + ',' + y])) {
      const tw = R.reduced ? 0.5 : Math.max(0, Math.sin(now / 520 + n * 40));
      if (tw < 0.05) continue;
      ctx.globalAlpha = WATER_SPARKLE_MAX_ALPHA * tw * tw;
      ctx.fillStyle = WL.sparkleCol;
      const gx = (x + 0.15 + noise(x, y, 79) * 0.7) * u, gy = (y + 0.15 + noise(x, y, 80) * 0.7) * u, r = u * (0.05 + 0.05 * tw);
      sparklesDrawn++;
      // a pixel glint
      if (PX.on) { const X = Math.round(gx), Y = Math.round(gy), L = tw > 0.6 ? 2 : 1; ctx.fillRect(X - L, Y, L * 2 + 1, 1); if (L > 1) ctx.fillRect(X, Y - 1, 1, 3); continue; }
      ctx.beginPath(); ctx.moveTo(gx - r * 2.2, gy); ctx.lineTo(gx, gy - r * 0.7); ctx.lineTo(gx + r * 2.2, gy); ctx.lineTo(gx, gy + r * 0.7); ctx.closePath(); ctx.fill();
    }
  }
  // Fishing ripple hotspots: 2-4 deterministic concentric cyan/white rings per water zone.
  if (ripples) for (const k of Object.keys(ripples)) {
    const [x, y] = k.split(',').map(Number);
    if (x < sx0 - 1 || x > sx1 + 1 || y < sy0 - 1 || y > sy1 + 1) continue;
    ripplesDrawn++;
    const cx = (x + 0.5) * u, cy = (y + 0.52) * u;
    const seed = noise(x, y, 173);
    if (PX.on) {
      const X = Math.round(cx), Y = Math.round(cy);
      const phases = R.reduced ? [0.3, 0.72] : [((now / 1100 + seed) % 1), ((now / 1100 + seed + 0.5) % 1)];
      for (const ph of phases) {
        const rx = Math.max(3, Math.round(u * (0.14 + ph * 0.30)));
        const ry = Math.max(2, Math.round(rx * 0.56));
        const hw = Math.max(2, rx - 2);
        // Subtle dark water-trough under-rim for contrast against bright creek pebbles.
        ctx.globalAlpha = R.reduced ? 0.65 : Math.max(0.35, (1 - ph * 0.55) * 0.7);
        ctx.fillStyle = '#1c4a5c';
        ctx.fillRect(X - hw, Y + ry + 1, hw * 2 + 1, 1);
        ctx.fillRect(X - hw, Y - ry + 1, hw * 2 + 1, 1);
        ctx.globalAlpha = R.reduced ? 0.95 : Math.max(0.55, (1 - ph * 0.45));
        ctx.fillStyle = ph < 0.45 ? '#d8f0ff' : '#58e0ff';
        ctx.fillRect(X - hw, Y - ry, hw * 2 + 1, 1);
        ctx.fillRect(X - hw, Y + ry, hw * 2 + 1, 1);
        ctx.fillRect(X - rx, Y - (ry >> 1), 1, Math.max(1, ry));
        ctx.fillRect(X + rx, Y - (ry >> 1), 1, Math.max(1, ry));
        ctx.fillRect(X - rx + 1, Y - ry + 1, 1, 1);
        ctx.fillRect(X + rx - 1, Y - ry + 1, 1, 1);
        ctx.fillRect(X - rx + 1, Y + ry - 1, 1, 1);
        ctx.fillRect(X + rx - 1, Y + ry - 1, 1, 1);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(X - 1, Y, 3, 1);
      ctx.fillRect(X, Y - 1, 1, 3);
    } else {
      const phases = R.reduced ? [0.35, 0.75] : [((now / 1100 + seed) % 1), ((now / 1100 + seed + 0.5) % 1)];
      ctx.lineWidth = Math.max(1, u * 0.045);
      for (const ph of phases) {
        const rx = u * (0.14 + ph * 0.32), ry = rx * 0.55;
        ctx.globalAlpha = R.reduced ? 0.85 : Math.max(0.2, (1 - ph) * 0.95);
        ctx.strokeStyle = ph < 0.45 ? '#e8fbff' : '#7fe8ff';
        ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.stroke();
      }
      ctx.globalAlpha = 0.9; ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.5, u * 0.05), 0, 7); ctx.fill();
    }
  }
  R.lastWaterFx = { sparkleMaxAlpha: WATER_SPARKLE_MAX_ALPHA, sparklesDrawn, ripplesDrawn };
  ctx.restore();
}

// Steam: soft puffs from the hot springs and pools, bathhouse vents on the Row, and the creek on cold mornings.
let puffC = null;
function puff() {
  if (puffC) return puffC;
  puffC = document.createElement('canvas'); puffC.width = puffC.height = 64;
  const g = puffC.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return puffC;
}
const ROW_BATHS = new Set(['bath1', 'bath2', 'bath3', 'bath4', 'freebath', 'bathhouse', 'spa', 'brewery', 'center', 'hale']);
function steamFor(gm, sx0, sy0, sx1, sy1, dt) {
  if (R.reduced) return;
  const S = gm.S;
  if (LIVE[1] >= CAP[1]) return;
  const cold = (S.time < 620 && (sim.season(S) === 'wi' || sim.season(S) === 'fa')) || S.weather === 'fog' || S.weather === 'snow';
  const rate = (S.ch === 1 ? 1.4 : 1) * (cold ? 1.6 : 1);
  const add = (x, y, s, life, vy) => spawn(1, { x, y, vx: (Math.random() - 0.5) * 0.004, vy, life, max: life, col: '#ffffff', s, steam: true });
  for (const k of Object.keys(gm.world.special)) {
    const [x, y] = k.split(',').map(Number);
    if (x < sx0 - 1 || x > sx1 + 4 || y < sy0 - 1 || y > sy1 + 3) continue;
    if (gm.world.special[k] === 'cold') continue;
    if (Math.random() < 0.09 * dt * rate) add(x + 0.2 + Math.random() * 0.6, y + 0.2, 0.2 + Math.random() * 0.14, 170, -0.013);
  }
  // Bathhouse Row puffs too start up to 4 tiles east of the view, like the springs' (W4-S3-04)
  for (const b of gm.world.buildings) {
    if (!ROW_BATHS.has(b.id) || b.x + b.w < sx0 || b.x > sx1 + 4 || b.y > sy1 || b.y + 1 < sy0 - 2) continue;
    if (Math.random() < 0.035 * dt * rate) add(b.x + b.w * (0.35 + Math.random() * 0.3), b.y + 0.6, 0.22 + Math.random() * 0.15, 120, -0.012);
  }
  // Chimney smoke from homes and shops on cool mornings and evenings: grey, slower and fewer than the steam, rising
  // from the upper right of the roof (where the generated buildings keep their chimneys).
  const hearth = S.time < 600 || S.time > 1080 || sim.season(S) === 'wi' || sim.season(S) === 'fa';
  if (hearth && S.ch > 1) for (const b of gm.world.buildings) {
    if (ROW_BATHS.has(b.id) || b.x + b.w < sx0 || b.x > sx1 || b.y > sy1 + 2 || b.y + b.h < sy0 - 3) continue;
    if (!(b.id === 'farmhouse' || /house|home|store|drug|inn|stage|court|h\d/i.test(b.type + b.id))) continue;
    if (Math.random() < 0.02 * dt) { const sp = PA.buildingSprite(S.ch, b, R.u); const top = sp ? sp.y / R.u + 0.25 : b.y - 0.6;
      spawn(1, { x: b.x + b.w * 0.74 + (Math.random() - 0.5) * 0.15, y: top, vx: 0.003 + Math.random() * 0.002, vy: -0.008, life: 150, max: 150, col: '#9a9890', s: 0.16 + Math.random() * 0.08, steam: true, smoke: true }); }
  }
  if (cold) for (let y = Math.max(4, sy0); y <= Math.min(H - 1, sy1); y++) {
    if (Math.random() < 0.012 * dt) add(22 + Math.random() * 2, y + Math.random(), 0.35, 170, -0.006);
  }
}
// impact_snap_out (G07-P04): a 12% seed, a cubic snap to ~85% of the radius by 35% of the life, then a slow settle.
const snapOut = (t) => 0.12 + 0.88 * (1 - (1 - Math.min(1, t / 0.8)) ** 3);
// A stepped 1-px ellipse outline: every column and row plots its rim pixel, so the ring closes.
function pxRing(ctx, X, Y, rx, ry) {
  for (let i = -rx; i <= rx; i++) { const h = Math.round(ry * Math.sqrt(1 - (i / rx) ** 2)); ctx.fillRect(X + i, Y - h, 1, 1); ctx.fillRect(X + i, Y + h, 1, 1); }
  for (let j = -ry; j <= ry; j++) { const w = Math.round(rx * Math.sqrt(1 - (j / ry) ** 2)); ctx.fillRect(X - w, Y + j, 1, 1); ctx.fillRect(X + w, Y + j, 1, 1); }
}
// Dark-outlined pixel glyphs of the five-shape grammar: restore '+', opportunity star, the scythe's two crescent frames.
const GLYPH = { plus: ['..#..', '..#..', '##W##', '..#..', '..#..'], star: ['..#..', '.###.', '##W##', '.###.', '..#..'], cres: ['..#####..', '.#.....#.', '#.......#'], cres2: ['.........', '.##...##.', '#.......#'] };
const glyph = (name, col) => cached(`glyph|${name}|${col}`, GLYPH[name][0].length + 2, GLYPH[name].length + 2, (g) => {
  for (const ink of ['#1a1612', col]) GLYPH[name].forEach((row, y) => [...row].forEach((c, x) => { if (c === '.') return; g.fillStyle = ink === col && c === 'W' ? '#fff8e0' : ink; if (ink === col) g.fillRect(x + 1, y + 1, 1, 1); else g.fillRect(x, y, 3, 3); }));
});
function drawParticles(ctx, u, dt) {
  const pf = puff(), P = R.particles;
  for (let i = 0; i < P.length;) {
    const p = P[i];
    if ((p.life -= dt) <= 0) { P[i] = P[P.length - 1]; P.pop(); if (p.tier) { LIVE[p.tier]--; FREE.push(p); } continue; }
    i++;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.g) {
      const c = glyph(p.g === 'cres' && p.life < p.max / 2 ? 'cres2' : p.g, p.col), q = Math.max(1, Math.round(u / 32));
      if (p.g === 'star') { p.vx *= 0.92 ** dt; p.vy *= 0.92 ** dt; }
      ctx.globalAlpha = Math.min(1, p.life / 8); ctx.drawImage(c, Math.round(p.x * u - c.width * q / 2), Math.round(p.y * u - c.height * q / 2), c.width * q, c.height * q);
      R.lastGlyph = p.g;
      continue;
    }
    if (PX.on && drawPxParticle(ctx, p, u, dt)) continue;
    if (p.steam) {
      // 0 → 1 over the puff's life
      const t = 1 - p.life / p.max;
      const a = Math.min(1, t * 2.5) * (1 - t) * 0.42, r = p.s * u * (0.5 + t * 2.2);
      p.vx += (Math.random() - 0.5) * 0.0006 * dt;
      ctx.globalAlpha = a; ctx.drawImage(pf, p.x * u - r, p.y * u - r, r * 2, r * 2);
    } else if (p.ring) {
      const t = 1 - p.life / p.max, e = snapOut(t);
      ctx.globalAlpha = (1 - t * t) * 0.8; ctx.strokeStyle = p.col; ctx.lineWidth = Math.max(1, u * 0.04 * (1 - t));
      ctx.beginPath(); ctx.ellipse(p.x * u, p.y * u, u * 0.6 * e, u * 0.24 * e, 0, 0, 7); ctx.stroke();
    } else if (p.dust) {
      const t = 1 - p.life / p.max, r = p.s * u * (0.6 + t * 1.4);
      ctx.globalAlpha = (1 - t) * 0.35; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x * u, p.y * u, r, 0, 7); ctx.fill();
    } else if (p.heart) {
      const t = 1 - p.life / p.max, s = p.s * u, hx = (p.x + Math.sin(t * 9 + p.s * 40) * 0.08) * u, hy = p.y * u;
      ctx.globalAlpha = Math.min(1, (1 - t) * 2.5); ctx.fillStyle = '#e8506a'; ctx.strokeStyle = '#5a1a26'; ctx.lineWidth = Math.max(1, u * 0.025);
      ctx.beginPath(); ctx.moveTo(hx, hy + s * 0.35); ctx.bezierCurveTo(hx - s * 0.9, hy - s * 0.25, hx - s * 0.35, hy - s * 0.85, hx, hy - s * 0.3); ctx.bezierCurveTo(hx + s * 0.35, hy - s * 0.85, hx + s * 0.9, hy - s * 0.25, hx, hy + s * 0.35); ctx.fill(); ctx.stroke();
    } else {
      p.vy += 0.0055 * dt;
      if (p.ground && p.y > p.ground && p.vy > 0) { p.y = p.ground; p.vy *= -0.35; p.vx *= 0.6; }
      ctx.globalAlpha = Math.min(1, p.life / 10); ctx.fillStyle = p.col;
      if (p.round) { ctx.beginPath(); ctx.arc(p.x * u, p.y * u, p.s * u * 0.5, 0, 7); ctx.fill(); } else { ctx.save(); ctx.translate(p.x * u, p.y * u); ctx.rotate(p.life * 0.3); ctx.fillRect(-p.s * u / 2, -p.s * u / 4, p.s * u, p.s * u / 2); ctx.restore(); }
      if (p.spark) { ctx.globalAlpha *= 0.4; ctx.beginPath(); ctx.arc(p.x * u, p.y * u, p.s * u * 1.3, 0, 7); ctx.fill(); }
    }
  }
  ctx.globalAlpha = 1;
}

// Pixel style particles: whole-pixel squares, stepped puffs and a tiny pixel heart. Returns false for kinds it
// leaves to the painted path.
const PX_HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
let pxHeartC = null;
function drawPxParticle(ctx, p, u, dt) {
  const X = Math.round(p.x * u), Y = Math.round(p.y * u);
  if (p.steam) {
    // radius in 2 art-px steps (W3-S4-05): one cached pxLight() per even radius, not one per integer radius
    const t = 1 - p.life / p.max, a = Math.min(1, t * 2.5) * (1 - t) * 0.5, r = Math.max(2, Math.round(p.s * u * (0.5 + t * 2.2)) & ~1);
    p.vx += (Math.random() - 0.5) * 0.0006 * dt;
    ctx.globalAlpha = a; const c = pxLight(r, r, p.smoke ? '#8e8c86' : '#ffffff', 3); ctx.drawImage(c, X - r, Y - r);
  } else if (p.ring) {
    // stepped pixel ellipses, snapping out; water adds a cyan inner ring
    const t = 1 - p.life / p.max, rx = Math.max(2, Math.round(u * 0.6 * snapOut(t))), ry = Math.max(1, Math.round(rx * 0.4));
    ctx.globalAlpha = (1 - t * t) * 0.85; ctx.fillStyle = p.col; pxRing(ctx, X, Y, rx, ry);
    R.lastRing = { rx, ry, t };
    if (p.w2 && rx > 5) { ctx.fillStyle = '#58e0ff'; pxRing(ctx, X, Y, Math.round(rx * 0.55), Math.max(1, Math.round(ry * 0.55))); }
  // an opaque puff that thins out through ordered-dither steps (no translucent smear)
  } else if (p.dust) {
    const t = 1 - p.life / p.max, r = Math.max(1, Math.round(p.s * u * (0.6 + t * 1.4))), lvl = t < 0.3 ? 0 : t < 0.65 ? 1 : 2;
    const c = cached(`pxdust|${r}|${lvl}|${p.col}`, r * 2, r * 2, (g) => { // a round puff, a little wider than tall
      g.fillStyle = p.col;
      for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) {
        const ex = (x + 0.5 - r) / r, ey = (y + 0.5 - r) / (r * 0.8);
        if (ex * ex + ey * ey > 1) continue;
        if (lvl === 0 || (lvl === 1 && (x + y) % 2 === 0) || (lvl === 2 && x % 2 === 0 && y % 2 === 0)) g.fillRect(x, y, 1, 1);
      }
    });
    ctx.globalAlpha = 1; ctx.drawImage(c, X - r, Y - r);
  } else if (p.heart) {
    if (!pxHeartC) { pxHeartC = document.createElement('canvas'); pxHeartC.width = 9; pxHeartC.height = 8; const g = pxHeartC.getContext('2d'); PX_HEART.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') { g.fillStyle = '#5a1a26'; g.fillRect(x, y, 3, 3); } })); PX_HEART.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') { g.fillStyle = '#e8506a'; g.fillRect(x + 1, y + 1, 1, 1); } })); }
    const t = 1 - p.life / p.max;
    ctx.globalAlpha = Math.min(1, (1 - t) * 2.5); ctx.drawImage(pxHeartC, Math.round((p.x + Math.sin(t * 9 + p.s * 40) * 0.08) * u) - 4 * PX.S, Y - 4 * PX.S, 9 * PX.S, 8 * PX.S);
  } else {
    p.vy += 0.0055 * dt;
    if (p.ground && p.y > p.ground && p.vy > 0) { p.y = p.ground; p.vy *= -0.35; p.vx *= 0.6; }
    const sz = Math.max(1, Math.round(p.s * u * (p.spark ? 0.8 : 0.6)));
    ctx.globalAlpha = Math.min(1, p.life / 10); ctx.fillStyle = p.col; ctx.fillRect(X, Y, sz, p.drop ? sz * 3 : sz);
  }
  return true;
}

// Atmosphere: one quarter-resolution overlay canvas (scaled up by the browser) carries the era tint, the
// time-of-day colour (dawn rose, golden hour, dusk violet), the weather colour and drifting fog, and at night
// the darkness with soft holes for each light: lamps pool their light on the ground, lit windows glow on
// building fronts after dusk, and the player carries a light only when it is truly dark.
// Overlay resolution: a quarter of the canvas; the pixel style's canvas is already small, so full size there.
// (Simple mode, ?art=0, draws its overlay at a quarter size: NS_PAINT. It is the vector fallback's path, not a painted-
// art leftover, so W3-S5-12 kept it.)
const NS_PAINT = 4;
const gradSprites = new Map();
function gradSprite(col) {
  let c = gradSprites.get(col);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, col === 'hole' ? 'rgba(0,0,0,0.95)' : rgba(col, 1)); gr.addColorStop(1, col === 'hole' ? 'rgba(0,0,0,0)' : rgba(col, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  gradSprites.set(col, c);
  return c;
}
let fogC = null;
function fogSprite() {
  if (fogC) return fogC;
  fogC = document.createElement('canvas'); fogC.width = fogC.height = 256;
  const g = fogC.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = noise(i, 11) * 256, y = noise(i, 12) * 256, r = 40 + noise(i, 13) * 70;
    for (const [ox, oy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256], [256, 256], [-256, -256], [256, -256], [-256, 256]]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, 'rgba(240,244,246,0.5)'); gr.addColorStop(1, 'rgba(240,244,246,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    }
  }
  return fogC;
}
// Pixel style: the same fog banks at art resolution (one sprite pixel per art pixel), quantised to three alpha steps
// through a 4x4 ordered dither, so the fog has pixel-art edges instead of a smooth blur over the scene.
const pxFogC = new Map();
function pxFogSprite(size) {
  let c = pxFogC.get(size); if (c) return c;
  const src = fogSprite(); c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, size, size);
  const im = g.getImageData(0, 0, size, size), d = im.data;
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, v = Math.min(3, (d[i + 3] / 255) / 0.5 * 3), lv = Math.floor(v) + (v % 1 > (B[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? 1 : 0);
    d[i] = 240; d[i + 1] = 244; d[i + 2] = 246; d[i + 3] = Math.round(Math.min(3, lv) / 3 * 0.5 * 255);
  }
  g.putImageData(im, 0, 0); pxFogC.set(size, c);
  return c;
}
// Pixel style: lamp pools are a few hard-edged rings of light rather than a smooth gradient over the pixel art.
// `dither` (default since loop 6: both reviewers read plain rings as targets) blends neighbouring rings with a 4x4
// Bayer pattern, `band` leaves plain rings (research/pixel-tradeoffs.md §10: Harvest Moon-style stepped light),
// `smooth` keeps the painted style's gradients (A/B: ?light=band|smooth). The pattern lives in the light's own sprite, which is
// fixed in the world, so the dither doesn't crawl when the camera moves.
const LIGHT_MODE = !PX.on ? 'smooth' : ((typeof location !== 'undefined' && (location.search.match(/[?&]light=(dither|band|smooth)/) || [])[1]) || 'dither');
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// Bounded LRU (W3-S4-05): lamp pools, campfire halos, night holes and the 2-px-stepped steam puffs stay well under it.
const pxLights = lruCache(128);
function pxLight(rx, ry, col, bands = 4) {
  rx = Math.max(1, Math.round(rx)); ry = Math.max(1, Math.round(ry));
  const k = `${rx}|${ry}|${col}|${bands}|${LIGHT_MODE}`;
  let c = pxLights.get(k);
  if (c) return c;
  c = document.createElement('canvas'); c.width = rx * 2; c.height = ry * 2;
  const g = c.getContext('2d'), hole = col === 'hole';
  for (let y = 0; y < ry * 2; y++) for (let x = 0; x < rx * 2; x++) {
    const dx = (x + 0.5 - rx) / rx, dy = (y + 0.5 - ry) / ry, d = Math.sqrt(dx * dx + dy * dy);
    if (d >= 1) continue;
    // 0 at the rim, `bands` at the centre
    const v = (1 - d) * bands;
    let lv = Math.floor(v);
    if (LIGHT_MODE === 'dither' && v - lv > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16) lv++;
    if (lv <= 0) continue;
    const a = Math.min(1, lv / bands);
    g.fillStyle = hole ? `rgba(0,0,0,${(0.95 * a).toFixed(3)})` : rgba(col, a);
    g.fillRect(x, y, 1, 1);
  }
  pxLights.set(k, c);
  return c;
}
// W3-S2-06: the era, hour, weather, night, lamp, neon, water and shadow values live in palette.js MAT_LIGHT.
const ERA_TINT = MAT_LIGHT.eraTint, NIGHT = MAT_LIGHT.night.col, LIGHT = MAT_LIGHT.lamp, NEON = MAT_LIGHT.neon;
function todTint(t) {
  const { dawn, golden, dusk } = MAT_LIGHT.todCurve;
  if (t < dawn.end) return [dawn.col, dawn.a * (dawn.end - t) / dawn.span];
  if (t < golden.from) return null;
  if (t < golden.to) return [golden.col, (PX.on ? golden.a : golden.aSmooth) * (t - golden.from) / (golden.to - golden.from)];
  // pixel style: a dusk that reads
  if (t < dusk.to) return [t < dusk.split ? dusk.cols[0] : dusk.cols[1], PX.on ? dusk.a : dusk.aSmooth];
  return null;
}
function nightPass(gm, P, cam, now) {
  const S = gm.S;
  // Pixel style: darkness and the hour's colour change in steps (5 bands), not continuously.
  const NT = MAT_LIGHT.night, WW = MAT_LIGHT.weatherWash, FG = WW.fog;
  const step = (v) => (LIGHT_MODE === 'smooth' ? v : Math.round(v * NT.steps) / NT.steps);
  // Pixel style: night never goes fully black (at most 75%), so facades keep their detail beside the lit windows.
  const d = PX.on ? Math.min(NT.maxAlpha, step(sim.darkness(S))) : step(sim.darkness(S));
  const el = R.nightEl;
  const fog = S.weather === 'fog' && S.time < FG.until ? Math.min(1, (FG.until - S.time) / FG.fade) : 0;
  const W2 = R.canvas.width, H2 = R.canvas.height, u = R.u, NS = PX.on ? 1 : NS_PAINT;
  const w = Math.ceil(W2 / NS), h = Math.ceil(H2 / NS);
  if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
  const n = el.getContext('2d');
  n.globalCompositeOperation = 'source-over'; n.globalAlpha = 1;
  n.clearRect(0, 0, w, h);
  R.nightOn = true;
  // Era, hour and weather colour.
  const [ec, ea] = ERA_TINT[S.ch] || ERA_TINT[1];
  n.fillStyle = rgba(ec, ea * (1 - d) * (1 - fog)); n.fillRect(0, 0, w, h);
  const tt = todTint(S.time);
  if (tt) { const k = MAT_LIGHT.todCurve.steps; n.fillStyle = rgba(tt[0], LIGHT_MODE === 'smooth' ? tt[1] : Math.round(tt[1] * k) / k); n.fillRect(0, 0, w, h); }
  if (S.weather === 'rain') { n.fillStyle = PX.on ? rgba(WW.rain.col, WW.rain.a) : rgba(WW.rain.colSmooth, WW.rain.aSmooth); n.fillRect(0, 0, w, h); }
  if (S.weather === 'snow') { n.fillStyle = rgba(WW.snow.col, WW.snow.a); n.fillRect(0, 0, w, h); }
  if (fog) {
    const fs = Math.round(256 * u / 64 / NS), f = PX.on ? pxFogSprite(fs) : fogSprite();
    // Pixel style: lighter fog layers, so the gameplay layer stays readable through it.
    for (const [k, [sp, a]] of (PX.on ? FG.layers : FG.layersSmooth).entries()) {
      n.globalAlpha = a * fog;
      const ox = -(((cam.x * u / NS) * (1 + k * 0.3) + (R.reduced ? 0 : now * sp)) % fs) - fs, oy = -(((cam.y * u / NS) * (1 + k * 0.3)) % fs) - fs;
      for (let y = oy; y < h; y += fs) for (let x = ox; x < w; x += fs) n.drawImage(f, PX.on ? Math.round(x) : x, PX.on ? Math.round(y) : y, fs, fs);
    }
    n.globalAlpha = 1;
    n.fillStyle = rgba(FG.veil, (PX.on ? FG.a : FG.aSmooth) * fog); n.fillRect(0, 0, w, h);
    // a clear pocket round the player, so the fog never hides who you are
    if (PX.on) {
      n.globalCompositeOperation = 'destination-out';
      const c = pxLight(FG.pocket[0] * u, FG.pocket[1] * u, 'hole'), sx = (S.player.x - cam.x) * u, sy = (S.player.y - 0.7 - cam.y) * u;
      n.drawImage(c, Math.round(sx - c.width / 2), Math.round(sy - c.height / 2));
      n.globalCompositeOperation = 'source-over';
    }
  }
  R.lastNightWindows = [];
  R.lastNightSigns = [];
  if (d <= 0.01) return;
  n.fillStyle = rgba(NIGHT[S.ch], S.time < 480 ? d * NT.preDawn : d); n.fillRect(0, 0, w, h);
  n.globalCompositeOperation = 'destination-out';
  const hole = gradSprite('hole');
  const glows = [];
  const cut = (wx, wy, rx, ry, col, ga) => {
    const sx = (wx - cam.x) * u, sy = (wy - cam.y) * u;
    if (sx < -rx * u || sy < -ry * u || sx > W2 + rx * u || sy > H2 + ry * u) return;
    if (LIGHT_MODE !== 'smooth') { const c = pxLight(rx * u, ry * u, 'hole'); n.drawImage(c, Math.round(sx - c.width / 2), Math.round(sy - c.height / 2)); }
    else n.drawImage(hole, (sx - rx * u) / NS, (sy - ry * u) / NS, 2 * rx * u / NS, 2 * ry * u / NS);
    if (col) glows.push([sx, sy, rx, ry, col, ga]);
  };
  for (const l of gm.world.lamps) {
    const L = LIGHT[l.k]; if (!L) continue;
    // Closed storefronts dim their doorway lantern after hours (W2-S1-01).
    if (l.door && (l.bPlace === 'store' || l.bPlace === 'tradeCamp') && !sim.shopOpen(S)) continue;
    const col = l.k === 'neon' ? '#ffd8a0' : L.col;
    if (l.post) { cut(l.x, l.y + 0.15, L.r * 0.95, L.r * 0.6, col, 0.34); cut(l.x, l.y - 1.25, 0.5, 0.5, col, 0.6); }
    else cut(l.x, l.y + 0.5, L.r * 0.8, L.r * 0.5, col, 0.3);
  }
  // Pixel style: lamp light stays on the ground. Every building is darkened again over its own silhouette, so a
  // pool never spills up a facade or across a roof; the building's lit windows and sign are cut afterwards.
  if (PX.on) {
    n.globalCompositeOperation = 'source-over';
    n.globalAlpha = S.time < 480 ? d * NT.preDawn : d;
    for (const b of gm.world.buildings) {
      const sp = PA.buildingSprite(S.ch, b, u, S.weather === 'snow'); if (!sp) continue;
      const x = Math.round(sp.x - cam.x * u), y = Math.round(sp.y - cam.y * u);
      if (x > W2 || y > H2 || x + sp.w < 0 || y + sp.h < 0) continue;
      n.drawImage(tintSilhouette(sp.c, NIGHT[S.ch]), x, y);
    }
    n.globalAlpha = 1; n.globalCompositeOperation = 'destination-out';
  }
  // Lit windows & under-eave stall lanterns (W3-S2-03, CD-WF3-03): driven strictly by declarative BUILDING_META
  // coordinates in painted.js (never blind geometric rows or pack-time OKLab auto-detection). Open-air bld-market
  // hangs 3 warm under-eave stall lanterns at y = sp.y + sp.h * 0.74; bld-market, bld-tent and bld-tent2 receive
  // zero indoor window cutouts; closed Class A storefronts dim off when !sim.shopOpen(S).
  for (const b of gm.world.buildings) {
    if (!(b.place || b.label || b.id === 'farmhouse')) continue;
    const cls = buildingClass(S.ch, b);
    if (cls === 'A' && !isBuildingOpen(S, b)) continue;
    const art = PA.buildingArt(S.ch, b);
    const meta = PA.buildingMeta(S.ch, b);
    const sp = PA.buildingSprite(S.ch, b, u, S.weather === 'snow');
    const flip = !!(art && art.flip);
    const toWorld = (fx, fy) => {
      const mx = flip ? 1 - fx : fx;
      return sp ? [(sp.x + mx * sp.w) / u, (sp.y + fy * sp.h) / u] : [b.x + mx * b.w, b.y + fy * b.h];
    };
    const isClubLate = S.ch === 4 && b.id === 'club' && S.time >= 1080 && S.time <= 1500;
    const late = isClubLate ? 1 : (S.time > 1350 ? Math.max(0, (1440 - S.time) / 90) : 1);
    const winOpen = (S.time > 1050 && S.time < 1440) || isClubLate;
    if (!winOpen || late <= 0 || !meta) continue;
    // Stall lanterns hang under the open-air market eave for the evening, on the same hours as lit windows.
    if (meta.underEave && meta.underEave.length) {
      for (const [fx, fy] of meta.underEave) {
        const [wx, wy] = toWorld(fx, fy);
        cut(wx, wy, MAT_LIGHT.underEave.r[0], MAT_LIGHT.underEave.r[1], MAT_LIGHT.underEave.col, MAT_LIGHT.underEave.a * late);
        R.lastNightWindows.push({ id: b.id, art: art ? art.name : null, kind: 'underEave', fx, fy, wx: +wx.toFixed(3), wy: +wy.toFixed(3) });
      }
    }
    if (!meta.windows || !meta.windows.length) continue;
    if (!isClubLate && cls !== 'A' && b.id !== 'farmhouse' && noise(b.x, b.y, 91) > 0.88) continue;
    for (let i = 0; i < meta.windows.length; i++) {
      if (!isClubLate && cls !== 'A' && b.id !== 'farmhouse' && meta.windows.length > 3 && noise(b.x + i, b.y, 92) > 0.85) continue;
      const [fx, fy] = meta.windows[i];
      const [wx, wy] = toWorld(fx, fy);
      cut(wx, wy, MAT_LIGHT.window.r[0], MAT_LIGHT.window.r[1], MAT_LIGHT.window.col, MAT_LIGHT.window.a * late);
      R.lastNightWindows.push({ id: b.id, art: art ? art.name : null, kind: 'window', fx, fy, wx: +wx.toFixed(3), wy: +wy.toFixed(3) });
    }
  }
  // Signs light up after dark: active open shops get warm floodlights (closed shops go dark);
  // 1931 Deco CLUB (19:00-01:00 quest beacon), COURT, RADIO and 1955 Kodachrome MOTEL/DRIVE-IN keep neon;
  // passive Bathhouse Row heritage plaques stay subtly lit.
  for (const b of gm.world.buildings) {
    if (!b.label) continue;
    const sp = PA.buildingSprite(S.ch, b, u); if (!sp) continue;
    const cls = buildingClass(S.ch, b);
    const open = isBuildingOpen(S, b);
    const pos = buildingSignPos(b, sp, S.ch);
    const meta = PA.buildingMeta(S.ch, b);
    if (cls === 'A' && !open) {
      R.lastNightSigns.push({ id: b.id, cls, open: false, lit: false, neon: null });
      continue;
    }
    const neonKey = (meta && meta.neonKey) || b.id;
    const rawNeon = NEON[S.ch] && NEON[S.ch][neonKey];
    const neon = rawNeon && !(S.ch === 4 && neonKey === 'club' && (S.time < 1080 || S.time > 1500)) ? rawNeon : null;
    const boardR = PX.on ? ((pxSmallWidth(b.label.toUpperCase()) + 10) * PX.S) / 2 / u + 0.2 : 0;
    const rx = Math.max(boardR, neon ? (PX.on ? 1.2 : 1.7) : cls === 'A' ? (PX.on ? 0.9 : 1.15) : (PX.on ? 0.65 : 0.85));
    const ry = neon ? 0.75 : cls === 'A' ? 0.52 : 0.36;
    const ga = MAT_LIGHT.sign.a[neon ? 'neon' : cls === 'A' ? 'A' : 'B'];
    cut(pos.x / u, pos.y / u, rx, ry, neon || MAT_LIGHT.sign.flood, ga);
    // keep sign board legible at night (brighter for open Class A & neon, softer for Class B heritage)
    if (PX.on) {
      const padX = cls === 'A' ? 6 : 4;
      const bw = (pxSmallWidth(b.label.toUpperCase()) + padX) * PX.S, bh = (PX_SMALL_H + 4) * PX.S;
      const bx = Math.round(pos.x - bw / 2 - cam.x * u), by = Math.round(pos.y - bh / 2 - cam.y * u);
      n.fillStyle = neon || cls === 'A' ? 'rgba(0,0,0,0.9)' : 'rgba(0,0,0,0.58)';
      n.fillRect(bx, by, bw, bh);
    }
    R.lastNightSigns.push({ id: b.id, cls, open, lit: true, neon: neon || null, ga });
  }
  if (sim.goalsDone(S) && !S.finished) {
    const fh = gm.world.buildings.find((b) => b.id === 'farmhouse');
    if (fh) cut(fh.x + fh.w / 2, fh.door.y + 0.1, 1.35, 1.0, '#f4c542', 0.48);
  }
  if (d > 0.45) cut(S.player.x, S.player.y - 0.4, 1.9, 1.4, S.ch === 1 ? '#ffb060' : '#ffd8a0', 0.12);
  // Keep active quest bubbles and NPC name tags crisp through night darkness (e.g. Ch 4 Sal at 20:00).
  if (R.lastLabels) {
    n.fillStyle = 'rgba(0,0,0,0.92)';
    for (const r of [...(R.lastLabels.bubbles || []), ...(R.lastLabels.tags || [])]) {
      n.fillRect(Math.round((r.x - cam.x * u) / NS), Math.round((r.y - cam.y * u) / NS), Math.ceil(r.w / NS), Math.ceil(r.h / NS));
    }
  }
  if (R.bench && R.bench.lights) for (let i = 0; i < R.bench.lights; i++) cut(cam.x + noise(i, 31) * R.cssW / R.ts, cam.y + noise(i, 32) * R.cssH / R.ts, 1.6, 1.0, '#ffd8a0', 0.3);
  // Coloured light inside each hole.
  n.globalCompositeOperation = 'source-over';
  for (const [sx, sy, rx, ry, col, ga] of glows) {
    n.globalAlpha = ga * d;
    if (LIGHT_MODE !== 'smooth') { const c = pxLight(rx * u * 0.8, ry * u * 0.8, col); n.drawImage(c, Math.round(sx - c.width / 2), Math.round(sy - c.height / 2)); }
    else n.drawImage(gradSprite(col), (sx - rx * u * 0.8) / NS, (sy - ry * u * 0.8) / NS, 1.6 * rx * u / NS, 1.6 * ry * u / NS);
  }
  n.globalAlpha = 1;
}

// ---------- townsfolk (pixel style) ----------
// A few render-only passers-by walk the town's long street rows in clothes of the era, so the streets aren't empty
// between the named neighbours. They never block, talk or show up in the simulation; seeded per chapter.
// Layer 3 restraint (W2-S1-04): compress saturation by -14% S (<= 42% S cap), soften outlines to ~22% L,
// and exclude the active chapter player's primary shirt hue so passers-by never clone the protagonist.
const FOLK = {
  2: { shirts: ['#8e6a4a', '#5a4a3a', '#3a4a5a', '#5f7848', '#c8b89a'], pants: ['#3a3a44', '#4a3a2a', '#2a2a2a'], hats: ['brim', 'brim', 'none', 'bonnet'] },
  3: { shirts: ['#4e786e', '#6a3a5a', '#4a5a3a', '#8a3e38', '#d8ccb0'], pants: ['#2a2a33', '#3a2a3a', '#4a4038'], hats: ['brim', 'bonnet', 'fedora', 'none'] },
  4: { shirts: ['#5a7c66', '#d8cfbd', '#3c6a8a', '#d8b468', '#5a7a5a'], pants: ['#1f2f5c', '#34343a', '#5a4a3a'], hats: ['fedora', 'cap', 'none', 'none'] },
  5: { shirts: ['#5e729c', '#e26d8e', '#f2d24a', '#ffffff', '#5a8ac8'], pants: ['#34424a', '#1e3e69', '#5a4a3a'], hats: ['none', 'cap', 'none', 'fedora'] },
  6: { shirts: ['#4a8472', '#4c8fa8', '#b5654a', '#e8e0d0', '#3c9a4a'], pants: ['#1e4e79', '#2a2a2a', '#5a5a5a'], hats: ['cap', 'none', 'none', 'none'] },
};
const HAIR = ['#2a1c14', '#5a3a22', '#8a6a3a', '#1a1210', '#a86a3a', '#c8c0b0'];
// `shirts` defaults to the era's pool; tests pass their own to check the protagonist filter (W3-S1-05).
export function folkShirtsFor(ch, shirts = (FOLK[ch] || FOLK[3]).shirts) {
  const playerShirt = CHAPTERS[ch]?.look?.shirt || null;
  const raw = shirts.filter((c) => !sameHueFamily(c, playerShirt));
  const pool = raw.length ? raw : ['#6a726e'];
  return pool.map((c) => muteColor(c, 0.14, 0.42));
}
export { outlineOf, colorHsl, sameHueFamily, muteColor };
// Two figures closer than this (tiles) overlap: half a body width either side, and a head over the other's feet.
export const FOLK_PEER = Object.freeze({ rx: 0.8, ry: 0.9 });
function townsfolk(gm, now) {
  const S = gm.S, key = `${S.ch}|${S.seed}`;
  if (!R.folk || R.folk.key !== key) {
    const g = gm.world.g, rows = [];
    for (let y = 0; y < H; y++) { let run = 0, best = null; for (let x = 0; x <= W; x++) { if (x < W && g[y * W + x] === G.STREET) run++; else { if (run >= 14 && (!best || run > best[1] - best[0])) best = [x - run, x - 1]; run = 0; } } if (best) rows.push([y, ...best]); }
    const F = FOLK[S.ch] || FOLK[3], shirts = folkShirtsFor(S.ch), pants = F.pants.map((c) => muteColor(c, 0.14, 0.42));
    const n = Math.min(6, rows.length * 2), list = [];
    // women so far: period headwear cycles bonnet, bare head, headscarf, so no two passers-by are clones
    let wn = 0;
    for (let i = 0; i < n; i++) {
      const r = rows[i % rows.length], h = (k) => noise(i, S.ch, 900 + k);
      const woman = h(1) < 0.45, dress = woman && S.ch < 5;
      const hat = woman && S.ch <= 3 ? ['bonnet', 'none', 'scarf'][wn++ % 3] : F.hats[Math.floor(h(8) * F.hats.length)];
      const hatColor = hat !== 'none' && HAT_COL[hat] ? muteColor(HAT_COL[hat], 0.14, 0.42) : undefined;
      list.push({ id: `folk${S.ch}-${i}`, x: 0, y: 0, y0: r[0] + 0.55 + h(3) * 0.3, x0: r[1] + 0.5, x1: r[2] + 0.5, off: h(2) * 2, speed: 1.3 + h(5) * 0.7, step: 0, gait: [4.5, 5.2, 3.9][i % 3],
        look: { shirt: shirts[Math.floor(h(6) * shirts.length)], pants: pants[Math.floor(h(7) * pants.length)], hat, hatColor, hair: muteColor(HAIR[Math.floor(h(9) * HAIR.length)], 0.12, 0.35, 0.20, 0.75), skin: Math.floor(h(10) * 5), dress, ponytail: woman && S.ch >= 5, apron: dress && h(11) < 0.4 ? muteColor('#e8e0cc', 0.14, 0.42) : undefined, muted: true, era: S.ch } });
    }
    R.folk = { key, list };
  }
  // Positions are a function of the clock (tiles per second, back and forth), so pinned-clock captures repeat exactly.
  const obs = [S.player, ...Object.values(S.npcs).filter((n) => n && !n.hidden && n.x != null)], posts = gm.world.lamps.filter((l) => l.post);
  const props = [];
  for (const [, px, py, pw] of [...(PA.STREET_PROPS[S.ch] || []), ...(PA.TOWN_DECO[S.ch] || [])]) {
    props.push({ x: px, y: py, rx: pw * 0.5 + 0.45, ry: 0.72 });
  }
  for (const f of gm.world.fixed) {
    if (f.t === 'fund' || f.t === 'sign') props.push({ x: f.x + 0.5, y: f.y + 0.9, rx: 0.95, ry: 0.78 });
  }
  const placed = [];
  for (const w of R.folk.list) {
    const len = w.x1 - w.x0, t = R.reduced ? w.off * len : (now / 1000) * w.speed + w.off * len, ph = ((t % (2 * len)) + 2 * len) % (2 * len);
    w.x = w.x0 + (ph < len ? ph : 2 * len - ph); w.face = ph < len ? 'right' : 'left'; w.step = t * w.gait;
    // Passers-by give way: within 1.8 tiles of the player or a neighbour they drift up to 1.4 tiles to the far side,
    // step cleanly around lamp posts, STREET_PROPS, TOWN_DECO, and fixed fund/sign props, and hide if still overlapping.
    w.y = w.y0; w.hide = false;
    for (const o of obs) { const dx = Math.abs(w.x - o.x), dy = w.y0 - o.y; if (dx < 1.8 && Math.abs(dy) < 1.6) w.y += (dy >= 0 ? 1 : -1) * 1.4 * (1 - dx / 1.8); }
    // and step round lamp posts
    for (const l of posts) { const dx = Math.abs(w.x - l.x), dy = w.y - (l.y + 0.05); if (dx < 0.8 && Math.abs(dy) < 0.6) w.y += (dy >= 0 ? 1 : -1) * (0.6 - Math.abs(dy)); }
    for (const p of props) { const dx = Math.abs(w.x - p.x), dy = w.y - p.y; if (dx < p.rx && Math.abs(dy) < p.ry) w.y += (dy >= 0 ? 1 : -1) * (p.ry - Math.abs(dy) + 0.14); }
    // Peers (W3-S3-02): two passers-by never walk through each other. One that meets an earlier, visible neighbour on
    // its row steps to the side, and stays out of sight if that would still overlap a peer or a prop.
    for (const o of placed) { const dx = Math.abs(w.x - o.x), dy = w.y - o.y; if (dx < FOLK_PEER.rx && Math.abs(dy) < FOLK_PEER.ry) w.y += (dy >= 0 ? 1 : -1) * (FOLK_PEER.ry - Math.abs(dy) + 0.05); }
    for (const p of props) if (Math.abs(w.x - p.x) < p.rx - 0.12 && Math.abs(w.y - p.y) < p.ry - 0.1) w.hide = true;
    // a figure is 1.5 tiles tall
    for (const o of obs) if (Math.abs(w.x - o.x) < 0.95 && Math.abs(w.y - o.y) < 1.3) w.hide = true;
    for (const o of placed) if (Math.abs(w.x - o.x) < FOLK_PEER.rx && Math.abs(w.y - o.y) < FOLK_PEER.ry) w.hide = true;
    if (!w.hide) placed.push(w);
  }
  R.lastFolk = R.folk.list.filter((w) => !w.hide).map((w) => ({ id: w.id, x: w.x, y: w.y, shirt: w.look.shirt, muted: !!w.look.muted }));
  return R.folk.list.filter((w) => !w.hide);
}

// ---------- complexity ladder (tools/perf-ladder.mjs) ----------
// __game.bench({ sprites, size: [w, h], frames, lights, particles }) adds render-only load: `sprites` animated
// actors of w x h art pixels cycling through `frames` distinct code-made frames, wandering over the view and
// y-sorted with everything else; extra night lights; a floor on the particle count. bench(null) clears it.
const benchFrames = new Map();
function benchFrame(w, h, i) {
  const k = `${w}|${h}|${i}`;
  let c = benchFrames.get(k);
  if (c) return c;
  c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x + 0.5) / w - 0.5, dy = (y + 0.5) / h - 0.5;
    if (dx * dx * 3 + dy * dy * 1.6 > 0.2 + 0.04 * Math.sin(i + y)) continue;
    g.fillStyle = `hsl(${(i * 37 + y * 3) % 360},55%,${40 + ((x + y + i) % 3) * 12}%)`; g.fillRect(x, y, 1, 1);
  }
  benchFrames.set(k, c);
  return c;
}
function benchActors(list, ctx, cam, u, now) {
  const B = R.bench, [w, h] = B.size || [16, 32], n = B.sprites || 0, nf = Math.max(1, B.frames || 4);
  const vw = R.cssW / R.ts, vh = R.cssH / R.ts;
  for (let i = 0; i < n; i++) {
    const x = cam.x + ((noise(i, 1) * vw + now * 0.0004 * (noise(i, 2) - 0.5) * 4) % vw + vw) % vw;
    const y = cam.y + 0.5 + ((noise(i, 3) * vh + now * 0.0003 * (noise(i, 4) - 0.5) * 4) % vh + vh) % vh;
    const f = benchFrame(w, h, (Math.floor(now / 120) + i) % nf + (i % 4) * nf);
    list.push({ y, sh: [x, y, 0.3], d: () => ctx.drawImage(f, x * u - (w >> 1), y * u - h) });
  }
}

// ---------- vista (title, era wipe) ----------
// The vista vignette, one cell per art pixel (k screen px) on the panorama's grid (phase px, py), alpha in Bayer-
// dithered steps (MAT_LIGHT.vista.vignette). Cached per size: the title and the era wipe redraw it every frame.
const vignettes = lruCache(4);
// Test hook (W6-S6-07). Unlike the caches clearRenderCaches() empties, nothing in a vignette belongs to a chapter (it is
// keyed by size, scale and phase, its colour is MAT_LIGHT's), so it is kept across era turns: at most 4 art-pixel
// canvases, and clearing it at the turn would only rebuild one as the era wipe starts drawing.
export const vignetteCache = () => vignettes;
function vistaVignette(w, h, k, px, py) {
  const key = `${w}|${h}|${k}|${px}|${py}`;
  let v = vignettes.get(key);
  if (v) return v;
  const V = MAT_LIGHT.vista.vignette, x0 = px ? px - k : 0, y0 = py ? py - k : 0;
  const cw = Math.ceil((w - x0) / k), chh = Math.ceil((h - y0) / k);
  const c = document.createElement('canvas'); c.width = cw; c.height = chh;
  const g = c.getContext('2d'), im = g.createImageData(cw, chh), d = im.data;
  const [cr, cg, cb] = [1, 3, 5].map((i) => parseInt(V.col.slice(i, i + 2), 16));
  const c0x = w / 2, c0y = h * V.cy0, r0 = Math.min(w, h) * V.inner, cdx = 0, cdy = h * (V.cy1 - V.cy0), dr = Math.max(w, h) * V.outer - r0;
  const A = cdx * cdx + cdy * cdy - dr * dr;
  for (let j = 0; j < chh; j++) for (let i = 0; i < cw; i++) {
    // the gradient's t at the cell centre: the largest root of |p - c(t)| = r0 + t * dr
    const pdx = x0 + (i + 0.5) * k - c0x, pdy = y0 + (j + 0.5) * k - c0y;
    const B = pdx * cdx + pdy * cdy + r0 * dr, C = pdx * pdx + pdy * pdy - r0 * r0, disc = B * B - A * C;
    let t = 0;
    if (disc >= 0) { const q = Math.sqrt(disc); t = Math.max(...[(B + q) / A, (B - q) / A].filter((x) => r0 + x * dr >= 0), -1); }
    const vv = Math.max(0, Math.min(1, t)) * V.steps;
    let lv = V.dither ? Math.floor(vv) : Math.round(vv); // plain bands round, so the mean darkening matches the gradient
    if (V.dither && vv - lv > (BAYER[(j & 3) * 4 + (i & 3)] + 0.5) / 16) lv++;
    const o = (j * cw + i) * 4;
    d[o] = cr; d[o + 1] = cg; d[o + 2] = cb; d[o + 3] = Math.round(Math.min(V.steps, lv) / V.steps * V.a * 255);
  }
  g.putImageData(im, 0, 0);
  v = { c, x: x0, y: y0 };
  vignettes.set(key, v);
  return v;
}
export function vista(ctx, w, h, ch, sea = 'sp') {
  // The painted panorama of this era, cover-fitted with its focus a little right of centre (the town).
  const im = artImg('vista-' + ch);
  if (im) {
    // Pixel art: a whole-number enlargement (never a fractional resample), cropped to cover.
    const k0 = Math.max(w / im.naturalWidth, h / im.naturalHeight), k = Math.max(1, Math.ceil(k0 - 0.001)), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
    ctx.imageSmoothingQuality = 'high';
    const ox = Math.round(Math.min(0, Math.max(w - dw, w / 2 - dw * 0.56))), oy = Math.round((h - dh) / 2);
    ctx.drawImage(im, ox, oy, dw, dh);
    // W3-S2-06 (CD-WF2-03): a stepped vignette in whole art pixels, not a smooth gradient; the art is untouched (CD-WF6-04)
    const vg = vistaVignette(w, h, k, ((ox % k) + k) % k, ((oy % k) + k) % k);
    const was = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(vg.c, vg.x, vg.y, vg.c.width * k, vg.c.height * k);
    ctx.imageSmoothingEnabled = was;
    return;
  }
  const P = palette(ch, sea);
  const tok = P.tok;
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.7);
  const skyTop = { 1: '#7aa0b8', 2: '#a8bcc8', 3: '#c8d8e0', 4: '#2f7fc6', 5: '#8fd0e8', 6: '#f2a541' }[ch];
  const skyBot = { 1: '#d8e4e0', 2: '#e8e0d0', 3: '#f2e8d0', 4: '#a7ddf2', 5: '#fff6e0', 6: '#f6d8b8' }[ch];
  sky.addColorStop(0, skyTop); sky.addColorStop(1, skyBot);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  // Far ridges (the Ouachitas run east-west).
  const ridge = (y0, amp, col, k) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, h); for (let x = 0; x <= w; x += w / 40) ctx.lineTo(x, y0 + Math.sin(x / w * 6 + k) * amp + Math.sin(x / w * 17 + k * 2) * amp * 0.3); ctx.lineTo(w, h); ctx.fill(); };
  ridge(h * 0.42, h * 0.04, mix(P.forest, skyBot, 0.55), 1);
  ridge(h * 0.5, h * 0.05, mix(P.forest, skyBot, 0.3), 2.2);
  ridge(h * 0.6, h * 0.035, P.forest, 3.1);
  // Valley floor and creek.
  ctx.fillStyle = P.grass; ctx.fillRect(0, h * 0.68, w, h * 0.32);
  ctx.fillStyle = ch >= 4 ? P.water : P.water; ctx.beginPath(); ctx.moveTo(w * 0.42, h * 0.68); ctx.quadraticCurveTo(w * 0.35, h * 0.82, w * 0.48, h); ctx.lineTo(w * 0.56, h); ctx.quadraticCurveTo(w * 0.42, h * 0.84, w * 0.46, h * 0.68); ctx.fill();
  if (ch >= 4) { ctx.fillStyle = P.water; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 1.02, w * 0.45, h * 0.12, 0, 0, 7); ctx.fill(); }
  // Town silhouette by era.
  const base = h * 0.68, sw = w / 28;
  const bcol = P.wall, rcol = P.roof;
  const blds = { 1: [[16, 1.2, 1]], 2: [[14, 1.5, 1.5], [16, 1.8, 1.2], [18, 1.4, 1.5]], 3: [[13, 2.4, 2], [15.5, 1.8, 1.5], [17.5, 2.8, 2.5], [20, 2, 1.6]],
    4: [[12, 2.2, 1.8], [14.3, 2.6, 1.6], [16.4, 3.8, 3], [19.8, 2.2, 1.6], [22, 4.4, 0.3]], 5: [[12, 2, 1.6], [14, 2.4, 1.6], [16.2, 4.6, 3.2], [20, 1.6, 2.4]], 6: [[12, 2.2, 1.6], [14.2, 2.6, 1.6], [16.4, 3.8, 3], [20, 2.2, 2.2]] }[ch];
  for (const [x, hh, ww] of blds) { ctx.fillStyle = shade(bcol, -0.1); ctx.fillRect(x * sw, base - hh * sw, ww * sw, hh * sw); ctx.fillStyle = rcol; ctx.fillRect(x * sw - sw * 0.1, base - hh * sw - sw * 0.25, ww * sw + sw * 0.2, sw * 0.3); }
  // Farm on the left.
  ctx.fillStyle = shade(P.wood, -0.1); ctx.fillRect(sw * 4, base + sw * 0.4, sw * 2.2, sw * 1.4); ctx.fillStyle = P.roof; ctx.beginPath(); ctx.moveTo(sw * 3.8, base + sw * 0.45); ctx.lineTo(sw * 5.1, base - sw * 0.5); ctx.lineTo(sw * 6.4, base + sw * 0.45); ctx.fill();
  for (let i = 0; i < 5; i++) { ctx.fillStyle = shade(P.grass, i % 2 ? -0.12 : 0.05); ctx.fillRect(sw * (2 + i * 1.2), base + sw * 2.2, sw * 1.0, sw * 2); }
  // Steam off the hillside.
  for (let i = 0; i < 7; i++) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(w * (0.78 + i * 0.02), h * (0.52 - i * 0.03), w * (0.03 + i * 0.006), h * 0.035, 0, 0, 7); ctx.fill(); }
}
