// Per-chapter colors. Named-palette hexes come from shared/design/tokens.css (estimates per
// research/visual-style-guide.md); ground and foliage tones are game choices tuned for readability.

const TOK = {
  'ouachita-forest': { bg: '#1F3324', surface: '#2F4A2C', primary: '#5C7A3A', secondary: '#A08A6A', accent: '#C99A92', text: '#EDEAE2', muted: '#BFC7B0', highlight: '#F4F6F5', shale: '#2B2A27' },
  'frontier-valley': { bg: '#C9D3D6', surface: '#EFE8DA', primary: '#A58A64', secondary: '#7B6248', accent: '#8E3B2B', text: '#2A2420', muted: '#5A4330', highlight: '#3B5236' },
  'gilded-spa': { bg: '#E6D7B5', surface: '#F2EFE8', primary: '#A9432C', secondary: '#C46A3E', accent: '#4E7D5B', text: '#1F2A24', muted: '#5A4C38', highlight: '#D9A23A', cobalt: '#2B4C9B' },
  'deco-neon': { bg: '#14121F', surface: '#1F1C2E', primary: '#D4AF37', secondary: '#7C5A2E', accent: '#FF3B3B', text: '#D8CFBD', muted: '#8A8590', highlight: '#4FC3FF', felt: '#1E5B3A' },
  'linen-postcard': { bg: '#F3E9D2', surface: '#FBF6EA', primary: '#2F7FC6', secondary: '#C8452B', accent: '#F6C933', text: '#1F2F5C', muted: '#4A5675', highlight: '#F28C28', horizon: '#A7DDF2', foliage: '#3C9A4A' },
  'motor-hotel': { bg: '#8FD0E8', surface: '#D9D4CA', primary: '#3FBFB5', secondary: '#F26B5B', accent: '#F4C542', text: '#222222', muted: '#34424A', highlight: '#FFF6E0', rose: '#E26D8E' },
  'lake-life': { bg: '#1E4E79', surface: '#183F63', primary: '#B5654A', secondary: '#4C8FA8', accent: '#F2A541', text: '#F6F3EC', muted: '#C3D3DF', highlight: '#B5568F', dock: '#9C7A55', fall: '#C8501F' },
  'thermal-water': { bg: '#1F5F6B', primary: '#2A9D8F', secondary: '#2F8F5B', accent: '#6B8E3A', tufa: '#9A968C', rim: '#C8C3B6', wet: '#3A3A36' },
};
export { TOK };

// Ground and material colors per chapter (game choices on top of the named palettes).
const BASE = {
  1: { grass: '#557a36', forest: '#30482a', path: '#9a8462', street: '#9a8462', water: '#3d6f7a', deep: '#2c5562', sand: '#b8a27a', dirt: '#8a6a48',
       wood: '#7a5a3a', woodDark: '#4a3424', wall: '#8a6a48', roof: '#5a4330', trim: '#efeae2', glass: '#3a4a40', sign: '#efe8da', ink: '#2a2420', ui: 'ouachita-forest' },
  2: { grass: '#6e8a4a', forest: '#3b5236', path: '#8a6f52', street: '#7b6248', water: '#4a7a86', deep: '#3a6470', sand: '#b8a27a', dirt: '#8a6a48',
       wood: '#a58a64', woodDark: '#5a4330', wall: '#a58a64', roof: '#5a4330', trim: '#efe8da', glass: '#3a4048', sign: '#efe8da', ink: '#2a2420', ui: 'frontier-valley' },
  3: { grass: '#62904a', forest: '#355a34', path: '#b8a888', street: '#b4a688', water: '#4a8090', deep: '#3a6878', sand: '#c8b48a', dirt: '#a07a52',
       wood: '#8a6a4a', woodDark: '#5a4c38', wall: '#e6d7b5', roof: '#a9432c', trim: '#f2efe8', glass: '#2b4c9b', sign: '#1f2a24', ink: '#d9a23a', ui: 'gilded-spa' },
  4: { grass: '#4f9a4a', forest: '#2f6a3a', path: '#c8b898', street: '#8c8a90', water: '#2f7fc6', deep: '#22609a', sand: '#e0cc9a', dirt: '#a07a52',
       wood: '#9a6a3a', woodDark: '#5a3a22', wall: '#f3e9d2', roof: '#c8452b', trim: '#d4af37', glass: '#1f2f5c', sign: '#14121f', ink: '#ff3b3b', ui: 'deco-neon' },
  5: { grass: '#5fa84a', forest: '#3a7a3a', path: '#d9d4ca', street: '#45474c', water: '#3a9ac8', deep: '#2a7aa8', sand: '#ead8a8', dirt: '#a07a52',
       wood: '#b0844a', woodDark: '#6a4a2a', wall: '#d9d4ca', roof: '#3fbfb5', trim: '#f26b5b', glass: '#34424a', sign: '#fff6e0', ink: '#f26b5b', ui: 'motor-hotel' },
  6: { grass: '#58964a', forest: '#2f6040', path: '#c8bba0', street: '#9a5a48', water: '#2f6a96', deep: '#1e4e79', sand: '#d8c49a', dirt: '#8a6a48',
       wood: '#9c7a55', woodDark: '#5e4b3c', wall: '#b5654a', roof: '#4a3a34', trim: '#f6f3ec', glass: '#183f63', sign: '#183f63', ink: '#f2a541', ui: 'lake-life' },
};

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
export const shade = (a, t) => (t < 0 ? mix(a, '#000000', -t) : mix(a, '#ffffff', t));
export const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };

