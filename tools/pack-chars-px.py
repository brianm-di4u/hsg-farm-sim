#!/usr/bin/env python3
"""Pixel-art character atlases for one tile size, from the Blender layer renders (art-src/chars-*.png).

    python -I tools/pack-chars-px.py [--tile 32] [--cell 1.3]

The Blender atlases (art-src/blender/characters.py) hold one row per layer in soft toon greys, 128 x 192 per cell,
21 cells (3 directions x idle, walk 0-3, use 0-1). For the pixel style each cell becomes a native-size sprite:

1. At full resolution every pixel gets one label: which layer is on top there and which of three shades it is
   (the shade thresholds are found per layer by k-means over all its frames), or transparent.
2. The label map is reduced to the target cell by MAJORITY vote, so layers never overlap or leave gaps. Small
   features are weighted up (eyes and mouth x6, hair x1.5) so a face survives at 16 px.
3. Each (layer, shade) becomes a binary mask row: the game fills it with that person's colour ramp (hue-shifted
   shadow and highlight, see src/js/render/sprites.js) and outlines the silhouette at runtime.
   The `fixed` layer (eyes, shoes, mouth) keeps its own colours, quantized to a few.

Rows per atlas: skin, hair, shirt, legs x 3 shades (12 rows) + fixed (1 row) + the face window (skin x 3, eyes;
see face_window) for `trousers` and `dress`;
10 overlays (hats, beard, glasses) x 3 shades for `overlay`. Cell size: round(cell * T) wide, x 1.5 tall.
Writes assets/px/<T>/chars-<atlas>.png and merges assets/px/manifest.json.
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
import importlib.util
_spec = importlib.util.spec_from_file_location('pixelize', os.path.join(HERE, 'pixelize.py'))
PZ = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(PZ)
SRC_W, SRC_H = 128, 192
COLS = 21  # set from the source atlas: 21 (characters.py) or 39 (characters-px.py)
BASE = ['skin', 'hair', 'shirt', 'legs', 'fixed']
OVER = ['hat-brim', 'hat-fedora', 'hat-cap', 'hat-helmet', 'hat-bonnet', 'hat-scarf', 'hat-toque', 'hat-capfur', 'beard', 'glasses',
        'apron', 'vest', 'overalls', 'ponytail']
PREFIX = 'chars'  # 'chars2' when the pixel-style renders (art-src/blender/characters-px.py) exist
WEIGHT = {'fixed': 6.0, 'hair': 1.5}


def load(name):
    return np.asarray(Image.open(os.path.join(GAME, 'art-src', f'{PREFIX}-{name}.png')).convert('RGBA')).astype(np.float32) / 255


def cell(atlas, row, col):
    return atlas[row * SRC_H:(row + 1) * SRC_H, col * SRC_W:(col + 1) * SRC_W]


def shade_thresholds(atlas, row):
    """Two thresholds splitting a layer's opaque greys (all frames) into dark / mid / light by 1-D k-means."""
    strip = atlas[row * SRC_H:(row + 1) * SRC_H]
    g = strip[..., 0][strip[..., 3] > 0.5]
    if len(g) < 3:
        return 0.33, 0.66
    c = np.percentile(g, [15, 50, 85])
    for _ in range(20):
        a = np.abs(g[:, None] - c[None]).argmin(1)
        c = np.array([g[a == k].mean() if (a == k).any() else c[k] for k in range(3)])
    c.sort()
    return (c[0] + c[1]) / 2, (c[1] + c[2]) / 2


def reduce_labels(lab, wts, nlab, cw, chh):
    """Majority vote of a label map (-1 = transparent) into cw x chh, with per-label weights."""
    h, w = lab.shape
    out = np.full((chh, cw), -1, np.int32)
    ys = np.linspace(0, h, chh + 1).round().astype(int)
    xs = np.linspace(0, w, cw + 1).round().astype(int)
    for j in range(chh):
        for i in range(cw):
            blk = lab[ys[j]:ys[j + 1], xs[i]:xs[i + 1]].ravel()
            n_t = (blk < 0).sum()
            v = blk[blk >= 0]
            if not len(v):
                continue
            score = np.bincount(v, minlength=nlab) * wts
            # transparent wins only if most of the block is empty (keeps thin limbs and hat brims)
            if n_t > len(blk) * 0.62 and score.max() < len(blk) * 0.45:
                continue
            out[j, i] = int(score.argmax())
    return out


