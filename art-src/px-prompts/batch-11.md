# Batch 11: environment storytelling and human scale (wave 2, W2-B18)

Generated on 2026-11-28 with OpenAI image generation through the Codex CLI
(`python _game_pipeline/tools/agent_runtime.py image --backend openai`), because Gemini's built-in generator was in
its usage-limit cooldown. Each image was looked at before it was packed. The raw sources sit in `art-src/px-gen/<name>.png`
(git-ignored like all `art-src` PNGs), and `tools/pack-px.py --only <name>` packs them at T=32 from the
`art-src/px-manifest.json` record. The README's style block was sent first in every prompt, and the building rules were
added for the two `bld-*` items. Each prompt also had a style reference image: a shipped T=32 sprite on white, enlarged
4x (6x for the cars) with nearest-neighbour scaling.

## W3-S3-01: the 1807 cabins and the 1886 brick farmhouse

1. `bld-hut.png` (reference: `bld-cabin`), packed at 162x101, 5 tiles wide, for Ch 1 `ezraHome` and `hut2`:
   An 1807 Arkansas frontier single-pen log cabin, one of the plain rental cabins at the hot springs. One room. Walls of
   round, bark-stripped pine logs laid horizontally, with saddle-notched corners whose log ends stick out past the walls,
   and pale tan clay chinking between the logs. A low side-gabled roof of rough, uneven split-oak shakes (riven
   clapboards) held down by long weight poles. A chimney of fieldstone at the bottom and mud-plastered sticks above,
   against the left gable end. A plain vertical-plank door at the horizontal centre of the facade, one small window
   opening closed by a plank shutter (no glass), a flat stone as a doorstep. Plainer, lower and cruder than the reference
   cabin: no porch, no columns, no glazed windows. Absolutely no thatch, no round or domed roof, no stone wall base, no
   rug, blanket or curtain over the door, no Southwestern or Native American motifs. A wide building, about 1.5 times as
   wide as it is tall.
2. `prop-hut.png` (reference: `bld-cabin`), packed at 58x49, for the player-placed rental hut (`PROP_IMG.hut`):
   A tiny 1807 frontier one-room log hut that a farmer rents to spa visitors, drawn as a small world prop that will be
   shown only about 60 pixels wide, so use big, chunky, simple shapes. Nearly square in outline (about 1.1 times as wide
   as tall). Walls of a few thick round notched logs with log ends sticking out at the corners and pale clay chinking, a
   steep side-gabled roof of rough split-wood shakes, a small stick-and-mud chimney on the right side, a plain plank door
   at the horizontal centre of the front. No porch, no glass windows, no thatch, no round roof, no rug or curtain, no
   ground around it; the base is a straight horizontal line at the bottom.
3. `bld-farm-brick.png` (reference: `bld-house3`), packed at 194x117, 6 tiles wide, for the Ch 3 brick farmhouse
   (`snow_zone` 0.35, because the roof fills only the top third):
   An 1886 Garland County, Arkansas red-brick farmhouse that local masons have just built: a two-storey side-gabled
   I-house, wide and shallow, about 1.75 times as wide as it is tall. Every wall is clearly red-orange brick laid in
   running bond, with fine pale mortar lines and a darker brick band at the floor line. A brick chimney rising at each
   gable end. Tall narrow double-hung windows with white-painted wooden frames and stone lintels and sills, two on each
   side of the centre on each floor. A one-storey front porch across the centre third with turned white wooden posts, a
   small railing and a grey shingled hip roof, a panelled front door with a transom window at the horizontal centre. A
   dark grey wood-shingle main roof. It must read unmistakably as brick from a distance. No log walls, no wooden siding
   or clapboard, no open breezeway or dogtrot, no gap or hole through the middle of the house, no lawn or path around it.

## W3-S3-02: human-scale props

