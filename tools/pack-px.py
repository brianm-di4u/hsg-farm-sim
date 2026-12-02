#!/usr/bin/env python3
"""Pack the pixel-art asset set for one tile size from art-src/.

    python -I tools/pack-px.py [--tile 32] [--only name1,name2] [--group bld-] [--allow-painted-fallback]
    python -I tools/pack-px.py --derived      # only rebuild the derived variant strips and building remaps
    python -I tools/pack-px.py --patch-packed # seal HOLE_FILLS building holes and apply SAT_CAPS to the packed sprites
    python -I tools/pack-px.py --snow [--only bld-barn,...]  # only rewrite the bld-*-snow variants from the packed
                                              # summer sprites and their roof outlines (px-manifest "roof_outlines")

World placeables (W3-S3-12, CD-WF3-05): prop-* entries in art-src/px-manifest.json with a "source" are packed from
that painted source at their own world size (width_tiles / target_w), never shared with the bld-* or icon-* sprite
of the same source; an "overlay" record composites a second packed source on top at pack time (prop-fund's coin).

Derived sprites (W3-S4-04): STRIPS (rock-v, tuft-v, tuft-v-snow, bush-v; the W6-S4-06 tree-*-v strips) and BLD_REMAPS
(bld-house6/house2/ranchhouse -b and -c, bld-hut-b, with -snow) are made from the packed T=32 parents, so they need no raw sources. They are rebuilt
after any pack that touches a parent, or alone with --derived. The two parents nothing draws at runtime (deco-rocks,
deco-bush) are kept packed in art-src/px-parents/, not in assets/px/32/ (W3-S5-04-R2, Owner Decision 153).

Single tier (CD-WF3-04, W3-S4-02): T=32 is the only shipped tier. The 16/ and 24/ diagnostic tiers are retired, so
--tile accepts only 32, and the runtime manifest and inline.json keep only the "32" key.

Provenance and non-destructive guard (W3-P-N01, CD-WF3-06, CD-WF3-07):
  - art-src/px-manifest.json records each T=32 asset's source origin ('px-gen', 'painted', 'wave3-atlas', 'blender'),
    target width, outline mode, and key_holes policy (bld-* defaults to key_holes=False; bld-radio is True).
  - Refuses to overwrite any 'px-gen' (or 'wave3-atlas') asset from retired art-src/painted/*.webp, or silently drop
    pixel-only EXTRA entries, when art-src/px-gen/<name>.png is absent — unless --only <name> --allow-painted-fallback
    is explicitly passed for a single-asset fallback.
  - 'painted'-origin assets (vista-1..6, icon-*) can be repacked individually via --only <name> directly from
    art-src/painted/*.webp without raw px-gen PNGs.

Animation strips (W3-S1-05): a px-manifest record with "frames": N packs a generated sheet of N frames side by side
(pack_frames) into one strip of N equal cells at one scale and palette; manifest.json records its "cell" and "cells".

Writes assets/px/<T>/<name>.png and merges assets/px/manifest.json: { "<T>": { name: { file, w, h } } }.
Overrides per image (colours, smoothing, outline) live in art-src/px.json: { "<name or prefix*>": {...} }.
"""
import argparse
import importlib.util
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
spec = importlib.util.spec_from_file_location('pixelize', os.path.join(HERE, 'pixelize.py'))
PZ = importlib.util.module_from_spec(spec)
spec.loader.exec_module(PZ)

# Widths in tiles for images the survey doesn't reach (mirrors painted.js / terrain.js).
DEFAULT_W = {'animal-cow': 1.55, 'animal-goat': 1.05, 'animal-hen': 0.62, 'tree-oak-*': 2.3, 'tree-pine': 1.75,
             'tree-magnolia': 1.9, 'deco-raisedbeds': 1.9, 'bld-farm-*': 6, 'bld-*': 5, 'campfire': 1.0, 'lamp-lantern': 0.62}
# Texture repeat sizes in tiles (terrain.js REPEAT).
REPEAT = {'tex-grass': 5, 'tex-forest': 5, 'tex-path': 3, 'tex-road': 4, 'tex-gravel': 3, 'tex-brick': 3, 'tex-asphalt': 4,
          'tex-pavers': 2.5, 'tex-flagstone': 3, 'tex-sand': 4, 'tex-clay': 4, 'tex-tufa': 4, 'tex-creek': 3, 'tex-lake': 6,
          'tex-soil': 2, 'tex-soil-wet': 2, 'tex-snow': 4, 'tex-rock': 4}
# Per family: adaptive palette size, median smoothing, outline.
# line_weight: dark colours win more of the majority vote, so thin lines (spokes, rails, window bars) survive
# large reductions; strongest for small props, which shrink the most.
FAMILY = [('tex-', dict(colors=10, smooth=3, outline='none')),
          ('vista-', dict(colors=40, smooth=3, outline='none')),
          ('bld-', dict(colors=28, smooth=5, outline='selout', line_weight=0.8)),
          ('tree-', dict(colors=18, smooth=5, outline='selout', line_weight=0.4)),
          ('crop-', dict(colors=14, smooth=3, outline='selout', line_weight=1.0)),
          ('icon-', dict(colors=14, smooth=3, outline='selout', line_weight=1.0)),
          ('', dict(colors=18, smooth=3, outline='selout', line_weight=1.5))]
SKIP = ('chars-',)
# Retired sprites nothing in src/ draws (W3-S4-02): never packed again, even though their sources remain in the
# archived painted set or art.json.
RETIRED = {'icon-seedsack', 'prop-bench', 'prop-pump', 'street-car26b',
           # W2-B19-hotfix: farm dressing W2-P-N02 stopped scattering, and two icons no item uses. deco-rocks and
           # deco-bush stay as STRIP_PARENTS (below): STRIPS builds rock-v / bush-v from their packed PNGs.
           'deco-barrow', 'deco-flowers', 'deco-milkcans', 'deco-plow', 'deco-rowboat', 'icon-basket', 'icon-key'}
TIERS = (32,)  # the only shipped pixel tier (CD-WF3-04)
# Inventory icons (W3-P-N02, CD-WF3-05): packed for the UI, never at world-drop or overlay widths from
# art-src/px-sizes.json. Each icon is sized so its longest side is at most ICON_MAX art px (outline included), so the
# 32 px DOM icon boxes (object-fit: contain) show every icon whole at exactly 1:1, with no squash, stretch or mixels.
ICON_MAX = 32
# Pixel-only images (no painted counterpart): generated sources in art-src/px-gen/, width in tiles.
EXTRA = {'prop-springbox': 0.85, 'prop-springdisplay': 1.15, 'prop-pool': 2.3,
         # loop 7 farm and shore dressing (batch-10)
         'deco-stump': 0.8, 'deco-rocks': 0.9, 'deco-logs': 1.3, 'deco-bush': 0.9, 'deco-reeds': 0.75}  # character atlases: the character pipeline renders these natively


def match(table, name):
    if name in table:
        return table[name]
    for k, v in table.items():
        if k.endswith('*') and name.startswith(k[:-1]):
            return v
    return None


def opts_for(name, over):
    o = next(dict(v) for p, v in FAMILY if name.startswith(p))
    o.update(match(over, name) or {})
    return o