def base_atlas(name, cw, chh):
    at = load(name)
    th = [shade_thresholds(at, r) for r in range(len(BASE))]
    # the fixed layer's colours, clustered to at most 6
    fx = at[4 * SRC_H:5 * SRC_H]
    fpx = fx[..., :3][fx[..., 3] > 0.5]
    rng = np.random.default_rng(1)
    pal = fpx[rng.choice(len(fpx), 6, replace=False)] if len(fpx) > 6 else fpx
    for _ in range(15):
        a = ((fpx[:, None] - pal[None]) ** 2).sum(-1).argmin(1)
        pal = np.array([fpx[a == k].mean(0) if (a == k).any() else pal[k] for k in range(len(pal))])
    # labels: layer*3+shade for the 4 tinted layers (0..11), 12+k for fixed colour k
    nlab = 12 + len(pal)
    wts = np.ones(nlab)
    wts[3:6] = WEIGHT['hair']
    wts[12:] = WEIGHT['fixed']
    rows = np.zeros(((len(BASE) - 1) * 3 + 1 + 4, chh, cw * COLS, 4), np.uint8)
    for c in range(COLS):
        alpha = np.stack([cell(at, r, c)[..., 3] for r in range(len(BASE))])
        top = alpha.argmax(0)
        lab = np.full(top.shape, -1, np.int32)
        for r, L in enumerate(BASE):
            m = (top == r) & (alpha[r] > 0.5)
            if not m.any():
                continue
            px = cell(at, r, c)
            if L == 'fixed':
                k = ((px[..., :3][m][:, None] - pal[None]) ** 2).sum(-1).argmin(1)
                lab[m] = 12 + k
            else:
                g = px[..., 0][m]
                lab[m] = r * 3 + (g > th[r][0]).astype(int) + (g > th[r][1]).astype(int)
        red = reduce_labels(lab, wts, nlab, cw, chh)
        side = c // (COLS // 3) == 2
        red, pal = stamp_face(red, lab, pal, cw, chh, side=side)
        win = face_window(red, pal, chh, side=side)
        for l in range(3):  # face-window skin rows (13-15)
            rows[13 + l, :, c * cw:(c + 1) * cw][win & (red == l)] = (255, 255, 255, 255)
        for l in range(12):
            m = red == l
            rows[l, :, c * cw:(c + 1) * cw][m] = (255, 255, 255, 255)
        fm = red >= 12
        if fm.any():
            col = (pal[red[fm] - 12] * 255).round().astype(np.uint8)
            blk = rows[12, :, c * cw:(c + 1) * cw]
            blk[fm, :3] = col
            blk[fm, 3] = 255
            wm = fm & win  # face-window eyes (row 16), in their own colours
            blk = rows[16, :, c * cw:(c + 1) * cw]
            blk[wm, :3] = (pal[red[wm] - 12] * 255).round().astype(np.uint8)
            blk[wm, 3] = 255
    return rows.reshape(-1, cw * COLS, 4)


def components(mask):
    """Connected components (4-neighbour) of a boolean mask: list of (pixel count, mean y, mean x)."""
    seen = np.zeros_like(mask)
    out = []
    for y0, x0 in zip(*np.where(mask)):
        if seen[y0, x0]:
            continue
        stack, pts = [(y0, x0)], []
        seen[y0, x0] = True
        while stack:
            y, x = stack.pop(); pts.append((y, x))
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < mask.shape[0] and 0 <= xx < mask.shape[1] and mask[yy, xx] and not seen[yy, xx]:
                    seen[yy, xx] = True; stack.append((yy, xx))
        a = np.array(pts)
        out.append((len(pts), a[:, 0].mean(), a[:, 1].mean()))
    return out


EYE_RGB = np.array([34, 22, 16], dtype=np.uint8)  # calibrated #221610 dark eye ink legible on SKINS[0..4]


