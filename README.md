# Valley of Vapors: Through the Ages

Farming and life sim across the town's eras, in 16-bit-style pixel art. Part of **Hot Springs Games**, an
open-source (MIT) collection of browser games set in Hot Springs, Arkansas. The game ships as a self-contained
`index.html`: pixel art and the pixel fonts (`assets/fonts.css`) are packed into `assets/`, sound is synthesized with
WebAudio, and nothing loads from the network.

The collection's other sim, Woodland Gardens Keeper, lives in
[hsg-garden-sim](https://github.com/brianm-di4u/hsg-garden-sim). It began as this game, so both repositories
share history up to 29 October 2026.

All games in the collection are original designs. Real places, schools and businesses appear as setting and
history only; no logos are reproduced and nothing implies endorsement. School rosters are fictional.

## Play

Open `index.html` in a browser, or serve the folder (`python -m http.server 8765`) and open http://127.0.0.1:8765/.

## Develop

```bash
npm run setup   # installs Playwright and Chromium for the test harness
npm run build   # rebuilds index.html from src/ (edit src/, not index.html)
npm test        # runs tests/*.test.mjs; screenshots land in screenshots/
HS_QUERY=style=pixel npm test   # the same suite with the pixel style forced on
python -I tools/pack-px.py --tile 32 --only vista-1   # safely repacks one painted-origin asset from art-src/painted/
```

### Pixel art repacking and raw sources

`art-src/px-manifest.json` records every shipped `T=32` asset's source origin (`px-gen`, `painted`, `wave3-atlas`, or
`blender`), target width, outline mode and `key_holes` policy (`bld-*` defaults to `false`, with `bld-radio` `true`).

- **Single-asset repacking:** `painted`-origin sprites (`vista-1..6`, `icon-*`) can be repacked individually from
  committed `art-src/painted/*.webp` with `python -I tools/pack-px.py --tile 32 --only <name>`.
- **`art-src/painted/` is a read-only archive:** the retired painted style's pictures, kept only as pack sources for
  those `painted`-origin sprites. Nothing at runtime reads them, and the game has no painted style any more: the
  painted-only drawing paths (`composeCell`, the downscale and tint in `scaled()`, `snowy()`, the 45% see-through) were
  removed in W3-S5-12. Pixel art (`assets/px/32/`) and the Simple vector art (`?art=0`, `src/js/render/art.js`) are the
  two styles. Don't edit or add files there.
- **Non-destructive guard:** `tools/pack-px.py` refuses to overwrite any `px-gen` asset from retired
  `art-src/painted/*.webp` or drop pixel-only `EXTRA` props when `art-src/px-gen/<name>.png` is missing. To force a
  single-asset painted fallback intentionally, pass `--only <name> --allow-painted-fallback`.
- **Full repacks and character atlases:** raw PNG sources (`art-src/px-gen/*.png` and Blender layer renders
  `art-src/chars2-{trousers,dress,overlay}.png`) are git-ignored (`.gitignore`) and archived outside this repo (in the
  Hot Springs Games workspace `reference/` / archive when available). Restore those raw PNGs into `art-src/` (or
  re-render `art-src/blender/characters-px.py`) before running a full `python -I tools/pack-px.py --tile 32` or
  `python -I tools/pack-chars-px.py --tile 32`.
- **Wave 3 character sheets (Owner Decision 94):** the named people's pixel sheets `chars-ch<N>.png` and the portrait
  atlas `portraits.png` are packed by `python -I tools/pack-chars-px.py --native [--only <name>]` from generated
  sources in `art-src/px-gen/chars/` (git-ignored; prompts in `art-src/px-prompts/batch-12.md`), per their
  `wave3-atlas` records in `art-src/px-manifest.json`. It refuses, writing nothing, when a recorded source is missing.
  Records under `pending` are sheets whose sources are not all made yet; they ship once packed and moved into `assets`.