def width_tiles(name, sizes):
    if name in sizes:
        ws = sizes[name]
        return ws[len(ws) // 2]  # the median request (trees vary in size; the pixel style uses one size)
    return match(DEFAULT_W, name)


class A:  # the option bag pixelize.run() expects
    def __init__(self, **k):
        self.__dict__.update(dict(width=32, pitch=None, palette=None, colors=18, snap=None, outline='selout', key='none',
                                  key_thresh=28, key_holes=True, cleanup=1, smooth=3, sheet=None))
        self.__dict__.update(k)


SNOW = np.array([[244, 247, 251], [216, 226, 238], [170, 186, 206]], np.uint8)


def point_in_poly(px, py, poly):
    """Even-odd crossing test of the point (px, py) against a polygon [[x, y], ...]. tests/w3-b19.test.mjs runs the same
    arithmetic in the same order, so both sides agree on every pixel."""
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > py) != (yj > py) and px < (xj - xi) * (py - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def roof_mask(shape, outline):
    """The declared roof outline (art-src/px-manifest.json "roof_outlines", W3-S2-05-R2) as a boolean mask: a pixel is
    roof when its centre lies in any "in" polygon and in no "out" polygon (chimneys, gable faces, dormer fronts, towers,
    signs). Vertices are in sprite pixels; the outline may run outside the silhouette, since only opaque pixels are
    snowed."""
    h, w = shape[:2]
    m = np.zeros((h, w), bool)
    for key, val in (('in', True), ('out', False)):  # every "out" is applied after every "in", so an out always wins
        for poly in outline.get(key, []):
            xs, ys = [p[0] for p in poly], [p[1] for p in poly]
            for y in range(max(0, int(min(ys))), min(h, int(np.ceil(max(ys))) + 1)):
                for x in range(max(0, int(min(xs))), min(w, int(np.ceil(max(xs))) + 1)):
                    if point_in_poly(x + 0.5, y + 0.5, poly):
                        m[y, x] = val
    return m


def snow_variant(rgba, outline):
    """A building with snow lying on its roof only (W3-S2-05-R2, Owner Decision 150): inside the sprite's declared roof
    outline (roof_mask) every opaque pixel that isn't outline-dark takes one of three snow shades by its lightness. Walls, windows, chimneys, gable faces and signs outside the outline keep their summer pixels exactly, so
    roofs and walls of the same material no longer frost together (the old top-46% band did, W2-B17)."""
    out = rgba.copy()
    h = rgba.shape[0]
    a = rgba[..., 3] > 0
    L = PZ.rgb_to_oklab(rgba[..., :3].reshape(-1, 3).astype(np.float64)).reshape(h, -1, 3)[..., 0]
    # No colour test for lit windows: terracotta and warm shingles matched it and stayed as red speckles in the snow.
    # Dormer windows are kept by "out" polygons instead (tests/w3-b19.test.mjs checks every BUILDING_META window).
    m = a & roof_mask(rgba.shape, outline) & (L > 0.22)
    shade = np.where(L > 0.62, 0, np.where(L > 0.42, 1, 2))
    out[m, :3] = SNOW[shade[m]]
    return out


def load_roof_outlines():
    with open(os.path.join(GAME, 'art-src', 'px-manifest.json'), encoding='utf-8') as f:
        return json.load(f).get('roof_outlines', {})


def roof_outline(name, outlines=None):
    """The roof outline of a building sprite: its own, or its remap parent's (bld-house6-b -> bld-house6). None when
    the sprite has none, which every snow writer treats as an error (no silent fallback to a band)."""
    outlines = load_roof_outlines() if outlines is None else outlines
    if name in outlines:
        return outlines[name]
    parent = BLD_REMAPS.get(name, (None,))[0]
    return outlines.get(parent) if parent else None


def snow_for(name, rgba, outlines=None):
    o = roof_outline(name, outlines)
    if o is None:
        raise SystemExit(f'ERROR: {name} has no roof outline in art-src/px-manifest.json "roof_outlines" (W3-S2-05-R2); '
                         'declare one before packing its snow variant.')
    return snow_variant(rgba, o)


# Sealed building holes (W3-S3-09, CD-WF3-06): the blanket key_holes=True pack punched see-through holes into solid
# walls (the lawn showed through the motel marquee, the ranch-house garage door and the farmhouse doorways). Each
# enclosed transparent region of these sprites is filled from the sprite's own palette: 'panel' = the sign face
# (lightest common colour, a mid-tone shadow row on top), 'interior' = a dark doorway/garage interior in two tones
# (the deep shade above, a lighter shade below). An optional fraction limits the fill to holes that start in the top
# part of the sprite: the motel's marquee face (top 20%) is sealed while the open sky between its two sign posts stays
# open. Re-running is a no-op. bld-radio keeps its open tower lattice (key_holes: true).
HOLE_FILLS = {'bld-motel': ('panel', 0.2), 'bld-ranchhouse': 'interior', 'bld-farm-plank': 'interior', 'bld-farm-brick': 'interior'}


def enclosed_holes(rgba):
    """Transparent 4-connected regions that do not touch the sprite's border, as lists of (y, x)."""
    t = rgba[..., 3] == 0
    h, w = t.shape
    seen = np.zeros_like(t)
    out = []
    for y0, x0 in zip(*np.nonzero(t)):
        if seen[y0, x0]:
            continue
        seen[y0, x0] = True
        st, pts, border = [(y0, x0)], [], False
        while st:
            y, x = st.pop()
            pts.append((y, x))
            if y in (0, h - 1) or x in (0, w - 1):
                border = True
            for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= yy < h and 0 <= xx < w and t[yy, xx] and not seen[yy, xx]:
                    seen[yy, xx] = True
                    st.append((yy, xx))
        if not border:
            out.append(pts)
    return out


def fill_holes(rgba, mode):
    """Fill the enclosed holes (see HOLE_FILLS) with colours the sprite already uses: no new palette entries."""
    mode, limit = mode if isinstance(mode, tuple) else (mode, None)
    out = rgba.copy()
    a = rgba[..., 3] > 0
    cols, counts = np.unique(rgba[a][:, :3], axis=0, return_counts=True)
    L = PZ.rgb_to_oklab(cols.astype(np.float64))[:, 0]

    def pick(lo, hi):
        sel = np.nonzero((L >= lo) & (L <= hi))[0]
        return cols[sel[np.argmax(counts[sel])]] if len(sel) else cols[np.argmin(np.abs(L - (lo + hi) / 2))]
    top, body = (pick(0.55, 0.72), pick(0.82, 1.0)) if mode == 'panel' else (pick(0.16, 0.27), pick(0.27, 0.38))
    for pts in enclosed_holes(rgba):
        if limit is not None and min(y for y, _ in pts) >= rgba.shape[0] * limit:
            continue
        ys = np.array([y for y, _ in pts])
        y0, y1 = ys.min(), ys.max()
        cut = y0 + (1 if mode == 'panel' else max(1, int((y1 - y0 + 1) * 0.4)))
        for y, x in pts:
            out[y, x, :3] = top if y < cut else body
            out[y, x, 3] = 255
    return out


# L3 saturation caps (W3-S3-09): street furniture that must stay a backdrop is capped at pack time, one new colour per
# old colour (HSL saturation clamped, hue and lightness kept), instead of a runtime 'saturation' composite (CD-WF3-04).
SAT_CAPS = {'street-hydrant': 0.45}
# Terrain tones (W6-S4-07): a packed texture recoloured at pack time, one new colour per old colour (REMAPS), after
# pixelizing. Watered soil reads clearly darker and richer than dry tilled soil (about 3:1 in luminance, was 2.4:1).
TEX_TONES = {'tex-soil-wet': 'soil-wet-deep'}


def cap_saturation(rgba, smax):
    import colorsys
    out = rgba.copy()
    m = rgba[..., 3] > 0
    cols, inv = np.unique(rgba[m][:, :3], axis=0, return_inverse=True)
    new = []
    for c in cols:
        h, l, s_ = colorsys.rgb_to_hls(*(c / 255.0))
        t = min(s_, smax)
        while True:  # 8-bit rounding can push saturation back up: step down until the stored colour is under the cap
            rgb = np.clip(np.round(np.array(colorsys.hls_to_rgb(h, l, t)) * 255), 0, 255)
            if colorsys.rgb_to_hls(*(rgb / 255.0))[2] <= smax - 0.005 or t <= 0:
                break
            t -= 0.005
        new.append(rgb)
    out[m, :3] = np.array(new, np.uint8)[inv.ravel()]
    return out


def snow_caps(rgba, below=0.8):
    """Snow on a tree (W3-S2-05): every top-facing lit pixel of the canopy (the pixel above it is transparent or
    outline-dark) takes the brightest snow shade and the lit pixel under it the middle one, so each branch tier and
    bough carries a cap while the dark foliage between stays. Rows below `below` x height (the trunk) are left alone."""
    out = rgba.copy()
    h, w = rgba.shape[:2]
    a = rgba[..., 3] > 0
    L = PZ.rgb_to_oklab(rgba[..., :3].reshape(-1, 3).astype(np.float64)).reshape(h, w, 3)[..., 0]
    lit = a & (L > 0.2)
    top = np.zeros_like(a)
    top[1:] = lit[1:] & ~lit[:-1]
    top[0] = lit[0]
    top[int(h * below):] = False
    under = np.zeros_like(a)
    under[1:] = top[:-1] & lit[1:]
    out[under, :3] = FROST[1]
    out[top, :3] = FROST[0]
    return out


def seamless_dither(ix):
    """Make an index image tile seamlessly without blending colours: each pixel takes the original or a half-offset
    copy (whose edges are the original's continuous middle), choosing the copy more often near the edges. The
    choice follows a smooth random field, so the hand-over is ragged blobs, never a checker pattern. Every output
    pixel is still one of the palette's colours."""
    h, w = ix.shape
    off = np.roll(np.roll(ix, h // 2, 0), w // 2, 1)
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.minimum(np.minimum(xx, w - 1 - xx) / (w / 4), np.minimum(yy, h - 1 - yy) / (h / 4)).clip(0, 1)
    rng = np.random.default_rng(5)
    field = np.asarray(Image.fromarray((rng.random((6, 6)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)) / 255
    keep = edge > field * 0.9 + 0.05
    return np.where(keep, ix, off)


def drop_strays(rgba, keep=0.3):
    """Clear opaque parts (8-connected) smaller than `keep` x the largest, then trim: an icon held in the hand
    (the hoe, drawn with a loose clod beside it) must not carry a floating piece through the swing."""
    a = rgba[..., 3] > 0
    lab = np.zeros(a.shape, np.int32)
    sizes = []
    for y0, x0 in zip(*np.where(a)):
        if lab[y0, x0]:
            continue
        sizes.append(0)
        n = len(sizes)
        st = [(y0, x0)]
        lab[y0, x0] = n
        while st:
            y, x = st.pop()
            sizes[-1] += 1
            for yy in (y - 1, y, y + 1):
                for xx in (x - 1, x, x + 1):
                    if 0 <= yy < a.shape[0] and 0 <= xx < a.shape[1] and a[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n
                        st.append((yy, xx))
    if len(sizes) < 2:
        return rgba
    big = max(sizes)
    out = rgba.copy()
    for n, sz in enumerate(sizes, 1):
        if sz < big * keep:
            out[lab == n] = 0
    ys, xs = np.where(out[..., 3] > 0)
    return out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def split_frames(rgba, n):
    """The left-to-right column spans of the n frames on a generated sheet: runs of columns holding opaque pixels,
    merged across the narrowest gaps until n remain (a frame's own gaps, such as between legs, are narrower than the
    white band between frames)."""
    cols = (rgba[..., 3] > 0).any(0)
    runs, x, w = [], 0, len(cols)
    while x < w:
        if cols[x]:
            s = x
            while x < w and cols[x]:
                x += 1
            runs.append([s, x])
        else:
            x += 1
    while len(runs) > n:
        i = int(np.argmin([runs[k + 1][0] - runs[k][1] for k in range(len(runs) - 1)]))
        runs[i] = [runs[i][0], runs[i + 1][1]]
        del runs[i + 1]
    if len(runs) != n:
        raise SystemExit(f'ERROR: found {len(runs)} frame(s) on the sheet, expected {n} (no files were modified).')
    return runs


def pack_frames(src, args, n, tw):
    """A strip of n animation frames from one generated sheet (W3-S1-05: the livestock idle/step strips). Every frame
    is pixelized at one scale (frame 0's width packs to tw art px) with one shared palette, cropped to the same rows
    (so every foot stands on the sheet's own baseline) and centred on its body's centre of mass (so the body does not
    jitter between frames). Returns (strip, [cell w, cell h]): equal cells side by side, frame i at x = i * cell w."""
    rgba = drop_strays(PZ.key_background(np.asarray(src.convert('RGBA')).copy(), args.key_thresh, args.key_holes), keep=0.05)
    runs = split_frames(rgba, n)
    a = rgba[..., 3] > 0
    ys = np.nonzero(a.any(1))[0]
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    cxs = [s + np.nonzero(a[:, s:e])[1].mean() for s, e in runs]
    half = int(np.ceil(max(max(cx - s, e - cx) for (s, e), cx in zip(runs, cxs)))) + 2
    pal = PZ.sheet_palette(Image.fromarray(rgba, 'RGBA'), args)
    args.width = max(4, round(2 * half * tw / (runs[0][1] - runs[0][0])))
    args.trim = False
    cells = []
    for (s, e), cx in zip(runs, cxs):
        x0 = int(round(cx)) - half
        crop = np.zeros((y1 - y0, 2 * half, 4), np.uint8)
        c0, c1 = max(s, x0), min(e, x0 + 2 * half)  # this frame's columns only, never a neighbour's
        crop[:, c0 - x0:c1 - x0] = rgba[y0:y1, c0:c1]
        cells.append(PZ.run(Image.fromarray(crop, 'RGBA'), args, pal))
    m = np.any([c[..., 3] > 0 for c in cells], 0)  # one trim for every cell, so they stay aligned
    yy, xx = np.nonzero(m)
    cells = [c[yy.min():yy.max() + 1, xx.min():xx.max() + 1] for c in cells]
    return np.concatenate(cells, 1), [int(cells[0].shape[1]), int(cells[0].shape[0])]


def overlay_on(base, ov, man, o):
    """Composite a second painted source, packed at ov['target_w'], centred on top of `base` with ov['dy'] art px of
    overlap (the canvas grows upward to fit). Whole pixels only: no blending of the two palettes."""
    src = Image.open(os.path.join(GAME, 'art-src', 'painted', os.path.basename(man[ov['source']]['file'])))
    args = A(width=ov['target_w'], **{k: v for k, v in o.items() if k in ('colors', 'smooth', 'outline', 'key', 'line_weight')})
    top = drop_strays(PZ.run(src, args))
    dy = ov.get('dy', 4)
    h = max(base.shape[0], base.shape[0] + top.shape[0] - dy)
    w = max(base.shape[1], top.shape[1])
    out = np.zeros((h, w, 4), np.uint8)
    bx = (w - base.shape[1]) // 2
    out[h - base.shape[0]:, bx:bx + base.shape[1]] = base
    tx = (w - top.shape[1]) // 2
    m = top[..., 3] > 0
    out[0:top.shape[0], tx:tx + top.shape[1]][m] = top[m]
    return out


def pack_icon(src, args):
    """An icon at the largest width whose trimmed, outlined sprite fits ICON_MAX x ICON_MAX (W3-P-N02)."""
    def at(w):
        args.width = w
        return drop_strays(PZ.run(src, args))
    tw = ICON_MAX - 2  # the 1-px outline adds 2
    out = at(tw)
    while max(out.shape[:2]) > ICON_MAX and tw > 4:
        tw = max(4, min(tw - 1, int(tw * (ICON_MAX - 2) / (max(out.shape[:2]) - 2))))
        out = at(tw)
    while tw < ICON_MAX - 2:  # the estimate can undershoot by a pixel: take the largest width that still fits
        nxt = at(tw + 1)
        if max(nxt.shape[:2]) > ICON_MAX:
            break
        tw, out = tw + 1, nxt
    # Some sources jump from 31 to 33 px between widths: pad the longer side with transparent pixels to exactly
    # ICON_MAX (top rows for a tall icon, both sides for a wide one), so object-fit: contain in a 32 px box draws it
    # at 1:1 instead of stretching it by 32/31.
    h, w = out.shape[:2]
    if max(h, w) < ICON_MAX:
        if h >= w:
            out = np.pad(out, ((ICON_MAX - h, 0), (0, 0), (0, 0)))
        else:
            d = ICON_MAX - w
            out = np.pad(out, ((0, 0), (d // 2, d - d // 2), (0, 0)))
    return out


# ---------- derived sprites (W3-S4-04): integer-grid variety made at pack time from packed T=32 art ----------
# No new source art and no runtime tinting or rescaling (CD-WF3-04). Each variant is an indexed-palette remap of a
# packed sprite: every colour of the sprite maps to exactly one new colour, so pixel clusters and outlines stay
# exactly as packed. Variant strips are cells side by side, bottom-centred, and the game picks one per tile.
# A recolour rule takes the colours whose OKLab hue lies in `hue` (degrees), chroma >= minC and lightness in `L`, and
# (and at most maxC, which keeps lit windows and solar panels) turns them to hue `to`, chroma x `c` (or `setC`), lightness + `dL`. `top` / `below` keep a rule to colours mostly
# in (>= top) or mostly out of (< below) the upper 46% of the sprite, the roof band of the three-quarter view.
REMAPS = {
    # Ch 6 house6 (5 on the street): slate-blue clapboard repainted sage green, or warm putty under a russet roof.
    'house6-sage': [dict(hue=(200, 275), minC=0.008, maxC=0.045, L=(0.24, 0.80), to=150, c=2.2, dL=0.02)],
    'house6-putty': [dict(hue=(200, 275), minC=0.008, maxC=0.045, L=(0.24, 0.80), to=70, c=2.0, dL=0.06, below=0.55),
                     dict(hue=(200, 275), minC=0.008, maxC=0.045, L=(0.24, 0.80), to=30, c=1.6, dL=-0.03, top=0.55)],
    # Ch 2 house2 (3 in a row): the bare plank house whitewashed, or painted barn red; roofs kept.
    'house2-white': [dict(hue=(40, 100), minC=0.010, maxC=0.085, L=(0.30, 0.80), to=95, c=0.35, dL=0.18, below=0.5)],
    'house2-red': [dict(hue=(40, 100), minC=0.010, maxC=0.085, L=(0.30, 0.80), to=28, c=2.0, dL=-0.03, below=0.5)],
    # Ch 5 ranch house (3 on the street): the teal roof in terracotta tile or slate grey; brick and trim kept.
    'ranch-terracotta': [dict(hue=(140, 215), minC=0.02, L=(0.15, 0.70), to=42, c=1.5, dL=0.06, top=0.5)],
    'ranch-slate': [dict(hue=(140, 215), minC=0.02, L=(0.15, 0.70), to=255, c=0.55, dL=0.04, top=0.5)],
    # Props: a moss-capped rock, and summer grass gone to golden seed.
    'moss': [dict(hue=(0, 360), minC=0.0, L=(0.46, 1.0), to=135, setC=0.07, dL=-0.08, top=0.6)],
    'dry': [dict(hue=(90, 180), minC=0.02, L=(0.2, 0.95), to=85, c=1.0, dL=0.05)],
    # Watered soil (W6-S4-07, TEX_TONES): darker, a deeper umber with more colour than the dry tilled soil.
    'soil-wet-deep': [dict(hue=(0, 360), minC=0.0, L=(0.0, 1.0), to=52, c=1.15, dL=-0.07)],
    # Ch 1 town (W6-S4-06): ezraHome's cabin beside hut2's (the same 1807 cabin, mirrored) gets logs silvered by
    # weather and a shake roof gone mossy, so the two side-by-side cabins no longer read as one copy.
    'hut-weathered': [dict(hue=(20, 110), minC=0.01, L=(0.15, 0.85), to=95, c=0.7, dL=-0.02, top=0.5),
                      dict(hue=(20, 110), minC=0.01, L=(0.15, 0.85), to=60, c=0.5, dL=0.05, below=0.5)],
    # Trees (W6-S4-06): one oak or pine canopy repeated along the borders read as copy-paste. The tree strips add
    # crowns in other natural greens (or autumn reds and golds) and a grey-barked trunk (the lower 35% band); in most
    # recoloured cells the bright sky flecks in the crown turn to leaf, so the highlight pattern differs too.
    'oak-deep': [dict(hue=(0, 360), minC=0.0, maxC=0.035, L=(0.82, 1.0), to=135, setC=0.09, dL=-0.22, top=0.3),
                 dict(hue=(95, 175), minC=0.02, L=(0.25, 0.95), to=140, c=0.95, dL=-0.07, top=0.25)],
    'oak-olive': [dict(hue=(95, 175), minC=0.02, L=(0.25, 0.95), to=120, c=0.85, dL=-0.03, top=0.25)],
    'oak-olive-bark': [dict(hue=(0, 360), minC=0.0, maxC=0.035, L=(0.82, 1.0), to=135, setC=0.09, dL=-0.22, top=0.3),
                       dict(hue=(95, 175), minC=0.02, L=(0.25, 0.95), to=120, c=0.85, dL=-0.03, top=0.25),
                       dict(hue=(20, 100), minC=0.0, maxC=0.09, L=(0.2, 0.8), to=70, c=0.45, dL=0.03, below=0.35)],
    'fall-rust': [dict(hue=(0, 360), minC=0.0, maxC=0.035, L=(0.82, 1.0), to=60, setC=0.11, dL=-0.18, top=0.3),
                  dict(hue=(25, 95), minC=0.04, L=(0.3, 0.95), to=45, c=1.0, dL=-0.07, top=0.4)],
    'fall-gold': [dict(hue=(25, 95), minC=0.04, L=(0.3, 0.95), to=78, c=1.0, dL=0.02, top=0.4)],
    'fall-gold-bark': [dict(hue=(0, 360), minC=0.0, maxC=0.035, L=(0.82, 1.0), to=60, setC=0.11, dL=-0.18, top=0.3),
                       dict(hue=(25, 95), minC=0.04, L=(0.3, 0.95), to=78, c=1.0, dL=0.02, top=0.4),
                       dict(hue=(20, 100), minC=0.0, maxC=0.09, L=(0.2, 0.8), to=70, c=0.45, dL=0.03, below=0.35)],
    # the bare winter oak: grey bark and boughs, its few kept leaves a darker russet
    'oak-wi-grey': [dict(hue=(0, 360), minC=0.0, maxC=0.075, L=(0.2, 0.9), to=80, c=0.5, dL=0.04),
                    dict(hue=(20, 110), minC=0.075, L=(0.2, 0.9), to=35, c=0.9, dL=-0.06)],
    'pine-blue': [dict(hue=(0, 360), minC=0.0, maxC=0.035, L=(0.82, 1.0), to=135, setC=0.09, dL=-0.22, top=0.3),
                  dict(hue=(100, 230), minC=0.01, L=(0.15, 0.9), to=172, c=0.9, dL=-0.02, top=0.0)],
    'pine-olive': [dict(hue=(100, 230), minC=0.01, L=(0.15, 0.9), to=128, c=1.1, dL=0.02, top=0.0)],
    'pine-olive-bark': [dict(hue=(0, 360), minC=0.0, maxC=0.035, L=(0.82, 1.0), to=135, setC=0.09, dL=-0.22, top=0.3),
                        dict(hue=(100, 230), minC=0.01, L=(0.15, 0.9), to=128, c=1.1, dL=0.02, top=0.0),
                        dict(hue=(20, 100), minC=0.0, maxC=0.09, L=(0.2, 0.8), to=70, c=0.45, dL=0.03, below=0.35)],
}
FROST = np.array([[244, 248, 252], [218, 230, 242], [182, 198, 216]], np.uint8)
# Variant strips: name -> cells, each a packed sprite or (sprite, ops...), where an op is a REMAPS key or 'frost'
# (snow dusted on the tips, for the visible blocking tufts of snow days, CD-WF2-05).
STRIPS = {'rock-v': ['rock', 'deco-rocks', ('rock', 'moss')],
          'tuft-v': ['tuft', ('tuft', 'dry')],
          'tuft-v-snow': [('tuft', 'dry', 'frost'), ('tuft', 'frost')],
          'bush-v': ['bush', 'deco-bush'],
          'bush-v-snow': [('bush', 'frost'), ('deco-bush', 'frost')],  # frosted corner bushes on snow days (W3-S2-05)
          # W6-S4-06: tree variant strips, the parent first; the op 'snow' adds the snow-day caps (as SNOW_TREES does)
          'tree-oak-sp-v': ['tree-oak-sp', ('tree-oak-sp', 'oak-deep'), ('tree-oak-sp', 'oak-olive'), ('tree-oak-sp', 'oak-olive-bark')],
          'tree-oak-su-v': ['tree-oak-su', ('tree-oak-su', 'oak-deep'), ('tree-oak-su', 'oak-olive'), ('tree-oak-su', 'oak-olive-bark')],
          'tree-oak-fa-v': ['tree-oak-fa', ('tree-oak-fa', 'fall-rust'), ('tree-oak-fa', 'fall-gold'), ('tree-oak-fa', 'fall-gold-bark')],
          'tree-oak-wi-v': ['tree-oak-wi', ('tree-oak-wi', 'oak-wi-grey')],
          'tree-oak-wi-snow-v': [('tree-oak-wi', 'snow'), ('tree-oak-wi', 'oak-wi-grey', 'snow')],
          'tree-pine-v': ['tree-pine', ('tree-pine', 'pine-blue'), ('tree-pine', 'pine-olive'), ('tree-pine', 'pine-olive-bark')],
          'tree-pine-snow-v': [('tree-pine', 'snow'), ('tree-pine', 'pine-blue', 'snow'), ('tree-pine', 'pine-olive', 'snow'),
                               ('tree-pine', 'pine-olive-bark', 'snow')]}
# Building remaps: name -> (parent, remap). Each also gets its snow-day variant, like every bld-*.
BLD_REMAPS = {'bld-house6-b': ('bld-house6', 'house6-sage'), 'bld-house6-c': ('bld-house6', 'house6-putty'),
              'bld-house2-b': ('bld-house2', 'house2-white'), 'bld-house2-c': ('bld-house2', 'house2-red'),
              'bld-ranchhouse-b': ('bld-ranchhouse', 'ranch-terracotta'), 'bld-ranchhouse-c': ('bld-ranchhouse', 'ranch-slate'),
              'bld-hut-b': ('bld-hut', 'hut-weathered')}
# Snow-day trees (W3-S2-05): snow caps on the packed evergreen and bare winter canopies.
SNOW_TREES = {'tree-pine-snow': 'tree-pine', 'tree-oak-wi-snow': 'tree-oak-wi', 'tree-magnolia-snow': 'tree-magnolia'}
DERIVED_PARENTS = {'rock', 'deco-rocks', 'tuft', 'bush', 'deco-bush', 'bld-house6', 'bld-house2', 'bld-ranchhouse', 'bld-hut',
                   'tree-oak-sp', 'tree-oak-su', 'tree-oak-fa', *SNOW_TREES.values()}


def remap(rgba, rules):
    """Indexed-palette remap: one new colour per old colour (see REMAPS)."""
    out = rgba.copy()
    h = rgba.shape[0]
    m = rgba[..., 3] > 0
    ys = np.nonzero(m)[0]
    cols, inv = np.unique(rgba[m][:, :3], axis=0, return_inverse=True)
    inv = inv.ravel()
    lab = PZ.rgb_to_oklab(cols.astype(np.float64))
    new = lab.copy()
    L, C = lab[:, 0], np.hypot(lab[:, 1], lab[:, 2])
    H = np.degrees(np.arctan2(lab[:, 2], lab[:, 1])) % 360
    topf = np.array([(ys[inv == i] < h * 0.46).mean() for i in range(len(cols))])
    done = np.zeros(len(cols), bool)
    for r in rules:
        lo, hi = r['hue']
        sel = (H >= lo) & (H <= hi) & (C >= r['minC']) & (C <= r.get('maxC', 1)) & (L >= r['L'][0]) & (L <= r['L'][1]) & ~done
        if 'top' in r:
            sel &= topf >= r['top']
        if 'below' in r:
            sel &= topf < r['below']
        c2 = np.full(len(cols), float(r['setC'])) if 'setC' in r else C * r['c']
        t = np.radians(r['to'])
        new[sel, 0] = np.clip(L[sel] + r['dL'], 0, 1)
        new[sel, 1] = c2[sel] * np.cos(t)
        new[sel, 2] = c2[sel] * np.sin(t)
        done |= sel
    out[m, :3] = PZ.oklab_to_rgb(new)[inv]
    return out


def frost(rgba):
    """Snow on the tips: the first opaque pixel of each column takes the brightest frost shade, the next one (unless
    it is outline-dark) the middle shade, and lit pixels in the upper third one of two shades by lightness."""
    out = rgba.copy()
    a = rgba[..., 3] > 0
    h = rgba.shape[0]
    L = PZ.rgb_to_oklab(rgba[..., :3].reshape(-1, 3).astype(np.float64)).reshape(h, -1, 3)[..., 0]
    zone = a.copy()
    zone[int(h * 0.34):] = False
    m = zone & (L > 0.3)
    out[m, :3] = FROST[np.where(L[m] > 0.55, 1, 2)]
    for x in range(rgba.shape[1]):
        ys = np.nonzero(a[:, x])[0]
        if len(ys):
            out[ys[0], x, :3] = FROST[0]
        if len(ys) > 1 and L[ys[1], x] > 0.2:
            out[ys[1], x, :3] = FROST[1]
    return out


def strip(cells):
    cw = max(c.shape[1] for c in cells)
    chh = max(c.shape[0] for c in cells)
    out = np.zeros((chh, cw * len(cells), 4), np.uint8)
    for i, c in enumerate(cells):
        y0, x0 = chh - c.shape[0], i * cw + (cw - c.shape[1]) // 2
        out[y0:y0 + c.shape[0], x0:x0 + c.shape[1]] = c
    return out, cw, chh


# Strip parents (W3-S5-04-R2, Owner Decision 153): packed like any px-gen sprite, but nothing draws them at runtime,
# so their packed PNGs live in art-src/px-parents/ (committed, never shipped; px-manifest "strip_parents") and the
# STRIPS cells read them there. They never enter assets/px/32/ or the runtime manifest.
PARENTS_DIR = os.path.join(GAME, 'art-src', 'px-parents')
STRIP_PARENTS = {'deco-rocks', 'deco-bush'}


def packed_path(out_dir, name):
    return os.path.join(PARENTS_DIR if name in STRIP_PARENTS else out_dir, name + '.png')


def load_packed(out_dir, name):
    return np.asarray(Image.open(packed_path(out_dir, name)).convert('RGBA')).copy()


def make_derived(T, out_dir, mt):
    """Writes every STRIPS, BLD_REMAPS and SNOW_TREES sprite from the packed parents in out_dir and records them in mt."""
    n = 0
    for name, parent in SNOW_TREES.items():
        im = snow_caps(load_packed(out_dir, parent))
        PZ.save_png(im, os.path.join(out_dir, name + '.png'))
        mt[name] = {'file': f'px/{T}/{name}.png', 'w': int(im.shape[1]), 'h': int(im.shape[0])}
        n += 1
    for name, cells in STRIPS.items():
        imgs = []
        for c in cells:
            base, ops = (c, ()) if isinstance(c, str) else (c[0], c[1:])
            im = load_packed(out_dir, base)
            for op in ops:
                im = frost(im) if op == 'frost' else snow_caps(im) if op == 'snow' else remap(im, REMAPS[op])
            imgs.append(im)
        sv, cw, chh = strip(imgs)
        PZ.save_png(sv, os.path.join(out_dir, name + '.png'))
        mt[name] = {'file': f'px/{T}/{name}.png', 'w': int(sv.shape[1]), 'h': int(sv.shape[0]), 'cell': [cw, chh], 'cells': len(cells)}
        n += 1
    for name, (parent, rule) in BLD_REMAPS.items():
        im = remap(load_packed(out_dir, parent), REMAPS[rule])
        PZ.save_png(im, os.path.join(out_dir, name + '.png'))
        mt[name] = {'file': f'px/{T}/{name}.png', 'w': int(im.shape[1]), 'h': int(im.shape[0])}
        sv = snow_for(name, im)
        PZ.save_png(sv, os.path.join(out_dir, name + '-snow.png'))
        mt[name + '-snow'] = {'file': f'px/{T}/{name}-snow.png', 'w': int(sv.shape[1]), 'h': int(sv.shape[0])}
        n += 2
    return n


def write_inline(T):
    """Terrain textures as data URLs (assets/px/inline.json, inlined into the HTML). Images from data URLs don't taint
    a canvas under file://, so the pixel style can read its baked terrain chunks back and clean their edges."""
    import base64
    path = os.path.join(GAME, 'assets', 'px', 'inline.json')
    d = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    d = {k: v for k, v in d.items() if k in {str(t) for t in TIERS}}  # drop retired tiers
    folder = os.path.join(GAME, 'assets', 'px', str(T))
    d[str(T)] = {f[:-4]: 'data:image/png;base64,' + base64.b64encode(open(os.path.join(folder, f), 'rb').read()).decode('ascii')
                 for f in sorted(os.listdir(folder)) if f.startswith('tex-') and f.endswith('.png')}
    json.dump(d, open(path, 'w', encoding='utf-8'), sort_keys=True)


def load_px_manifest():
    path = os.path.join(GAME, 'art-src', 'px-manifest.json')
    if not os.path.exists(path):
        print(f'ERROR: missing provenance manifest {path}', file=sys.stderr)
        return None
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    return {**data.get('assets', {}), **data.get('strip_parents', {})}


def default_key_holes(name, rec):
    if rec and 'key_holes' in rec:
        return bool(rec['key_holes'])
    if name.startswith('animal-'):
        return False
    if name.startswith('bld-'):
        return name == 'bld-radio'
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tile', type=int, default=32, choices=TIERS)
    ap.add_argument('--only', default=None)
    ap.add_argument('--group', default=None)
    ap.add_argument('--allow-painted-fallback', action='store_true',
                    help='Explicitly allow repacking a px-gen asset from retired art-src/painted/*.webp (requires --only)')
    ap.add_argument('--derived', action='store_true', help='Only rebuild the derived variant strips and building remaps')
    ap.add_argument('--snow', action='store_true',
                    help='Snow-only mode: rewrite every bld-*-snow (or --only names) from its packed summer sprite and its roof outline')
    ap.add_argument('--patch-packed', action='store_true',
                    help='Apply HOLE_FILLS and SAT_CAPS to the packed sprites in place (no raw sources), then rebuild snow variants and derived sprites')
    a = ap.parse_args()
    T = a.tile
    only = [n.strip() for n in a.only.split(',') if n.strip()] if a.only else None
    if a.allow_painted_fallback and not only:
        print('ERROR: --allow-painted-fallback requires --only <name> so bulk repacks cannot overwrite px-gen art.', file=sys.stderr)
        return 1
    px_man = load_px_manifest()
    if px_man is None:
        return 1
    man = json.load(open(os.path.join(GAME, 'art-src', 'painted', 'manifest.json'), encoding='utf-8'))  # the retired painted set: pack sources only
    sizes = json.load(open(os.path.join(GAME, 'art-src', 'px-sizes.json'), encoding='utf-8'))
    over_path = os.path.join(GAME, 'art-src', 'px.json')
    over = json.load(open(over_path, encoding='utf-8')) if os.path.exists(over_path) else {}
    art = json.load(open(os.path.join(GAME, 'art-src', 'art.json'), encoding='utf-8'))
    sheets = {it['name']: it['sheet'] for it in art['items'] if it.get('sheet')}
    out_dir = os.path.join(GAME, 'assets', 'px', str(T))
    pm_path = os.path.join(GAME, 'assets', 'px', 'manifest.json')
    pm = json.load(open(pm_path, encoding='utf-8')) if os.path.exists(pm_path) else {}
    pm = {k: v for k, v in pm.items() if k in {str(t) for t in TIERS}}  # drop retired tiers
    if a.patch_packed:
        mt = pm.setdefault(str(T), {})
        for name, smax in SAT_CAPS.items():
            PZ.save_png(cap_saturation(load_packed(out_dir, name), smax), os.path.join(out_dir, name + '.png'))
        for name, mode in HOLE_FILLS.items():
            im = fill_holes(load_packed(out_dir, name), mode)
            PZ.save_png(im, os.path.join(out_dir, name + '.png'))
            sv = snow_for(name, im)
            PZ.save_png(sv, os.path.join(out_dir, name + '-snow.png'))
        n = make_derived(T, out_dir, mt)
        json.dump(pm, open(pm_path, 'w', encoding='utf-8'), indent=1, sort_keys=True)
        print(json.dumps({'tile': T, 'sealed': len(HOLE_FILLS), 'capped': len(SAT_CAPS), 'derived': n}))
        return 0
    if a.snow:  # W3-S2-05-R2 (Owner Decision 150): no raw sources needed, the summer sprites are never touched
        mt = pm.setdefault(str(T), {})
        outlines = load_roof_outlines()
        names = sorted(f[:-4] for f in os.listdir(out_dir) if f.startswith('bld-') and f.endswith('.png') and not f.endswith('-snow.png'))
        if only:
            names = [n for n in names if n in only]
        missing = [n for n in names if roof_outline(n, outlines) is None]
        if missing:
            print(f'ERROR: no roof outline for {", ".join(missing)} (no files were modified).', file=sys.stderr)
            return 1
        for name in names:
            sv = snow_for(name, load_packed(out_dir, name), outlines)
            PZ.save_png(sv, os.path.join(out_dir, name + '-snow.png'))
            mt[name + '-snow'] = {'file': f'px/{T}/{name}-snow.png', 'w': int(sv.shape[1]), 'h': int(sv.shape[0])}
        json.dump(pm, open(pm_path, 'w', encoding='utf-8', newline='\n'), indent=1, sort_keys=True)
        print(json.dumps({'tile': T, 'snow': len(names)}))
        return 0
    if a.derived:
        n = make_derived(T, out_dir, pm.setdefault(str(T), {}))
        json.dump(pm, open(pm_path, 'w', encoding='utf-8'), indent=1, sort_keys=True)
        print(json.dumps({'tile': T, 'derived': n}))
        return 0

    items = {k: v for k, v in man.items() if k not in RETIRED}
    for name, rec in px_man.items():  # world props packed from another painted source (W3-S3-12)
        if rec.get('source') in man:
            items[name] = {'file': man[rec['source']]['file']}
    for name, wt in EXTRA.items():
        items.setdefault(name, {'file': None})
        DEFAULT_W[name] = wt
    for name, rec in px_man.items():
        if rec.get('packer') == 'pack-chars-px.py' or name.startswith(SKIP) or rec.get('derived_from'):
            continue
        items.setdefault(name, {'file': None})

    if only:
        unknown = [n for n in only if n not in items]
        if unknown:
            print(f'ERROR: unknown asset name(s) in --only: {", ".join(unknown)}', file=sys.stderr)
            return 1

    selected = []
    for name, ent in sorted(items.items()):
        if only and name not in only or a.group and not name.startswith(a.group) or name.startswith(SKIP):
            continue
        selected.append((name, ent))

    # Non-destructive preflight: check every selected asset's provenance before modifying any output.
    blocked_fallback = []
    missing_extra = []
    missing_painted = []
    for name, ent in selected:
        rec = px_man.get(name)
        origin = rec['origin'] if rec else ('px-gen' if name in EXTRA else 'painted')
        gen = os.path.join(GAME, 'art-src', 'px-gen', name + '.png')
        is_gen = os.path.exists(gen)
        painted_path = os.path.join(GAME, 'art-src', 'painted', os.path.basename(ent['file'])) if ent.get('file') else None
        has_painted = bool(painted_path and os.path.exists(painted_path))
        if origin in ('px-gen', 'wave3-atlas') and not is_gen:
            if name in EXTRA or not has_painted:
                missing_extra.append(name)
            elif not (only and a.allow_painted_fallback):
                blocked_fallback.append(name)
        elif origin == 'painted' and not is_gen and not has_painted:
            missing_painted.append(name)

    if blocked_fallback or missing_extra or missing_painted:
        print('ERROR: Refusing destructive repack — required raw sources are missing from art-src/px-gen/ (no files were modified).', file=sys.stderr)
        if blocked_fallback:
            sample = ', '.join(blocked_fallback[:8]) + (f', ... (+{len(blocked_fallback) - 8} more)' if len(blocked_fallback) > 8 else '')
            print(f'  - {len(blocked_fallback)} px-gen asset(s) would be overwritten by retired art-src/painted/*.webp: {sample}', file=sys.stderr)
        if missing_extra:
            sample = ', '.join(missing_extra[:8]) + (f', ... (+{len(missing_extra) - 8} more)' if len(missing_extra) > 8 else '')
            print(f'  - {len(missing_extra)} pixel-only EXTRA asset(s) have no art-src/px-gen/<name>.png and would be dropped: {sample}', file=sys.stderr)
        if missing_painted:
            print(f'  - {len(missing_painted)} painted-origin asset(s) are missing from art-src/painted/: {", ".join(missing_painted[:8])}', file=sys.stderr)
        print('  To repack a single painted-origin asset (e.g. vista-1 or icon-corn): python -I tools/pack-px.py --tile 32 --only vista-1', file=sys.stderr)
        print('  To force painted fallback for one specific asset: python -I tools/pack-px.py --tile 32 --only <name> --allow-painted-fallback', file=sys.stderr)
        print('  For a full repack, restore git-ignored art-src/px-gen/*.png from archived raw sources first (see README.md).', file=sys.stderr)
        return 1

    os.makedirs(out_dir, exist_ok=True)
    mt = pm.setdefault(str(T), {})
    done = skipped = 0
    for name, ent in selected:
        rec = px_man.get(name)
        gen = os.path.join(GAME, 'art-src', 'px-gen', name + '.png')
        is_gen = os.path.exists(gen)
        src = Image.open(gen if is_gen else os.path.join(GAME, 'art-src', 'painted', os.path.basename(ent['file'])))
        o = opts_for(name, over)
        if rec and 'outline' in rec:
            o['outline'] = rec['outline']
        if is_gen:  # flat-cluster pixel art already: no median flattening, a slightly larger palette, key the white
            o.update(smooth=0, colors=o['colors'] + 8, key='auto')
        kh = default_key_holes(name, rec)
        if name.startswith('tex-'):
            rep = rec['repeat_tiles'] if (rec and 'repeat_tiles' in rec) else REPEAT.get(name, 4)
            px = rec['target_w'] if (T == 32 and rec and 'target_w' in rec) else max(8, round(rep * T))
            rgba = np.asarray(src.convert('RGBA')).copy()
            rgba[..., 3] = 255
            if is_gen:  # ground stays calm so actors read on it: fewer colours, a light median, lightness range halved,
                o.update(colors=6, smooth=3)  # and every cluster at least 2x2 art px (packed at half size, then doubled)
            ix, pal = PZ.pixelize(rgba, px // 2 if is_gen else px, None, o['colors'], smooth=o['smooth'])
            if is_gen:  # seams are made at half size, so the hand-over keeps the 2x2 clusters too
                hp = px // 2
                ix = ix[:hp, :hp] if ix.shape[0] >= hp else np.pad(ix, ((0, hp - ix.shape[0]), (0, hp - ix.shape[1])), mode='wrap')
                ix = seamless_dither(ix)
                ix = np.kron(ix, np.ones((2, 2), ix.dtype))
                if ix.shape[0] < px:
                    ix = np.pad(ix, ((0, px - ix.shape[0]), (0, px - ix.shape[1])), mode='wrap')
            if is_gen:
                lab = PZ.rgb_to_oklab(pal.astype(np.float64)); L = lab[:, 0]; lab[:, 0] = L.mean() + (L - L.mean()) * 0.55
                lab[:, 1:] = lab[:, 1:] * 0.9
                pal = PZ.oklab_to_rgb(lab)
            ix = ix[:px, :px] if ix.shape[0] >= px else np.pad(ix, ((0, px - ix.shape[0]), (0, 0)), mode='wrap')
            out = PZ.to_rgba(ix, pal)
            if name in TEX_TONES:
                out = remap(out, REMAPS[TEX_TONES[name]])
        elif name.startswith('vista-'):
            vw = rec['target_w'] if (rec and 'target_w' in rec) else o.get('w', 480)
            ix, pal = PZ.pixelize(np.asarray(src.convert('RGBA')).copy(), vw, None, o['colors'], smooth=o['smooth'])
            out = PZ.to_rgba(ix, pal)
        elif name in sheets:
            cols, rows = sheets[name]
            wt = rec['width_tiles'] if (rec and 'width_tiles' in rec) else (width_tiles(name, sizes) or 1.08)
            tw = rec['target_w'] if (T == 32 and rec and 'target_w' in rec) else max(4, round(wt * T))
            cw, chh = src.width // cols, src.height // rows
            args = A(width=tw, key_holes=kh, **{k: v for k, v in o.items() if k in ('colors', 'smooth', 'outline', 'key', 'line_weight')})
            pal = PZ.sheet_palette(src, args)
            if is_gen:  # one scale for every stage: crop each cell to the union of the stages' bounding boxes
                keyed = [[PZ.key_background(np.asarray(src.crop((c * cw, r * chh, (c + 1) * cw, (r + 1) * chh)).convert('RGBA')).copy(), args.key_thresh, args.key_holes) for c in range(cols)] for r in range(rows)]
                boxes = [np.where(k[..., 3] > 0) for row in keyed for k in row]
                y0 = min(b[0].min() for b in boxes if len(b[0])); y1 = max(b[0].max() for b in boxes if len(b[0]))
                x0 = min(b[1].min() for b in boxes if len(b[1])); x1 = max(b[1].max() for b in boxes if len(b[1]))
                args.trim = False
                cells = [[PZ.run(Image.fromarray(k[y0:y1 + 1, x0:x1 + 1], 'RGBA'), args, pal) for k in row] for row in keyed]
            else:
                cells = [[PZ.run(src.crop((c * cw, r * chh, (c + 1) * cw, (r + 1) * chh)), args, pal) for c in range(cols)] for r in range(rows)]
            ow = max(x.shape[1] for row in cells for x in row)
            oh = max(x.shape[0] for row in cells for x in row)
            out = np.zeros((oh * rows, ow * cols, 4), np.uint8)
            for r, row in enumerate(cells):
                for c, x in enumerate(row):  # bottom-centred cells
                    y0, x0 = r * oh + oh - x.shape[0], c * ow + (ow - x.shape[1]) // 2
                    out[y0:y0 + x.shape[0], x0:x0 + x.shape[1]] = x
        elif name.startswith('icon-'):  # UI icons: bounded ICON_MAX box, decoupled from survey widths (W3-P-N02)
            args = A(width=ICON_MAX - 2, key_holes=kh, **{k: v for k, v in o.items() if k in ('colors', 'smooth', 'outline', 'key', 'line_weight')})
            out = pack_icon(src, args)
        else:
            wt = rec['width_tiles'] if (rec and 'width_tiles' in rec) else width_tiles(name, sizes)
            if wt is None:
                skipped += 1
                continue
            tw = rec['target_w'] if (T == 32 and rec and 'target_w' in rec) else max(3, round(wt * T))
            args = A(width=tw, key_holes=kh, **{k: v for k, v in o.items() if k in ('colors', 'smooth', 'outline', 'key', 'line_weight')})
            if rec and rec.get('frames'):  # an animation strip from one generated sheet (W3-S1-05)
                if not is_gen:
                    print(f'ERROR: {name} records {rec["frames"]} frames but has no art-src/px-gen/{name}.png sheet.', file=sys.stderr)
                    return 1
                out, cell = pack_frames(src, args, int(rec['frames']), tw)
                PZ.save_png(out, os.path.join(out_dir, name + '.png'))
                mt[name] = {'file': f'px/{T}/{name}.png', 'w': int(out.shape[1]), 'h': int(out.shape[0]), 'cell': cell, 'cells': int(rec['frames'])}
                done += 1
                continue
            out = PZ.run(src, args)
            if name in HOLE_FILLS:
                out = fill_holes(out, HOLE_FILLS[name])
            if name in SAT_CAPS:
                out = cap_saturation(out, SAT_CAPS[name])
            if rec and rec.get('overlay'):
                out = overlay_on(out, rec['overlay'], man, o)
            if rec and rec.get('pad_to'):  # a calibrated footprint (W3-P-HYD-01: the 16x22 hydrant, palette.js
                pw, ph = rec['pad_to']    # calibratedProps): transparent rows on top, columns on both sides, as pack_icon
                h, w = out.shape[:2]
                if w <= pw and h <= ph:
                    out = np.pad(out, ((ph - h, 0), ((pw - w) // 2, pw - w - (pw - w) // 2), (0, 0)))
        if name in STRIP_PARENTS:  # pack-time only: art-src/px-parents/, never shipped or listed in the runtime manifest
            os.makedirs(PARENTS_DIR, exist_ok=True)
            PZ.save_png(out, packed_path(out_dir, name))
            mt.pop(name, None)
            done += 1
            continue
        PZ.save_png(out, os.path.join(out_dir, name + '.png'))
        mt[name] = {'file': f'px/{T}/{name}.png', 'w': int(out.shape[1]), 'h': int(out.shape[0])}
        done += 1
        if name.startswith('bld-'):  # the snow-day variant: snow lying on the roof (no pixel readback at runtime)
            sv = snow_for(name, out)
            PZ.save_png(sv, os.path.join(out_dir, name + '-snow.png'))
            mt[name + '-snow'] = {'file': f'px/{T}/{name}-snow.png', 'w': int(sv.shape[1]), 'h': int(sv.shape[0])}
    if any(name in DERIVED_PARENTS for name, _ in selected):
        done += make_derived(T, out_dir, mt)
    json.dump(pm, open(pm_path, 'w', encoding='utf-8'), indent=1, sort_keys=True)
    if any(name.startswith('tex-') for name, _ in selected):
        write_inline(T)
    total = sum(os.path.getsize(os.path.join(out_dir, f)) for f in os.listdir(out_dir))
    print(json.dumps({'tile': T, 'packed': done, 'skipped (no size)': skipped, 'bytes': total}))
    return 0


if __name__ == '__main__':
    sys.exit(main())
