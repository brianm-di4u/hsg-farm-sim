# Batch 14: the livestock strips and the Garden tiller icon (wave 4, W4-B11, items W3-S1-05 and W3-S3-07)

Generated on 2026-11-30 with OpenAI image generation through
`python _game_pipeline/tools/agent_runtime.py image --backend openai` (the batch ran as the Opus fallback, which has no
Gemini image tool). Each image was looked at before it was packed. The raw sources are `art-src/px-gen/animal-cow.png`,
`animal-goat.png`, `animal-hen.png` and `icon-tiller.png` (git-ignored like all `art-src` PNGs). The style reference
sent with each prompt was the shipped sprite it replaces (or, for the tiller, the shipped `icon-hoe` and `icon-jug`)
on white, enlarged 8x with nearest-neighbour scaling. One image per asset; none was regenerated.

**Pack:** `python -I tools/pack-px.py --tile 32 --only animal-cow,animal-goat,animal-hen,icon-tiller`.
- The animals' `art-src/px-manifest.json` records carry `"frames": 2`: `pack_frames()` finds the two frames on the
  sheet (column runs split at the white band), packs both at one scale (frame 0 at `target_w`) with one palette, crops
  them to the same rows so the feet share a baseline, centres each on its body's centre of mass, and writes a 2-cell
  strip (`manifest.json` `cell` / `cells`). Cell 0 stands, cell 1 is the step. The goat's `target_w` went from 34 to
  31 so the new, longer-horned goat keeps the old 32 px height (35x32 cells).
- The tiller packs like every inventory icon (`pack_icon`): longest side 32 px (W3-P-N02, CD-WF5-04). The work order
  asked for 34x38; the locked WF-3 contract caps `icon-*` at 32 px, and a 34x38 icon would be scaled by a fraction
  in the 32 px slot, so it ships at 32x32.

## Style block (sent first in the three animal prompts)

> 16-bit SNES-era pixel art for a top-down farming game set in the Hot Springs valley, Arkansas. Light from the upper
> left. A limited palette with hue-shifted shading: cool shadows, warm highlights. Flat colour clusters, with no
> gradients, no painterly texture and no noise. A clean dark outline around the silhouette. Chunky, readable shapes,
> drawn so that every art pixel is a clearly visible square block of the same size. Match the style of the reference
> image exactly: same pixel size, outline weight, shading, colours and level of detail. A plain flat pure-white
> background (#FFFFFF) filling the whole image, nothing else in the frame. No text, no letters, no logos, no frame, no
> ground, no grass, no ground shadow.

## Layout block (cow and goat; the hen's says "hen", "about 60%" and describes its own step)

> Layout: a sprite sheet of exactly TWO animation frames of the same animal, side by side in the left half and the
> right half of a wide landscape image, with a wide empty band of plain white between them and around them. Each frame
> is centred in its half and fills about 75% of the half's width. Both frames show the animal at exactly the same size
> and scale, facing right, seen from the side (a three-quarter side view like a 16-bit farming game), with the feet of
> both frames standing on the same straight horizontal baseline at the same height. Everything that is not part of the
> motion is identical between the two frames: same colours, same markings, same body shape and outline. Left frame:
> standing still, all four legs straight down, head level, tail hanging. Right frame: the walking step of the same
> animal: the near front leg and the far hind leg lifted and bent forward, the other two legs angled back, the head
> dipped one step lower and the tail swung out a little.

Hen: "Left frame: standing still on both yellow legs, head up. Right frame: the walking step of the same hen: one
yellow leg lifted and bent forward, the body tipped slightly forward and the head bobbed one step lower and further
forward."

## Subjects (1536x1024)

1. `animal-cow.png` (packed 2 x 56x34): "a gentle tan-and-fawn Jersey-type family milk cow on an Arkansas farm, like
   the reference sprite: soft fawn-brown coat with a darker brown face and shoulders, a cream muzzle and a cream
   underbelly and udder, short pale horns, dark hooves, a thin tail with a dark tuft. It will be shown only about 50
   pixels wide and 33 pixels tall in the game, so use big, chunky, simple shapes with very few details, and keep the
   legs thick enough to read at that size."
2. `animal-goat.png` (packed 2 x 35x32): "a small cream-white farm goat on an Arkansas farm, like the reference sprite:
   cream-white coat with warm beige shading, two short backward-curving dark horns, a small dark beard, dark hooves, a
   short upturned tail, a dark eye. It will be shown only about 34 pixels wide and 32 pixels tall ..." (the goat's
   standing frame has "tail up").
3. `animal-hen.png` (packed 2 x 23x24): "a plump red-brown farm hen on an Arkansas farm, like the reference sprite:
   rust-red and brown feathers with darker brown wing and tail feathers, a small red comb and wattle, a short yellow
   beak, yellow legs and feet, a dark eye. It will be shown only about 20 pixels wide and 24 pixels tall ..."

## The Garden tiller icon (1024x1024)

4. `icon-tiller.png` (packed 32x32), Chapters 5-6 slot 1 (`data.js` `toolDisplay`):

   > 16-bit SNES-era pixel art inventory icon for a farming game, like the two reference icons (a hoe and a watering
   > can). [The style block, with "the subject centred and filling about 85% of the height" and "no brand names".]
   > Subject: a single 1950s walk-behind rotary garden tiller, a small mechanised garden cultivator of mid-century
   > America, shown as one compact tool icon at a three-quarter view from the front left: a rounded engine-and-gearbox
   > body painted a slightly weathered tomato red, a small grey steel engine and fuel tank on top of it with a round
   > black fuel cap, a curved steel shield over a set of star-shaped steel rotary tines at the bottom (the tines clearly
   > visible as a row of bent steel blades), and a pair of long steel handlebars rising from the body up and back
   > towards the upper right of the icon, ending in black rubber grips. Steel parts are cool grey with a bright
   > highlight; the red has warm highlights and dark maroon shadow. The icon will be shown only about 30 pixels tall in
   > the game, so use big, chunky, simple shapes with very few details: the red body, the grey tank, the tines and the
   > handlebars must each read at that size. Roughly as wide as it is tall.