4. `prop-stand.png` (reference: `deco-barrels`), packed at 56x50, for the placed roadside stand:
   A roadside farm produce stand, a world prop about 1.75 game tiles wide (a game character is 1 tile wide and 1.5 tiles
   tall), so it must look human-scale and sturdy, not a toy. A long wooden plank counter on four thick legs at a person's
   waist height, two corner posts holding a slanted roof of wooden shingles just above head height, wooden crates and
   woven baskets of red tomatoes, yellow corn, orange squash and green greens on the counter, a small blank wooden board
   leaning against one leg (no writing). Slightly wider than tall, about 1.1 : 1. Base is a straight horizontal line at
   the bottom, no ground around it.
5. `prop-fund.png` (reference: `deco-barrels`), packed at 44x48, for the Ch 6 Maurice restoration fund box. The first try
   was a chest-high podium that would have stood taller than a person at 44 px wide, so it was asked again lower and broader:
   A small civic donation kiosk on a downtown sidewalk for the restoration fund of a historic 1915 bathhouse, drawn as a
   world prop about 1.4 game tiles wide (a game character is 1 tile wide and 1.5 tiles tall), so it is low and broad,
   only about waist to chest high on a person: a wide, low plinth of cream-coloured cast stone with a moulded base and
   cap, standing firmly on the ground, and on top of it a broad dark green painted wooden collection chest with a brass
   coin slot in its lid, brass corner trim and a small blank brass plaque on the front (blank, no writing, no numbers),
   with a shallow copper-green pitched lid. Elegant early-1900s Bathhouse Row heritage style, grounded and solid. Its
   outline is about as wide as it is tall (1 : 1.05), clearly wider and lower than a mailbox or a podium. No floating
   coins, no text, no ground around it.
6. `lamp-post-oil.png` (reference: `prop-springbox`), packed at 13x61, for the Ch 3 (1886) street lamp posts:
   An 1880s small-town street oil lamp post: a tall, slender, dark green painted wooden post on a small square base, a
   short iron crossbar near the top for the lamplighter's ladder, and on top a four-sided glass kerosene lantern with a
   warm yellow flame inside and a dark iron pyramid cap with a small finial. Taller than a person. A thin vertical subject
   about 3.5 times as tall as it is wide, centred, filling about 85% of the image height. No gas fittings, no electric
   bulbs, no ground around it.
7. Parked town cars, each packed at 82 px wide (`target_w` 80): `street-car55a.png`, `street-car55b.png`,
   `street-car26a.png`, `street-sedan31.png`, `street-coupe31.png`. The reference was the shipped 66 px sprite of the
   same car, enlarged 6x, so the model, colour and angle stay the same:
   Redraw exactly the parked car in the reference image (`<a 1955 two-tone turquoise and white hardtop sedan | a 1955
   coral-red and cream two-tone station wagon | a modern 2020s light steel-blue compact hatchback | a 1931 dark green
   four-door sedan with spoked wheels, running boards and separate fenders | a 1931 deep red two-door coupe with spoked
   wheels, running boards and separate fenders>` seen from the side and slightly above, facing left), same model, same
   colours, same angle and proportions, as a clean pixel-art sprite with a little more detail. It will be packed about 80
   pixels wide, so keep the shapes chunky and the wheels round and readable. About `<1.8-2.1>` times as wide as tall.
   No ground, no shadow, no driver (and for the hatchback: no badges or plates with text).

`street-hydrant` was not generated. It is repacked from its archived painted source at 16x22
(`--only street-hydrant --allow-painted-fallback`, `target_w` 14), and its <= 45% S cap is still applied at pack time.

## W3-S3-03: the Cold Spring basin

8. `prop-coldspring.png` (reference: `prop-springbox`), packed at 68x34, for the walled Cold Spring on the north ridge
   (Ch 2 on):
   A cold mountain spring that settlers walled up as a stone basin for bottling water, in the wooded north ridge of the
   Hot Springs valley: a low rectangular basin with walls of rough grey fieldstone and dark flat slate capstones, filled
   with clear, cool blue-green water, a short hollowed log spout at the back wall pouring a thin stream into it, a few
   green ferns and some moss on the stones. Seen three-quarter from above, wider than tall, about 1.8 : 1. Cool colours,
   no steam. No bottles with labels, no text, no ground around it; the base is a straight line at the bottom.