def stamp_face(red, lab, pal, cw, chh, side=False):
    """Feature-preserving face (W3-S1-03): majority voting smears eyes into blots, lets white glint{sx} spheres
    survive onto SKINS[4] dark-skin faces, and turns cheek blush into pink patches. Clear every near-eye dark cluster,
    white glint cluster, and reddish blush/mouth cluster on the head back to skin_mid, then re-stamp crisp 2x4 dark
    #221610 eyes at the full-res eye centroids. Shoes (y >= 0.62*chh) keep their voted pixels."""
    pal = pal.copy()
    lum = pal.mean(1)
    eye = int(lum.argmin())
    red_c = np.array([abs(c[0] - c[1]) + abs(c[0] - c[2]) for c in pal])
    eye_like = [k for k in range(len(pal)) if lum[k] <= lum[eye] + 0.08 and red_c[k] < 0.25]
    glint = [k for k in range(len(pal)) if k not in eye_like and lum[k] >= 0.72 and red_c[k] < 0.25]
    blush = [k for k in range(len(pal)) if k not in eye_like and red_c[k] > 0.25 and pal[k][0] > pal[k][2]]
    skin_mid = 1  # skin layer, mid shade
    out = red.copy()
    head = np.arange(chh)[:, None] < chh * 0.62  # eye colour can cluster with shoes: clear head only
    for k in set(eye_like + glint + blush):
        out[(out == 12 + k) & head] = skin_mid
    pal[eye] = EYE_RGB.astype(np.float32) / 255.0
    sx, sy = cw / SRC_W, chh / SRC_H
    w = max(1, round(cw / 21)); h = 2 * w
    eye_lab = np.isin(lab, [12 + k for k in eye_like])
    found = [(n, my, mx) for n, my, mx in components(eye_lab) if n >= 6 and my <= SRC_H * 0.62]
    if not found:  # an eye broken into specks by hair in front of it (dress-atlas profiles)
        ys, xs = np.where(eye_lab & (np.arange(SRC_H)[:, None] <= SRC_H * 0.62))
        if len(ys) >= 6:
            found = [(len(ys), ys.mean(), xs.mean())]
    if side and len(found) > 1:
        # Profile faces left: keep only the single frontmost (smallest mx) eye component.
        found = [min(found, key=lambda t: t[2])]
    elif not side and len(found) > 2:
        found = sorted(found, key=lambda t: -t[0])[:2]
    for n, my, mx in found:
        cx, cy = int(mx * sx), int(round(my * sy - h / 2))
        out[max(0, cy):cy + h, max(0, cx):cx + w] = 12 + eye
    return out, pal


def face_window(red, pal, chh, side=False):
    """The face below the brow line: skin and eye pixels from 3 rows above the eyes to 4 rows below them (in profile,
    from 1 row above and only the front of the face). The game
    redraws it over any headwear, so a cap, bonnet or toque never hides the eyes (a 16-bit convention: hats sit on
    the brow, the face always reads). Empty in back views, which have no eyes."""
    eye = 12 + int(pal.mean(1).argmin())
    ys = np.where(((red == eye) & (np.arange(chh)[:, None] < chh * 0.62)).any(1))[0]
    win = np.zeros(red.shape, bool)
    if not len(ys):
        return win
    y0, y1 = max(0, ys[0] - (1 if side else 3)), min(chh, ys[-1] + 5)
    win[y0:y1] = (red[y0:y1] <= 2) | (red[y0:y1] == eye)
    if side:  # profile (facing left): only the front of the face, from just behind the eye to the nose
        xs = np.where((red == eye).any(0))[0]
        x1 = xs[-1] + max(2, round(red.shape[1] * 0.12))
        win[:, x1 + 1:] = False
    return win


def overlay_atlas(cw, chh):
    at = load('overlay')
    n_over = at.shape[0] // SRC_H
    rows = np.zeros((n_over * 3, chh, cw * COLS, 4), np.uint8)
    for r in range(n_over):
        t0, t1 = shade_thresholds(at, r)
        for c in range(COLS):
            px = cell(at, r, c)
            m = px[..., 3] > 0.5
            lab = np.full(m.shape, -1, np.int32)
            g = px[..., 0][m]
            lab[m] = (g > t0).astype(int) + (g > t1).astype(int)
            red = reduce_labels(lab, np.array([1.0, 1.0, 1.0]), 3, cw, chh)
            for s in range(3):
                rows[r * 3 + s, :, c * cw:(c + 1) * cw][red == s] = (255, 255, 255, 255)
    return rows.reshape(-1, cw * COLS, 4)


