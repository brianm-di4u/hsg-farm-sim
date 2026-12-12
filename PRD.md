# Valley of Vapors: Through the Ages — PRD

## 1. Vision
An original top-down farming and life sim on one piece of land in the Hot Springs valley, played across
six chapters from 1807 to 2026. Each chapter is a new generation of the fictional Vale family on the same
creek-bottom farm beside Gulpha Creek. The valley is redrawn in each era's palette; the town grows from
health-seeker huts to Bathhouse Row to a restored national-park downtown; crops, tools, buyers and
neighbors change with it. Every chapter ends with a short, sourced history card.

> **Unified Soul Statement (`G11-P01`):** *One Gulpha Creek homestead, six generations of the Vale family,
> 219 years of real Hot Springs history—where every tool swing, crop window, neighbor's voice, landmark
> plaque, and procedural soundscape makes the turning of a century tactile, fair, and deeply earned.*

### Target Experience (`G10-P02`)
- **Primary:** **Alternate Fantasy — Generational Stewardship of a Living Historical Valley** (inhabiting
  six successive generations of the Vale family working one Gulpha Creek bottomland from 1807 to 2026
  while Hot Springs transforms around their fence line).
- **Secondary:** **Exploring the Vast Unknown — Living Local History Discovery** (uncovering 84 audited
  Hot Springs historical facts, explicitly labelled `[LEGEND]` tales, sourced Bathhouse Row plaques, and
  era-specific crops, tools, fish, and neighbors across one evolving `60×44` valley).

### Explicit Anti-Goals
1. **No scope sprawl:** no combat/monster mines, romance/marriage, multiplayer, animal slaughter, playable
   seasonal festival minigames (`CD-WF6-02`), full background music tracks (`CD-WF6-02`), or multi-map
   expansion (§13).
2. **No inventory bloat or punitive fail states:** no quality-star item fragmentation or unbudgeted
   cross-era stat-buff stacking (`CD-WF1-03`), no hard chapter deadlines or property-tax bankruptcy
   (`CD-WF1-02`), and no de-historicized arcade farm skins (`CD-WF1-01`).
3. **No live-world meta clutter or leaked repo paths:** zero `(game price)`/`(game)` tags in live toasts
   or fund panels and zero `(via research/history-timeline.md)` strings on signs (`CD-WF1-08`); keep
   required fictional-content disclosures on Title, Help, Shop, Intro, and About (`CD-WF6-05`, `CD-WF0-04`).
4. **No silent loss or unfair traps:** zero unchecked full-pack item deletion (`CD-WF1-05`), zero
   zero-energy infinite spring-water arbitrage (`CD-WF1-04`), zero negative-ROI/zero-grace shop seeds or
   season-end shop closures inside locked 7-day seasons (`CD-WF6-01`, `CD-WF1-06`), and zero blind 35%
   fishing duds.

### Four Binary-Testable Core Pillars
| ID | Pillar | Decision-Filtering Yes/No Test |
|---|---|---|
| **P1** | **Trustworthy Daily Rhythm First** | Does this rule protect player effort (zero silent item loss, zero spawn traps, zero negative-ROI seeds, zero blind 35% duds, zero Day-1 infinite exploits) and stay comfortable on `390 px` touch (`>= 44 px` targets) and keyboard/mouse? |
| **P2** | **Same Valley, Six Tangible Centuries** | If you hide the year clock, can a player immediately see, hear, and mechanically feel which Hot Springs era they inhabit—with zero anachronisms or walk-through ghost props? |
| **P3** | **History Told Straight, Experienced Alive** | Does every real-world claim trace cleanly to audited `data/facts.json` (`CD-WF0-04/05/06` & `CD-WF6-05` obeyed; zero leaked repo paths) while live toasts, plaques, and 18 voiced NPCs feel authentic in-world? |
| **P4** | **Finishable Generational Arc With Interlocking Mastery** | Does this mechanic interlock with at least one adjacent loop inside a 15–25 day chapter, stay strictly inside all seven §9 balance bands, and build visibly toward the Chapter 6 Vale Family Chronicle? |

**Players:** casual players who like cozy sims; local-history fans; families (all-ages content).

## 2. Modes
- **Story** (default): chapters 1→6 in order. The player turns the era voluntarily at bedtime when that
  chapter's 5 goals are done (and may stay longer). Title `"New game"` prompts `"Replace saved game?"`
  whenever an active Story save exists (`CD-WF1-07`, Owner Decision 96).
