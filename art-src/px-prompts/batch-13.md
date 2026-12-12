# Batch 13: the street hydrant (wave 3, W3-B19, item W3-P-HYD-01)

Owner Decision 152 made the W2-B18 hydrant (repacked from the archived painted source, `eefd160`) an interim exception
to CD-WF3-07 until it is regenerated from an image model. Gemini's built-in generator was unavailable to the W3-B19
fallback, so these prompts went to OpenAI image generation through
`python _game_pipeline/tools/agent_runtime.py image --backend openai` on 2026-11-29 (the first try at 10:47 hit the
usage limit; the two below ran after the 12:05 reset). Each image was looked at before it was packed. The raw source is
`art-src/px-gen/street-hydrant.png` (git-ignored like all `art-src` PNGs). The style reference sent with each prompt
was the shipped `deco-pump` sprite on white, enlarged 8x with nearest-neighbour scaling.

Pack: `python -I tools/pack-px.py --tile 32 --only street-hydrant`. The `art-src/px-manifest.json` record packs it at
`target_w` 14 (16 wide with the outline), pads it to the calibrated 16x22 footprint (`pad_to`, one transparent row on
top; `palette.js` `calibratedProps.hydrantMaxPx`), and `SAT_CAPS` in `tools/pack-px.py` caps its HSL saturation at
45% at pack time. Its `origin` is `px-gen` again.

The README's style block was sent first in both prompts, with "filling about 85% of the height" in place of "of the
width".

1. First image (not shipped): it packed to 16x23, one row over the 16x22 footprint, because the subject was about
   0.67 times as wide as tall.

   > Subject: a single 1955 small-town American cast-iron street fire hydrant, standing on a sidewalk corner of Central
   > Avenue in Hot Springs, Arkansas. It is drawn as a small world prop that will be shown only about 16 pixels wide and
   > 22 pixels tall in the game, so use big, chunky, simple shapes with very few details. Squat and sturdy, about 0.7
   > times as wide as it is tall: a round domed bonnet with a small pentagonal operating nut on top, a slightly wider
   > rim under the bonnet, a stout cylindrical barrel, two short side hose outlets with round caps sticking out left and
   > right, one larger round pumper outlet cap facing the viewer, and a flared round base flange. Painted a weathered,
   > muted brick red (dusty and slightly faded, not a bright saturated fire-engine red), with the caps and the bonnet's
   > nut in the same muted red or a dull grey metal. Shading: warm highlights on the upper left, cool dark maroon shadow
   > on the right. No chain, no water, no puddle, no grass, no curb, no ground around it; the base sits at the bottom of
   > the subject on a straight horizontal line.

2. `street-hydrant.png` (shipped, reference: `deco-pump`), packed at 16x21 and padded to 16x22, for the Ch 5 Central
   Avenue corners (`painted.js` `STREET_PROPS`). The same prompt with two changes: "about 0.75 times as wide as it is
   tall (squatter than a usual hydrant, so that it fits a box 16 pixels wide and 22 pixels tall)" and "with a very
   short, low pentagonal operating nut on top".
