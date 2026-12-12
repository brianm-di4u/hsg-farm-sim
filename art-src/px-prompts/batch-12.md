# Batch 12: the Wave 3 pixel character sheets (W3-B18, Owner Decision 94)

Generated on 2026-11-29 with OpenAI image generation through the Codex CLI
(`python _game_pipeline/tools/agent_runtime.py image --backend openai --size 1536x1024`), because Gemini's generator was
in its usage-limit cooldown. Every image was looked at before it was packed. The raw sources sit in
`art-src/px-gen/chars/` (git-ignored like all `art-src` PNGs). `python -I tools/pack-chars-px.py --native` packs them
from the `art-src/px-manifest.json` records (origin `wave3-atlas`): each figure is cut out on the white gaps, pixelized
with one 16-colour palette per actor at 0.17 art px per source px (48-52 art px tall; Amos 0.178), and placed whole in
a 42x63 cell with the feet on row 59. **The owner sees the atlas before it ships (Decision 94):** contact sheets are in
`_game_pipeline/runs/hsg-farm-sim/wf-7/art-W3-B18/`.

All characters are fictional. No real people, students or minors are depicted.

**Process:** Caleb Vale's walk sheet and Ada Vale's were generated first without a reference; Caleb's was the cleanest
and became the style reference (`--ref`) for the other 22 walk sheets. Each steward's tool sheet used that steward's own
walk sheet as its reference. Each chapter's portrait row used the chapter's four walk sheets as references, in slot order.

**Status (2026-11-29):** all 24 walk sheets and the Ch 1-3 stewards' tool sheets were made. The OpenAI usage limit was
reached before the Ch 4-6 stewards' tool sheets (`player4/5/6-tool.png`) and the six portrait rows
(`portraits-ch1..6.png`) were made, so `chars-ch4..6` and `portraits` wait in `px-manifest.json` `pending`. Their
prompts are below, ready to run.

## Style block (sent with every sprite sheet)

> 16-bit SNES-era pixel art character sprite sheet for a top-down farming RPG set in the Hot Springs valley, Arkansas. Cute chibi proportions like classic 16-bit farming games: a big head that is about 40 percent of the figure's height (about two and a half heads tall), a short body and short limbs, but clearly readable shoulders, hands and feet. Drawn as true low-resolution pixel art: each figure is only about 28 art pixels wide and 50 art pixels tall, and every art pixel is a clearly visible square block of the same size. A limited palette with hue-shifted shading (cool shadows, warm highlights), flat colour clusters, no gradients, no anti-aliasing, no dithering noise, no painterly texture. A clean dark 1-pixel outline around each figure. Simple small dark eyes with no white glints, a tiny mouth, light from the upper left. A plain flat pure-white background (#FFFFFF) filling the whole image. No text, no letters, no numbers, no labels, no grid lines, no frames or boxes, no ground and no shadows under the feet.

## Walk sheet layout (`<actor>-walk.png`)

> Layout: a landscape sprite sheet with exactly 3 rows and 5 columns, 15 full-body figures of the SAME character, all at the same size and scale, evenly spaced with wide white gaps so that no two figures touch or overlap. Row 1 (top): front view, facing the viewer. Row 2 (middle): back view, facing away from the viewer. Row 3 (bottom): side profile facing LEFT (the face and toes point to the left edge of the image). Column 1: standing still, arms relaxed at the sides. Columns 2 to 5: a smooth 4-frame walk cycle: column 2 the left foot steps forward and the right arm swings forward; column 3 the passing pose, legs together under the body; column 4 the right foot steps forward and the left arm swings forward; column 5 the passing pose again. In each row the feet of every figure sit on the same baseline. The hands are empty: no tools, no bags, nothing held.

For every sheet after the first two the prompt began: *Match the reference sprite sheet's style exactly: the same pixel size, outline weight, shading, chibi proportions, head size, figure height, spacing and the same 3-row by 5-column layout, but draw a different character.* (reference: `player2-walk.png`).

## Tool-pose sheet layout (`<steward>-tool.png`, reference: the steward's walk sheet)

> Match the reference sprite sheet's character and style exactly (same pixel size, outline, shading, proportions, figure height and outfit). [style block]
>
> Layout: a landscape sprite sheet with exactly 3 rows and 5 columns, 15 full-body figures of the SAME character (the same character as the reference sheet, same outfit and colours), all at the same size and scale, evenly spaced with wide white gaps so no two figures touch. Row 1 (top): front view, facing the viewer. Row 2 (middle): back view, facing away. Row 3 (bottom): side profile facing LEFT. The columns are the poses of using a farm tool, but THE TOOL IS NOT DRAWN: the hands are empty fists, the game draws the tool separately. Column 1: wind-up, both fists together raised above and slightly behind the head, back arched, on the toes. Column 2: both arms stretched straight up overhead, fists together. Column 3: mid-swing, both fists together swinging down in front of the chest, body leaning forward. Column 4: impact, knees bent in a slight crouch, both fists together low in front of the body near the knees. Column 5: holding, standing upright, both fists together held forward at waist height as if gripping a handle. The arms stay clear of the hat and face. No tools, no hoes, no sticks, no watering cans, no objects of any kind in the hands.

