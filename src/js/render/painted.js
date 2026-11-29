// Painted sprites: which image each building, tree, prop and person uses, and pre-scaled cached canvases
// of them at the current tile size. Every function returns null when its art has not loaded (or `?art=0`),
// and the caller falls back to the vector art in art.js.
import { img, hasArt, ART, manifest, isPx } from './assets.js';
import { cached } from './art.js';
import { composeCell, composePx, nativeCharCrop, portraitCrop, CELL_W, CELL_H } from './sprites.js';
import { SKINS } from '../sim/data.js';

// ---------- buildings ----------
// [image, mirrored]. Same building types get different art per chapter; houses alternate mirror images, and the most
// repeated residential kits (house2, ranchhouse, house6) alternate pack-time palette remaps (-b, -c: W3-S4-04).
// The Ch 2-3 gristmill stands east of Gulpha Creek (x 24..28), so it is mirrored: its waterwheel hangs on the west wall
// over the creek bank, fed by the millrace flume scene.js draws (W3-S3-03), not on the dry east side.
const BLD = {
  1: { tradeCamp: 'tent', margauxHome: 'tent2', josiahHome: 'cabin', hut2: 'hut', ezraHome: ['hut', 1] },
  2: { bath1: 'plankbath', bath2: 'plankbath2', bath3: ['plankbath', 1], bath4: ['plankbath2', 1], store: 'plankstore', inn: 'plankhotel', stage: 'stage', drug: 'drug',
       h1: 'house2', h2: ['house2-b', 1], h3: 'house2-c', mill: ['mill', 1] },
  3: { freebath: 'vicbath-free', bathhouse: 'vicbath-1', bath3: 'vicbath-2', bath4: 'vicbath-3', store: 'brickstore', hattieHome: 'house3', hotel: 'grandhotel',
       h1: ['house3', 1], h2: 'house3', depot: 'depot', mill: ['mill', 1] },
  4: { bath1: 'row-1', bath2: 'row-2', bath3: 'row-3', bath4: 'row-4', store: 'brickstore4', club: 'club', hotel: 'twinhotel', court: 'court', radio: 'radio',
       juneHome: 'house4', salHome: ['house4', 1] },
  5: { bath1: 'row-1', bath2: 'row-2', bath3: 'row-3', bath4: 'row-4', store: 'modernstore', drivein: 'drivein', motel: 'motel', zoo: 'barn',
       rustyHome: 'ranchhouse', h4: ['ranchhouse-b', 1], h5: 'ranchhouse-c' },
  6: { brewery: 'row-1r', spa: 'row-2r', center: 'row-3r', hale: 'row-4r', store: 'hardware', joHome: 'house6', priyaHome: ['house6-b', 1], marcusHome: 'house6-c',
       h4: ['house6-c', 1], market: 'market', h5: 'house6-b' },
};
// Declarative building metadata (W3-S2-03, CD-WF3-03): shared by buildingLabel() and nightPass() via buildingSignPos().
// Every entry defines { signY, windows: [[fx, fy], ...], underEave: [[fx, fy], ...] | null, neonKey: string | null }
// in normalized sprite coordinates (0..1 of sp.w, sp.h; fx mirrors to 1 - fx when flipped).
// Open-air bld-market (3 warm under-eave stall lanterns at fy=0.74), bld-tent, bld-tent2 and the windowless Ch 1 bld-hut
// are exempt from indoor windows. Coordinates were placed by eye on the shipped T=32 sprites (no pixel auto-detection).
export const BUILDING_META = {
  // Farmhouses
  'bld-farm-cabin': { signY: 0.47, windows: [[0.26, 0.72], [0.74, 0.72]], underEave: null, neonKey: null },
  'bld-farm-plank': { signY: 0.47, windows: [[0.24, 0.67], [0.76, 0.67]], underEave: null, neonKey: null },
  // 1886 two-storey red-brick I-house (W3-S3-01): four bays on each floor either side of the centre porch.
  'bld-farm-brick': { signY: 0.47, windows: [[0.12, 0.48], [0.28, 0.48], [0.72, 0.48], [0.87, 0.48], [0.12, 0.78], [0.28, 0.78], [0.72, 0.78], [0.87, 0.78]], underEave: null, neonKey: null },
  'bld-farm-bungalow': { signY: 0.47, windows: [[0.42, 0.39], [0.25, 0.72], [0.62, 0.72]], underEave: null, neonKey: null },
  'bld-farm-ranch': { signY: 0.47, windows: [[0.29, 0.33], [0.24, 0.67], [0.70, 0.67], [0.86, 0.67]], underEave: null, neonKey: null },
  'bld-farm-restored': { signY: 0.47, windows: [[0.23, 0.37], [0.46, 0.37], [0.70, 0.37], [0.15, 0.72], [0.30, 0.72], [0.63, 0.72], [0.77, 0.72]], underEave: null, neonKey: null },
  // Chapter 1
  'bld-tent': { signY: 0.48, windows: [], underEave: null, neonKey: null },
  'bld-tent2': { signY: 0.48, windows: [], underEave: null, neonKey: null },
  'bld-cabin': { signY: 0.47, windows: [[0.26, 0.70], [0.74, 0.70]], underEave: null, neonKey: null },
  'bld-hut': { signY: 0.47, windows: [], underEave: null, neonKey: null }, // 1807 notched-log cabin, plank-shuttered (no glass): no floating glows
  // Chapter 2
  'bld-plankstore': { signY: 0.46, windows: [[0.22, 0.69], [0.78, 0.69]], underEave: null, neonKey: null },
  'bld-plankbath': { signY: 0.46, windows: [[0.24, 0.54], [0.76, 0.54], [0.24, 0.76], [0.76, 0.76]], underEave: null, neonKey: null },
  'bld-plankbath2': { signY: 0.46, windows: [[0.24, 0.72], [0.76, 0.72]], underEave: null, neonKey: null },
  'bld-plankhotel': { signY: 0.46, windows: [[0.22, 0.54], [0.50, 0.54], [0.78, 0.54], [0.22, 0.77], [0.78, 0.77]], underEave: null, neonKey: null },
  'bld-stage': { signY: 0.46, windows: [[0.26, 0.72], [0.74, 0.72]], underEave: null, neonKey: null },
  'bld-drug': { signY: 0.46, windows: [[0.24, 0.68], [0.76, 0.68]], underEave: null, neonKey: null },
  'bld-mill': { signY: 0.46, windows: [[0.32, 0.56], [0.68, 0.56], [0.34, 0.76]], underEave: null, neonKey: null },
  'bld-house2': { signY: 0.47, windows: [[0.26, 0.54], [0.74, 0.54], [0.26, 0.77], [0.74, 0.77]], underEave: null, neonKey: null },
  // Chapter 3
  'bld-brickstore': { signY: 0.46, windows: [[0.22, 0.53], [0.50, 0.53], [0.78, 0.53], [0.22, 0.80], [0.78, 0.80]], underEave: null, neonKey: null },
  'bld-vicbath-free': { signY: 0.46, windows: [[0.24, 0.67], [0.76, 0.67]], underEave: null, neonKey: null },
  'bld-vicbath-1': { signY: 0.46, windows: [[0.22, 0.58], [0.50, 0.58], [0.78, 0.58]], underEave: null, neonKey: null },
  'bld-vicbath-2': { signY: 0.46, windows: [[0.22, 0.60], [0.78, 0.60], [0.22, 0.82], [0.78, 0.82]], underEave: null, neonKey: null },
  'bld-vicbath-3': { signY: 0.46, windows: [[0.22, 0.56], [0.50, 0.56], [0.78, 0.56], [0.22, 0.78], [0.78, 0.78]], underEave: null, neonKey: null },
  'bld-grandhotel': { signY: 0.44, windows: [[0.14, 0.54], [0.32, 0.54], [0.50, 0.54], [0.68, 0.54], [0.86, 0.54], [0.18, 0.82], [0.82, 0.82]], underEave: null, neonKey: null },
  'bld-depot': { signY: 0.46, windows: [[0.22, 0.68], [0.50, 0.68], [0.78, 0.68]], underEave: null, neonKey: null },
  'bld-house3': { signY: 0.47, windows: [[0.26, 0.69], [0.74, 0.69]], underEave: null, neonKey: null },
  // Chapter 4
  'bld-row-1': { signY: 0.46, windows: [[0.18, 0.46], [0.82, 0.46], [0.30, 0.80], [0.70, 0.80]], underEave: null, neonKey: null },
  'bld-row-2': { signY: 0.46, windows: [[0.22, 0.56], [0.78, 0.56], [0.22, 0.82], [0.78, 0.82]], underEave: null, neonKey: null },
  'bld-row-3': { signY: 0.46, windows: [[0.22, 0.75], [0.78, 0.75]], underEave: null, neonKey: null },
  'bld-row-4': { signY: 0.46, windows: [[0.22, 0.58], [0.78, 0.58], [0.22, 0.80], [0.78, 0.80]], underEave: null, neonKey: null },
  'bld-brickstore4': { signY: 0.46, windows: [[0.22, 0.51], [0.50, 0.51], [0.78, 0.51], [0.22, 0.80], [0.78, 0.80]], underEave: null, neonKey: null },
  'bld-club': { signY: 0.46, windows: [[0.23, 0.49], [0.77, 0.49], [0.22, 0.80], [0.78, 0.80]], underEave: null, neonKey: 'club' },
  'bld-twinhotel': { signY: 0.44, windows: [[0.14, 0.60], [0.32, 0.60], [0.50, 0.60], [0.68, 0.60], [0.86, 0.60], [0.22, 0.83], [0.78, 0.83]], underEave: null, neonKey: null },
  'bld-court': { signY: 0.44, windows: [[0.25, 0.36], [0.43, 0.35], [0.57, 0.35], [0.75, 0.36], [0.08, 0.83], [0.92, 0.83]], underEave: null, neonKey: 'court' },
  'bld-radio': { signY: 0.50, windows: [[0.18, 0.66], [0.29, 0.66], [0.50, 0.64], [0.71, 0.66], [0.82, 0.66], [0.23, 0.85], [0.77, 0.85]], underEave: null, neonKey: 'radio' },
  'bld-house4': { signY: 0.47, windows: [[0.26, 0.67], [0.74, 0.67]], underEave: null, neonKey: null },
  // Chapter 5
  'bld-modernstore': { signY: 0.46, windows: [[0.24, 0.78], [0.76, 0.78]], underEave: null, neonKey: null },
  'bld-drivein': { signY: 0.45, windows: [[0.12, 0.71], [0.26, 0.71], [0.64, 0.71]], underEave: null, neonKey: 'drivein' },
  'bld-motel': { signY: 0.44, windows: [[0.50, 0.56], [0.13, 0.80], [0.28, 0.80], [0.42, 0.80], [0.58, 0.80], [0.72, 0.80], [0.87, 0.80]], underEave: null, neonKey: 'motel' },
  'bld-barn': { signY: 0.45, windows: [[0.50, 0.48], [0.14, 0.78], [0.22, 0.78], [0.30, 0.78], [0.70, 0.78], [0.78, 0.78], [0.86, 0.78]], underEave: null, neonKey: 'zoo' },
  'bld-ranchhouse': { signY: 0.47, windows: [[0.16, 0.70], [0.60, 0.70]], underEave: null, neonKey: null },
  // Chapter 6
  'bld-row-1r': { signY: 0.46, windows: [[0.18, 0.46], [0.82, 0.46], [0.30, 0.80], [0.70, 0.80]], underEave: null, neonKey: null },
  'bld-row-2r': { signY: 0.46, windows: [[0.22, 0.62], [0.78, 0.62], [0.22, 0.80], [0.78, 0.80]], underEave: null, neonKey: null },
  'bld-row-3r': { signY: 0.46, windows: [[0.22, 0.56], [0.50, 0.56], [0.78, 0.56]], underEave: null, neonKey: null },
  'bld-row-4r': { signY: 0.46, windows: [[0.22, 0.62], [0.78, 0.62], [0.22, 0.82], [0.78, 0.82]], underEave: null, neonKey: null },
  'bld-hardware': { signY: 0.46, windows: [[0.22, 0.52], [0.78, 0.52], [0.22, 0.79], [0.78, 0.79]], underEave: null, neonKey: null },
  'bld-market': { signY: 0.44, windows: [], underEave: [[0.22, 0.74], [0.50, 0.74], [0.78, 0.74]], neonKey: null },
  'bld-house6': { signY: 0.47, windows: [[0.26, 0.72], [0.74, 0.72]], underEave: null, neonKey: null },
};
export function buildingArt(ch, b) {
  if (b.id === 'farmhouse') return { name: 'bld-' + b.type, flip: false };
  const e = (BLD[ch] || {})[b.id];
  if (!e) return null;
  const [n, flip] = Array.isArray(e) ? e : [e, 0];
  return { name: 'bld-' + n, flip: !!flip };
}
export function buildingMeta(ch, b) {
  const a = buildingArt(ch, b);
  if (!a) return null;
  return BUILDING_META[a.name] || BUILDING_META[a.name.replace(/-[bc]$/, '')] || null;
}
export function buildingNames(ch) {
  const s = new Set(['bld-farm-cabin', 'bld-farm-plank', 'bld-farm-brick', 'bld-farm-bungalow', 'bld-farm-ranch', 'bld-farm-restored']);
  for (const e of Object.values(BLD[ch] || {})) s.add('bld-' + (Array.isArray(e) ? e[0] : e));
  for (const n of [...s]) s.add(n + '-snow'); // pixel style's snow-day variants (absent names are ignored)
  return s;
}