- **Free play** after Chapter 6: once `S.finished === true`, the game continues in 2026 with all systems;
  HUD (`Story complete · Free play`), Journal, bed prompt, and `turnEra()` guard on `!S.finished` so
  sleeping never replays the finale.
- **Chapter select** (unlocked per save after reaching a chapter): launches cleanly without a blocking
  overwrite dialog into an isolated replay storage key (`vov-farm-replay`) so the Story save
  (`vov-farm-save`) and previously reached chapters (`CD-WF0-07`, `CD-WF1-07`) remain untouched. A replay
  starts with the purse a story arrival brings to that chapter (Owner Decision 166, `REPLAY_PURSE` in `data.js`:
  $150 / $1,300 / $3,500 / $4,000 / $12,900 / $20,700 for Chapters 1–6, the steady player's mean money on arrival
  in `tools/balance.mjs`), so a replay paces like the story chapter; it keeps the chapter's starting kit.

## 3. Rules
Complete rules are in `MECHANICS.md` (time, calendar, weather, tiles, tools, energy, crops, foraging,
fishing, livestock, inventory, crafting, shops, NPCs, quests, saves). Numbers that matter for balance
are in §9 and in `src/js/sim/data.js`.

## 4. Content map (era by era)

Fact ids refer to `data/facts.json` (audited bank). Characters are fictional; all prices are game prices.

### Chapter 1 — Steam Valley (1807) · palette `ouachita-forest`
- **Map:** forest valley; no town. A trader's camp by the creek, two health-seeker huts near the springs,
  a hot pool to soak in, a cold seep, novaculite outcrops on the north ridge, the heritage quarry sign.
- **Crops:** corn, beans, squash, Washita radish. **Forage:** wild greens, pine knots, hickory nuts,
  acorns. **Fish (creek):** bream, channel catfish, gar.
- **Cast:** Josiah Crane (trapper who rents out a cabin), Margaux Delacroix (river trader; runs the
  shop), Ezra Pell (health seeker).
- **Goals:** Break ground (plant 9); First harvest (ship or sell 50 crops); Razor stone (craft a whetstone);
  A hut for the ailing (build a rental hut from 50 wood + 20 stone; Ezra rents it and moves in); The trader's order
  (10 corn + 4 squash + 5 fish).
- **Optional:** Read the springs (1804 card), The old quarry (heritage sign), Friend of the creek.
- **Closing card:** hs-0008, hs-0007, hs-0001, hs-0473.

### Chapter 2 — The Reservation (1871) · `frontier-valley`
- **Map:** Valley Street with two rows of plank hotels and bathhouses, a store, a stage stop, the water
  mill on the creek, a cold spring (bottling), a cow pen on the farm.
- **Crops:** corn, wheat, potatoes, beans, cabbage. **Livestock:** cow (milk). **Timber goods:** staves,
  shingles, charcoal.
- **Cast:** Corinna Bell (boardinghouse), Amos Thorne (stage driver), Lucius Greer (druggist and would-be
  bottler).
- **Goals:** Grist for the mill (10 cornmeal to Corinna); Shingles for Valley Street (20 shingles to
  Amos); A milk cow (collect 10 milk); Cold water (6 cold jugs to Lucius); Earn $4,000 this chapter.
- **Closing card:** hs-0011, hs-0058, hs-0016, and the 1860 enslaved-labor census line (HT, card text
  with source).

### Chapter 3 — Golden Age of the Row (1886) · `gilded-spa`
- **Map:** Central Avenue, a grand brick hotel, plank and brick bathhouses, the depot, a ballfield, a
  magnolia promenade, the Free Bathhouse.
- **Crops:** tomatoes, strawberries, cabbage, wheat, potatoes. **Livestock:** cow.
- **Cast:** Augustin Duval (hotel chef), Hattie Coleman (bath attendant), Walt Brennan (ballclub trainer).
- **Goals:** The hotel table (10 tomatoes + 5 strawberries); Training table (6 milk + 6 cabbage to Walt);
  Hot water route (5 hot jugs to Hattie); Brick by brick ($800 + 20 stone at the store); Hattie's trust
  (3 hearts).
- **Closing card:** hs-0026, hs-0030, hs-0062, hs-0020.

