// Character sprites. Named people blit whole cells from the Wave 3 pixel-native chapter sheets (nativeCharCrop
// below); everyone else is composed from the Blender-px layer atlases (tools/pack-chars-px.py): each atlas row is one
// layer, each column one frame, and composePx() fills each layer's masks with the person's `look` colours, adds the
// fixed layer (eyes, shoes) and any overlays (hat, beard, glasses), then outlines the silhouette. Pure canvas work; no
// pixel readback, so it runs from file:// as well as http. (The retired painted style's 128x192 multiply-tinted cells,
// composeCell, were removed in W3-S5-12: since W3-S4-02 only the T=32 pixel tier loads, so nothing reached them.)
export const DIRS = ['down', 'up', 'left'];
const PER_DIR = 7; // idle, walk 0-3, use 0-1
export const BASE_LAYERS = ['skin', 'hair', 'shirt', 'legs', 'fixed'];
export const OVERLAYS = ['hat-brim', 'hat-fedora', 'hat-cap', 'hat-helmet', 'hat-bonnet', 'hat-scarf', 'hat-toque', 'hat-capfur', 'beard', 'glasses'];
const HAT_ROW = { brim: 0, fedora: 1, cap: 2, helmet: 3, bonnet: 4, scarf: 5, toque: 6, 'cap-fur': 7 };
export const HAT_COL = { brim: '#7a5a38', cap: '#2b4c9b', fedora: '#3a3434', bonnet: '#c9ad7e', toque: '#f6f4ee', scarf: '#a9432c', 'cap-fur': '#6a5038', helmet: '#f2a541' };

// frame: 'idle' | 'walk0'..'walk3' | 'use0' | 'use1' (the 7-frame layout; pxCellIndex maps the 13-frame one onto it)
export function cellIndex(face, frame) {
  const d = face === 'right' ? 2 : Math.max(0, DIRS.indexOf(face));
  const f = frame === 'idle' ? 0 : frame.startsWith('walk') ? 1 + (+frame[4] || 0) : 5 + (+frame[3] || 0);
  return d * PER_DIR + f;
}