// Size survey for packing pixel art at the size each sprite is drawn (`?sizelog`): every request is recorded in
// tiles (w / SIZES.u) and read back through the `sizeLog` hook.
export const SIZES = typeof location !== 'undefined' && /[?&]sizelog\b/.test(location.search) ? { u: 1, log: {} } : null;
// A loaded image scaled once to w × h device pixels (optionally mirrored).
export function scaled(name, w, h, flip = false, tint = null) {
  const im = img(name);
  if (!im) return null;
  if (SIZES) { const k = (w / SIZES.u).toFixed(2); (SIZES.log[name] || (SIZES.log[name] = {}))[k] = 1; }
  // Pixel art is packed at the size it is drawn: always its own size, never resampled or tinted.
  if (isPx(name)) return flip ? cached(`px|${name}|f`, im.naturalWidth, im.naturalHeight, (g) => { g.translate(im.naturalWidth, 0); g.scale(-1, 1); g.drawImage(im, 0, 0); }) : im;
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  return cached(`img|${name}|${w}|${h}|${flip ? 1 : 0}|${tint ? tint.join() : ''}`, w, h, (g) => {
    let src = im, sw = im.naturalWidth, sh = im.naturalHeight;
    while (sw / 2 >= w && sh / 2 >= h) {
      const c = document.createElement('canvas'); c.width = Math.ceil(sw / 2); c.height = Math.ceil(sh / 2);
      const cg = c.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(src, 0, 0, c.width, c.height); src = c; sw = c.width; sh = c.height;
    }
    g.imageSmoothingQuality = 'high';
    if (flip) { g.translate(w, 0); g.scale(-1, 1); }
    g.drawImage(src, 0, 0, w, h);
    if (tint) { // [colour, strength]: a 'color' blend kept inside the sprite's own alpha
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'color'; g.globalAlpha = tint[1]; g.fillStyle = tint[0]; g.fillRect(0, 0, w, h);
      g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; if (flip) { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(src, 0, 0, w, h);
    }
  });
}
const aspect = (name) => { const im = img(name); return im ? im.naturalHeight / im.naturalWidth : 1; };
// Drawn size [w, h] of an image requested w px wide: pixel art keeps its own (packed) size.
const size = (name, w) => { const im = img(name); return im && isPx(name) ? [im.naturalWidth, im.naturalHeight] : [w, w * aspect(name)]; };

// Placement of a building's painted sprite in device pixels (world space): the image spans the footprint's
// width and its base sits on the footprint's south edge, so roofs and chimneys may rise above the footprint.
export function buildingSprite(ch, b, u, snow = false) {
  const a = buildingArt(ch, b);
  if (!a || !img(a.name)) return null;
  const [w, h] = size(a.name, b.w * u);
  const c = snow && isPx(a.name + '-snow') && img(a.name + '-snow') ? scaled(a.name + '-snow', w, h, a.flip) : snow && !isPx(a.name) ? snowy(a.name, w, h, a.flip) : scaled(a.name, w, h, a.flip);
  return { c, x: Math.round(b.x * u + (b.w * u - w) / 2), y: (b.y + b.h) * u - h, w, h };
}
// Snow lying on the roof: the roof fills the top of each painting (the three-quarter view), so a white wash that
// fades out down the image, kept inside the building's own outline, reads as a snow-covered roof.
function snowy(name, w, h, flip) {
  const base = scaled(name, w, h, flip);
  return cached(`snow|${name}|${Math.round(w)}|${flip ? 1 : 0}`, base.width, base.height, (g) => {
    g.drawImage(base, 0, 0);
    // Screen keeps the shingles' texture showing through, like a dusting; only the roof band at the top.
    g.globalCompositeOperation = 'screen';
    const gr = g.createLinearGradient(0, 0, 0, base.height * 0.42);
    gr.addColorStop(0, 'rgba(235,240,248,0.85)'); gr.addColorStop(0.7, 'rgba(225,232,242,0.55)'); gr.addColorStop(1, 'rgba(225,232,242,0)');
    g.fillStyle = gr; g.fillRect(0, 0, base.width, base.height);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(base, 0, 0);
  });
}

// ---------- trees and props ----------
const TREE = { oak: { w: 2.3 }, pine: { w: 1.75 }, magnolia: { w: 1.9 } };
// Snow days (W3-S2-05): snow-capped evergreens and bare winter oaks (tools/pack-px.py SNOW_TREES), never a green
// spring or summer canopy under falling snow.
export function treeArt(kind, sea, snow = false) {
  if (snow) {
    const n = kind === 'oak' ? 'tree-oak-wi-snow' : kind === 'pine' ? 'tree-pine-snow' : kind === 'magnolia' ? 'tree-magnolia-snow' : null;
    if (n && isPx(n)) return n;
    if (kind === 'oak') return 'tree-oak-wi';
  }
  if (kind === 'oak') return 'tree-oak-' + (sea || 'su');
  if (kind === 'pine') return 'tree-pine';
  if (kind === 'magnolia') return 'tree-magnolia';
  return null;
}
// Returns { c, ox, oy } with (ox, oy) the offset of the sprite's top-left from the base point, in pixels.
export function treeSprite(kind, sea, u, x = 0, y = 0, snow = false) {
  let name = treeArt(kind, sea, snow);
  if (snow && name && !img(name)) name = treeArt(kind, sea); // snow art still loading: the plain tree meanwhile
  if (!name || !img(name)) return null;
  const vary = 0.88 + ((x * 7 + y * 13) % 9) / 36; // a little size variety
  const [w, h] = size(name, (TREE[kind] || TREE.oak).w * u * vary);
  const flip = (x * 5 + y * 3) % 2 === 1;
  // The painted summer oak leans yellow; pull it toward the valley's deep summer green.
  const tint = name === 'tree-oak-su' ? ['#3f7a2a', 0.38] : name === 'tree-oak-sp' ? ['#7cc048', 0.45] : null;
  return { c: scaled(name, w, h, flip, tint), ox: -Math.floor(w / 2), oy: -h, name };
}
// Placed world props use their own prop-* sprites, packed at world size (tools/pack-px.py, W3-S3-12): never a 5-tile
// bld-* building or a 32 px UI icon-* (CD-WF3-05). Without one the vector art in art.js is drawn instead.
// prop-hut is its own small 1807 notched-log rental hut (58x49, under 2 tiles: W3-S3-01), not the 5-tile town bld-hut
// cabin of Ch 1's ezraHome and hut2. In the pixel style every prop-* is drawn at its packed size, so PROP's widths
// below only size the painted-style fallback.
export const PROP_IMG = { hut: 'prop-hut', stand: 'prop-stand', chest: 'prop-chest', sprinkler: 'prop-sprinkler', drip: 'prop-drip', fence: 'prop-fence', fund: 'prop-fund' };
const PROP = { hut: 1.7, stand: 1.75, chest: 0.85, sprinkler: 0.7, drip: 0.75, fence: 1.0, fund: 1.4, rock: 0.95, outcrop: 1.05, crystal: 0.78, tuft: 0.85, bin: 1.0, trough: 1.5, sign: 1.0, campfire: 1.05, bush: 1.0 };
// Integer-grid variety (W3-S4-04): rock, tuft and bush draw one cell of a packed variant strip (tools/pack-px.py
// STRIPS), picked per tile by (x*7 + y*13) % N, never a runtime tint or rescale (CD-WF3-04). On snow days tufts use
// the frost-dusted strip, so the blocking tufts stay visible (CD-WF2-05); bushes take their frosted strip (W3-S2-05).
const VARIANT_STRIP = { rock: 'rock-v', tuft: 'tuft-v', bush: 'bush-v' };
const SNOW_STRIP = { tuft: 'tuft-v-snow', bush: 'bush-v-snow' };
export function variantIndex(t, x, y, snow = false) {
  const name = snow && SNOW_STRIP[t] && isPx(SNOW_STRIP[t]) ? SNOW_STRIP[t] : VARIANT_STRIP[t];
  const e = name && isPx(name) ? manifest()[name] : null;
  if (!e || !e.cells) return null;
  return { name, e, i: (((x * 7 + y * 13) % e.cells) + e.cells) % e.cells };
}
function variantSprite(t, x, y, snow) {
  const v = variantIndex(t, x, y, snow), im = v && img(v.name);
  if (!im) return null;
  const [cw, chh] = v.e.cell, flip = (x + y) % 2 === 1;
  const c = cached(`var|${v.name}|${v.i}|${flip ? 1 : 0}`, cw, chh, (g) => { if (flip) { g.translate(cw, 0); g.scale(-1, 1); } g.drawImage(im, v.i * cw, 0, cw, chh, 0, 0, cw, chh); });
  return { c, ox: -Math.floor(cw / 2), oy: -chh };
}
export function propSprite(t, u, x = 0, y = 0, snow = false) {
  const w0 = PROP[t];
  const vs = w0 && VARIANT_STRIP[t] ? variantSprite(t, x, y, snow) : null;
  if (vs) return vs;
  const name = PROP_IMG[t] || t;
  if (!w0 || !img(name)) return null;
  const [w, h] = size(name, w0 * u * (t === 'rock' || t === 'tuft' ? 0.9 + ((x * 7 + y * 3) % 5) / 20 : 1));
  const flip = !['sign', 'bin', 'hut', 'stand', 'chest', 'fund'].includes(t) && (x + y) % 2 === 1;
  return { c: scaled(name, w, h, flip), ox: -Math.floor(w / 2), oy: -h };
}

// ---------- crops, animals, lamps ----------
// Crop sheets: five growth stages bottom-aligned at one scale.
// Stage -1 (wilted) uses a grayscale-readable slumped dry-stalk silhouette + crisp dark-outlined 'x' cue (CD-WF2-05).
const WILT_STALK = [
  '.............#####....',
  '............#SSSSS#...',
  '...........#SSs#SSs#..',
  '.....#####.#s##.#ss#..',
  '....#SSSSs#s#....#s#..',
  '....#ssSSss#.....###..',
  '.....###ss#...........',
  '.......#SS#...........',
  '....####SS####........',
  '...#SSS#SS#SSs#.......',
  '...#ss##SS##ss#.......',
  '....###.#s#.###.......',
  '........#s#...........',
  '.......#SS#...........',
  '......#sSSs#..........',
  '......######..........',
];
const WILT_X = [
  '.#####.',
  '#X###X#',
  '##X#X##',
  '###C###',
  '##X#X##',
  '#X###X#',
  '.#####.',
];
function drawWiltedPx(g, w, h) {
  const ox = Math.floor((w - WILT_STALK[0].length) / 2);
  const oy = h - WILT_STALK.length - 2;
  const pal = { '#': '#1a1612', S: '#ebe0b0', s: '#b8a06a' };
  for (let y = 0; y < WILT_STALK.length; y++) {
    const row = WILT_STALK[y];
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (col) { g.fillStyle = col; g.fillRect(ox + x, oy + y, 1, 1); }
    }
  }
  const bx = Math.min(w - WILT_X[0].length - 1, ox + WILT_STALK[0].length - 5);
  const by = Math.max(1, oy - 3);
  const xpal = { '#': '#1a1612', X: '#f06e48', C: '#fff2d8' };
  for (let y = 0; y < WILT_X.length; y++) {
    const row = WILT_X[y];
    for (let x = 0; x < row.length; x++) {
      const col = xpal[row[x]];
      if (col) { g.fillStyle = col; g.fillRect(bx + x, by + y, 1, 1); }
    }
  }
}
export function cropSprite(id, stage, u) {
  const name = 'crop-' + id, im = img(name);
  if (!im) return null;
  const cell = Math.max(0, Math.min(4, stage < 0 ? 3 : stage)), cw = im.naturalWidth / 5, ch = im.naturalHeight;
  const px = isPx(name), w = px ? cw : Math.round(u * 1.08), h = px ? ch : Math.round(w * ch / cw);
  const c = cached(`crop2|${id}|${stage}|${w}`, w, h, (g) => {
    if (stage < 0) {
      if (px) { drawWiltedPx(g, w, h); return; }
      const sc = Math.max(1, Math.round(w / 28));
      g.save();
      g.scale(sc, sc);
      drawWiltedPx(g, Math.floor(w / sc), Math.floor(h / sc));
      g.restore();
      return;
    }
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, cell * cw, 0, cw, ch, 0, 0, w, h);
  });
  return { c, ox: -Math.floor(w / 2), oy: -h };
}
const ANIMAL_W = { cow: 1.55, goat: 1.05, hen: 0.62 };
export function animalSprite(kind, face, u) {
  const name = 'animal-' + kind;
  if (!img(name)) return null;
  const [w, h] = size(name, (ANIMAL_W[kind] || 1) * u);
  return { c: scaled(name, w, h, face === 'left'), ox: -Math.floor(w / 2), oy: -h };
}
// Lamps by kind, each drawn at its own width from this table, never at a caller-scaled u (W3-S3-02, CD-WF3-05). The
// door lantern and the 1886 street post are separate sprites: 'door' is the small bracket lantern lamp-lantern (14x31)
// hung beside Ch 2-3 doors, and 'lantern' street posts are lamp-post-oil (13x61), taller than a person, so passers-by
// clear it. Both once shared lamp-lantern, and the door's 0.62 x 0.62 sub-draw made the size survey
// (art-src/px-sizes.json) record it at 0.38 and pack the Ch 3 boulevard posts as waist-high 14x31 stumps.
const LAMP = { door: ['lamp-lantern', 0.38], lantern: ['lamp-post-oil', 0.4], gas: ['lamp-gas', 0.5], neon: ['lamp-deco', 0.95], sodium: ['lamp-sodium', 0.62], led: ['lamp-led', 0.5], fire: ['campfire', 1.0] };
export const lampArt = (kind) => (LAMP[kind] || [null])[0];
export function lampSprite(kind, u) {
  const e = LAMP[kind];
  if (!e || !img(e[0])) return null;
  const [w, h] = size(e[0], e[1] * u);
  return { c: scaled(e[0], w, h), ox: -Math.floor(w / 2), oy: -h };
}

