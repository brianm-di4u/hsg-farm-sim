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