### Chapter 4 — The Open Town (1931) · `linen-postcard` day / `deco-neon` night
- **Map:** the full Row, a twin-tower hotel, a radio mast, a tourist court, club neon; the south bottoms
  are now Lake Hamilton (bigger fishing water).
- **Crops:** sweet potatoes, peppers, peanuts, tomatoes. **Livestock:** goats (goat milk).
- **Cast:** Ora Fenwick (tourist court), Sal Romano (croupier, out at night), June Talley (radio).
- **Goals:** The lake fills (3 largemouth bass); Tourist-court supper (6 goat milk + 6 sweet potatoes);
  Farm report (a basket of 4 different crops to June); Late supper (8 peppers to Sal after 20:00);
  Earn $12,000 this chapter.
- **Closing card:** hs-0038, hs-0035, hs-0308, hs-0311.

### Chapter 5 — Mid-Century (1955) · `motor-hotel`
- **Map:** a motor-hotel slab with a covered deck, a drive-in, an animal-show barn, the bathhouses (some
  quiet), a bigger lake.
- **Crops:** sweet corn, okra, watermelon, peanuts. **Livestock:** hens (eggs). **Tool:** garden tiller.
- **Cast:** Lorraine Pace (motor hotel), Dr. Nell Ambry (animal trainer), Rusty Cole (farmer relocated
  from a flooded valley).
- **Goals:** Roadside stand (build the stand); Motel breakfast (12 eggs + 6 sweet corn); Training corn
  (10 sweet corn to Dr. Ambry); New neighbors (5 watermelons to Rusty); Lake day (catch 3 species).
- **Closing card:** hs-0089, hs-0044, hs-0047, hs-0049; bridge: hs-0100, hs-0050, hs-0096.

### Chapter 6 — Today (2026) · `lake-life`
- **Map:** the restored Row (brewery, spa, cultural center, hotel), a farmers' market, Bridge Street,
  lake docks, mountain-bike trailhead.
- **Crops:** heirloom tomatoes, hops, wheat, blueberries, tulips. **Livestock:** hens. **Tool:** drip line (one in Sam's
  starter kit).
- **Cast:** Priya Natarajan (brewer), Marcus Bell (market manager), Jo Tanaka (tub-race captain).
- **Goals:** Thermal brew (10 hops + 10 wheat); Market day (20 crops or homemade goods to Marcus:
  preserves, goat cheese, picnic lunches and tea count 1:1 alongside crops); Running of the Tubs
  (craft the race tub for Jo); Restoration fund (donate $22,000); Good neighbors (3 hearts with two people).
- **Closing card (finale):** hs-0051, hs-0148, hs-0145, hs-0512; then credits and free play.

**Cross-chapter:** spring facts at the hot pool (hs-0147, hs-0146, hs-0156, hs-0151, hs-0157); the
Almanac collects every card read.

### Six-Era Cross-Discipline Cohesion Matrix (`W1-S1-02`)
Locked in code as `ERA_COHESION` (`src/js/sim/data.js`, re-exported on `scene.js`), binding WF-1 era
identity to WF-3 art, WF-5 pixel typography/frames, and WF-4 procedural audio without double-counting:

| Ch | Year & Steward | WF-3 World & Art Handoff | WF-5 Typography & Frame (`CD-WF0-03`, `CD-WF6-04`) | WF-4 Procedural Audio (`CD-WF6-02`, `DIS-04`) |
|---:|---|---|---|---|
| **1** | 1807 · Ada Vale | Arkansas notched-log/plank settler cabin replacing `bld-hut.png` & `<=2`-tile `prop-hut.png` (`W3-S3-01`) | `--disp-frontier` (`Pixelify Sans`), `stitch` frame, `vista-1`, pixel wipe banner | `ch1-farm-day` bed, D-pentatonic chime, `wood-tap` click |
| **2** | 1871 · Caleb Vale | Pixelized thermal pools, plank bridges & stone-curbed Cold Spring basin (`W3-S2-04`, `W3-S3-03`) | `--disp-frontier` (`Pixelify Sans`), `grain` frame, `vista-2`, pixel wipe banner | `ch2-mill-day` bed, G-fifth chime, `plank-tick` click |
| **3** | 1886 · Nora Vale | 16-bit cast atlases & 18 3:4 pixel portraits preserving `AC34` chibi scale (`W3-S1-01/02`, `CD-WF6-03`) | `--disp-victorian` (`Pixelify Sans`), `bead` frame, `vista-3`, pixel wipe banner | `ch3-row-day` bed, A-triad chime, `brass-click` click |
| **4** | 1931 · Ray Vale | Inland Lake Hamilton shore & Deco night masks preserving CLUB neon (`W3-S2-03`, `CD-WF2-04`) | `--disp-deco` (`Silkscreen`), `double` frame, `vista-4`, pixel wipe banner | `ch4-town-night` bed, F-maj6 chime, `deco-snap` click |
| **5** | 1955 · June Vale | Calibrated hydrant/stand/vehicle props & packed `icon-tiller` (`W3-S3-02`, `W3-S3-12`) | `--disp-mid` (`Jersey 10`), `chrome` frame, `vista-5`, pixel wipe banner | `ch5-farm-rain` bed, Bb-fourth chime, `chrome-click` click |
| **6** | 2026 · Sam Vale | Open-air Farmers Market night-mask exemption & Maurice Kiosk `prop-fund` (`W3-S2-03`, `W3-S3-02`) | `--disp-modern` (`Pixelify Sans`), `led` frame, `vista-6`, pixel wipe banner | `ch6-lake-day` bed, C-maj9 chime, `glass-tap` click |

## 5. Screens and UX flow
Title (New game · Continue · Chapter select · Settings · Help · About) → opening card → play.
In play: HUD (date with the season's day as Day X/7 and a last-day flag, time, weather icon, money, energy bar + number, quest tracker, hotbar), with buttons
for Menu and Journal. Panels: Inventory/Crafting, Shop (buy/sell), Journal (Goals · Quests · People ·
Almanac), Settings, Help (controls, how to farm, game-content note), Pause (Resume · Save · Settings ·
Title). Overlays: dialogue box (portrait, name, text, choices), morning summary (shipped items, earnings,
weather), history card (facts + sources), era wipe, toasts (live region).

### Opening 60-Second Mood-Sync Ramp (`W1-S5-02`)
A WF-1 coordination contract over work already built and scored elsewhere; it carries no lift of its own.
`tests/w4-b02.test.mjs` plays the whole ramp from the title, on desktop and phone.

| Beat | What the player gets | Built and scored under |
|---|---|---|
| 0–10 s Title | the era vista behind the title menu | WF-5 (`CD-WF6-04` vistas) |
| 10–25 s Intro | the chapter card in the era's bundled pixel display face (Chapter 1: `--disp-frontier`, Pixelify Sans; never Jacquard 12 blackletter), facts and sources in view, ending on a one-line spatial invitation to the farm gate's Farm Bridgehead and a landmark from its era notice; Begin lands with the Day-1 arrival toast naming the steward, the house in view, and the farm-gate bridge over Gulpha Creek with the town (Chapter 1: the trade camp) past it | `W1-S1-02`, WF-5 (`CD-WF5-03`, `CD-WF6-05`), WF-2 `W2-S4-04`, `W2-S5-09` |
| 25–45 s First three farm inputs | Ada on the (4,14) garden gate facing cleared (4,15) with the Hoe and a "Till soil" prompt; the first press tills; the pre-tilled 3×2 starter bed (3..5, 17..18) takes seeds and water; no walk-through scatter in or round FIELD | `W1-S2-04` (DIS-03), WF-2 `W2-S1-12`, `W2-S1-03` (`CD-WF2-05`) |
| 45–60 s East creek pull | the Break ground spotlight unfurls after 3 seeds; the open y=13 path leads east from the gate to Gulpha Creek and the Farm Bridgehead's Era notice, with the springs' steam beyond | WF-2 `W2-S4-02`, `W2-S5-01` |

## 6. Art direction
Procedural Canvas art, palettes pasted from `shared/design/tokens.css` (`ERA_PALETTE` mapping above),
motifs from `research/visual-style-guide.md` (log cabin, plank bathhouse, cream brick and red tile,
Deco chevrons and neon, motor-hotel slab and starbursts, restored brick and lake blues). Tufa, steam and
algae colors from the thermal-water palette. People are chunky 1 × 1.5-tile figures with era clothing
colors, a dark outline and a name tag when near, readable at 34 px tiles. Ripe crops carry a gold
ring-and-star badge; watered soil a droplet; quest-givers a "!" bubble — shape and label, never color alone.

**Character art contract (`W1-S5-09`, WF-1 → WF-3).** The people are drawn in the same 16-bit pixel craft as
Bathhouse Row's buildings and the item icons, and they keep the chibi scale. WF-3 owns the art and its lift
(`W6-S4-01`, `W3-S1-01`, `W3-S1-02`, `W3-S1-04`; Owner Decision 94); this contract carries no lift of its own, and
`tests/w4-b04.test.mjs` checks it in the running game.
- **Cast:** 24 actors, each chapter's steward and its three named neighbours (the 18 neighbours of §4). Each draws
  from its chapter's pixel sheet `chars-ch1..6` as whole 42 × 63 cells: front, back and side, a 4-pose walk, the
  steward's 5 tool poses (and, from Chapter 4, a tired walk with the shoulders sagged), feet on a shared baseline
  and tools held at `CHAR_RIG.handSocket` (`CHAR_RIG.fallbackSocket` on the Blender-px cells, kept for a sheet
  that is missing): by the handle, and at least 4 art px clear of any hat
  (W4-S1-05). The muted townsfolk
  use their own sheet, `chars-folk`. No clay-render Blender rig, no 62% waist slices (both retired, W3-B18).
- **Scale:** every person stays a 1 × 1.5-tile figure, at least 30 × 45 CSS px on a 390 px phone (`AC34`,
  `CD-WF6-03`). Characters are never shrunk to fit.
- **Portraits:** one 48 × 64 (3:4) pixel bust per actor in `portraits.png` (a column per chapter, the three
  neighbours then the steward), drawn whole at exact 48 × 64 (Journal) and 96 × 128 (Dialogue) slots (`CD-WF3-04`).
  The slots crop the map sprite only while the atlas is missing or still decoding.
- **Status:** the Chapter 1–3 sheets ship, signed off (Owner Decision 160). The Chapter 4–6 sheets (W4-B27) and the
  portrait atlas and townsfolk sheet (W4-B28) are made in that style and wait for the owner's look (Decisions 94 and
  164). The townsfolk sheet has rows per era, so each chapter's streets have their own passers-by.