// Season shifts for living things.
const SEASON = {
  sp: { grass: ['#8fc85a', 0.18], leaf: '#7cbf4a', accent: '#c4569a' },
  su: { grass: ['#3f8a2f', 0.08], leaf: '#3f8a34', accent: '#e8d860' },
  fa: { grass: ['#b0902a', 0.32], leaf: '#d0702a', accent: '#c8501f' },
  wi: { grass: ['#8a8070', 0.45], leaf: '#7a6a58', accent: '#e8e8f0' },
};

export function palette(ch, sea) {
  const b = BASE[ch];
  const s = SEASON[sea];
  return {
    ...b, ch, sea,
    grass: mix(b.grass, s.grass[0], s.grass[1]),
    forest: mix(b.forest, s.grass[0], s.grass[1] * 0.6),
    leaf: s.leaf, flower: s.accent,
    pine: sea === 'wi' ? '#2f4a34' : '#2f5a32', pineDark: '#1f3a24',
    oak: s.leaf,
    tufa: TOK['thermal-water'].tufa, rim: TOK['thermal-water'].rim, pool: TOK['thermal-water'].primary, algae: TOK['thermal-water'].secondary,
    soil: '#7a5638', soilWet: '#4a3424', tok: TOK[b.ui],
  };
}

// UI theme per chapter: panel background, text, accent (accent text), muted text, border.
export const UI_THEME = {
  1: { bg: '#1F3324', fg: '#EDEAE2', accent: '#C99A92', accentFg: '#1F3324', muted: '#BFC7B0', border: '#5C7A3A', font: 'var(--font-body-serif)', display: 'var(--disp-frontier)', displayWeight: 700 },
  2: { bg: '#EFE8DA', fg: '#2A2420', accent: '#8E3B2B', accentFg: '#FFFFFF', muted: '#5A4330', border: '#A58A64', font: 'var(--font-body-serif)', display: 'var(--disp-frontier)', displayWeight: 700 },
  3: { bg: '#F2EFE8', fg: '#1F2A24', accent: '#A9432C', accentFg: '#FFFFFF', muted: '#5A4C38', border: '#D9A23A', font: 'var(--font-body-serif)', display: 'var(--disp-victorian)', displayWeight: 700 },
  4: { bg: '#1F1C2E', fg: '#D8CFBD', accent: '#D4AF37', accentFg: '#14121F', muted: '#A8A3AE', border: '#D4AF37', font: 'var(--font-body-sans)', display: 'var(--disp-deco)', displayWeight: 700 },
  5: { bg: '#FFF6E0', fg: '#222222', accent: '#1F7F78', accentFg: '#FFFFFF', muted: '#34424A', border: '#3FBFB5', font: 'var(--font-body-sans)', display: 'var(--disp-mid)', displayWeight: 400 },
  6: { bg: '#183F63', fg: '#F6F3EC', accent: '#F2A541', accentFg: '#183F63', muted: '#C3D3DF', border: '#4C8FA8', font: 'var(--font-body-sans)', display: 'var(--disp-modern)', displayWeight: 700 },
};
// W5-S5-03: High-contrast HUD tokens (every pair >= 7:1, AAA) that keep each chapter's polarity: dark on Ch 1/4/6,
// light on Ch 2/3/5. The era's fonts and frame material stay.
const HC_DARK = { bg: '#0A0C0F', fg: '#FFFFFF', accent: '#FFD43B', accentFg: '#0A0C0F', muted: '#D7DCE3', border: '#FFFFFF' };
const HC_LIGHT = { bg: '#FFFFFF', fg: '#0A0C0F', accent: '#0B3D91', accentFg: '#FFFFFF', muted: '#30353D', border: '#0A0C0F' };
export const hcTheme = (ch) => ({ ...(UI_THEME[ch] || UI_THEME[3]), ...(darkPanel(ch) ? HC_DARK : HC_LIGHT), hc: 1 });
// W5-S2-04: the UI's dual-encoded semantic tokens (--sem-*), synced to the WF-2 ledger above (SEMANTIC_ACCENTS): one
// colour for the dark-panel chapters (1, 4, 6) and one for the light ones (2, 3, 5), each >= 3:1 on its panel and
// always paired with a glyph or pattern (the toast icons, the low-energy '!' and stripes, the bite '!').
export const SEM_TOKENS = Object.freeze({
  opportunity: Object.freeze({ dark: '#F4C542', light: '#8A5A00', glyph: '★ !' }),
  positive: Object.freeze({ dark: '#7EE88A', light: '#1E6B2E', glyph: '+ ✓' }),
  thermal: Object.freeze({ dark: '#58E0FF', light: '#0F5D7A', glyph: 'droplet' }),
  warning: Object.freeze({ dark: '#F2A541', light: '#9A4D00', glyph: '▲ !' }),
  danger: Object.freeze({ dark: '#FF6B5A', light: '#B42318', glyph: '! ×' }),
});
export const darkPanel = (ch) => [1, 4, 6].includes(ch);