def preflight_sources():
    """Verify all three Blender layer renders exist before packing (W3-P-N01)."""
    parts = ('trousers', 'dress', 'overlay')
    art_dir = os.path.join(GAME, 'art-src')
    for pref in ('chars2', 'chars'):
        paths = [os.path.join(art_dir, f'{pref}-{p}.png') for p in parts]
        if all(os.path.exists(p) for p in paths):
            widths = []
            for p in paths:
                with Image.open(p) as im:
                    widths.append(im.width)
            if len(set(widths)) != 1 or widths[0] < SRC_W or widths[0] % SRC_W != 0 or (widths[0] // SRC_W) % 3 != 0:
                print(f'ERROR: invalid character source atlas dimensions for {pref}-*.png: widths={widths} (expected matching multiples of {SRC_W * 3}).', file=sys.stderr)
                return None, None
            return pref, widths[0] // SRC_W
    missing2 = [f'art-src/chars2-{p}.png' for p in parts if not os.path.exists(os.path.join(art_dir, f'chars2-{p}.png'))]
    missing1 = [f'art-src/chars-{p}.png' for p in parts if not os.path.exists(os.path.join(art_dir, f'chars-{p}.png'))]
    print('ERROR: Missing raw Blender character source PNGs in art-src/ (git-ignored; no files were modified).', file=sys.stderr)
    print(f'  - Missing pixel-rig renders: {", ".join(missing2)}', file=sys.stderr)
    print(f'  - Missing legacy renders:    {", ".join(missing1)}', file=sys.stderr)
    print('  Re-render with Blender (art-src/blender/characters-px.py) or restore the raw PNGs from archived sources (see README.md).', file=sys.stderr)
    return None, None


# ---------- Wave 3 pixel-native sheets (Owner Decision 94, W3-S1-01/02/04) ----------
# The Blender rig above is retired for named people (CD-WF3-01). Their sheets are packed from generated images in
# art-src/px-gen/chars/ (git-ignored like every art-src PNG; prompts in art-src/px-prompts/batch-12.md), whose recipe
# is recorded per sheet in art-src/px-manifest.json (origin 'wave3-atlas'):
#   <actor>-walk.png  3 rows (front, back, left profile) x 5 columns (stand, then a 4-frame walk: stride, pass,
#                     stride, pass), one figure per grid cell on white;
#   <actor>-tool.png  stewards only: the same grid with 5 tool-use poses (wind-up, overhead, mid-swing, impact, hold),
#                     hands empty because the game draws the tool;
#   portraits-ch<N>.png 4 head-and-shoulders busts in one row, the chapter's actors in slot order.
# Each figure is cut out on its white gaps, pixelized (tools/pixelize.py: majority vote, one palette per actor) at one
# scale per actor, and placed whole in a 42x63 cell with its upper body centred and its feet on one baseline. Cells
# are never sliced at runtime (CD-WF4-03). The 13 cells per direction (perDir 13) are:
#   idle, idle1 <- stand;  walk0..5 <- stride A, stride A, pass, stride B, stride B, pass (the 6-step walk timing
#   plays the 4-pose stride with the contacts held);  use0..4 <- the 5 tool poses (stewards; empty for the others).
NAT_CELL = (42, 63)
NAT_BASE = 59  # bottom row of the feet (with outline) in a cell: the Blender-px sprites' baseline
NAT_DIRS = ('down', 'up', 'left')
NAT_SCALE = 0.17  # the generator draws each figure ~280-305 px tall on a ~6-7 px pseudo-pixel grid: 48-52 art px
WALK_MAP = (1, 1, 2, 3, 3, 4)  # walk0..5 -> walk-sheet column
PORTRAIT_CELL = (48, 64)
# Chapter-batched atlases (W3-S1-13, WF-3 CONTRACT.md 1 and 4): the cast ships as these 8 files, never as loose
# per-actor PNGs, and each is packed on its own (--only) as soon as its chapter's sources exist (ruling 12: an image
# quota stop leaves whole chapters finished). Budgets from the contract; tools/check-pipeline.mjs (atlas_batches)
# enforces them on what ships.
NAT_SHEETS = ('chars-ch1', 'chars-ch2', 'chars-ch3', 'chars-ch4', 'chars-ch5', 'chars-ch6', 'chars-folk', 'portraits')
NAT_BUDGET = {'overworld': 320 * 1024,  # Owner Decisions 181 and 182 (was 240 KB)
              'portraits': 65 * 1024, 'cast': 350 * 1024}  # Owner Decision 182 (was 305 KB)
# The muted L3 commuter sheet (chars-folk, `muted: true`): every colour loses 14% saturation, capped at 42% S, with
# lightness held to 22-78% (outlines ~22% L), the same rule src/js/render/sprites.js muteColor() applies at runtime.
MUTE = {'sat_drop': 0.14, 'max_sat': 0.42, 'min_l': 0.22, 'max_l': 0.78}


def _segments(profile, min_gap, min_len):
    """Runs of non-empty bins in a 1-D projection, split by >= min_gap empty bins; short runs dropped."""
    on = profile > 0
    runs, start, gap = [], None, 0
    for i, v in enumerate(on):
        if v:
            if start is None:
                start = i
            gap = 0
            end = i
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                runs.append((start, end + 1)); start = None
    if start is not None:
        runs.append((start, end + 1))
    return [r for r in runs if r[1] - r[0] >= min_len]


def _keyed(path):
    rgba = np.asarray(Image.open(path).convert('RGBA')).copy()
    if (rgba[..., 3] == 255).all():
        rgba = PZ.key_background(rgba, 28, True)
    return rgba


def cut_grid(path, rows, cols):
    """The figures of a generated sheet as a rows x cols list of RGBA crops (cut on the white gaps)."""
    rgba = _keyed(path)
    a = rgba[..., 3] > 0
    h, w = a.shape
    bands = _segments(a.sum(1), max(4, h // 120), h // 20)
    if len(bands) != rows:
        raise SystemExit(f'{os.path.basename(path)}: found {len(bands)} rows of figures, expected {rows}')
    grid = []
    for y0, y1 in bands:
        segs = _segments(a[y0:y1].sum(0), max(4, w // 150), w // 40)
        if len(segs) != cols:
            raise SystemExit(f'{os.path.basename(path)}: a row has {len(segs)} figures, expected {cols}')
        row = []
        for x0, x1 in segs:
            c = rgba[y0:y1, x0:x1]
            ys, xs = np.where(c[..., 3] > 0)
            row.append(c[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
        grid.append(row)
    return grid


def actor_palette(crops, colors):
    px = np.concatenate([c[..., :3][c[..., 3] > 0] for c in crops])
    rng = np.random.default_rng(3)
    if len(px) > 60000:
        px = px[rng.choice(len(px), 60000, replace=False)]
    return PZ.oklab_to_rgb(PZ.kmeans_palette(PZ.rgb_to_oklab(px), colors))


def pix_figure(crop, scale, pal, line_weight=1.0, smooth=3):
    """One figure at `scale` art px per source px: a 3 px median first (flattens the generator's speckle, so the
    clusters stay clean and the sheets compress within budget), then majority-vote pixelized with dark lines
    favoured, lone pixels absorbed, no added outline (the generated figures carry their own). Returns RGBA."""
    width = max(1, round(crop.shape[1] * scale))
    ix, pal2 = PZ.pixelize(crop, width, pal, len(pal), smooth=smooth, line_weight=line_weight)
    ix = PZ.cleanup(ix)
    return PZ.to_rgba(ix, pal2)


def upper_cx(fig):
    """Centre x of the head and torso (top 55% of the figure), so strides don't swing the body sideways."""
    a = fig[..., 3] > 0
    ys = np.where(a.any(1))[0]
    top = a[ys[0]:ys[0] + max(1, int((ys[-1] - ys[0] + 1) * 0.55))]
    xs = np.where(top)[1]
    return float(xs.mean()) if len(xs) else fig.shape[1] / 2


def place(cell_w, cell_h, fig, base=NAT_BASE):
    out = np.zeros((cell_h, cell_w, 4), np.uint8)
    a = fig[..., 3] > 0
    ys, xs = np.where(a)
    fig = fig[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    fh, fw = fig.shape[:2]
    x0 = int(round(cell_w / 2 - upper_cx(fig)))
    y0 = base + 1 - fh
    if y0 < 0:
        raise SystemExit(f'figure {fw}x{fh} is too tall for the {cell_w}x{cell_h} cell')
    sx0, sx1 = max(0, -x0), min(fw, cell_w - x0)
    region = out[y0:y0 + fh, x0 + sx0:x0 + sx1]
    src = fig[:, sx0:sx1]
    m = src[..., 3] > 0
    region[m] = src[m]
    return out


def native_actor(rec, gen):
    """The 39 cells (3 directions x 13) of one actor as a 63 x (39*42) RGBA strip, plus a report. A steward with a
    `tired` sheet (W4-B27, ruling 17: the tired walk's shoulder sag, which CD-WF3-01 forbids slicing) also returns a
    second strip in the same 13-per-direction layout: its idle and walk cells from the tired walk sheet, its use
    cells empty. It shares the actor's palette and scale, so the sag is the drawn pose and nothing else moves."""
    cw, chh = NAT_CELL
    walk = cut_grid(os.path.join(gen, rec['walk']), 3, 5)
    tool = cut_grid(os.path.join(gen, rec['tool']), 3, 5) if rec.get('tool') else None
    tired = cut_grid(os.path.join(gen, rec['tired']), 3, 5) if rec.get('tired') else None
    crops = [c for r in walk for c in r] + ([c for r in tool for c in r] if tool else []) + ([c for r in tired for c in r] if tired else [])
    pal = actor_palette(crops, rec.get('colors', 16))  # 16 colours an actor: the 7 overworld sheets within the 320 KB budget
    scale = rec.get('scale', NAT_SCALE)  # one scale for every actor: art px per source px
    strip = np.zeros((chh, cw * 39, 4), np.uint8)
    tstrip = np.zeros((chh, cw * 39, 4), np.uint8) if tired else None
    for d in range(3):
        flip = d == 2 and rec.get('flip_side')
        def cellfig(c):
            f = pix_figure(c[:, ::-1] if flip else c, scale, pal)
            return place(cw, chh, f)
        stand = cellfig(walk[d][0])
        frames = [stand, stand] + [cellfig(walk[d][k]) for k in WALK_MAP]
        # NPCs never use a tool, so their use cells stay empty (smaller file; nothing ever draws them)
        frames += [cellfig(tool[d][k]) for k in range(5)] if tool else [np.zeros_like(stand)] * 5
        for k, f in enumerate(frames):
            strip[:, (d * 13 + k) * cw:(d * 13 + k + 1) * cw] = f
        if tired:
            tstand = cellfig(tired[d][0])
            for k, f in enumerate([tstand, tstand] + [cellfig(tired[d][j]) for j in WALK_MAP]):
                tstrip[:, (d * 13 + k) * cw:(d * 13 + k + 1) * cw] = f
    a = strip[..., 3] > 0
    ys = np.where(a.any(1))[0]
    return strip, {'id': rec['id'], 'scale': round(scale, 4), 'top': int(ys[0]), 'bottom': int(ys[-1]), 'tired': tstrip}


def portrait_cells(path, n, pal_colors=32):
    """n busts from one generated row, each pixelized into a 48x64 cell (bottom-aligned, centred)."""
    pw, ph = PORTRAIT_CELL
    rgba = _keyed(path)
    a = rgba[..., 3] > 0
    h, w = a.shape
    segs = _segments(a.sum(0), max(4, w // 150), w // 20)
    if len(segs) != n:
        raise SystemExit(f'{os.path.basename(path)}: found {len(segs)} portraits, expected {n}')
    out = []
    for x0, x1 in segs:
        c = rgba[:, x0:x1]
        ys, xs = np.where(c[..., 3] > 0)
        c = c[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        s = min((pw - 2) / c.shape[1], ph / c.shape[0])
        pal = actor_palette([c], pal_colors)
        f = pix_figure(c, s, pal)
        cell = np.zeros((ph, pw, 4), np.uint8)
        fa = f[..., 3] > 0
        fys, fxs = np.where(fa)
        f = f[fys.min():fys.max() + 1, fxs.min():fxs.max() + 1]
        fh, fw = f.shape[:2]
        y0, x0 = ph - fh, (pw - fw) // 2
        m = f[..., 3] > 0
        cell[y0:y0 + fh, x0:x0 + fw][m] = f[m]
        out.append(cell)
    return out


def mute_l3(rgba):
    """The L3 townsfolk treatment (MUTE) on every opaque pixel, in HSL like muteColor(): returns a new array."""
    out = rgba.copy()
    m = out[..., 3] > 0
    rgb = out[m][:, :3].astype(np.float64) / 255
    mx, mn = rgb.max(1), rgb.min(1)
    l = (mx + mn) / 2
    d = mx - mn
    s = np.where(d > 0, d / np.maximum(1e-9, 1 - np.abs(2 * l - 1)), 0)
    r, g, b = rgb[:, 0], rgb[:, 1], rgb[:, 2]
    h = np.where(d == 0, 0, np.where(mx == r, ((g - b) / np.maximum(d, 1e-9)) % 6,
                 np.where(mx == g, (b - r) / np.maximum(d, 1e-9) + 2, (r - g) / np.maximum(d, 1e-9) + 4))) * 60
    s = np.clip(np.minimum(MUTE['max_sat'], s - MUTE['sat_drop']), 0, 1)
    l = np.clip(l, MUTE['min_l'], MUTE['max_l'])
    c = (1 - np.abs(2 * l - 1)) * s
    x = c * (1 - np.abs((h / 60) % 2 - 1))
    k = l - c / 2
    seg = (h // 60).astype(int) % 6
    z = np.zeros_like(c)
    rr = np.choose(seg, [c, x, z, z, x, c])
    gg = np.choose(seg, [x, c, c, x, z, z])
    bb = np.choose(seg, [z, z, x, c, c, x])
    out[m, :3] = np.clip(np.round(np.stack([rr + k, gg + k, bb + k], 1) * 255), 0, 255).astype(np.uint8)
    return out


def limit_colors(rgba, n=255):
    """Requantize an atlas to <= n colours (OKLab nearest to a k-means palette) so it saves as an indexed PNG."""
    m = rgba[..., 3] > 0
    cols = np.unique(rgba[m][:, :3], axis=0)
    if len(cols) <= n:
        return rgba
    pal = PZ.oklab_to_rgb(PZ.kmeans_palette(PZ.rgb_to_oklab(rgba[m][:, :3]), n))
    return PZ.snap(rgba, pal)


def pack_native(only=None):
    """Pack chars-ch1..6 (and portraits) from art-src/px-gen/chars/ per art-src/px-manifest.json. Refuses (writing
    nothing) when any recorded source is missing, so a checkout without the git-ignored sources can't wipe the
    shipped sheets (CD-WF3-07)."""
    man_path = os.path.join(GAME, 'art-src', 'px-manifest.json')
    pxm = json.load(open(man_path, encoding='utf-8'))
    gen = os.path.join(GAME, 'art-src', 'px-gen', 'chars')
    pool = {**{k: v for k, v in pxm.get('pending', {}).items() if only and k in only}, **pxm['assets']}  # pending: by name only
    sheets = {k: v for k, v in pool.items() if v.get('origin') == 'wave3-atlas' and v.get('packer') == 'pack-chars-px.py'
              and (not only or k in only)}
    unset = [n for n, r in sheets.items() if not (r.get('actors') or r.get('sources'))]
    if unset:
        print('ERROR: refusing to pack: no actors or sources recorded yet for ' + ', '.join(unset) + ' (nothing written)', file=sys.stderr)
        return 1
    need = []
    for name, rec in sheets.items():
        for act in rec.get('actors', []):
            need += [act['walk']] + ([act['tool']] if act.get('tool') else []) + ([act['tired']] if act.get('tired') else [])
        need += rec.get('sources', [])
    missing = [p for p in need if not os.path.exists(os.path.join(gen, p))]
    if missing:
        print('ERROR: refusing to repack: generated sources missing from art-src/px-gen/chars/ (nothing written): ' + ', '.join(missing), file=sys.stderr)
        return 1
    out_dir = os.path.join(GAME, 'assets', 'px', '32')
    pm_path = os.path.join(GAME, 'assets', 'px', 'manifest.json')
    pm = json.load(open(pm_path, encoding='utf-8'))
    mt = pm.setdefault('32', {})
    cw, chh = NAT_CELL
    for name, rec in sorted(sheets.items()):
        if name == 'portraits':
            pw, ph = PORTRAIT_CELL
            cols, rows = rec['grid']
            atlas = np.zeros((ph * rows, pw * cols, 4), np.uint8)
            for ch, src in enumerate(rec['sources']):  # one generated row per chapter: [steward, npc1, npc2, npc3]
                cells = portrait_cells(os.path.join(gen, src), 4)
                for slot, cell in enumerate(cells):
                    r = rows - 1 if slot == 0 else slot - 1  # NPCs in rows 0-2, the stewards' busts in row 3
                    atlas[r * ph:(r + 1) * ph, ch * pw:(ch + 1) * pw] = cell
            atlas = limit_colors(atlas)
            PZ.save_png(atlas, os.path.join(out_dir, name + '.png'))
            mt[name] = {'file': f'px/32/{name}.png', 'w': int(atlas.shape[1]), 'h': int(atlas.shape[0]), 'cell': [pw, ph], 'grid': [cols, rows]}
            print(name, atlas.shape[1], atlas.shape[0], os.path.getsize(os.path.join(out_dir, name + '.png')), 'bytes')
            continue
        rows, tired = [], []
        for act in rec['actors']:
            strip, rep = native_actor(act, gen)
            rows.append(strip)
            if rep['tired'] is not None:
                tired.append(rep['tired'])
            print(name, {k: v for k, v in rep.items() if k != 'tired'})
        # the steward's tired walk goes in the row after the actors (manifest.json tiredRow; nativeCharCrop reads it)
        tired_row = len(rows) if tired else None
        rows += tired
        sheet = np.concatenate(rows, 0)
        if rec.get('muted'):  # the L3 commuter sheet: muted at pack time, so the runtime blits it as is
            sheet = mute_l3(sheet)
        sheet = limit_colors(sheet)
        PZ.save_png(sheet, os.path.join(out_dir, name + '.png'))
        mt[name] = {'file': f'px/32/{name}.png', 'w': int(sheet.shape[1]), 'h': int(sheet.shape[0]), 'cell': [cw, chh], 'perDir': 13, 'rows': len(rows)}
        if tired_row is not None:
            mt[name]['tiredRow'] = tired_row
        # W4-B28 (ruling 17): the commuter sheet's rows per era (actor `ch`); nativeCharCrop picks a passer-by's row
        # from its own chapter's rows, so each era has its own townsfolk
        eras = {}
        for i, act in enumerate(rec['actors']):
            if act.get('ch'):
                eras.setdefault(str(act['ch']), []).append(i)
        if eras:
            mt[name]['eraRows'] = eras
        print(name, sheet.shape[1], sheet.shape[0], os.path.getsize(os.path.join(out_dir, name + '.png')), 'bytes')
    json.dump(pm, open(pm_path, 'w', encoding='utf-8'), indent=1, sort_keys=True)
    bad = [f'{k} {v.get("shipped_w")}x{v.get("shipped_h")} != packed {mt[k]["w"]}x{mt[k]["h"]}' for k, v in sheets.items()
           if (v.get('shipped_w'), v.get('shipped_h')) != (mt[k]['w'], mt[k]['h'])]
    if bad:
        print('NOTE: update shipped_w/shipped_h in art-src/px-manifest.json: ' + '; '.join(bad))
    over = [f'{k} {v / 1024:.1f} KB > {NAT_BUDGET[k] / 1024:.0f} KB' for k, v in atlas_bytes(out_dir).items() if v > NAT_BUDGET[k]]
    if over:
        print('WARNING: over the WF-3 cast budget (tools/check-pipeline.mjs atlas_batches will fail): ' + '; '.join(over), file=sys.stderr)
    return 0


def atlas_bytes(out_dir):
    """Bytes of the packed Wave 3 atlases on disk, by budget: overworld sheets, portraits and the whole cast."""
    size = lambda n: os.path.getsize(os.path.join(out_dir, n + '.png')) if os.path.exists(os.path.join(out_dir, n + '.png')) else 0
    ow = sum(size(n) for n in NAT_SHEETS if n != 'portraits')
    return {'overworld': ow, 'portraits': size('portraits'), 'cast': ow + size('portraits')}


def native_status():
    """Read-only: each chapter batch's state (shipped / pending / unrecorded), its generated sources present or
    missing in art-src/px-gen/chars/, and the bytes left in each budget. Writes nothing."""
    pxm = json.load(open(os.path.join(GAME, 'art-src', 'px-manifest.json'), encoding='utf-8'))
    gen = os.path.join(GAME, 'art-src', 'px-gen', 'chars')
    out_dir = os.path.join(GAME, 'assets', 'px', '32')
    for name in NAT_SHEETS:
        rec = pxm['assets'].get(name) or pxm.get('pending', {}).get(name)
        state = 'unrecorded' if rec is None else 'shipped' if name in pxm['assets'] else 'pending'
        files = []
        for act in (rec or {}).get('actors', []):
            files += [act['walk']] + ([act['tool']] if act.get('tool') else []) + ([act['tired']] if act.get('tired') else [])
        files += (rec or {}).get('sources', [])
        have = [f for f in files if os.path.exists(os.path.join(gen, f))]
        png = os.path.join(out_dir, name + '.png')
        kb = f'{os.path.getsize(png) / 1024:.1f} KB' if os.path.exists(png) else '-'
        who = ', '.join(a['id'] for a in (rec or {}).get('actors', [])) or ('%d rows' % len(files) if files else 'not specified yet')
        print(f'{name:10} {state:10} {kb:>9}  sources {len(have)}/{len(files)}  {who}{"  (muted)" if (rec or {}).get("muted") else ""}')
    used = atlas_bytes(out_dir)
    print('budgets: ' + ', '.join(f'{k} {used[k] / 1024:.1f}/{NAT_BUDGET[k] / 1024:.0f} KB' for k in NAT_BUDGET))
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tile', type=int, default=32, choices=(32,), help='T=32 is the only shipped tier (CD-WF3-04)')
    ap.add_argument('--cell', type=float, default=1.3, help='cell width in tiles (the painted style draws people 1.3 tiles wide)')
    ap.add_argument('--native', action='store_true', help='pack the Wave 3 chapter sheets and portraits from art-src/px-gen/chars (Decision 94)')
    ap.add_argument('--only', nargs='*', help='with --native: only these sheets (e.g. chars-ch2 portraits)')
    ap.add_argument('--status', action='store_true', help='list the 8 chapter-batched Wave 3 atlases, their sources and budgets (read-only)')
    a = ap.parse_args()
    if a.status:
        return native_status()
    if a.native:
        return pack_native(a.only)
    global PREFIX, COLS
    pref, cols = preflight_sources()
    if pref is None:
        return 1
    PREFIX, COLS = pref, cols
    T = a.tile
    cw = round(a.cell * T)
    chh = round(cw * SRC_H / SRC_W)
    out_dir = os.path.join(GAME, 'assets', 'px', str(T))
    os.makedirs(out_dir, exist_ok=True)
    pm_path = os.path.join(GAME, 'assets', 'px', 'manifest.json')
    pm = json.load(open(pm_path, encoding='utf-8')) if os.path.exists(pm_path) else {}
    pm = {k: v for k, v in pm.items() if k == '32'}  # retired 16/24 tiers stay gone
    mt = pm.setdefault(str(T), {})
    for name, img in (('trousers', base_atlas('trousers', cw, chh)), ('dress', base_atlas('dress', cw, chh)), ('overlay', overlay_atlas(cw, chh))):
        f = f'chars-{name}'
        PZ.save_png(img, os.path.join(out_dir, f + '.png'))
        mt[f] = {'file': f'px/{T}/{f}.png', 'w': int(img.shape[1]), 'h': int(img.shape[0]), 'cell': [cw, chh], 'perDir': COLS // 3}
        print(f, img.shape[1], img.shape[0], 'cell', cw, chh)
    json.dump(pm, open(pm_path, 'w', encoding='utf-8'), indent=1, sort_keys=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
