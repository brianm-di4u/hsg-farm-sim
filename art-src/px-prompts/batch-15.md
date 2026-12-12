# Batch 15: the Chapter 4-6 steward sheets (W4-B27, Owner Decision 164)

Generated on 2026-11-30 through the pipeline's image route
(`python _game_pipeline/tools/agent_runtime.py image --size 1536x1024 --ref <the steward's walk sheet>`). Gemini's
generator was tried first and reported its usage limit, so the route used its OpenAI fallback, as W3-B18 did. Every
image was looked at before it was packed. The raw sources sit in `art-src/px-gen/chars/` (git-ignored like all
`art-src` PNGs; a copy is kept under `_game_pipeline/runs/hsg-farm-sim/wf-7/art-W4-B27/raw-sources/`).

All characters are fictional. No real people, students or minors are depicted.

**What was made:** the six images W3-B18's image quota left unmade for the stewards, one chapter at a time (ruling 12):

| Chapter | Tool-pose sheet | Tired-walk sheet |
|---|---|---|
| 4 (Ray Vale) | `player4-tool.png` | `player4-tired.png` |
| 5 (June Vale) | `player5-tool.png` | `player5-tired.png` |
| 6 (Sam Vale) | `player6-tool.png` | `player6-tired.png` |

The walk sheets of all twelve Chapter 4-6 people were already made by W3-B18 (`batch-12.md`) and are used as they are.

**Packing:** `python -I tools/pack-chars-px.py --native --only chars-ch4` (then `chars-ch5`, `chars-ch6`), exactly as
W3-B18 packed Chapters 1-3: each figure cut out on the white gaps, pixelized with one 16-colour palette per actor at
0.17 art px per source px, placed whole in a 42x63 cell with the feet on row 59. The tired-walk sheet shares the
steward's palette and scale, and goes in a fifth row after the four actors (`manifest.json` `tiredRow: 4`): idle and
walk cells from the tired sheet in the usual 13-per-direction layout, its tool cells empty. The game draws that row
while the player walks tired (energy 15 or less), so the shoulder sag is drawn into whole cells rather than sliced
(CD-WF3-01; ruling 17, W4-S1-14).

**The owner sees the sheets before they ship (Decision 94, ruling 8):** contact sheets are in
`_game_pipeline/runs/hsg-farm-sim/wf-7/art-W4-B27/`.

## Tool-pose sheets (`player<N>-tool.png`)

The prompt is `batch-12.md`'s tool-pose prompt, word for word: *Match the reference sprite sheet's character and style
exactly (same pixel size, outline, shading, proportions, figure height and outfit).* + the style block + the tool-pose
layout + *The character (fictional): ...* with the steward's line from `batch-12.md` (Chapters 4, 5 and 6). Reference:
the steward's own walk sheet.

## Tired-walk sheets (`player<N>-tired.png`)

> Match the reference sprite sheet's character and style exactly (same pixel size, outline, shading, proportions,
> figure height and outfit). [style block from `batch-12.md`]
>
> Layout: a landscape sprite sheet with exactly 3 rows and 5 columns, 15 full-body figures of the SAME character (the
> same character as the reference sheet, same outfit and colours), all at the same size and scale, evenly spaced with
> wide white gaps so that no two figures touch or overlap. Row 1 (top): front view, facing the viewer. Row 2 (middle):
> back view, facing away from the viewer. Row 3 (bottom): side profile facing LEFT (the face and toes point to the left
> edge of the image). The character is worn out after a long day of farm work: in every figure the shoulders sag down
> and slightly forward (visibly lower and more rounded than in the reference sheet), the head is tipped a little forward
> and down, the back is slightly hunched and the arms hang loose and heavy. Column 1: standing still, tired, arms
> hanging limp at the sides. Columns 2 to 5: a slow, heavy 4-frame walk cycle with short shuffling steps: column 2 the
> left foot steps forward and the right arm swings a little forward; column 3 the passing pose, legs together under the
> body; column 4 the right foot steps forward and the left arm swings a little forward; column 5 the passing pose
> again. The arms swing only a little. In each row the feet of every figure sit on the same baseline. The hands are
> empty: no tools, no bags, nothing held.
>
> The character (fictional): [the steward's line from `batch-12.md`]

Reference: the steward's own walk sheet.

The Chapter 1-3 stewards (owner-approved, Decision 160) have no tired-walk row; their sheets are unchanged.
