# Batch 16: the portrait atlas and the townsfolk sheet (W4-B28, Owner Decision 164)

Generated on 2026-11-30 through the pipeline's image route (`python _game_pipeline/tools/agent_runtime.py image
--backend openai --size 1536x1024 --ref ...`). Gemini's generator was at its usage limit all day, so every image came
from the OpenAI fallback, as for W3-B18 and W4-B27. Every image was looked at before it was packed. The raw sources sit
in `art-src/px-gen/chars/` (git-ignored like all `art-src` PNGs). A copy is kept under
`_game_pipeline/runs/hsg-farm-sim/wf-7/art-W4-B28/raw-sources/`, with the exact prompt files in `../prompts/`
(`make_prompts.py` writes them from `batch-12.md`).

All characters are fictional. No real people, students or minors are depicted.

**The owner sees the art before it ships (Decision 94, ruling 8):** contact sheets and in-game captures are in
`_game_pipeline/runs/hsg-farm-sim/wf-7/art-W4-B28/`.

## Portrait rows (`portraits-ch1..6.png`)

The prompt is `batch-12.md`'s portrait-row prompt, word for word, then *The reference images are the four
characters' overworld sprite sheets, in the same order as the portraits. All four are fictional.* and one line per
bust, *Portrait N (from left): <the character's line from batch-12.md>*, in slot order (steward first).

- **References:** the chapter's four walk sheets (`<actor>-walk.png`) in the same order.
- **Packing:** `python -I tools/pack-chars-px.py --native --only portraits`.
  - Each bust is cut out on its white gap and pixelized into a 48x64 cell (bottom-aligned, centred, 32 colours a
    bust), then the atlas is requantized to one indexed palette.
  - The three named people go in rows 0-2 of the chapter's column and the steward in row 3.
- **Result:** `assets/px/32/portraits.png`, 288x256, 29.8 KB (budget 65 KB).

## Townsfolk walk sheets (`folk<ch><a|b>-walk.png`)

Two plain passers-by per chapter with a town street (Chapters 2-6; Chapter 1 has none), one man and one woman, dressed
for the era and kept clear of each chapter's steward and named people. The prompt is `batch-12.md`'s walk-sheet
prompt: its reference line (*Match the reference sprite sheet's style exactly: ... but draw a different character.*),
the style block and the walk-sheet layout, word for word, then *The character (fictional): <line below>*.
Reference: `player2-walk.png`, as for every `batch-12.md` walk sheet after the first two.

- `folk2a` (1871): a plain townsman, light tan skin, short brown hair, a low-crowned dull brown felt hat, a faded tan
  cotton shirt, a plain grey wool waistcoat, dark brown trousers, worn dark boots.
- `folk2b` (1871): a plain townswoman, fair skin, dark brown hair in a low bun, a faded blue-grey calico long dress, a
  small pale shawl, no hat, dark shoes.
- `folk3a` (1886): a plain townsman, medium brown skin, short black hair, a dull grey bowler hat, a dark olive-brown
  sack coat over a cream shirt, grey striped trousers, black shoes.
- `folk3b` (1886): a plain townswoman, light peach skin, auburn hair pinned up, a small dusty-rose straw hat, a dull
  sage-green Victorian walking dress, dark shoes.
- `folk4a` (1931): a plain townsman, fair skin, short brown hair, a grey-brown tweed newsboy cap, a faded blue work
  shirt, a brown knit vest, grey baggy trousers, brown shoes.
- `folk4b` (1931): a plain townswoman, medium brown skin, a dark wavy bob, a dull plum cloche hat, a faded slate-blue
  short-sleeved day dress, a thin belt, tan shoes.
- `folk5a` (1955): a plain townsman, light tan skin, short brown hair, bareheaded, a faded light-grey short-sleeved
  shirt with thin brown stripes, khaki trousers, brown loafers.
- `folk5b` (1955): a plain townswoman, warm brown skin, short dark curled hair, bareheaded, a dull lavender
  short-sleeved blouse, a full knee-length grey skirt, white socks, dark flat shoes.
- `folk6a` (2026): a plain townsman, medium tan skin, short dark hair, bareheaded, a heather-grey t-shirt, a dull
  olive zip jacket worn open, khaki shorts, grey sneakers.
- `folk6b` (2026): a plain townswoman, fair skin, shoulder-length light brown hair, bareheaded, a dusty-blue hooded
  sweatshirt, dark grey leggings, white sneakers.

**Packing:** `python -I tools/pack-chars-px.py --native --only chars-folk` packs each walk sheet like a named person's:
cut on the white gaps, 16 colours a look, 0.17 art px per source px, whole 42x63 cells with the feet on row 59, the use
cells empty. The whole sheet is then muted (the L3 rule: -14% saturation, <= 42% S, 22-78% L). Each look's actor
record names its chapter (`ch`), and the packer writes the rows of each chapter to `manifest.json` `eraRows`. A
passer-by draws only its own chapter's rows (`look.era`), its looks taken in turn (ruling 17).