- **Chapter-batched cast atlases (W3-S1-13):** the cast ships as 8 atlases, never loose per-actor PNGs: `chars-ch1..6`
  (4 actors each: the Vale steward in slot 0, the chapter's three people in slots 1-3), `chars-folk` (the muted L3
  commuters, packed with `muted: true`: -14% saturation, <= 42% S, 22-78% L, the runtime `muteColor()` rule) and
  `portraits` (48x64 busts, a column per chapter). Each packs on its own with `--native --only <name>` as soon as its
  chapter's sources exist, so an image-quota stop leaves whole chapters done. `python -I tools/pack-chars-px.py
  --status` lists each batch, its sources and the budgets (read-only); `node tools/check-pipeline.mjs --only
  atlas_batches` checks the records against the roster and the WF-3 budgets (overworld sheets <= 320 KB together and
  the cast <= 350 KB, Owner Decisions 181 and 182; portraits <= 65 KB). Chapters 1-3 ship (Owner Decision 160) and W4-B27 ships Chapters 4-6
  (Decision 164; prompts in `art-src/px-prompts/batch-15.md`); W4-B28 ships `portraits` and `chars-folk`
  (prompts in `art-src/px-prompts/batch-16.md`). The commuter sheet has rows per era: each look's actor record names
  its chapter (`ch`), `manifest.json` `eraRows` lists each chapter's rows, and a passer-by draws only its own era's rows. A steward's actor record may name a `tired` walk sheet: it packs as a fifth row after the four actors
  (`manifest.json` `tiredRow`), drawn whole while the player walks tired (ruling 17; Chapters 4-6 have one). The runtime loads only the current chapter's sheet first
  (`wantChapter`). Bridges, docks, rails, pools and quarry pits are code-drawn pixel kits baked into the terrain chunks
  (W3-S3-12, W3-S2-04), so they cost no file request and need no overlay atlas.
- **Strip parents (Owner Decision 153):** `deco-rocks` and `deco-bush` are packed but never drawn at runtime; they are
  only cells of the derived `rock-v`, `bush-v` and `bush-v-snow` strips. Their packed PNGs live in `art-src/px-parents/`
  (committed, not shipped; records under `strip_parents` in `art-src/px-manifest.json`), and `pack-px.py` reads them
  there when it rebuilds the strips (`--derived`).
- **Tree and cabin variety (W6-S4-06):** `--derived` also builds the tree strips `tree-oak-{sp,su,fa,wi}-v`,
  `tree-oak-wi-snow-v`, `tree-pine-v` and `tree-pine-snow-v` (the approved sprite first, then `REMAPS` recolours of it:
  other greens or autumn colours, grey bark; same silhouette and size) and `bld-hut-b`, the weathered remap of the Ch 1
  cabin that Ezra's home wears beside hut2's. `painted.treeSprite` draws cell `(2x + y) % cells` per tile.
- **Terrain tones (W6-S4-07):** `TEX_TONES` in `pack-px.py` recolours a packed texture after pixelizing, one new colour
  per old colour: `tex-soil-wet` takes `soil-wet-deep`, so watered soil reads about 3:1 darker than dry tilled soil (its
  `art-src/px-manifest.json` record carries `"tone"`).
- **Snow-day buildings (Owner Decision 150):** every `bld-*` sprite has a roof outline under `roof_outlines` in
  `art-src/px-manifest.json` ("in" polygons minus "out" polygons for chimneys, gable faces, dormer fronts, towers and
  signs; the `-b`/`-c` remaps use their parent's). `python -I tools/pack-px.py --snow [--only <names>]` rewrites the
  `bld-*-snow` variants from the packed summer sprites with snow inside that outline only; the summer sprites are not
  touched. Every pack that writes a snow variant uses the same outline and refuses a building without one.

Design docs: `PRD.md`, `MECHANICS.md`, `DEV-PLAN.md`, `REPORT.md`, `VISUAL-PLAN-PX.md` and `VISUAL-REPORT.md`
(the pixel-art campaign, its scores and the judge's backlog), and `reviews/` (the review-loop protocol, rubric
and every loop's critiques). `VISUAL-PLAN.md` is the earlier painted-art plan.

## History

The pixel-art campaign (1 November 2026) ran in the offline monorepo and was replayed here commit by commit on
top of the split commit it grew from. A painted-art fix pass made in this repository on 29 October is not part of
this line. It survives in hsg-garden-sim's history (`eda8488`).

## Paths outside this repo

The game, its build and its tests use files inside this repo. The tools below can also use shared material from the Hot
Springs Games workspace (`reference/`, `research/`, or a sibling checkout in `repos/`). They find the workspace through the
`HSG_WORKSPACE` environment variable; when it is unset, the workspace is this repo's grandparent, which is right when the
repo sits at `<workspace>/repos/<repo>`. When the workspace copy is not there, each tool falls back to a path in this repo or
skips that step with a message.

- `tools/review-prep.mjs`: benchmark screenshots from `reference/benchmarks/farming-sims/`, else `benchmarks/` here.

## Vendored from the collection

This repo was split out of the original Hot Springs Games monorepo (kept offline), which holds the full research
corpus, `LESSONS.md` and the session brief. Copies kept here so the game builds and tests on its own:

- `shared/test-harness/`: the Playwright screenshot test runner (`run.mjs`, `art-pack.mjs`, `sheets.mjs`, `gallery.mjs`).
- `shared/tools/inline.mjs`: bundles `src/` into the single-file `index.html`, trimming the bundled script's comments and
  whitespace (W4-B26; `--no-trim` builds it untrimmed) and linking `assets/fonts.css` rather than inlining it.
- `shared/data/trivia-questions.json`: snapshot of the audited trivia bank (`data/questions.json` in [hsg-trivia](https://github.com/brianm-di4u/hsg-trivia)), read by the fact-check tools.
- `research/`: `history-timeline.md` comes from the collection's shared research corpus.

Older docs in this repo refer to monorepo paths such as `games/farm-sim/` and `shared/...`; here the game
folder is the repo root.

## License

MIT (see `LICENSE`). Third-party code in `vendor/` keeps its own license.