// Night tint and light color per chapter's light source.
// Canvas sign faces per chapter (Simple mode): system font stacks only. The bundled Simple-mode serif/sans faces were
// dropped by Owner Decision 95 (OQ-WF6-02, W3-S4-02); Pixel mode draws signs with the bitmap font instead.
export const SIGN_FONT = { 1: 'Georgia, "Times New Roman", serif', 2: 'Georgia, "Times New Roman", serif', 3: 'Georgia, "Times New Roman", serif', 4: '"Century Gothic", "Trebuchet MS", system-ui, sans-serif', 5: '"Arial Black", "Trebuchet MS", system-ui, sans-serif', 6: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' };
// The bundled pixel faces preloaded at start, each at the weight assets/fonts.css declares (Simple mode's own stacks are
// system fonts and need no load).
export const PIXEL_FONT_LOADS = [
  ['400', 'Vapors Pixel'], ['400', 'DotGothic16'],
  ['400', 'Pixelify Sans'], ['700', 'Pixelify Sans'],
  ['400', 'Silkscreen'], ['700', 'Silkscreen'],
  ['400', 'Jersey 10'],
];

export const LIGHT = {
  fire: { col: '#ffb060', r: 3.2 }, lantern: { col: '#ffc070', r: 2.6 }, gas: { col: '#ffe0a0', r: 2.6 },
  neon: { col: '#ff6070', r: 2.6, alt: '#4fc3ff' }, sodium: { col: '#ffb040', r: 3.0 }, led: { col: '#d6e4ff', r: 3.4 },
};
export const NIGHT = { 1: '#0a1020', 2: '#0d1224', 3: '#101428', 4: '#14121f', 5: '#0e1630', 6: '#0a1a30' };

// WF-2 Locked 5-Layer Visual Contrast Budget (L1-L5) & 5-Semantic Dual-Encoding Ledger (W2-S1-06, hsar-web #6).
// Governs Wave 2 renderer updates (scene.js, terrain.js, palette.js) and WF-3 Wave 3 art generation.
export const CONTRAST_LAYERS = Object.freeze({
  L1: Object.freeze({
    name: 'Focal Actors & States',
    valueRange: Object.freeze([0.12, 0.96]),
    actorMidtoneMin: 0.42,
    satMax: 0.85,
    outlineMaxL: 0.18,
    chibiMinCss: Object.freeze([30, 45]),
  }),
  L2: Object.freeze({
    name: 'Interactive Props & Active Doors',
    valueRange: Object.freeze([0.18, 0.86]),
    satMax: 0.62,
    outlineMaxL: 0.18,
    closedStoreCol: '#484E56',
  }),
  L3: Object.freeze({
    name: 'Backdrop Facades & Townsfolk',
    valueRange: Object.freeze([0.24, 0.78]),
    satMax: 0.42,
    hydrantMaxS: 0.45,
    townsfolkOutlineL: Object.freeze([0.20, 0.25]),
  }),
  L4: Object.freeze({
    name: 'Ground & Areas of Rest',
    valueRange: Object.freeze([0.30, 0.66]),
    satMax: 0.36,
    fieldHeadlandAlpha: 0.24,
    fieldStripeAlpha: 0.13,
    waterSparkleMaxAlpha: 0.35,
  }),
  L5: Object.freeze({
    name: 'Atmosphere & UI Framing',
    nightMaxAlpha: 0.75,
    fogPocketTiles: 1.8,
    washMaxAlpha: 0.28,
    wcagMin: 4.5,
  }),
});

// W3-S2-06: the atmosphere and surface-lighting presets, one artist-facing table read by scene.js and terrain.js.
// `a` is Pixel mode's alpha, `aSmooth` Simple mode's (?art=0). Nothing else holds a copy.
export const MAT_LIGHT = Object.freeze({
  // [colour, alpha] over the day, fading with darkness and fog
  eraTint: Object.freeze({ 1: ['#2f5a48', 0.07], 2: ['#a07850', 0.09], 3: ['#c89040', 0.05], 4: ['#e8b878', 0.07], 5: ['#ff9060', 0.04], 6: ['#3a6a98', 0.04] }),
  // minutes: dawn fades over `span` to `end`, golden hour ramps `from`..`to`, dusk splits at `split`; Pixel alpha in 1/steps
  todCurve: Object.freeze({
    dawn: Object.freeze({ end: 450, span: 90, col: '#ff9a7a', a: 0.2 }),
    golden: Object.freeze({ from: 960, to: 1110, col: '#ffa848', a: 0.24, aSmooth: 0.38 }),
    dusk: Object.freeze({ to: 1220, split: 1160, cols: Object.freeze(['#e8806a', '#9a5a9a']), a: 0.28, aSmooth: 0.17 }),
    steps: 10,
  }),
  // fog lifts by `until` over `fade` minutes: drifting layers [speed, alpha], a veil, a clear pocket (tiles) round the player
  weatherWash: Object.freeze({
    rain: Object.freeze({ col: '#222e46', a: 0.32, colSmooth: '#283448', aSmooth: 0.2 }),
    snow: Object.freeze({ col: '#d6e2f0', a: 0.12 }),
    fog: Object.freeze({ until: 720, fade: 200, layers: Object.freeze([[0.006, 0.3], [0.011, 0.2]]), layersSmooth: Object.freeze([[0.006, 0.55], [0.011, 0.4]]), veil: '#e8eef0', a: 0.1, aSmooth: 0.22, pocket: Object.freeze([1.8, 1.5]) }),
  }),
  // per-era colour, Pixel ceiling (L5), darkness steps, pre-dawn (before 08:00) share
  night: Object.freeze({ col: NIGHT, maxAlpha: CONTRAST_LAYERS.L5.nightMaxAlpha, steps: 5, preDawn: 0.55 }),
  // lamps (colour, radius in tiles), lit windows, stall lanterns, sign floods, neon by era
  lamp: LIGHT,
  window: Object.freeze({ col: '#ffcf7a', a: 0.52, r: Object.freeze([0.36, 0.28]) }),
  underEave: Object.freeze({ col: '#ffd278', a: 0.48, r: Object.freeze([0.48, 0.36]) }),
  sign: Object.freeze({ flood: '#ffe2b0', a: Object.freeze({ neon: 0.8, A: 0.42, B: 0.16 }) }),
  neon: Object.freeze({ 4: Object.freeze({ club: '#ff4a6a', court: '#4fd8ff', radio: '#ffb040' }), 5: Object.freeze({ motel: '#ff5a7a', drivein: '#4fe0ff', zoo: '#ff8a3a' }) }),
  // creek flow lines, sparkles (<= L4's 0.35: fishing ripples read first), terrain depth [alpha, shade], foam [colour, width, alpha]
  water: Object.freeze({
    flowCol: '#e8f6f2', flowAlpha: 0.2, sparkleCol: '#ffffff', sparkleMaxAlpha: Math.min(0.32, CONTRAST_LAYERS.L4.waterSparkleMaxAlpha),
    deep: Object.freeze([0.38, -0.35]), deeper: Object.freeze([0.28, -0.5]), foam: Object.freeze([Object.freeze(['#cfe8e0', 0.22, 0.22]), Object.freeze(['#ffffff', 0.035, 0.55])]),
  }),
  // sun shadows swing west to east (`swing` tiles), fall `south` (+ `southSwing`), fade under weather
  shadow: Object.freeze({ a: 0.26, swing: 1.8, south: 0.34, southSwing: 0.12, weather: Object.freeze({ rain: 0.3, snow: 0.3, fog: 0.45 }) }),
  // panorama edge vignette: two-circle radial (radii x short/long side, centres x height), in `steps` bands (Bayer-blended if `dither`)
  vista: Object.freeze({ vignette: Object.freeze({ col: '#0a0806', a: 0.45, inner: 0.3, outer: 0.75, cy0: 0.45, cy1: 0.5, steps: 9, dither: false }) }),
});

export const SEMANTIC_ACCENTS = Object.freeze({
  opportunity: Object.freeze({
    col: '#F4C542', ink: '#1A1612',
    shapes: Object.freeze(['!', '…', 'ring+star', 'door-beacon']),
    role: 'Unseen quest !, fishing bite !, 7-9 art-px ripe ring+star badge, 5/5 farmhouse door beacon',
  }),
  ready: Object.freeze({
    col: '#7EE88A', ink: '#142618',
    shapes: Object.freeze(['✓', '♥', 'bracket']),
    role: 'Time-gated deliverable quest ✓, open hearts-goal ♥ cue, valid target bracket',
  }),
  thermal: Object.freeze({
    col: '#58E0FF', ink: '#1C4A5C',
    shapes: Object.freeze(['concentric-2-ring', 'droplet+rim']),
    role: 'Concentric fishing-ripple hotspots, watered-soil droplet + south rim, thermal soak basin',
  }),
  warning: Object.freeze({
    col: '#E85A3A', ink: '#C8AE74',
    shapes: Object.freeze(['slumped-stalk+x', 'amber-x-bracket', 'wilt-tag']),
    role: 'Slumped dry-stalk wilted crop + x, invalid non-field hoe bracket, low-energy & 7-day wilt warnings',
  }),
  commerce: Object.freeze({
    col: '#FFF2C2', accent: '#E8B84A', closed: '#484E56', heritage: '#7B7468',
    shapes: Object.freeze(['trade-bracket+mat+lantern', 'bronze-wall-plaque']),
    role: 'Class A active storefront fascia + open/closed lantern vs Class B recessed Bathhouse Row plaque',
  }),
});

export const PROTECTED_SPIKES = Object.freeze({
  decoNeon1931: Object.freeze({ club: '#FF4A6A', clubHours: '19:00-01:00', court: '#4FD8FF', radio: '#FFB040' }),
  kodachrome1955: Object.freeze({ turquoise: '#3FBFB5', coral: '#F26B5B', scope: 'Drive-In & Motor Hotel only (off passive Bathhouse Row)' }),
  vistas: Object.freeze(['vista-1', 'vista-2', 'vista-3', 'vista-4', 'vista-5', 'vista-6']),
  eraFrames: Object.freeze(['stitch', 'grain', 'bead', 'double', 'chrome', 'led']),
  hcHandoff: 'WF-5 W6-S5-06 (Pixel body.hc high-contrast CSS enforcement)',
});

// WF-2 Locked Pre-Pen Thematic Constraints & Six Two-Tone Silhouette Gate (W2-S2-01, G02-P01/G02-P03).
export const SILHOUETTE_GATE = Object.freeze({
  thematicBriefs: Object.freeze({
    settlerHut1807: Object.freeze({ asset: 'prop-hut / bld-hut', maxPlacedTiles: 2, owner: 'WF-3 W3-S3-01', rule: 'Rectangular notched-log / split-shake 1807 Arkansas settler cabin (zero circular stone yurts or Southwestern curtains)' }),
    mauricePodium: Object.freeze({ asset: 'prop-fund', coord: Object.freeze([36, 12]), ch: 6, owner: 'WF-3 W3-S3-02', rule: 'Grounded civic Maurice Restoration Kiosk podium (44x46) replacing floating-coin crate' }),
    coldSpringBasin: Object.freeze({ asset: 'prop-coldspring', coord: Object.freeze([8, 3]), chMin: 2, owner: 'WF-3 W3-S3-03', rule: 'Stone-curbed Cold Spring bottling basin from Ch 2+' }),
    calibratedProps: Object.freeze({ hydrantMaxPx: Object.freeze([16, 22]), hydrantMaxS: 0.45, chibiMinCss: Object.freeze([30, 45]), owner: 'WF-3 W3-S3-02', rule: 'Calibrated street-hydrant & vehicle proportions preserving AC34 chibi scale (CD-WF6-03)' }),
    gardenTiller: Object.freeze({ asset: 'icon-tiller', chMin: 5, label: 'Garden tiller', owner: 'WF-1 W1-S5-03 / WF-3 W3-S3-12', rule: 'Ch 5-6 distinct Garden tiller icon and name parity' }),
  }),
  monochromeChecks: Object.freeze([
    'settlerHut1807',
    'townBuildingClasses',
    'outlinePhysicality',
    'monochromeCropLifecycle',
    'wave3CastPortraits',
    'wayfindingAnchors',
  ]),
  wayfindingCoords: Object.freeze({
    bridgehead: Object.freeze([21, 14]),
    ridgeTrail: Object.freeze([38, 12]),
    aveSouth: Object.freeze([36, 26]),
    coldSpring: Object.freeze([8, 3]),
    mauriceFund: Object.freeze([36, 12]),
  }),
});

// WF-2 Narrow 4-Pillar Mood Board & Single-Dialect T=32 Pixel Style Fence (W2-S2-02, CD-WF2-03, W5-S2-01).
export const STYLE_FENCE = Object.freeze({
  gridTilePx: 32,
  moodPillars: Object.freeze([
    'Hard-edged 16-bit postcard pixel craft (T=32, flat hue-shifted clusters, selective 1-px outlines, 4x4 Bayer lighting)',
    'Six-epoch Hot Springs materiality (1807 pine/log -> 1871 board-and-batten -> 1886 brick/brass -> 1931 stucco/Deco neon -> 1955 Kodachrome -> 2026 lake/restored brick)',
    'Checkerboard Areas of Rest (calm muted terrain/facades letting foreground gameplay pop)',
    'Protected vista-1..6 panoramas and six era-material 9-slice UI borders (CD-WF6-04)',
  ]),
  retainedPixelFonts: Object.freeze(['Vapors Pixel', 'DotGothic16', 'Pixelify Sans', 'Silkscreen', 'Jersey 10']),
  retiredDisplayFonts: Object.freeze(['Jacquard 12', 'Jacquarda Bastarda 9', 'Micro 5']),
  bannedInPixelMode: Object.freeze([
    'smooth-radial-gradient',
    'untextured-vector-overlay',
    'non-pixel-wipe-banner',
    'blackletter-micro5-headings',
    'vapors-pixel-faux-bold',
  ]),
  handoffs: Object.freeze({
    wf3Kits: 'WF-3 W6-S4-03 / W3-S2-04 (T=32 Ch 1-2 thermal pools, bridges, docks, rails)',
    wf3FontDrop: 'WF-3 W3-S4-02 / WF-5 W5-S2-01 (drop 9 Simple-only + 3 retired WOFF2 fonts & update check-file-url.mjs)',
  }),
});