## 7. Audio
WebAudio synthesized: till thud, water splash, chop, pick clink, pickup, coin, cast/bite/catch, door,
era chime, soft morning bird, footsteps and world-contact cues. No samples and no music tracks (`CD-WF6-02`,
`CD-WF4-06`). Quiet by default (master 0.5), mute toggle, volume slider, and an Ambience Off / Soft / Full
setting. Known gap: a human hasn't listened to the mix.

**Era-audio materiality contract (`W1-S5-06`, WF-1 → WF-4).** Each era has its own ambient mood and its own
UI material. WF-4 owns the sound design and its lift (`W4-S5-01` beds and spots, `W4-S5-02` UI voices, `W4-S5-04`
footsteps, `W4-S4-05` variation); the ambience and UI columns of the cohesion matrix above are the handoff, and
`tests/w4-b02.test.mjs` checks it in the running game.
- **Moods:** one live bed per chapter (`ch1-farm-day`, `ch2-mill-day`, `ch3-row-day`, `ch4-town-night`, the Chapter 1
  farm bed again in Chapter 5, `ch6-lake-day`) under a weather/time layer, with sparse spots by place and hour:
  morning birds on dry days, summer and fall crickets, Chapter 1 campfire crackle, the Chapter 2–3 mill, the Row's
  bells (Chapter 3), the muffled Chapter 4 radio and club (18 s or more apart), steam at the springs, lake lap from
  Chapter 4. Known gap: Chapter 5 has no bed of its own yet (its listed scene, `ch5-farm-rain`, is a rainy-day preview).
- **UI material:** hide-and-cedar tap (1807), sawn-plank knock (1871), brass ping (1886), gilt Deco tick (1931),
  chrome detent (1955), frosted glass (2026), each hit jittered ±7%; footsteps follow the surface underfoot.
- **Guards first (DIS-04, `CD-WF3-08`, `CD-WF4-07`, `CD-WF4-08`):** suspend on `visibilitychange`/`pagehide`, a
  `DynamicsCompressorNode` limiter and soft clip on the master, a modal duck, the `audioList`/`audioRender` probe
  hooks, and at most 2 continuous sources.