// ---------- farmyard decor ----------
// Era props around the farmhouse yard (between the house and the pen, and the field's west edge). Render-only:
// they don't block movement and are skipped on any tile that has a tree, rock or crop.
// [image, x, y (base point, tiles), width (tiles)]
export const DECO = {
  1: [['deco-woodpile', 9.6, 9.2, 1.5], ['deco-barrels', 10.9, 11.3, 1.1], ['deco-scarecrow', 1.0, 22.9, 1.1]],
  2: [['deco-wagon', 10.0, 10.9, 2.3], ['deco-woodpile', 9.0, 8.6, 1.4], ['deco-haystack', 1.0, 16.6, 1.3], ['deco-pump', 8.7, 10.2, 0.9]],
  3: [['deco-wagon', 10.1, 10.9, 2.3], ['deco-barrels', 8.9, 8.8, 1.1], ['deco-haystack', 1.0, 16.6, 1.3], ['deco-pump', 8.7, 10.2, 0.9], ['deco-scarecrow', 1.0, 24.4, 1.1]],
  4: [['deco-modelA', 10.0, 10.9, 2.5], ['deco-haybale', 8.9, 8.8, 1.2], ['deco-scarecrow', 1.0, 22.9, 1.1], ['deco-pump', 8.7, 10.2, 0.9]],
  5: [['deco-tractor', 10.0, 10.9, 2.4], ['deco-haybale', 8.9, 8.8, 1.2], ['deco-barrels', 1.0, 16.6, 1.1]],
  6: [['deco-greenhouse', 10.0, 10.9, 2.6], ['deco-beehives', 8.9, 8.8, 1.2], ['deco-raisedbeds', 1.0, 17.0, 1.9]],
};
// 1931 (Ch 4): Lake Hamilton is still filling (research/visual-eras.md §5, "drowned stump fields ... and sawmill
// debris"). Drowned stumps stand in the shallows and a sawmill offcut floats, each on a G.WATER tile that already
// blocks, so they never lie about collision and are not walk-through scatter (CD-WF2-05). [image, x, y (base, tiles),
// art px below the waterline]. Kept off the fishing water by places.lake (x 33..35) and the overlook sign.
export const SHORE_DEBRIS = {
  4: [['deco-stump', 24.5, 34.7, 7], ['deco-stump', 26.6, 34.55, 8], ['deco-stump', 28.4, 35.7, 7], ['deco-logs', 37.6, 35.6, 9],
      ['deco-stump', 39.5, 34.6, 8], ['deco-stump', 41.4, 35.65, 7], ['deco-stump', 43.4, 34.75, 8]],
};
// A packed sprite standing in water: its bottom `sink` art px are cut off under a one-pixel light waterline.
export const WATERLINE = '#a8d4e0';
export function sunkSprite(name, sink) {
  const im = img(name);
  if (!im || !isPx(name)) return null;
  const w = im.naturalWidth, h = im.naturalHeight - sink;
  const c = cached(`sunk|${name}|${sink}`, w, h + 1, (g) => { g.drawImage(im, 0, 0, w, h, 0, 0, w, h); g.fillStyle = WATERLINE; g.fillRect(2, h, w - 4, 1); });
  return { c, ox: -Math.floor(w / 2), oy: -h };
}
// Town: vehicles and street furniture in the lots at the ends of the blocks, out of the walking lines. Parked cars are
// full-size 82 px sprites like the farm's Model A (2.55 tiles, W3-S3-02); the creek-side one sits at x 25.3 so its
// wheels stay on the bank (x >= 24), and the east one at 50.2 clears the Row C corner house (x < 49).
export const TOWN_DECO = {
  2: [['street-buggy', 25.0, 19.4, 2.0], ['street-hitch', 25.0, 26.4, 1.2], ['deco-barrels', 49.9, 26.4, 1.1]],
  3: [['street-carriage', 25.0, 19.4, 2.0], ['street-buggy', 49.9, 26.4, 2.0], ['street-hitch', 25.0, 26.4, 1.2], ['street-bench', 25.0, 12.5, 1.1]],
  4: [['street-sedan31', 25.3, 19.4, 2.55], ['street-coupe31', 50.2, 26.4, 2.55], ['street-bench', 25.0, 26.4, 1.1], ['street-planter', 25.0, 12.5, 1.0]],
  5: [['street-car55a', 25.3, 19.4, 2.55], ['street-car55b', 50.2, 26.4, 2.55], ['street-hydrant', 25.0, 26.4, 0.7], ['street-bench', 25.0, 12.5, 1.1]],
  6: [['street-car26a', 25.3, 19.4, 2.55], ['street-umbrella', 49.9, 26.4, 1.3], ['street-bikes', 25.0, 26.4, 1.2], ['street-planter', 25.0, 12.5, 1.0]],
};
for (const ch of Object.keys(TOWN_DECO)) DECO[ch].push(...TOWN_DECO[ch]);
// Pixel style: street furniture beside the lamp posts (x 27, 33, 41, 47 on the y 14.9 and 21.9 sidewalks), by era,
// so the blocks between the named buildings aren't bare. Render-only, skipped where anything else stands.
export const STREET_PROPS = {
  2: [['deco-barrels', 28.2, 15.0, 1.0], ['street-hitch', 46.0, 15.0, 1.2], ['deco-barrels', 34.2, 22.0, 1.0], ['street-hitch', 40.0, 22.0, 1.2]],
  3: [['street-bench', 28.2, 15.0, 1.1], ['deco-barrels', 46.0, 15.0, 1.0], ['street-hitch', 34.2, 22.0, 1.2], ['street-bench', 40.0, 22.0, 1.1]],
  4: [['street-bench', 28.2, 15.0, 1.1], ['street-planter', 46.0, 15.0, 1.0], ['street-planter', 34.2, 22.0, 1.0], ['street-bench', 40.0, 22.0, 1.1]],
  5: [['street-bench', 28.2, 15.0, 1.1], ['street-hydrant', 46.0, 15.0, 0.7], ['street-planter', 34.2, 22.0, 1.0], ['street-bench', 40.0, 22.0, 1.1]],
  6: [['street-bench', 28.2, 15.0, 1.1], ['street-planter', 46.0, 15.0, 1.0], ['street-bikes', 34.2, 22.0, 1.2], ['street-umbrella', 40.0, 22.0, 1.3]],
};
export function decoSprite(name, wTiles, u) {
  if (!img(name)) return null;
  const [w, h] = size(name, wTiles * u);
  // street-hydrant's L3 <= 45% S cap is baked at pack time (tools/pack-px.py SAT_CAPS, W3-S3-09), not tinted here.
  return { c: scaled(name, w, h), ox: -Math.floor(w / 2), oy: -h };
}

