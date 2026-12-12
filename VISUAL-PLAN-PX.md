# Valley of Vapors — 16-bit pixel-art campaign

Goal: replace the painted look (`VISUAL-PLAN.md`, `VISUAL-REPORT.md`: 44/80) with classic 16-bit pixel art,
detailed as far as the performance budget allows. Decisions are grounded in how shipped games made them, and the
work runs as a loop of development → blind adversarial review → refinement (`reviews/PROTOCOL.md`).
Constraints: free tools and data only; the game stays playable on desktop and phones.

**Decisions (user, 2026-11-01):**
- The loops run autonomously and stop when every gate passes or after 2 loops in a row without a new best total.
- Pixel replaces painted. Painted stays behind a flag during the campaign for A/B comparison, then is removed. The "Simple" vector fallback stays.
- Credited free CC-BY-SA/GPL art (e.g. LPC) may ship.

## Root cause of the earlier rejection, and the fix
The painted pass rejected pixel art because image generators keep a style but not a pixel grid. So no shipped pixel
comes straight from a generator. Everything goes through deterministic pack-time tools onto one grid:
- `tools/pixelize.py`:
  - key the background;
  - recover the grid or set the target width;
  - quantize in OKLab, then majority-vote each art pixel;
  - binary alpha;
  - median flattening of painted texture;
  - a bounded selective outline (one shade per palette entry);
  - a shared palette per sprite sheet.
- `tools/pack-px.py`: every image at exactly the size the game draws it. Sizes come from the drawn-size survey `tools/px-sizes.mjs`. Images are written as lossless PNG to `assets/px/<T>/`.
- `tools/pack-chars-px.py`: Blender layer renders → a joint layer+shade label map → majority vote to the native cell. Eyes and mouth are weighted up so faces survive. Each (layer, shade) becomes a binary mask row, which the game fills with a hue-shifted ramp (`sprites.js` `ramp()` and `skinRamp()`, held to fixed OKLab lightness steps since W3-S1-08), plus a 1-px outline.

Readback of loaded images is impossible under file://, so all pixel processing happens at pack time. Runtime pixel work uses only canvases made in code.

## Renderer (`?style=pixel`, Settings → Graphics → Pixel)
- The world draws into a low-res canvas: `R.u = T` canvas px per tile (always 32; the 16 / 24 A/B tiers were retired in wave 2, W3-S4-02). It is scaled up by a whole number `k` of device px with `image-rendering: pixelated`.
- `R.ts` stays CSS px per tile, so the tests and touch input are unchanged.
- The camera is snapped to art pixels and locked to the player's pixel while following.
- Every `drawImage` lands on whole pixels.
- The night overlay is drawn at the same resolution.
- Snow flakes are 1–2 px squares and blob shadows are hard-edged.

## Gates
- **Hard gates:** both test suites green; pixel integrity (`tools/shots-gpu.mjs`); performance budget (`research/pixel-budget.md`, provisional below).
- **Scored:** 8 categories, each gated at 7 (authenticity at 6): `reviews/RUBRIC.md`.

**Provisional performance budget** (until the Phase 2 ladder replaces it):

| Profile | Requirement |
|---|---|
| Desktop GPU | ≥ 58 fps |
| SwiftShader | ≥ 55 fps and < 8 ms script (`perf.test`) |
| Phone 390×844@3, 4× CPU throttle | ≥ 30 fps, worst frame ≤ 50 ms |
| Phone, 6× throttle | ≥ 24 fps |
| Everywhere | heap < 40 MB; pixel assets ≤ 4 MB |

## Phases
- **R:** research (`research/pixel-tradeoffs.md`, benchmarks, `research/refs/`, LPC survey). Runs in a separate session.
- **0:** review tooling, adapted from games/football v3: `reviews/`, `tools/review-*.mjs`, `shots-gpu.mjs`, `perf-gpu.mjs`.
- **1:** pixel render core. Steps:
  1. virtual canvas and snapped camera (done);
  2. pixel assets drawn at native size (done);
  3. pixel characters (done, first pass);
  4. crisp terrain masks;
  5. dithered / banded light modes;
  6. bitmap font;
  7. pixel UI.