## 8. Accessibility and input
- **Keyboard:** WASD/arrows move; Space/J use; E/K talk/interact; F eat; 1–8 hotbar; Q/R cycle hotbar; I/Tab
  inventory; L journal; Esc pause/close; Enter confirms dialogue. **Every binding is rebindable** in
  Settings (saved).
- **Mouse:** click a tile within reach to use; click hotbar slots, panels and buttons.
- **Touch:** on-screen pad (8-way, left), A (use) and B (talk/interact) buttons (right), tappable hotbar
  and HUD buttons; tap a tile within reach to use it. All touch targets ≥ 44 px.
- **Text size** 100 / 125 / 150%; **reduced motion** (no steam drift, no camera easing, instant era
  wipe, no screen shake); **high-contrast HUD** option; fishing **timing assist**; live region for
  toasts. Text contrast ≥ 4.5:1 on every panel (checked by test).

## 9. Balance targets (checked by `tools/balance.mjs`)
The bot plays without walking (a time cost per action instead), so a person takes longer; the day
counts below are for the bot. Results are in REPORT.md.
| Metric | Target band |
|---|---|
| Chapter 1 income per day, steady strategy, days 3–14 | $40–$160 |
| Income per day, steady strategy, chapter 6 | $250–$900 |
| Days to finish each chapter's goals, steady strategy | 12–28 |
| Days to finish all six chapters, steady strategy | 90–150 |
| Best crop profit per tile-day ÷ median crop, per chapter | ≤ 1.8 |
| Energy used on a full farm day (steady strategy) | 70–100% |
| Forage-and-fish-only strategy income ÷ crops-only strategy (mean of chapters) | 35–80% |
| Days a player can't afford seeds (starting cash, steady) | 0 |
| Days to finish a Chapter Select replay of each chapter, steady strategy, from its replay purse | 12–28 |
| Replay purse ÷ the story's mean arrival purse, Chapters 2–6 (Owner Decision 166) | within ±10% |

### WF-1 Retrofit Power-Budget Contract (Wave 2 Gate)
Every Wave 2 mechanic must respect these hard power-budget bounds (`CD-WF1-03`, `W1-P-N05`):
1. **Commemorative Chronicle heirlooms:** Chapter Chronicle emblems are commemorative only — no `+maxEnergy` or global `+15%` sell-bonus stacking beyond the novaculite whetstone and placed farm infrastructure.
2. **Single mid-game tool upgrade:** Chapters 3–4 tool progression is capped at ONE clean shop upgrade (the 2-tile Brass-Spout Watering Jug at 2 energy / 20 cap), never a multi-tool sweep.
3. **Bounded calm-water fishing variance:** Calm open water retains a 15% empty-cast rate with a 2-energy dry-cast refund while deterministic water-ripple hotspots guarantee 0% empty casts, keeping `forage+fish ÷ crops` within 35–80%.
4. **Non-compounding 3-heart favors:** Neighbor 3-heart favors are bounded to lightweight, non-compounding perks (a single shop/soak discount or one-time gift parcel).
5. **Executable balance gate:** `node tools/balance.mjs 6` exits non-zero unless 6/6 seeds finish all six chapters, every chapter averages 12–28 days, every shop-sold seed has positive Day-1 ROI across its true consecutive in-season window, and all seven §9 target bands pass.

## 10. Performance and budgets
60 fps on a mid-range laptop (headless 1280×800 and 390×844 both ≥ 55 fps in tests), `index.html`
under 2 MB (target < 400 KB), hooks ready in under 2 s (target < 300 ms), JS heap under 40 MB, zero
network requests, zero console errors.

## 11. Save and load
Autosave every morning; manual save in the pause menu; Continue on the title. Versioned format with
migrations (`MECHANICS.md` §10). Each chapter's goal targets are saved when it starts, so a chapter already in
progress keeps the targets it began with (a save from before wave 4 keeps the pre-wave-3 sums for its chapter;
Owner Decision 165). The game works with storage blocked (a toast explains saves are off).