// ---------- item icons ----------
// Painted icon for an item id, or null. Seeds are the plain packet with the crop's produce on its corner.
// Dedicated 32x32 pixel-art Garden Tiller fallback (AI-generated + pixelize.py, 501 B); auto-switches to assets/px/32/icon-tiller.png once WF-3 packs it.
const TILLER_ICON_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAMAAABEpIrGAAAATlBMVEUAAAAHAwQLBgggIiYWFhkoHyE4MDN8f4VdXWIiERMGAQEEAAAZBQUQDhFIRUqhp60rLzQxAABHAAB/FyKxMCdhFR4UAAFBDxnXbkPt7OxDj+dfAAAAAXRSTlMAQObYZgAAAVVJREFUeNp9k9uWgyAMRQHJDSG0RYfp///oRNsXRSesJQ/7mBxCcG4MH7x39zFFQIB7RSQGEEnOpRTCqIuMMczJeBRBHDNNxIx5nmJkAkuVxgyxqBBxRbPq00WJ6EoKSBguLXqgybZHhXBzRtqqfr7HSKVYgwylpysX/CWqBfBhBltRGvmyxVqr4tJIy5k/m+HWmqrYngfufvouWK0zts0X5l/rJhDceP+54MuizPqpcyOgSr9tj3VsUXpJI9p/3wRDk5Msravql4+CvQuNFfu68daep/a7oijLJ1rvZ5cTRdaMb4Vlyb13G6NwEqBmfr+tBGYxhXL0J4UZBLZR0zxH7sAC6TgjasvuSTgjMRY9jaKHSsrVZrUqYUyiIgdBQLXFqliJ7aYTyDFDsVFRTWJWiImmOcPRgyulaJGKJiCxM84XL9MSP6wUwc2wf0sZ/oebwl/hP6/CFSxZ/IxYAAAAAElFTkSuQmCC';
let tillerFallbackImg = null;
function tillerIconImg() {
  if (!tillerFallbackImg && typeof Image !== 'undefined') {
    tillerFallbackImg = new Image();
    tillerFallbackImg.src = TILLER_ICON_URI;
  }
  return tillerFallbackImg && tillerFallbackImg.complete && tillerFallbackImg.naturalWidth ? tillerFallbackImg : null;
}
const seedCrop = (id) => (id.startsWith('seed:') ? id.slice(5) : null);
export function iconSprite(id, px) {
  const crop = seedCrop(id);
  if (crop) {
    if (!img('icon-seedpacket') || !img('icon-' + crop)) return null;
    return cached(`icp|${id}|${px}`, px, px, (g) => { g.drawImage(scaled('icon-seedpacket', px, px), 0, 0); g.drawImage(scaled('icon-' + crop, px * 0.6, px * 0.6), px * 0.42, px * 0.42); });
  }
  if (img('icon-' + id)) return scaled('icon-' + id, px, px);
  if (id === 'tiller' && ART.on) return tillerIconImg();
  return img('animal-' + id) ? scaled('animal-' + id, px, px * aspect('animal-' + id)) : null;
}
// DOM markup for an icon from the packed files (no canvas readback, so file:// works); null when not painted.
export function iconHtml(id, cls = '') {
  if (!ART.on) return null;
  const M = manifest(), crop = seedCrop(id);
  if (crop) return M['icon-seedpacket'] && M['icon-' + crop] ? `<span class="ic-seed ${cls}"><img alt="" src="assets/${M['icon-seedpacket'].file}"><img alt="" class="ic-crop" src="assets/${M['icon-' + crop].file}"></span>` : null;
  if (M['icon-' + id]) return `<img alt="" class="${cls}" data-icon="${id}" src="assets/${M['icon-' + id].file}">`;
  if (id === 'tiller') return `<img alt="" class="${cls}" data-icon="tiller" src="${TILLER_ICON_URI}">`;
  return M['animal-' + id] ? `<img alt="" class="${cls} ic-animal" src="assets/${M['animal-' + id].file}">` : null; // livestock in the shop
}