- **2:** the complexity ladder (`tools/perf-ladder.mjs`) and the tier study (16×32 … 48×64 characters), which fix `research/pixel-budget.md`.
- **3:** asset pipelines and a vertical slice: Codex generation in a pixel-friendly style → pixelizer; a Blender rework of the characters; LPC bases as an alternate path.
- **4:** autonomous review loops.

## Pivots
(Logged here whenever the wall protocol in `reviews/PROTOCOL.md` changes the plan.)

- **2026-11-01, after loop 1 (critics 39.5 and 40.5; baseline 33): the art source changes from the painted pictures to
  images generated as pixel art.**
  - **Evidence:** both critics' top gap was the painted texture surviving the pixelizer (speckle, thousands of colours).
  - **Pilot (`art-src/px-pilot/`):** Codex produced a bathhouse, springs props, a soaking pool and a tufa tile with the prompt
    "16-bit SNES-era pixel art, three-quarter top-down, light from the upper left, limited hue-shifted palette, flat
    clusters, dark outline, white background". The results are flat-cluster pixel art with clean outlines, at a drawn
    pitch of about 5 px (about 47 art px per tile for a 5-tile building).
  - **Comparison:** pixelized, the pilot is clean at 16 px/tile and holds twice the detail at 32 px/tile; the painted
    source stays muddy at either size.
  - **New pipeline:** Codex generates pixel art → `pixelize.py` → `pack-px.py`. The generated sources keep every tier open.
  - **Prompts:** recorded in `art-src/px-prompts/`.

- **2026-11-01, after loop 2 (45.5): the default tile tier changes from 16 to 32 art px per tile.**
  - **Evidence: a blind A/B tier study** (`reviews/tier-study/brief.md`).
    - The same nine captures were rendered at 16 and 32 px per tile, with the two sides randomized per image.
    - Two independent panelists judged them: a Claude subagent and Codex.
    - Both preferred the 32 px side: 8 of 9 images and 9 of 9.
    - Mean scores (16 → 32 px): pixel 6.2 → 7.3 and 5.5 → 6.9; characters 5.7 → 6.3 and 5.1 → 5.8; environment 6.3 → 7.5 and 6.2 → 7.5; readability 7.0 → 6.8 and 6.4 → 6.8.
  - **Root cause:** generated pixel art is drawn at a pitch of about 47 art px per tile. Reducing it to 16 px/tile erases thin structure: wagon spokes, window bars, faces. At 32 px the reduction is only about 1.5×.
  - **Performance:** at 32 px (`benchmarks/perf-t32.json`) desktop runs 320–1090 fps and the 6× phone 74–116 fps (p95 ≤ 50 ms). The 4× phone snow town measured p95 85 ms once; it is re-measured in loop 3.
  - **Risk both panelists named:** bitmap labels shrink with the finer grid. Code-drawn pixel elements (signs, name tags, badges, fences, weather) now scale by a whole-number `PX.S` (2 at 32 px), so they keep their screen size.
  - **Retired (wave 2, W3-S4-02 / CD-WF3-04):** the `?tile=16|24` A/B tiers and their `assets/px/16/` and `24/` sets no longer ship. The research table's "T16 default" is overruled by this measurement, as its own text allows.

## Status (2026-11-01)

The campaign stopped after loop 8 under the stop rule (best 50.5/80 at loop 6; loops 7 and 8 scored 50.0 and
49.5). Pixel art is now the only art style. The painted set moved to `art-src/painted/` as pack sources, and the
Simple vector fallback stays. Results, gaps and process notes: `VISUAL-REPORT.md`, pixel-art campaign section.
Since W3-S5-12 (wave 4) `art-src/painted/` is a read-only archive and the runtime has no painted branches left: the
128x192 `composeCell` people, the multi-step downscale and colour tint in `scaled()`, `snowy()` roofs and the 45%
see-through are gone, since only the T=32 pixel set ever loads (W3-S4-02). The Simple vector art (`?art=0`) is untouched.