## Characters (appended as *The character (fictional): ...*)

### Chapter 1

- `player1` (walk sheet made; tool sheet made): Ada Vale, a young woman homesteader in 1807 frontier Arkansas. Medium tan skin. Chestnut-brown hair in a neat side bun. A long homespun russet-brown dress with rolled-up sleeves and a pleated hem that swings when she walks, a pale cream yoke collar over the shoulders, a cream bib apron on the front tied at the back in a big cream bow that is clearly visible in the back view, sturdy dark brown boots peeking out under the hem.
- `josiah` (walk sheet made): Josiah Crane, an older trapper and fishing guide in 1807 Arkansas. Light peach skin. A raccoon-fur cap with a striped ringed raccoon tail hanging down the back of the head (visible in side and back views), a full bushy silver-grey beard that covers his chin and stops above the chest, a moss-green fringed buckskin tunic with fringe on the sleeves, brown buckskin trousers, brown moccasin boots.
- `margaux` (walk sheet made): Margaux Delacroix, a woman river trader in 1807 Arkansas. Medium tan skin, dark brown hair visible at the hairline. A crimson-terracotta cloth headscarf tied with a knot on one side, sitting above the brow, a river-navy shawl over the shoulders, a long dark plum-brown skirt, a small brass belt pouch at the waist, dark shoes.
- `ezra` (walk sheet made): Ezra Pell, a frail older gentleman health seeker taking the hot spring waters in 1807. Fair skin, grey-white hair. A pale oatmeal wide-brimmed travel hat, a long ivory linen coat with a shawl collar, grey trousers, black shoes, a tall carved hickory walking cane held upright in his right hand (the cane is the only thing he holds).

### Chapter 2

- `player2` (walk sheet made; tool sheet made): Caleb Vale, a young man farmer in 1871 Arkansas. Medium tan skin, dark hair. A wide, low-crowned, weathered brown slouch hat with a soft brim, an oxide-red plaid work shirt with the sleeves showing, a dark brown leather vest over it, slate-grey trousers, dark brown boots.
- `corinna` (walk sheet made): Corinna Bell, a woman boardinghouse keeper in 1871. Light peach skin, auburn-brown hair under the bonnet. A compact plum-trimmed tan Victorian day bonnet that is open around the face, a mulberry-purple long-sleeved blouse, a cream apron on the front, a long pleated plum skirt, dark shoes.
- `amos` (walk sheet made): Amos Thorne, a stagecoach driver in 1871. Warm brown skin. A tall, high-crowned, flat-topped dusty brown coachman's hat with a dark leather band (much taller than an ordinary hat), a short jet-black beard, a bright crimson neckerchief at the throat, a long charcoal-brown duster coat, dark trousers, black boots.
- `lucius` (walk sheet made): Lucius Greer, a druggist and bottler in 1871. Fair skin. Bareheaded with neatly swept silver-brown hair, small round brass spectacles, a bright cream knee-length apothecary coat over a dark charcoal waistcoat, dark trousers, black shoes.

### Chapter 3

- `player3` (walk sheet made; tool sheet made): Nora Vale, a young woman grower in 1886 Arkansas. Medium tan skin, brown hair. A cream Victorian sunbonnet that is open around the face (the eyes and brow are clearly visible) with a cobalt-blue ribbon tied at the nape, a cobalt-blue long-sleeved bodice, a ruffled cream apron, a long pleated navy skirt, dark boots.
- `duval` (walk sheet made): Augustin Duval, the head chef of a grand hotel in 1886. Light peach skin, dark brown hair. A tall pleated white chef's toque, a white double-breasted chef's jacket with two rows of buttons, a small crimson neckerchief, a dark brown mustache, black-and-white checked trousers, black shoes.
- `hattie` (walk sheet made): Hattie Coleman, a woman bath attendant on Bathhouse Row in 1886. Deep brown skin with a clear friendly face, black hair. A small starched white pleated cap perched on top of her head, a slate-blue long-sleeved uniform dress, a crisp white bib apron, dark shoes.
- `walt` (walk sheet made): Walt Brennan, a baseball club trainer in 1886. Fair skin, ginger hair, a ginger mustache. A small round navy pillbox baseball cap with a short brim, a cream flannel baseball jersey with navy piping, navy knickerbocker trousers, long navy socks, black shoes.

### Chapter 4

