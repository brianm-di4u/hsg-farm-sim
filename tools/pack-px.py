#!/usr/bin/env python3
"""Pack the pixel-art asset set for one tile size from art-src/.

    python -I tools/pack-px.py [--tile 32] [--only name1,name2] [--group bld-] [--allow-painted-fallback]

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
RETIRED = {'icon-seedsack', 'prop-bench', 'prop-pump', 'street-car26b'}
TIERS = (32,)  # the only shipped pixel tier (CD-WF3-04)
# Inventory icons (W3-P-N02, CD-WF3-05): packed for the UI, never at world-drop or overlay widths from
# art-src/px-sizes.json. Each icon is sized so its longest side is at most ICON_MAX art px (outline included), so the
# 32 px DOM icon boxes (object-fit: contain) show every icon whole at exactly 1:1, with no squash, stretch or mixels.
ICON_MAX = 32
# Pixel-only images (no painted counterpart): generated sources in art-src/px-gen/, width in tiles.
EXTRA = {'prop-springbox': 0.85, 'prop-springdisplay': 1.15, 'prop-pool': 2.3,
         # loop 7 farm and shore dressing (batch-10)
         'deco-stump': 0.8, 'deco-rocks': 0.9, 'deco-logs': 1.3, 'deco-bush': 0.9, 'deco-flowers': 0.9, 'deco-barrow': 1.0,
         'deco-plow': 1.2, 'deco-reeds': 0.75, 'deco-rowboat': 1.7, 'deco-milkcans': 0.65}  # character atlases: the character pipeline renders these natively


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


def snow_variant(rgba):
    """A building with snow on its roof: in the roof zone (the top 46% of the sprite, where the three-quarter view puts
    the roof) every pixel that isn't outline-dark or a lit window takes one of three snow shades by its lightness,
    and the first opaque pixel of each column (the ridge or eave line) is the brightest."""
    out = rgba.copy()
    h = rgba.shape[0]
    a = rgba[..., 3] > 0
    lab = PZ.rgb_to_oklab(rgba[..., :3].reshape(-1, 3).astype(np.float64)).reshape(h, -1, 3)
    L, chroma = lab[..., 0], np.hypot(lab[..., 1], lab[..., 2])
    warm = (lab[..., 1] > 0.02) & (lab[..., 2] > 0.06) & (chroma > 0.09) & (L > 0.55)  # lit windows stay
    zone = np.zeros_like(a)
    zone[: int(h * 0.46)] = True
    m = a & zone & (L > 0.22) & ~warm
    shade = np.where(L > 0.62, 0, np.where(L > 0.42, 1, 2))
    out[m, :3] = SNOW[shade[m]]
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
    return out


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
    return data.get('assets', {})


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

    items = {k: v for k, v in man.items() if k not in RETIRED}
    for name, wt in EXTRA.items():
        items.setdefault(name, {'file': None})
        DEFAULT_W[name] = wt
    for name, rec in px_man.items():
        if rec.get('packer') == 'pack-chars-px.py' or name.startswith(SKIP):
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
            out = PZ.run(src, args)
        PZ.save_png(out, os.path.join(out_dir, name + '.png'))
        mt[name] = {'file': f'px/{T}/{name}.png', 'w': int(out.shape[1]), 'h': int(out.shape[0])}
        done += 1
        if name.startswith('bld-'):  # the snow-day variant: snow lying on the roof (no pixel readback at runtime)
            sv = snow_variant(out)
            PZ.save_png(sv, os.path.join(out_dir, name + '-snow.png'))
            mt[name + '-snow'] = {'file': f'px/{T}/{name}-snow.png', 'w': int(sv.shape[1]), 'h': int(sv.shape[0])}
    json.dump(pm, open(pm_path, 'w', encoding='utf-8'), indent=1, sort_keys=True)
    if any(name.startswith('tex-') for name, _ in selected):
        write_inline(T)
    total = sum(os.path.getsize(os.path.join(out_dir, f)) for f in os.listdir(out_dir))
    print(json.dumps({'tile': T, 'packed': done, 'skipped (no size)': skipped, 'bytes': total}))
    return 0


if __name__ == '__main__':
    sys.exit(main())