---

## WF-2 Locked Concept Constraints & Safe-Framing Bible (Wave 2)

### 1. Short-Edge Camera & Mobile Safe-Framing Bounds (`W2-S3-09`, `CD-WF2-08`, `CD-WF6-03`)
- **Responsive Mobile Gate**: Both `resize()` and `resizePixel()` (`src/js/render/scene.js`) compute `shortSide = Math.min(R.cssW, R.cssH)` and set `R.mobile = R.cssW < 700 || shortSide < 520`.
- **Landscape Phone Scale (`844×390`)**: Selects `32–36 CSS px/tile` (`32 px/tile` in Pixel mode = `12.19` vertical tiles; `34 px/tile` in Simple mode = `11.47` vertical tiles), keeping `R.offsetY = 0` and preserving `1×1.5`-tile chibi scale `>= 30×45 CSS px` (`CD-WF6-03`). Coordinates with WF-5's `@media (max-height: 500px)` single-row `#hud` and side-flanked `108 px` `#pad` / `54–62 px` `#abtns` around the `44 px` `#hotbar`.
- **Portrait Phone Safe-Framing (`390×844`)**: Sets `R.offsetY = -R.cssH * 0.1` so Day-1 focal landmarks — cabin door `(4, 13)`, garden gate `(4, 14)`, Ada `(4.5, 14.9)`, target tile `(4, 15)`, staked `3×2` starter bed `(3..5, 17..18)`, east path `y=13`, and west Cold Spring spur `x=1` — sit cleanly inside the unobstructed center window between `#hud.bottom` and `#touch.top` (exported via `scene.SAFE_FRAME` / `scene.safeFrame()`).

### 2. 5-Layer Visual Contrast Budget & 5-Semantic Dual-Encoding Ledger (`W2-S1-06`, `hsar-web` #6)
Exported canonically as `CONTRAST_LAYERS`, `SEMANTIC_ACCENTS`, and `PROTECTED_SPIKES` in `src/js/render/palette.js` (and re-exported by `src/js/render/scene.js`):

| Layer | Scope | Value (HSL L) | Saturation Cap | Outline & Lighting Ceiling |
|---|---|---:|---:|---|
| **L1 Focal Actors & States** | Player, named NPCs, ripe/wilted crops, fishing ripples, target brackets, quest bubbles, active door beacons | `12%–96%` (actors `>= 42%` midtone anchor) | `<= 85%` (semantic accents only) | Crisp `1 art-px` dark outline (`L <= 18%`); `>= 30×45 CSS px` phone chibi scale (`CD-WF6-03`). |
| **L2 Interactive Props & Active Doors** | `bin`, `trough`, `chest`, `hut`, `stand`, `fund`, signs, Class A `store`/`tradeCamp`/Ch 2 `mill`, outcrops, crystals, rocks, blocking tufts | `18%–86%` | `<= 62%` | `1 art-px` outline + contact shadow; Class A active fascia + trade bracket + mat + open-hours lantern (`#484E56 CLOSED` after hours). |
| **L3 Backdrop Facades & Townsfolk** | Passive Bathhouse Row & town facades, houses, render-only `townsfolk()`, street/yard props | `24%–78%` | `<= 42%` (Ch 5 hydrant `<= 45%`) | Passive Class B facades wear calm bronze/slate plaques; `townsfolk()` muted (`-14% S`, `20%–25% L` outline) and banned from cloning the active protagonist shirt hue. |
| **L4 Ground & Areas of Rest** | `tex-grass`, `FIELD` mown rows, roads, plazas, tufa, creek/lake water | `30%–66%` | `<= 36%` | Zero dark-outlined `scatter()` in `FIELD`, `x<24`, lake banks, or snow; Ch 2–6 `fieldRows()` headland `0.24` / stripe `0.13` alpha; `waterFx()` sparkle alpha `<= 0.35`. |
| **L5 Atmosphere & UI Framing** | `nightfx`, `todTint`, fog banks, weather, era 9-slice HUD/modals | Night capped `75%`; fog `1.8`-tile player pocket | Washes `<= 28%` alpha | Preserve `vista-1..6` and 6 era 9-slice frames (`CD-WF6-04`); WCAG `>= 4.5:1` text contrast. Era tint, hour curve, weather washes, night, lamps, neon, water and shadow values all live in `palette.js` `MAT_LIGHT` (W3-S2-06); the vista edge vignette is drawn in 9 whole-art-pixel bands, not a smooth gradient. |