- `player4` (walk sheet made; tool sheet pending): Ray Vale, a young man truck farmer in 1931. Medium tan skin, black hair. A pinched charcoal-grey fedora with a gold hat band, a brick-red work shirt with the sleeves rolled up, dark suspenders, indigo trousers, brown work boots.
- `ora` (walk sheet made): Ora Fenwick, a woman who runs a tourist court in 1931. Fair skin. Blonde chin-length 1930s finger-wave bobbed hair, an emerald-green gingham dress with a knee-length skirt, a cream apron, brown shoes.
- `sal` (walk sheet made): Sal Romano, a club croupier in 1931 (night work). Light peach skin, slicked black hair. A charcoal fedora with a silver band, a crisp white shirt with white collar and white cuffs showing, a black tuxedo vest, a crimson bow tie, black trousers, black shoes.
- `june` (walk sheet made): June Talley, a woman radio announcer in 1931. Warm brown skin. An auburn curled 1930s bob, a marigold-yellow Art Deco dress with a navy collar trim, knee length, dark shoes.

### Chapter 5

- `player5` (walk sheet made; tool sheet pending): June Vale, a young woman grower in 1955. Medium tan skin. Brunette hair in a high ponytail with short front bangs, a coral-red ribbon bow tied at the ponytail that peeks out above the head in the front view, a turquoise short-sleeved camp shirt, charcoal cuffed pedal-pusher trousers, white sneakers.
- `lorraine` (walk sheet made): Lorraine Pace, a woman who owns a motor hotel in 1955. Fair skin. Platinum blonde 1950s bouffant hair with a flip, a rose-pink belted swing dress with a full skirt, a white pearl collar, pink shoes.
- `ambry` (walk sheet made): Dr. Nell Ambry, a woman scientist and animal trainer in 1955. Warm brown skin. A dark curled bob, tortoiseshell spectacles, a mustard-gold short-sleeved field shirt, charcoal slacks, brown shoes.
- `rusty` (walk sheet made): Rusty Cole, a man farmer in 1955. Light peach skin, copper-red hair. A high-crowned tan straw hat, cobalt-blue denim bib overalls with brass buckles on the straps, a light blue chambray shirt with the sleeves showing, brown work boots.

### Chapter 6

- `player6` (walk sheet made; tool sheet pending): Sam Vale, a young regenerative farmer in 2026. Medium tan skin, dark hair. A lake-blue baseball cap with a pale visor, a marigold-orange flannel shirt worn open over a cream t-shirt, indigo jeans, brown trail boots.
- `priya` (walk sheet made): Priya Natarajan, a woman craft brewer in a restored bathhouse in 2026. Warm brown skin. A thick long dark ponytail that drapes over one shoulder (visible from the front, side and back), a waxed brown leather brewer's apron over a terracotta t-shirt, dark jeans, tall black rubber boots.
- `marcus` (walk sheet made): Marcus Bell, a man who manages the farmers' market in 2026. Deep brown skin, short black hair, a neat goatee. A teal baseball cap with a small cream emblem, a crisp teal polo shirt with a lanyard around the neck, dark grey trousers, dark shoes.
- `jo` (walk sheet made): Jo Tanaka, a bathtub-race team captain in 2026. Light peach skin, short black hair. A marigold-yellow open-face racing helmet with a white stripe (the face is clearly visible), a plum athletic jersey with white stripes on the sleeves, dark track pants, bright white-and-plum sneakers.

## Portrait rows (`portraits-ch<N>.png`, pending)

> 16-bit SNES-era pixel art character portraits for the dialogue box of a farming RPG set in the Hot Springs valley, Arkansas, matching the reference sprite sheets' characters exactly (same faces, hair, hats, outfits and colours). A landscape image with exactly 4 portraits side by side in one row, evenly spaced with wide white gaps between them. Each portrait is a head-and-shoulders bust in a tall 3:4 frame shape, facing the viewer at a slight three-quarter angle, the head filling the upper two thirds, the shoulders and chest cut off by the bottom edge of the image. Drawn as true low-resolution pixel art: each portrait is only about 48 art pixels wide and 64 art pixels tall, every art pixel a clearly visible square block of the same size. Friendly expressive faces with clear dark eyes and eyebrows (no white glints), a visible mouth and nose, a limited palette with hue-shifted shading (cool shadows, warm highlights), flat colour clusters, no gradients, no anti-aliasing, a clean dark 1-pixel outline, light from the upper left. A plain flat pure-white background (#FFFFFF) behind and between the busts: no frames, no borders, no boxes, no text, no letters, no name plates.

Followed by: *The reference images are the four characters' overworld sprite sheets, in the same order as the portraits. All four are fictional.* and one line per portrait, *Portrait N (from left): <character text above>*, in slot order (steward first). `pack-chars-px.py` puts the three named people in rows 0-2 of the chapter's column of `portraits.png` (48x64 cells, 6 columns x 4 rows) and the steward's bust in row 3.