// ---------- people ----------
export const peopleReady = () => !!(img('chars-ch1') || (img('chars-trousers') && img('chars-dress') && img('chars-overlay')));
export const FEET = 164 / 192; // ground point within a character cell
// Pixel-style people with the 13-frame atlases (walk 6, use 5, idle 2), or false.
export const pxPeople = () => !!(isPx('chars-ch1') || (isPx('chars-trousers') && manifest()['chars-trousers'].perDir === 13));
// A person frame at u px per tile: 1.0 tile wide × 1.5 tall cell; returns { c, ox, oy } relative to the feet.
export function personSprite(id, look, face, frame, u) {
  // Wave 3 pixel-native chapter sheet auto-switch (W3-S1-01, Decision 94): when assets/px/32/chars-ch1..6.png
  // or chars-folk.png ships in manifest(), blit intact integer cells directly without Blender tinting or slicing.
  const nat = nativeCharCrop(id, look, face, frame, manifest());
  if (nat && img(nat.sheet)) {
    const im = img(nat.sheet);
    const { cw, ch, row, col, flip } = nat;
    const c = cached(`pnat|${nat.sheet}|${row}|${col}|${flip ? 1 : 0}`, cw, ch, (g) => {
      if (flip) { g.translate(cw, 0); g.scale(-1, 1); }
      g.drawImage(im, col * cw, row * ch, cw, ch, 0, 0, cw, ch);
    });
    return { c, ox: -Math.floor(cw / 2), oy: -Math.round(ch * FEET), source: 'wave3-atlas' };
  }
  // The fallback composes from the Blender-px atlases, so it needs those three loaded (a decoded Wave 3 sheet alone
  // makes peopleReady() true, e.g. a Ch 2-6 passer-by while chars-ch1 is the only sheet in).
  if (!(img('chars-trousers') && img('chars-dress') && img('chars-overlay'))) return null;
  if (isPx('chars-trousers')) { // pixel style: the native-size cell, outlined
    const { cell: [cw, ch], perDir } = manifest()['chars-trousers'];
    const c = cached(`ppx|${id}|${face}|${frame}${look.muted ? '|m' : ''}${look.rearAnchor ? '|r' : ''}${look.ribbonColor ? '|rb' : ''}${look.hatStyle ? '|hs' + look.hatStyle : ''}${look.neckerchief ? '|nk' : ''}`, cw + 2, ch + 2, (g) => {
      // Drawn whole: the 62% waist slice (WALK_BOB) is retired now the Wave 3 sheets ship (CD-WF3-01, CD-WF4-03).
      g.drawImage(composePx({ trousers: img('chars-trousers'), dress: img('chars-dress'), overlay: img('chars-overlay') },
        face === 'up' ? { ...look, glasses: false } : look, SKINS[look.skin ?? 1], face, frame, cw, ch, perDir), 0, 0);
    });
    return { c, ox: -Math.floor(c.width / 2), oy: -(Math.round(ch * FEET) + 1), source: 'blender-px' };
  }
  const w = Math.round(u * 1.3), h = Math.round(w * CELL_H / CELL_W);
  const c = cached(`pp|${id}|${face}|${frame}|${w}`, w, h, (g) => {
    const cell = composeCell({ trousers: img('chars-trousers'), dress: img('chars-dress'), overlay: img('chars-overlay') },
      face === 'up' ? { ...look, glasses: false } : look, SKINS[look.skin ?? 1], face, frame);
    let src = cell, sw = CELL_W;
    while (sw / 2 >= w) { const t = document.createElement('canvas'); t.width = Math.ceil(src.width / 2); t.height = Math.ceil(src.height / 2); const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(src, 0, 0, t.width, t.height); src = t; sw = t.width; }
    g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  });
  return { c, ox: -w / 2, oy: -h * FEET };
}
// A 48x64 (3:4) bust from the packed portrait atlas (assets/px/32/portraits.png, W3-S1-02), drawn whole at 1x; null
// until it has decoded, for a person without a portrait, or with the art off (the caller then crops the map sprite).
export function portraitSprite(id) {
  const p = portraitCrop(id, manifest()), im = p && img(p.sheet);
  if (!im) return null;
  return cached(`port|${id}`, p.w, p.h, (g) => g.drawImage(im, p.col * p.w, p.row * p.h, p.w, p.h, 0, 0, p.w, p.h));
}
export { hasArt };