- **5-Semantic Dual-Encoding Accents (Zero Color-Only Cues)**:
  1. **Opportunity** (`#F4C542` / `#1A1612`): unseen `'!'` / met `'…'` bubbles, fishing bite `'!'`, `9×9 art-px` gold ring+star ripe badge, `5/5` golden farmhouse door beacon (`!S.finished`).
  2. **Ready / Valid** (`#7EE88A` / `#142618`): time-gated deliverable `'✓'`, open hearts-goal `'♥'` cue, valid target bracket.
  3. **Thermal & Water** (`#58E0FF` / `#1C4A5C`): concentric 2-ring pixel fishing-ripple hotspots, south-rim watered-soil glints + lower-corner droplet in the tile's front 2 art px (below the crop base, so stage-3/4 crops never cover them; W2-S2-07), soak basin.
  4. **Warning / Wilt / Refusal** (`#E85A3A` / `#C8AE74`): slumped dry-stalk wilted crop + `'x'`, amber-`'x'` non-field hoe bracket, low-energy & 7-day wilt warnings.
  5. **Active Commerce vs Heritage** (`#FFF2C2`/`#E8B84A` vs `#484E56` closed / `#7B7468` heritage): Class A storefront fascia + bracket + lantern vs Class B recessed bronze Bathhouse Row plaque.
- **Protected Creative Spikes (`CD-WF6-04`, `CD-WF2-04`)**: `1931` Deco neon (`CLUB #FF4A6A` active `19:00–01:00`, `COURT #4FD8FF`, `RADIO #FFB040`), `1955` Kodachrome Drive-In/Motor Hotel (`#3FBFB5` / `#F26B5B`, removed from passive Bathhouse Row signboards), `vista-1..6.png`, and all six era-material 9-slice HUD borders (`stitch`, `grain`, `bead`, `double`, `chrome`, `led`). Pixel `body.hc` high-contrast CSS enforcement hands off cleanly to `WF-5` (`W6-S5-06`).

### 3. Pre-Pen Thematic Constraints & Six Two-Tone Silhouette Gate (`W2-S2-01`, `G02-P01`, `G02-P03`)
Exported canonically as `SILHOUETTE_GATE` in `src/js/render/palette.js` (with `painted.js` `propSprite()` already auto-switching to dedicated `prop-hut`, `prop-stand`, and `prop-fund` sprites when WF-3 ships them):