// ---------- pixel style ----------
// Pixel-art atlases (tools/pack-chars-px.py): each tinted layer is three binary mask rows (dark, mid, light), the
// fixed layer one row in its own colours, overlays three mask rows each. Each mask is filled with one colour of the
// person's ramp, so every sprite has a handful of deliberate colours instead of a multiply gradient.
const hsl = (hex) => {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0; const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
};
const hex = (h, s, l) => {
  s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
};
// Toward a target hue by up to `by` degrees, the short way round.
const turn = (h, to, by) => { const d = ((to - h + 540) % 360) - 180; return (h + Math.sign(d) * Math.min(Math.abs(d), by) + 360) % 360; };
export function colorHsl(col) { return hsl(col); }
export function sameHueFamily(a, b, maxDeg = 18) {
  if (!a || !b) return false;
  if (a.toLowerCase() === b.toLowerCase()) return true;
  const [ha, sa, la] = hsl(a), [hb, sb, lb] = hsl(b);
  const ca = (1 - Math.abs(2 * la - 1)) * sa, cb = (1 - Math.abs(2 * lb - 1)) * sb;
  if (ca < 0.15 || cb < 0.15) return false;
  return Math.abs(((ha - hb + 540) % 360) - 180) <= maxDeg;
}
// Compress saturation by satDrop (-12%..-15% S) within Layer 3 backdrop caps (<= 42% S, 24%..78% L).
export function muteColor(col, satDrop = 0.14, maxSat = 0.42, minL = 0.24, maxL = 0.78) {
  const [h, s, l] = hsl(col);
  return hex(h, Math.max(0, Math.min(maxSat, s - satDrop)), Math.max(minL, Math.min(maxL, l)));
}
// OKLab (Ottosson) lightness for the shading ramps (W3-S1-08). HSL multipliers (l * 0.64, l * 0.8, l * 0.34) give a
// near-black colour almost no step between its outline, shadow and base, and a dark skin a shadow it barely differs
// from; the ramps below keep their hue shifting but are checked against fixed perceptual steps (RAMP_STEP).
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
function toOk(col) {
  const n = parseInt(col.slice(1), 16), r = lin((n >> 16) / 255), g = lin(((n >> 8) & 255) / 255), b = lin((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOk(L, A, B) {
  // the same hue at lightness L, with chroma pulled in until it fits sRGB
  for (let k = 1; ; k -= 0.05) {
    const a = A * Math.max(0, k), b = B * Math.max(0, k);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (k <= 0 || rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4)) return '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(1, gam(Math.max(0, v)))) * 255).toString(16).padStart(2, '0')).join('');
  }
}
export const okL = (col) => toOk(col)[0];
const withL = (col, L) => { const [, a, b] = toOk(col); return fromOk(Math.max(0, Math.min(1, L)), a, b); };
// Minimum OKLab lightness steps: garment shadow below its base, outline below its shadow, a dark colour's highlight
// above its base; skin shadow and highlight steps (dark skins, base L < 0.55, get a warmer, longer umber highlight);
// and the eye ink's gap below the skin it sits on.
export const RAMP_STEP = Object.freeze({ shadow: 0.06, outline: 0.05, darkHi: 0.12, skinShadow: 0.1, skinHi: 0.06, skinDarkHi: 0.16, skinDarkBelow: 0.55, eye: 0.28 });
// [shadow, base, highlight]: shadows cooler and a little more saturated, highlights warmer (16-bit hue shifting).
// Muted L3 townsfolk omit the shadow saturation boost and stay within Layer 3's <= 42% S ceiling.
export function ramp(col, muted = false) {
  const [h, s, l] = hsl(col);
  if (muted) {
    const ms = Math.max(0, Math.min(0.42, s));
    const ml = Math.max(0.24, Math.min(0.78, l));
    return [
      hex(turn(h, 250, 12), Math.min(0.42, ms * 0.96), Math.max(0.20, ml * 0.70)),
      hex(h, ms, ml),
      hex(turn(h, 55, 8), ms * 0.88, Math.min(0.80, ml + (1 - ml) * 0.24)),
    ];
  }
  const Lb = okL(col);
  let sh = hex(turn(h, 250, 14), s * 1.08 + 0.04, l * 0.64), hi = hex(turn(h, 55, 10), s * 0.92, l + (1 - l) * 0.3);
  // W3-S1-08: a near-black garment keeps a shadow plane you can see (mid and light colours already clear both steps)
  if (okL(sh) > Lb - RAMP_STEP.shadow) sh = withL(sh, Math.max(0.03, Lb - RAMP_STEP.shadow));
  if (Lb < 0.5 && okL(hi) < Lb + RAMP_STEP.darkHi) hi = withL(hi, Lb + RAMP_STEP.darkHi);
  return [sh, col, hi];
}
// Skin takes a gentler ramp: the general hue shift turns a skin shadow into a saturated red-brown smear down the
// side of the face. W3-S1-08: the steps are perceptual and the same for every skin (a dark skin's shadow no longer
// melts into its base, a light skin's highlight no longer vanishes), and SKINS[3..4] take a warmer umber key highlight.
export function skinRamp(col) {
  const [h, s, l] = hsl(col), Lb = okL(col), dark = Lb < RAMP_STEP.skinDarkBelow;
  const sh = withL(hex((h + 356) % 360, s * 0.85, l * 0.8), Lb - RAMP_STEP.skinShadow);
  let hi = dark ? hex(turn(h, 55, 10), s, l + (1 - l) * 0.22) : hex(turn(h, 55, 6), s * 0.9, l + (1 - l) * 0.22);
  const want = dark ? Lb + RAMP_STEP.skinDarkHi + 0.1 * (RAMP_STEP.skinDarkBelow - Lb) : Lb + RAMP_STEP.skinHi;
  if (okL(hi) < want) hi = withL(hi, Math.min(0.97, want));
  return [sh, col, hi];
}
const PX_OUTLINE = '#22160f';
const PX_OUTLINE_MUTED = '#423730'; // ~22% L softer outline for Layer 3 render-only townsfolk
export const EYE_INK = '#221610'; // calibrated dark eye ink legible across SKINS[0..4] incl. Hattie & Marcus (W3-S1-03)
let pxTmp = null;
// A layer's outline shade: well below its shadow, hue-turned the same way (research/pixel-tradeoffs.md §10: a
// darkened, hue-matched shade of the adjacent colour, never pure black). Muted L3 townsfolk use softer ~22% L outlines.
export function outlineOf(col, muted = false) {
  const [h, s, l] = hsl(col);
  if (muted) return hex(turn(h, 250, 16), Math.min(0.28, s * 0.72), Math.max(0.20, Math.min(0.25, 0.20 + l * 0.06)));
  const o = hex(turn(h, 250, 20), Math.min(1, s * 1.1 + 0.05), Math.max(0.06, l * 0.34));
  // W3-S1-08: the outline stays a step below the colour's shadow, so a near-black garment keeps its edge
  const cap = okL(ramp(col)[0]) - RAMP_STEP.outline;
  return okL(o) > cap ? withL(o, Math.max(0.02, cap)) : o;
}
// The eye ink on a given skin: EYE_INK, or a deeper ink of the same hue where the skin is too dark for EYE_INK to
// read (W3-S1-08: SKINS[4]).
export function eyeInkFor(skin) {
  const Lb = okL(skin);
  return Lb - okL(EYE_INK) >= RAMP_STEP.eye ? EYE_INK : withL(EYE_INK, Math.max(0.04, Lb - RAMP_STEP.eye));
}
function fillMask(out, img, row, col, color, cw, ch, dx = 1, dy = 1, y0 = 0, y1 = ch) {
  if (!pxTmp || pxTmp.width !== cw || pxTmp.height !== ch) { pxTmp = document.createElement('canvas'); pxTmp.width = cw; pxTmp.height = ch; }
  const t = pxTmp.getContext('2d');
  const sy = Math.max(0, y0), sh = Math.max(0, Math.min(ch, y1) - sy);
  if (!sh) return;
  t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, cw, ch);
  t.drawImage(img, col * cw, row * ch + sy, cw, sh, 0, sy, cw, sh);
  if (color) { t.globalCompositeOperation = 'source-in'; t.fillStyle = color; t.fillRect(0, sy, cw, sh); }
  out.drawImage(pxTmp, dx, dy);
}
// Pixel atlases from art-src/blender/characters-px.py have 13 cells per direction: idle 0-1, walk 0-5, use 0-4
// (perDir 13); older ones the painted layout's 7. Frame names: 'idle' | 'idle1' | 'walkN' | 'useN'.
export function pxCellIndex(face, frame, perDir) {
  const d = face === 'right' ? 2 : Math.max(0, DIRS.indexOf(face));
  if (perDir !== 13) return cellIndex(face, frame.replace(/^idle1$/, 'idle').replace(/^walk([4-5])$/, (m, n) => 'walk' + (n - 4)).replace(/^use([2-4])$/, 'use1'));
  const n = +(frame.match(/\d+$/) || [0])[0];
  const f = frame.startsWith('idle') ? Math.min(1, n) : frame.startsWith('walk') ? 2 + (n % 6) : 8 + Math.min(4, n);
  return d * 13 + f;
}
// Garment overlay rows (after the 10 hats/beard/glasses rows): look.apron / vest / overalls are colours,
// look.ponytail takes the hair colour.
const GARMENT_ROW = { apron: 10, vest: 11, overalls: 12, ponytail: 13 };
// One person frame at native size plus a 1-px outline border: (cw + 2) x (ch + 2).
export function composePx(imgs, look, skinHex, face, frame, cw, ch, perDir = 7) {
  const base = look.dress ? imgs.dress : imgs.trousers, col = pxCellIndex(face, frame, perDir);
  const muted = !!look.muted;
  const c = document.createElement('canvas'); c.width = cw + 2; c.height = ch + 2;
  const g = c.getContext('2d');
  // Each part: [atlas, first mask row, shades, colour]. Drawn in this order (later parts cover earlier ones).
  const parts = [skinHex, look.hair, look.shirt, look.pants].map((tint, L) => [base, L * 3, 3, tint || '#808080']);
  parts.push([base, 12, 1, null]);
  if (look.beard) parts.push([imgs.overlay, 24, 3, look.hair]);
  if (look.glasses) parts.push([imgs.overlay, 27, 3, '#3a3a40']);
  if (perDir === 13) for (const [k, row] of Object.entries(GARMENT_ROW)) if (look[k]) parts.push([imgs.overlay, row * 3, 3, k === 'ponytail' ? look.hair : look[k]]);
  if (look.hat && look.hat !== 'none' && HAT_ROW[look.hat] != null) {
    const hc = look.hatColor || (muted ? muteColor(HAT_COL[look.hat]) : HAT_COL[look.hat]);
    parts.push([imgs.overlay, HAT_ROW[look.hat] * 3, 3, hc]);
  }
  // Outline first: every part's masks moved one pixel each way in that part's outline shade, so the outline
  // takes the hue of whatever it borders (the figure is drawn over the inner part afterwards).
  // Muted L3 townsfolk use softer ~22% L outlines so named NPCs and the player pop forward cleanly.
  for (const [im, row, n, tint] of parts) {
    const oc = tint ? outlineOf(tint, muted) : (muted ? PX_OUTLINE_MUTED : PX_OUTLINE);
    for (let s = 0; s < n; s++) for (const [dx, dy] of [[2, 1], [0, 1], [1, 2], [1, 0]]) fillMask(g, im, row + s, col, oc, cw, ch, dx, dy);
  }
  const headCut = Math.round(ch * 0.62);
  const sk = skinRamp(skinHex), eye = eyeInkFor(skinHex);
  for (const [im, row, n, tint] of parts) {
    // W3-S1-03 (file://-safe glint & split-eye relief): in perDir=13 atlases, row 12's head region holds
    // un-cleared white eye-glint clusters and k-means eye smears on chars-dress.png; fill head fixed pixels
    // back to skin_mid and stamp crisp calibrated #221610 eyes from imgs.trousers row 16, keeping shoes untouched.
    if (perDir === 13 && im === base && row === 12 && imgs.trousers) {
      fillMask(g, base, 12, col, sk[1], cw, ch, 1, 1, 0, headCut);
      fillMask(g, base, 12, col, null, cw, ch, 1, 1, headCut, ch);
      fillMask(g, imgs.trousers, 16, col, eye, cw, ch, 1, 1, 0, headCut);
      continue;
    }
    const rp = !tint ? null : im === base && row === 0 ? sk : ramp(tint, muted);
    for (let s = 0; s < n; s++) fillMask(g, im, row + s, col, rp ? rp[s] : null, cw, ch);
  }
  // Rear-view midtone contrast anchor (W2-S1-04 / OQ-WF6-01): soft cream shoulder shawl/yoke + tied rear
  // apron sash clipped inside the back silhouette, with hair redrawn over the nape so Ada reads clearly
  // as a dressed figure (zero dark seam cutouts) against dark ridge pines (25-ridge.png).
  if (face === 'up' && look.rearAnchor) {
    const rp = ramp(look.rearAnchor, muted);
    const cx = Math.floor(cw / 2) + 1;
    const y0 = Math.round(ch * 0.51) + 1; // upper-back shoulder yoke (~33 at ch=63)
    const yw = Math.round(ch * 0.67) + 1; // waist apron tie (~43 at ch=63)
    g.save();
    g.globalCompositeOperation = 'source-atop';
    // Unified cream shoulder yoke / kerchief draping smoothly across shoulders and upper back.
    g.fillStyle = rp[1];
    g.fillRect(cx - 11, y0, 22, 6);
    g.fillRect(cx - 9, y0 + 6, 18, 2);
    g.fillStyle = rp[2];
    g.fillRect(cx - 10, y0, 20, 2);
    g.fillRect(cx - 7, y0 + 2, 14, 3);
    g.fillStyle = rp[0];
    g.fillRect(cx - 9, y0 + 7, 18, 1);
    g.fillRect(cx - 6, y0 + 8, 12, 1);
    // Clean horizontal cream apron waist sash with a gentle soft-shaded center tie.
    g.fillStyle = rp[0];
    g.fillRect(cx - 9, yw - 1, 18, 4);
    g.fillStyle = rp[1];
    g.fillRect(cx - 9, yw, 18, 2);
    g.fillStyle = rp[2];
    g.fillRect(cx - 3, yw, 6, 2);
    g.fillStyle = rp[1];
    g.fillRect(cx - 2, yw + 2, 4, 2);
    g.fillStyle = rp[0];
    g.fillRect(cx - 2, yw + 4, 4, 1);
    g.restore();
    // Re-stamp hair over the center of the yoke collar so the chestnut hair falls naturally over the nape.
    const hrp = ramp(look.hair || '#3b2a1c', muted);
    for (let s = 0; s < 3; s++) fillMask(g, base, 3 + s, col, hrp[s], cw, ch);
  }
  // W3-S1-03 silhouette relief: shoulder-draped ponytail + peeking coral ribbon bow (June Vale / Priya),
  // tall structured coachman hat crown + crimson neckerchief (Amos Thorne vs Caleb Vale's low slouch hat).
  const cx = Math.floor(cw / 2) + 1;
  if (look.ponytail) {
    const hrp = ramp(look.hair || '#3b2a1c', muted);
    const hoc = outlineOf(look.hair || '#3b2a1c', muted);
    if (face === 'down') {
      // Natural curved shoulder-draped ponytail flowing past the right ear onto the shoulder (fixes June's buzz-cut read).
      g.fillStyle = hoc;
      g.fillRect(cx + 9, 17, 5, 10);
      g.fillRect(cx + 8, 26, 6, 10);
      g.fillRect(cx + 9, 36, 4, 3);
      g.fillStyle = hrp[0];
      g.fillRect(cx + 10, 18, 3, 9);
      g.fillRect(cx + 9, 26, 4, 10);
      g.fillRect(cx + 10, 36, 2, 2);
      // Lit like the crown (mostly highlight, base shade on the far side, shadow only at the edges), so the lock
      // reads as the same hair falling forward rather than a dark bar beside the cheek.
      g.fillStyle = hrp[2];
      g.fillRect(cx + 10, 18, 3, 8);
      g.fillRect(cx + 10, 26, 3, 9);
      g.fillRect(cx + 10, 36, 2, 1);
      g.fillStyle = hrp[1];
      g.fillRect(cx + 12, 20, 1, 6);
      g.fillRect(cx + 12, 28, 1, 6);
    }
    if (look.ribbonColor) {
      const rrp = ramp(look.ribbonColor, muted);
      const roc = outlineOf(look.ribbonColor, muted);
      if (face === 'down') {
        // Tapered 2-wing coral bow tucked snugly against the upper-right crown hairline.
        g.fillStyle = roc;
        g.fillRect(cx + 4, 11, 8, 4);
        g.fillRect(cx + 6, 10, 5, 6);
        g.fillStyle = rrp[1];
        g.fillRect(cx + 5, 12, 6, 2);
        g.fillRect(cx + 7, 11, 3, 4);
        g.fillStyle = rrp[2];
        g.fillRect(cx + 6, 11, 2, 2);
        g.fillRect(cx + 9, 12, 2, 1);
        g.fillStyle = rrp[0];
        g.fillRect(cx + 8, 13, 2, 2);
      } else if (face === 'up') {
        g.fillStyle = roc;
        g.fillRect(cx - 4, 14, 9, 5);
        g.fillStyle = rrp[1];
        g.fillRect(cx - 3, 15, 7, 3);
        g.fillStyle = rrp[2];
        g.fillRect(cx - 2, 15, 5, 1);
      } else {
        // Profile (left; mirrored for right): coral bow right at the rear ponytail root.
        g.fillStyle = roc;
        g.fillRect(cx + 5, 14, 6, 5);
        g.fillStyle = rrp[1];
        g.fillRect(cx + 6, 15, 4, 3);
        g.fillStyle = rrp[2];
        g.fillRect(cx + 7, 15, 2, 1);
      }
    }
  }
  if (look.hatStyle === 'coachman') {
    const hc = look.hatColor || '#4e4238';
    const crp = ramp(hc, muted);
    const coc = outlineOf(hc, muted);
    const hw = face === 'left' || face === 'right' ? 5 : 7;
    // Tall flat-topped coachman crown (+5 art px taller than Caleb's low wide slouch hat) + leather band.
    g.fillStyle = coc;
    g.fillRect(cx - hw - 1, 1, hw * 2 + 2, 11);
    g.fillStyle = crp[1];
    g.fillRect(cx - hw, 2, hw * 2, 9);
    g.fillStyle = crp[2];
    g.fillRect(cx - hw + 1, 2, Math.max(2, hw * 2 - 4), 3);
    g.fillStyle = crp[0];
    g.fillRect(cx + Math.max(1, hw - 3), 2, 3, 9);
    g.fillStyle = '#241a14';
    g.fillRect(cx - hw, 9, hw * 2, 2);
  }
  if (look.neckerchief && face !== 'up') {
    const nrp = ramp(look.neckerchief, muted);
    const noc = outlineOf(look.neckerchief, muted);
    if (face === 'down') {
      // Positioned cleanly at collar/upper chest (y=34..40) right beneath Amos's beard.
      g.fillStyle = noc;
      g.fillRect(cx - 5, 34, 10, 5);
      g.fillRect(cx - 3, 39, 6, 2);
      g.fillStyle = nrp[1];
      g.fillRect(cx - 4, 35, 8, 3);
      g.fillRect(cx - 2, 38, 4, 2);
      g.fillStyle = nrp[2];
      g.fillRect(cx - 3, 35, 5, 1);
      g.fillStyle = nrp[0];
      g.fillRect(cx - 1, 37, 3, 3);
    } else {
      g.fillStyle = noc;
      g.fillRect(cx - 6, 33, 7, 6);
      g.fillStyle = nrp[1];
      g.fillRect(cx - 5, 34, 5, 4);
      g.fillStyle = nrp[2];
      g.fillRect(cx - 4, 34, 3, 2);
    }
  }
  // Headwear sits on the brow: the face window (skin and eyes below the brow line, rows 13-16) is redrawn over the
  // hat, then beard and glasses over the face again. Using imgs.trousers rows 13-16 guarantees a hole-free face
  // window (zero white cap bleed through chars-dress glint holes) and redrawing brow hair rows 23-26 keeps eyebrows dark.
  if (perDir === 13 && look.hat && HAT_ROW[look.hat] != null && !((look.hat === 'bonnet' || look.hat === 'scarf') && (face === 'left' || face === 'right'))) {
    const faceSrc = imgs.trousers || base;
    const hrp = ramp(look.hair || '#2a1a12', muted);
    for (let s = 0; s < 3; s++) fillMask(g, base, 3 + s, col, hrp[s], cw, ch, 1, 1, 23, 26);
    for (let s = 0; s < 3; s++) fillMask(g, faceSrc, 13 + s, col, sk[s], cw, ch);
    fillMask(g, faceSrc, 16, col, eye, cw, ch, 1, 1, 0, headCut);
    for (const [im, row, n, tint] of parts) if (row === 24 || row === 27) { const rp = ramp(tint, muted); for (let s = 0; s < n; s++) fillMask(g, im, row + s, col, rp[s], cw, ch); }
  }
  const o = c;
  if (face === 'right') {
    const m = document.createElement('canvas'); m.width = o.width; m.height = o.height;
    const mg = m.getContext('2d'); mg.translate(o.width, 0); mg.scale(-1, 1); mg.drawImage(o, 0, 0);
    return m;
  }
  return o;
}

// Tool sockets in art px from the feet pivot (WF-4 contract §1, CD-WF4-01): the hand that holds the rod and the rod
// tip the fishing line hangs from, per facing.
// handSocket[dir][profile][frame] (W3-S1-04, W4-S1-05; WF-3 CONTRACT §4 -> WF-4 DIS-05) = { hx, hy, angleDeg, zBehind }:
// where the fists are in each tool-use cell, in art px from the feet pivot, the angle the held tool is turned to
// (clockwise on screen; 0 = the icon as packed) and whether it goes behind the body. Every tool profile has one:
// overhead_strike (hoe/axe/pick) through use0-4 plus its two recovery beats use5-6 (the body is back on its idle cell,
// the fists still at use4), forward_pour_hold (jug) on use4 (lift) and use3 (tip), the scythe's low sweep and the Ch 5-6
// Garden tiller's two-handed waist push on use2-4. `handSocket` is measured on the Wave 3 native sheets (Ch 1-3
// stewards' packed use cells, tools/pack-chars-px.py --native; all three within about 3 art px, and the Ch 4-6 stewards'
// W4-B27 cells sit on the same points); `fallbackSocket` on the Wave 2 Blender-px cells (chars-trousers/-dress/-overlay),
// kept for a chapter whose sheet is missing. Angles keep every
// held tool at least 4 art px clear of a tall hat (slouch brim, bonnet, fedora, toque) in all four facings
// (tests/w4-b12.test.mjs; W4-B27 reran it on the Ch 4-6 sheets and moved up/use1 from [0, -42, -71] to
// [0, -43, -60] for Ray's fedora: 1.41 -> 4.12 art px, the other hats 4.47+). `right` mirrors `left` (hx and the angle change sign).
// Rows: [hx, hy, angleDeg, zBehind] per frame, in the order of SOCKET_FRAMES.
const SOCKET_FRAMES = { strike: [0, 1, 2, 3, 4, 5, 6], pour: [3, 4], sweep: [2, 3, 4], tiller: [2, 3, 4] };
const NATIVE_RIG = {
  strike: {
    down: [[-12, -27, -131, 1], [0, -33, 175, 1], [0, -13, 145, 0], [0, -5, 145, 0], [0, -12, 135, 0], [0, -12, 125, 0], [0, -12, 115, 0]],
    up: [[-11, -28, -150, 1], [0, -43, -60, 1], [0, -15, -122, 1], [0, -6, 46, 1], [0, -14, 53, 1], [0, -14, 54, 1], [0, -14, 55, 1]],
    left: [[10, -28, 175, 1], [-3, -32, 179, 1], [-11, -17, -25, 0], [-9, -7, -90, 0], [-11, -13, -65, 0], [-11, -13, -45, 0], [-11, -13, -31, 0]],
  },
  pour: { down: [[0, -5, 32, 0], [0, -12, 8, 0]], up: [[0, -6, 28, 1], [0, -14, 8, 1]], left: [[-9, -7, -38, 0], [-11, -13, -8, 0]] },
  sweep: { down: [[0, -13, -100, 0], [0, -5, 69, 0], [0, -12, 76, 0]], up: [[0, -15, -106, 1], [0, -6, 69, 1], [0, -14, 85, 1]], left: [[-11, -14, 55, 1], [-9, -7, -51, 0], [-11, -13, -55, 0]] },
  tiller: { down: [[0, -14, 37, 0], [0, -14, 37, 0], [0, -14, 37, 0]], up: [[0, -15, -29, 1], [0, -15, -26, 1], [0, -15, -41, 1]], left: [[-10, -15, 28, 0], [-10, -15, 28, 0], [-10, -15, 28, 0]] },
};
const FALLBACK_RIG = {
  strike: {
    down: [[-11, -21, -158, 1], [-14, -25, -149, 1], [-10, -14, 145, 0], [-13, -8, 145, 0], [-13, -11, 135, 0], [-13, -11, 125, 0], [-13, -11, 115, 0]],
    up: [[-8, -22, 165, 1], [-8, -24, 145, 1], [-8, -16, -167, 1], [-14, -32, -119, 1], [-13, -35, -130, 1], [-13, -35, -123, 1], [-13, -35, -125, 1]],
    left: [[-14, -24, -155, 1], [-14, -24, -136, 1], [-16, -19, -25, 0], [-15, -11, -90, 0], [-16, -15, -65, 0], [-16, -15, -45, 0], [-16, -15, -25, 0]],
  },
  pour: { down: [[-13, -8, 32, 0], [-13, -11, 8, 0]], up: [[-10, -12, -2, 1], [-8, -14, -13, 1]], left: [[-15, -11, -38, 0], [-16, -15, -8, 0]] },
  sweep: { down: [[-10, -14, -79, 0], [-13, -8, 48, 0], [-13, -11, 58, 0]], up: [[-8, -16, -151, 1], [-13, -32, -114, 1], [-13, -35, -113, 1]], left: [[-16, -19, 55, 1], [-15, -11, -48, 0], [-16, -15, -28, 0]] },
  tiller: { down: [[0, -16, 37, 0], [0, -16, 37, 0], [0, -16, 37, 0]], up: [[0, -16, 19, 1], [0, -16, 40, 1], [0, -16, 25, 1]], left: [[-15, -17, 28, 0], [-15, -17, 28, 0], [-15, -17, 28, 0]] },
};
const rigFor = (RIG, d, flip) => Object.freeze(Object.fromEntries(Object.entries(SOCKET_FRAMES).map(([prof, ks]) => [prof,
  Object.freeze(Object.fromEntries(ks.map((k, i) => { const [hx, hy, a, z] = RIG[prof][d][i]; return ['use' + k, Object.freeze({ hx: flip ? -hx : hx, hy, angleDeg: flip ? -a : a, zBehind: !!z })]; })))])));
const rig = (RIG) => Object.freeze({ down: rigFor(RIG, 'down'), up: rigFor(RIG, 'up'), left: rigFor(RIG, 'left'), right: rigFor(RIG, 'left', true) });
// The icon pixel each tool is held by (its handle end, never its blade) and how the packed icon is turned to the pose:
// [gx, gy, turnDeg, flip]. The axe, pick and scythe are packed handle-bottom-left (turn 0); the hoe is packed
// blade-bottom-left, so it turns 180 and is held by the top of its handle; the tiller is packed facing left, held by its
// handlebar, and only mirrored for the other facings, never turned over. The jug keeps its W4-S1-01 hold.
export const TOOL_GRIP = Object.freeze({ hoe: [21, 3, 182, 0], axe: [3, 26, 0, 0], pick: [3, 28, 6, 0], scythe: [9, 26, 0, 0], tiller: [29, 3, 0, 1], jug: [21, 10, 0, 1] });
export const CHAR_RIG = Object.freeze({
  hand: Object.freeze({ right: { hx: 8, hy: -24 }, left: { hx: -8, hy: -24 }, down: { hx: 8, hy: -22 }, up: { hx: -6, hy: -26 } }),
  rodTip: Object.freeze({ right: { rx: 24, ry: -22 }, left: { rx: -24, ry: -22 }, down: { rx: 10, ry: -12 }, up: { rx: -8, ry: -34 } }),
  handSocket: rig(NATIVE_RIG),
  fallbackSocket: rig(FALLBACK_RIG),
});

// ---------- Wave 3 pixel-native character roster & auto-switch contract (W3-S1-01, Owner Decision 94) ----------
// Owner Decision 94 (OQ-WF6-01) schedules the final AI-generated + pixelized overworld sheets (chars-ch1..6.png +
// chars-folk.png) for Wave 3 with mandatory owner visual sign-off before shipping. This module locks the 24-actor
// 3-iconic-traits roster (WF-3/CONTRACT.md §1) and wires automatic runtime switching once those sheets exist in manifest().
export const WAVE3_CHAR_SPEC = Object.freeze({
  cell: Object.freeze([42, 63]),
  feetY: 54,
  headRatio: Object.freeze([0.38, 0.42]),
  chibiMinCss: Object.freeze([30, 45]),
  maxOverworldBytes: 320 * 1024, // Owner Decisions 181 and 182 (was 240 KB)
  sheets: Object.freeze(['chars-ch1', 'chars-ch2', 'chars-ch3', 'chars-ch4', 'chars-ch5', 'chars-ch6', 'chars-folk']),
  perDir: 13,
  ownerGate: 'Decision 94 (OQ-WF6-01): owner visual sign-off required before Wave 3 character atlases ship',
});
const _actor = (id, ch, slot, name, role, traits, invariant) => Object.freeze({
  id, ch, slot, sheet: 'chars-ch' + ch, name, role, traits: Object.freeze(traits), invariant,
});
export const CHARACTER_ICONIC_TRAITS = Object.freeze({
  // Ch 1 (1807)
  player1: _actor('player1', 1, 0, 'Ada Vale', 'Frontier homesteader', ['cream bib-apron with tied rear bow', 'chestnut side bun + pale yoke collar', 'rolled-sleeve russet dress + boots'], '>=42% L cream rear bow/yoke stops dark-ridge melt; pleated hem shows stride'),
  josiah:  _actor('josiah',  1, 1, 'Josiah Crane', 'Trapper / fishing guide', ['raccoon-tail fur cap with striped tail', 'full silver beard', 'moss-buckskin fringed tunic'], 'tail reads profile/rear clear of arms; beard separates from chest'),
  margaux: _actor('margaux', 1, 2, 'Margaux Delacroix', 'River trader / shopkeeper', ['crimson-terracotta tied headscarf with side knot', 'river-navy shawl', 'brass belt pouch'], 'scarf sits above brow with visible hairline'),
  ezra:    _actor('ezra',    1, 3, 'Ezra Pell', 'Health seeker / hut tenant', ['pale oatmeal travel hat', 'ivory linen coat with shawl collar', 'carved hickory cane'], 'ivory coat + vertical cane telegraph health-seeker role'),
  // Ch 2 (1871)
  player2: _actor('player2', 2, 0, 'Caleb Vale', 'Reservation farmer', ['wide weathered slouch hat (lower crown than Amos)', 'oxide-red plaid sleeves under leather vest', 'slate trousers + boots'], 'oxide sleeves pop against dark vest; tapered brim clears swings'),
  corinna: _actor('corinna', 2, 1, 'Corinna Bell', 'Boardinghouse keeper', ['plum-trimmed Victorian day bonnet', 'mulberry blouse + cream apron', 'pleated plum skirt'], 'compact open bonnet; cream apron pops against mulberry bodice'),
  amos:    _actor('amos',    2, 2, 'Amos Thorne', 'Stagecoach driver', ['high-crowned dusty coachman hat', 'jet-black beard + crimson neckerchief', 'charcoal-brown duster'], 'tall crown + crimson neckerchief separate Amos from Caleb; SKINS[3] calibrated'),
  lucius:  _actor('lucius',  2, 3, 'Lucius Greer', 'Druggist / bottler', ['round brass spectacles', 'bright cream apothecary coat', 'bareheaded swept silver-brown hair'], 'bareheaded + cream coat contrasts with hatted frontier men; glasses omitted rear'),
  // Ch 3 (1886)
  player3: _actor('player3', 3, 0, 'Nora Vale', 'Gilded Age grower', ['cream Victorian sunbonnet with cobalt nape ribbon', 'cobalt bodice + ruffled cream apron', 'pleated navy skirt'], 'open bonnet frames eyes (>=2 px brow); cobalt ribbon breaks rear cream'),
  duval:   _actor('duval',   3, 1, 'Augustin Duval', 'Grand Hotel chef', ['pleated white toque (+10 px cap)', 'double-breasted white chef jacket', 'crimson neckerchief + mustache'], 'toque fits inside 63-px cell cleanly without clipping'),
  hattie:  _actor('hattie',  3, 2, 'Hattie Coleman', 'Bathhouse attendant', ['starched white pleated crown cap', 'white bib-apron over slate-blue uniform', 'calibrated SKINS[4] warm face'], 'zero white-glint smudges; cap perched cleanly atop crown'),
  walt:    _actor('walt',    3, 3, 'Walt Brennan', 'Ballclub trainer', ['vintage navy pillbox cap', 'cream 1886 flannel jersey with navy piping', 'ginger mustache + navy knickers'], 'athletic silhouette telegraphs baseball role'),
  // Ch 4 (1931)
  player4: _actor('player4', 4, 0, 'Ray Vale', 'Depression truck farmer', ['pinched charcoal Deco fedora with gold band', 'brick-red rolled shirt + suspenders', 'indigo trousers'], 'gold band + brick shirt pop against stucco, lake, and 75% night; brim <=30 px'),
  ora:     _actor('ora',     4, 1, 'Ora Fenwick', 'Tourist court host', ['blonde 1930s finger-wave bob', 'emerald gingham dress', 'cream barbecue apron'], 'chin-length bob clears shoulders; bright emerald reads against stucco'),
  sal:     _actor('sal',     4, 2, 'Sal Romano', 'Club croupier (night)', ['charcoal fedora with silver band', 'crisp white collar/cuffs under black tux vest', 'crimson carnation/bowtie'], 'white collar/cuffs (>=42% L) + silver band keep Sal readable at night outside CLUB'),
  june:    _actor('june',    4, 3, 'June Talley', 'KTHS radio announcer', ['auburn 1930s curled bob', 'marigold Deco dress', 'navy collar trim'], 'calibrated SKINS[3]; marigold pops beside RADIO'),
  // Ch 5 (1955)
  player5: _actor('player5', 5, 0, 'June Vale', 'Mid-century grower', ['high brunette ponytail with front-peeking coral ribbon', 'Kodachrome turquoise camp shirt', 'cuffed pedal pushers'], 'front bangs + peeking coral ribbon fix buzz-cut front read; arms clear tiller'),
  lorraine:_actor('lorraine',5, 1, 'Lorraine Pace', 'Motor hotel owner', ['platinum 1950s bouffant flip', 'rose-pink belted swing dress', 'pearl collar'], 'harmonizes with Kodachrome palette without clashing with June Vale'),
  ambry:   _actor('ambry',   5, 2, 'Dr. Nell Ambry', 'Animal-show scientist', ['tortoiseshell spectacles + dark curled bob', 'mustard-gold field shirt', 'charcoal slacks'], 'calibrated SKINS[3]; glasses + field shirt telegraph scientist role'),
  rusty:   _actor('rusty',   5, 3, 'Rusty Cole', 'Relocated valley farmer', ['high-crown tan straw hat', 'cobalt denim bib overalls with brass buckles', 'chambray sleeves + copper hair'], 'bib straps + straw hat read instantly as Ozark farmer'),
  // Ch 6 (2026)
  player6: _actor('player6', 6, 0, 'Sam Vale', 'Regenerative steward', ['lake-blue baseball cap with pale visor', 'marigold flannel open over cream tee', 'indigo jeans + trail boots'], 'flat 3-px visor; marigold/cream cleanly distinct from muted L3 commuters'),
  priya:   _actor('priya',   6, 1, 'Priya Natarajan', 'Craft bathhouse brewer', ['thick dark shoulder-draped ponytail', 'waxed-brown brewer apron over terracotta tee', 'tall brew boots'], 'ponytail visible front/side/rear; calibrated SKINS[3]'),
  marcus:  _actor('marcus',  6, 2, 'Marcus Bell', 'Farmers market manager', ['teal cap with cream emblem', 'crisp teal polo with lanyard', 'goatee + dark trousers'], 'teal polo separates from Sam marigold; calibrated SKINS[4]'),
  jo:      _actor('jo',      6, 3, 'Jo Tanaka', 'Bathtub-race captain', ['marigold racing helmet with white stripe', 'plum athletic jersey with white stripes', 'track pants + bright sneakers'], 'open-face helmet keeps face clear; racing stripe reads instantly'),
});
export function nativeCharCrop(id, look, face, frame, man) {
  if (!man) return null;
  const spec = CHARACTER_ICONIC_TRAITS[id];
  const sheet = spec ? spec.sheet : (look && look.muted ? 'chars-folk' : null);
  const entry = sheet && man[sheet];
  if (!entry || !entry.cell) return null;
  const [cw, ch] = entry.cell;
  const perDir = entry.perDir || WAVE3_CHAR_SPEC.perDir;
  const rows = Math.max(1, entry.rows || Math.floor((entry.h || ch) / ch));
  let slot = spec ? spec.slot : 0;
  if (!spec && id) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
    slot = Math.abs(h) % rows;
    // W4-B28 (ruling 17): a commuter sheet with rows per era (manifest eraRows) draws a passer-by from its own chapter's
    // rows only (look.era), its looks taken in turn by the passer-by's number; an era without rows has no native cell.
    if (entry.eraRows) {
      const er = look && entry.eraRows[look.era];
      if (!er || !er.length) return null;
      const n = /-(\d+)$/.exec(id);
      slot = er[(n ? +n[1] : Math.abs(h)) % er.length];
    }
  }
  const col = pxCellIndex(face, frame, perDir);
  // W4-B27 (ruling 17, W4-S1-14): a steward's tired walk (look.tired) draws its own row of whole cells, the shoulder
  // sag drawn into the art, when the sheet ships one (tiredRow); tool cells and sheets without it are unchanged.
  if (look && look.tired && spec && spec.slot === 0 && entry.tiredRow != null && !/^use/.test(frame)) return { sheet, row: entry.tiredRow, col, cw, ch, flip: face === 'right' };
  return { sheet, row: slot % rows, col, cw, ch, flip: face === 'right' };
}
// The packed 3:4 portrait atlas (W3-S1-02, CD-WF5-04): 48x64 cells, one column per chapter, the chapter's three named
// people in rows 0-2 by slot and the Vale steward's bust in row 3. Null without the atlas or for anyone off the roster.
export function portraitCrop(id, man) {
  const spec = CHARACTER_ICONIC_TRAITS[id], e = man && man.portraits;
  if (!spec || !e || !e.cell) return null;
  const [w, h] = e.cell;
  return { sheet: 'portraits', w, h, col: spec.ch - 1, row: spec.slot ? spec.slot - 1 : 3 };
}