## 12. Acceptance criteria
| # | Feature | Criterion |
|---|---|---|
| AC1 | Title | Title shows New game, Continue (disabled without a save), Chapter select, Settings, Help, About; hooks ready < 2 s |
| AC2 | Help/About | Help lists controls for keyboard, mouse and touch and says prices/people are game content; About credits sources and samples |
| AC3 | Layout | No horizontal overflow or off-screen controls on any screen at both viewports |
| AC4 | Movement & collision | Arrow/WASD moves the player; walls and water block; diagonal works; player can't leave the map |
| AC5 | Tilling | Hoe on grass/dirt in the field tills; costs energy; not on paths/water/buildings |
| AC6 | Planting & watering | Seeds plant only on tilled soil in season; watering marks soil (droplet); jug empties and refills at water |
| AC7 | Growth & harvest | Watered crops advance one stage a day; ripe crops show a badge; harvest adds the crop; regrow crops regrow |
| AC8 | Seasons | Out-of-season crops wilt at the season change; seasons rotate every 7 days; year label advances after 28 |
| AC9 | Day/night & sleep | Clock runs 06:00→02:00; night overlay with lamps; a non-blocking bedtime nudge at 23:00 and a warning at 01:00; sleeping ends the day, autosaves and shows the summary; collapsing at 02:00 costs cash |
| AC10 | Weather | Rain waters crops; snow and fog appear; daily weather is deterministic for a seed |
| AC11 | Energy | Tools cost energy; low energy slows; 0 energy blocks tools; food and soaks restore |
| AC12 | Shipping & economy | Bin items are paid overnight at listed prices; morning summary totals them |
| AC13 | Shops | Buy and sell with quantity; can't overspend; store hours enforced |
| AC14 | Inventory & hotbar | 24 slots, stacks to 99, hotbar 1–8 by key, click and tap; items can be moved |
| AC15 | Crafting | Recipes consume ingredients and produce items; whetstone lowers tool costs |
| AC16 | Foraging & resources | Forage spawns by season; trees/rocks/outcrops yield wood, stone, novaculite; regrowth |
| AC17 | Fishing | Cast, bite window, catch by water/chapter/season; miss when late; timing assist widens the window |
| AC18 | Livestock | Buy an animal; fed animals produce daily; petting raises happiness |
| AC19 | NPC schedules | NPCs move between scheduled places by time; go home at night |
| AC20 | Friendship & dialogue | Talking and gifts change hearts once a day; lines vary by hearts/season; gift reactions |
| AC21 | Quests | Quests track progress, complete on delivery, pay rewards; journal lists them |
| AC22 | Era goals & turn | When 5 goals are done the era can be turned at bedtime; history card shows sourced facts with sources |
| AC23 | Era changes | After a turn the palette, buildings, cast, crops, shop, tools, house and livestock all match the new chapter |
| AC24 | All six chapters | Each chapter loads, renders and can be completed (goals satisfiable with its own items) |
| AC25 | Facts | Every displayed history fact is in `data/facts.json`, matches the audited bank, shows its source (`check-facts.mjs` passes); legends are labelled |
| AC26 | Save/load | Autosave and manual save restore the full state after reload; old versions migrate; storage blocked still plays |
| AC27 | Determinism | Same seed + same inputs → same state after N ticks |
| AC28 | Keyboard rebinding | A rebound key works in play and persists after reload |
| AC29 | Text size | 125% and 150% scale the HUD and panels without overflow |
| AC30 | Reduced motion | No steam drift, camera easing or wipe animation under reduced motion |
| AC31 | Touch | On-screen pad moves, A uses, B talks; a full till→plant→water loop works by touch; targets ≥ 44 px |
| AC32 | Real-input loop | Keyboard-only (no setState) tills, plants, waters, sleeps, harvests |
| AC33 | Contrast | Text in HUD and panels ≥ 4.5:1 in every chapter palette |
| AC34 | Readability on phones | Player, NPCs and crops are ≥ 30 CSS px tall/wide at 390 px wide; name tags legible |
| AC35 | Performance | ≥ 55 fps both viewports; heap < 40 MB; HTML < 2 MB; ready < 2 s; no external requests; no console errors |
| AC36 | Balance | `tools/balance.mjs` results inside §9 bands, outliers named |
| AC37 | Audio | Sounds play on actions, mute and volume persist |
| AC38 | Live region | Toasts (harvest, quest done, era turn) are announced in an aria-live region |

## 13. Out of scope
Multiplayer; marriage/romance (the cast is all-ages friendship only); combat or mines with monsters;
seasonal festivals as playable minigames (they appear as days with dialogue and cards); animal
slaughter; music tracks; real historical figures as characters; a world bigger than one valley map;
controller support beyond keyboard/mouse/touch.