- **Five Non-Overlapping Thematic Handoff Briefs (WF-3 / WF-1)**:
  1. **1807 Arkansas Settler Cabin (`WF-3 W3-S3-01`)**: Rectangular notched-log / split-shake gable cabin (`prop-hut.png <= 62×54` / `<= 2` tiles for placed rental huts; 5-tile `bld-hut.png` for Ch 1 town `ezraHome`/`hut2`), replacing circular stone-and-thatch yurts and Southwestern doorway curtains.
  2. **Maurice Restoration Kiosk Podium (`WF-3 W3-S3-02`)**: Grounded civic kiosk podium (`prop-fund.png 44×46`) replacing the floating-coin donation crate at `(36, 12)` in Ch 6 (`painted.js` drops the legacy `icon-coin` composite automatically once `prop-fund` ships).
  3. **Stone-Curbed Cold Spring Basin (`WF-3 W3-S3-03`)**: Dedicated `prop-coldspring.png` stone bottling basin at `(8..9, 3)` from Ch 2+.
  4. **Calibrated Street Hydrant & Vehicles (`WF-3 W3-S3-02`)**: Knee-high muted `street-hydrant.png` (`16×22`, `<= 45% S`) and calibrated `TOWN_DECO` vehicles (`~82×42`) preserving AC34 `1×1.5`-tile chibi scale (`>= 30×45 CSS px`, `CD-WF6-03`).
  5. **Ch 5–6 Garden Tiller Parity (`WF-1 W1-S5-03` / `WF-3 W3-S3-12`)**: Distinct `"Garden tiller"` label and dedicated `icon-tiller.png` icon replacing the 1807 wooden hoe identity in Ch 5–6.
- **Six Mandatory Monochrome/Grayscale Silhouette Checks**: (1) pitched split-shake 1807 cabin vs dome/yurt; (2) 3-class town building signifiers (Class A bracket/mat/lantern vs Class B recessed plaque vs Class C unlabeled); (3) outline = physicality (`1 art-px` dark outline + shadow on blockers; outline-free snow-gated ground decals per `CD-WF2-05`); (4) monochrome crop lifecycle (dark-outlined gold ring+star ripe badge exempt from `seeThrough()`, slumped dry-stalk + `'x'` wilted silhouette, south-rim watered droplet); (5) Wave 3 cast headwear/clothing silhouettes + Ada `>= 42% L` rear contrast anchor (`OQ-WF6-01`); (6) wayfinding crossroads signposts at `(21, 14)`, `(38, 12)`, `(36, 26)` and Cold Spring basin at `(8..9, 3)`.

### 4. Narrow 4-Pillar Mood Board & Single-Dialect `T=32` Pixel Style Fence (`W2-S2-02`, `CD-WF2-03`, `W5-S2-01`)
Exported canonically as `STYLE_FENCE` in `src/js/render/palette.js`:
- **4 Locked Style Pillars**: (1) hard-edged 16-bit postcard `T=32` pixel craft (flat hue-shifted clusters, selective `1-px` outlines, `4×4` Bayer lighting); (2) six-epoch Hot Springs materiality (`1807`–`2026`); (3) Checkerboard Areas of Rest; (4) protected `vista-1..6.png` panoramas and all six era-material 9-slice UI frames (`CD-WF6-04`).
- **Single-Dialect Pixel Closed Door (`CD-WF2-03`)**: Default Pixel mode bans smooth radial gradients (`terrain.js` Ch 1–2 springs -> handed to `WF-3 W3-S2-04`), untextured flat vector overlays (`scene.js` bridges/docks/rails -> handed to `WF-3 W3-S2-04` / `W3-S3-12`), blackletter / `Micro 5` display headings (`Jacquard 12`, `Jacquarda Bastarda 9`, `Micro 5` retired from `:root.px` in `main.css`), `Vapors Pixel` faux-bold (`font-weight: 400` preserved on body text while `.px b` / `.px strong` use real bundled `Pixelify Sans` `700` and `#h-quest b` uses bundled `Silkscreen` `700`), and smooth `Georgia, serif` wipe banner text (`main.js` `drawWipe()` now renders a stepped target-era pixel strip in bundled `Silkscreen` + `Vapors Pixel`, zero new downloads per `CD-WF0-03`). Dropping the 12 unused WOFF2 files from `tools/build-fonts.mjs` and updating `tools/check-file-url.mjs` remains scoped cleanly to `WF-3 W3-S4-02` (`W2-B14`).
