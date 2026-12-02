# Valley of Vapors: core mechanics

The mechanical foundation for an original top-down farming and life sim. Ideas come from the samples in
`SAMPLES.md` (tile rendering and camera, grid pathing, fixed-step loop, seeded PRNG, data-driven
dialogue); the code is written fresh for this game unless `SAMPLES.md` names an adapted snippet.

## 1. Architecture

```
src/
  index.html, styles/main.css
  js/sim/      pure, DOM-free modules (Node can import them: tools/balance.mjs, tests)
    rng.js        mulberry32 + string hash; per-day sub-streams
    data.js       eras, crops, items, recipes, shops, fish, NPCs, quests (inlined JSON-like objects)
    world.js      map generation per era (tile grid, objects, spawn points), walkability
    sim.js        the game state object and every rule: tick(), act(), sleep(), economy, quests
    path.js       BFS on the tile grid with a cache
    save.js       serialize / migrate / validate
  js/render/   canvas drawing: tiles.js (procedural tile sprites per palette), chunks.js,
               sprites.js (people, crops, objects), fx.js (steam, rain, night light), scene.js
  js/ui/       DOM overlays: hud.js, panels.js (inventory, craft, shop, journal), dialog.js,
               settings.js (rebinding, text size, motion), touch.js (on-screen pad), screens.js
  js/audio.js  WebAudio synth blips
  js/main.js   boot, loop, input, window.__game hooks
```

The **state is one serializable object** (`S`), owned by `sim.js`. Rendering and UI read it; only
`sim.js` functions change it. Anything random goes through the seeded RNG in the state.

## 2. Loop and time

- **Fixed step:** 60 ticks per real second, accumulator loop (`frame dt` clamped to 250 ms), render once
  per frame with interpolation-free drawing (movement is smooth enough at 60 Hz). `pause()` stops ticks;
  `step(n)` runs `n` ticks synchronously (tests, balance).
- **Clock:** one game minute = 15 ticks (0.25 s). A day runs 06:00 → 02:00 (1,200 game minutes,
  5 real minutes). A gentle bedtime nudge toast fires at 23:00 ("Time to start for home"; it never stops
  play) and a warning toast at 01:00, each with the bedtime chime. At 02:00 the player collapses: the chapter neighbor with the
  most friendship points carries them home (named on the morning summary), they wake at 06:00, lose 10% of
  cash (max $100) and start at 60% energy; the summary notes that a hot soak restores +30. Menus, dialogue
  and cards stop the clock.
- **Calendar:** 4 seasons × 7 days = a 28-day year. Spring, Summer, Fall, Winter. Each chapter starts on
  Spring 1 of its story year; the year label advances every 28 days.
- **Weather** is rolled each morning from the day's RNG stream: rain (crops watered automatically), clear,
  steam fog (spring and fall: a soak restores +10 more energy and each fishing water gets 2 more ripples),
  snow (winter, rare, nothing grows outdoors). Chances in
  `research/town-content.md` › Climate.
- **Day/night:** light level from the clock: dawn 06–07, day, dusk 18–20, night after 20:00. Night is a
  dark overlay with light holes cut around lamps (era light sources: campfire, lantern, gas lamp, neon,
  sodium, LED), drawn at quarter resolution on a separate overlay canvas (pre-drawn gradient sprites,
  scaled up by the browser) so night costs well under a millisecond per frame.

## 3. Tile world

- **Grid:** 60 × 44 tiles; 1 tile = 16 world units. Layers per tile: `ground` (grass, dirt, path, sand,
  water, deep water, rock, floor, tufa, hot pool), `soil` state (untilled / tilled / watered), and an
  `obj` id for blocking or interactive objects (tree, stump, rock, outcrop, fence, building part, bin,
  bed, sign, chest, sprinkler, crop).
- **Regions** (fixed layout, redrawn per era): the farm (west, 18 × 14 tillable field), Gulpha Creek
  (runs north–south between farm and town; a footbridge), the town strip (center; main street running
  north–south with era buildings both sides), the springs (east slope: steaming pools, tufa, a jug
  spring), the north ridge (forest, novaculite outcrops, the heritage quarry site), the south bottoms
  (creek mouth; from Chapter 4 a lake fills it).
- **Era overlay:** `world.js` builds the base terrain once (seeded, deterministic) and then applies the
  chapter's overlay: buildings, roads, lamps, NPC homes, lake level, shop counters. Player changes to the
  farm (tilled soil, crops, placed objects) persist across chapters except crops, which are cleared.
- **Collision:** the player is an 10 × 6 unit box at the feet; movement resolves X then Y against
  blocking tiles (axis-separated AABB vs grid), so walls slide. NPCs move tile to tile.
- **Chunked rendering:** the static ground + building layer is baked into 16 × 16-tile chunk canvases at
  the current zoom × DPR, per era palette, and redrawn only when a tile in the chunk changes (`dirty`
  set). The frame draws only chunks that overlap the camera, then the dynamic layer (crops, objects,
  people sorted by y, particles), then night and weather overlays, then the HUD (DOM).
- **Camera:** follows the player, clamped to the map; zoom picks a whole-ish tile size: about 40 CSS px
  on desktop, about 34 CSS px on phones (portrait shows 11 × 18 tiles). Reduced motion turns off camera
  easing.

## 4. Player, tools and actions

- **Movement:** 4.5 tiles/s, 8-way input, the sprite faces the dominant axis. The **target tile** is the
  tile in front of the player's feet (or a tapped/clicked tile within 1.5 tiles).
- **Use** (Space / J / pad A): context first, then the selected hotbar item:
  1. a person in front → talk (or give the selected item, if it is a giftable item and the player holds
     Use for 0.4 s or presses G);
  2. an interactive object (bed, door, shipping bin, shop counter, sign, spring, mill, chest, pen,
     crafting bench) → interact (with the axe or pick selected, Use lifts a placed chest instead while Interact still opens it);
  3. otherwise the selected tool or item on the target tile.
- **Tools** (energy cost, base): hoe 2 (till), watering jug 1 (holds 12, 20 from Chapter 3, refill at
  water; Chapters 3–4 offer one permanent **Brass-spout watering jug** shop upgrade that waters up to 2 tiles
  ahead in one pour for 2 energy), axe 3 (tree → wood ×3 over 3 hits, stump → wood ×1), pick 3 (rock → stone,
  outcrop → novaculite, crystal node → quartz), scythe 1 (grass tufts → hay; clearing a wilted crop leaves the tilled soil and gives 1 hay), rod 4 per cast.
  A crafted **whetstone** makes axe, hoe and pick cost 1 less (minimum 1) for the rest of the save. Era tools:
  Chapter 5 upgrades slot 1 into the **Garden tiller** (dedicated icon/label, tills up to 3 tiles in a row with
  staggered multi-tile dirt FX: 2 energy for 1 tile, 3 for 2–3 tiles; 1 / 2 with a whetstone), Chapter 6 adds the
  drip line (a better sprinkler; Sam's starter kit holds one). Pre-Art per-tool motion archetypes (`TOOL_ARCHETYPES` in `data.js`:
  `<= 300 ms` downward strike for hoe/axe/pick, forward pour/cast for jug/rod without behind-head flips,
  horizontal sweep/push for scythe/tiller) hand off to WF-4 (`W6-S5-05`).
- **Seeds and items** are placed on the target tile (seed on tilled soil; sprinkler/chest/fence on free
  ground). A rental hut or roadside stand needs the tile in front of it (south) clear, and nothing that
  blocks may be placed on that tile afterwards: Dr. Ambry visits the stand on that tile each evening, and
  once Ada places the rental hut in Chapter 1, Ezra lives there (`placeOf('ezraHome')` is the hut's front tile,
  not the east huts) and pays $8 rent each morning.
- **Energy:** 100 max. Shown as a bar with a number. At 15 or less the player walks slower; at 0 tools
  stop working. Food items restore energy (eat from the inventory). A **hot-spring soak** (interact with a
  bath spot: free in Chapters 1–2, a game fee later) restores 30 energy once a day (40 on a steam-fog day:
  `SOAK_ENERGY` + `SOAK_FOG_BONUS`); its toast is set in the
  era (`SOAK_LINE`: a hillside pool in 1807 through the restored springs of 2026).

## 5. Soil and crops

- Till → `tilled`; water → `watered` (darker soil plus cool-blue glints along the tile's south rim and a droplet in its lower-left corner, so the state is not color-only; both sit in the front of the tile, below where crops stand, so tall crops never hide them).
  Each morning: watered crops grow one day; tilled soil without a crop has a 20% chance to revert;
  `watered` resets to `tilled` unless it rained or a sprinkler covers the tile.
- **Crop data** (`data.js`): `{ id, era: [chapters], seasons, days, regrow, seed, sell, energy? }`.
  Stages are drawn from `days` (seed, sprout, young, mature, ripe). Ripe crops show a gold ring-and-star badge.
  Out-of-season crops wilt at the season change (they become a dead stalk you clear with the scythe).
- **Harvest:** Use with empty hands or the scythe on a ripe crop. Yield 1 (+1 at 10% chance); regrowing
  crops return to their regrow stage.
- **Sprinklers:** water the 4 neighbors (drip line: 8) every morning.

## 6. Foraging, fishing-lite and livestock

- **Forage:** each morning the day's RNG places 4–7 forage items on ridge/forest tiles by season and
  chapter (hickory nuts and acorns in fall, wild greens in spring, pine knots any season, quartz in
  ridge nodes). Trees regrow from stumps after 7 days; rocks respawn on the ridge weekly.
- **Fishing:** Use the rod facing water → a cast (4 energy). Each day/period spawns 2–4 visible water-ripple
  hotspot tiles per water zone (creek, and lake from Ch. 4; 4–6 on a steam-fog day, `FOG_RIPPLES`): ripple
  casts guarantee 0% empty casts, faster
  bites (0.75–2.0 s), and boosted rare-species odds. Calm open water has a 1.0–3.5 s bite window and a 15%
  empty-cast rate that refunds 2 energy on a dry cast. For the 6 ticks (0.1 s) before a bite the bobber nibbles
  (a 1 art-px twitch and a small water ring; a still ring under reduced motion), a tell only: it changes neither
  the bite time nor the window. On a bite a "!" appears and the player has 0.6 s
  (0.9 s with the timing assist) to press Use. Success picks a fish from the water's table (creek, lake) by
  chapter and season, weighted (morning before 11:00 and creek-bridge proximity boost channel catfish). Miss = nothing.
- **Livestock (lite):** Chapters 2–6 add one animal type (cow, cow, goat, hen, hen). A pen holds up to 4.
  Each morning an animal that was fed (feed in the trough, 1 for 1: hay from the scythe, bought feed or foraged
  acorns, `TROUGH_FEED`) produces its
  product (milk, goat milk, egg) next to the trough; petting (Use) once a day grants a 50% double-yield chance.
  Animals that went unfed are counted on the morning summary with a reminder to fill the trough.
  The pen shows its state in the world: a hay mound in the trough that grows with the feed in it, the waiting
  product's own icon in a bubble over the trough (still under reduced motion), and on a scratch a small pixel heart
  over each animal as it hops (none under reduced motion) (`W2-S1-03`, `W6-S4-11`).
  On an era turn, retiring livestock pass to a neighbor with a 75% estate settlement payout. Animals are bought
  from the chapter's shop. No slaughter.

## 7. Inventory, crafting, shops, economy

- **Inventory:** 24 slots; slots 1–8 are the hotbar. Stacks up to 99 (tools 1). Items:
  `{ id, kind: tool|seed|crop|forage|fish|product|material|placeable|food|quest, name, sell, energy? }`.
  The **chest** is one shared 24-slot store (`S.chest`): every placed chest opens the same slots. With the axe or pick selected, Use lifts a placed chest (as it does fences and sprinklers): any chest can be lifted while another stays placed, and only the last placed chest must be emptied first; Interact still opens the chest panel.
- **Crafting** (from the inventory panel, or at the creek mill): recipe tables per chapter, supporting alternate
  ingredient sets (`r.alt`, e.g. preserves in Chapters 3, 4 and 6 from strawberries, tomatoes or blueberries),
  whetstone (2 novaculite + 1 stone), fence, chest, sprinkler, drip line, rental hut, cornmeal (at the mill),
  staves/shingles, spring-water tea, goat cheese, picnic lunch ($280 / +85 energy), roadside stand, race tub.
  Every recipe row in the Crafting tab carries a one-line effect (what it does or is for, its energy, the open
  quest that wants it, its price).
- **Roadside stand (Chapter 5):** earns a $40/day base cash-box floor plus lets the player stock up to 3 produce
  or artisan stacks to sell overnight at +25% tourist markup.
- **Shops:** each chapter has a general store counter (open 08:00–19:00 in Chapter 1 and 08:00–17:00 in
  Chapters 2–6, open all 7 days of each season — season-end shop closures are permanently closed per
  `CD-WF1-06`) with seeds in season, feed, animals, tool upgrades. Buy/sell panels show quantities and
  totals.
- **Shipping bin:** items put in the bin are sold at their `sell` price overnight; the morning summary
  lists them. NPC orders (quests) pay a premium.
- **Prices** are game prices, labelled as such in Help. An item's listed price is for its first
  chapter; later chapters scale farm goods by a chapter factor (1, 1.25, 1.6, 2.2, 3.0, 4.0) and wild
  goods (fish, forage, raw materials) by its square root. Balance targets live in PRD §9 and are checked by
  `tools/balance.mjs`, which runs these same modules.

## 8. NPCs, schedules, friendship, dialogue

- **Schedules:** each NPC has keyed points `{ t: minutesSince0600, at: placeId }`, with optional rain
  and season overrides. When the clock passes a point, the NPC paths there (BFS on walkable tiles, cached
  per start/goal pair, 3 tiles/s). People who share a place stand side by side (a fixed offset per cast
  member). Most NPCs return indoors after 22:00, while late-evening schedules (such as Chapter 4 Sal
  Romano's 19:00–01:00 club shift) remain active and visible until their scheduled home time. A person
  standing idle within 2.2 tiles of the player is drawn turned toward them, and turns back when the player
  leaves; this is drawing only, so schedules, paths and the save never change.
- **Friendship:** 0–100 points, shown as 5 hearts (20 each). Talking once a day +3; a gift once a day:
  loved +12, liked +6, neutral +2, disliked −4; finishing that NPC's quest +15. Hearts unlock voiced
  dialogue lines and one lightweight, non-compounding 3-heart favor per neighbor (a bounded 10% shop/soak
  discount or a one-time chapter gift parcel — no unbudgeted passive stat-buff stacking per `CD-WF1-03`
  and `PRD §9`). All 18 neighbors carry distinct voiced quest-thanks and gift-reaction lines.
  The first greeting tells the player what that neighbor loves ("Noted under People"), and from then on
  Journal → People lists their Loves; before it the row reads "Loves: say hello to find out". A save
  from before the `met` flag counts a neighbor already talked to, gifted or befriended as met. Every
  Loved item can be had in that neighbor's chapter (`tests/w4-b20.test.mjs` derives it from the live game).
- **Dialogue:** data-driven nodes `{ id, text, minHearts, when?: {season, weather, quest}, next?,
  choices?: [{ text, then, effect }] }`. The picker chooses the highest-priority node whose conditions
  pass, rotating daily among equals so lines don't repeat every day. Any line that states a historical
  fact carries a `fact` id and is checked by `tools/check-facts.mjs`.

## 9. Quests and era progression

- **Quest types:** deliver (items to an NPC; a delivery can ask for any item of a kind, such as 5 fish, or for
  Chapter 6's market produce: any crop or homemade good, preserves, goat cheese, picnic lunches and tea, 1:1), ship (n items of a kind, shipped from the bin or sold at a shop), build (place a crafted object),
  earn (chapter cash total), befriend (hearts with an NPC), visit (stand at a place / read a sign), catch
  (fish species). Visit quests are checked once a game minute. Talking to a quest-giver shows their own
  line first and the open request after it. A talk takes nothing (W6-S3-06): the dialogue offers **Hand over** buttons that
  name exactly what they take: the whole order, or the part carried now ("for now", kept on the request and counted
  toward it), and for June's variety request one button per crop, so the player chooses. **Deliver anyway** still
  completes an order with goods another open order needs. Rewards are unchanged.
- **Era goals:** each chapter flags 5 of its quests as goals. When all are done, the journal and the bed
  prompt offer **"Turn the era"**. Sleeping with that choice plays the closing **history card** (3–4
  sourced facts with sources), the valley vista wipe into the next palette, then the next chapter's
  opening card. The player can keep playing the old chapter as long as they like first.
- **Opening card and Day-1 arrival (`W2-S4-04`):** every chapter's opening card (a new game, Chapter Select
  or an era turn) keeps its facts and the fictional-content note, and ends on a one-line spatial invitation
  (`CHAPTERS[n].invite`): the field south of the house, the farm path east to the farm gate on Gulpha Creek,
  and a landmark from that Farm Bridgehead sign's era notice (`ERA_NOTICE`). **Begin** on the chapter's first
  day lands with an arrival toast naming the steward and the house in view, then the farm-gate bridge and the
  town east of it, which a phone's opening view does not reach (`W2-S5-09`; Chapter 1, with no town yet, names
  the trade camp), e.g. "Day 1 · Ada Vale steps out of the log cabin. The farm path runs east over the Gulpha
  Creek bridge to the trade camp." (`arrivalLine`).
- **What changes at an era turn:** palette and tile style; town buildings, roads and lamps; the cast;
  crops and seeds (old crops cleared, unsold crops kept in the inventory, obsolete seeds refunded, from the pack and the chest alike); the
  shop; tools (era upgrade); farmhouse style (cabin → plank house → brick farmhouse → bungalow → ranch
  house → restored farmhouse); livestock type (old animals retire to a neighbor with a 75% estate
  settlement payout narrated at the turn; the closing card's note names the next steward, says the fields lie
  fallow and lists what stays); the lake level (Chapter 4+); era-keyed procedural WebAudio
  ambient mood and transition chime (no music tracks per `CD-WF6-02`). Money carries over at 100% (it's
  the family farm; a Chapter Select replay, which has no earlier chapter, starts with a story arrival's purse
  instead, `REPLAY_PURSE`, Owner Decision 166), as do the Almanac, commemorative `S.chronicle` chapter ledger (zero passive stat-buff
  stacking per `CD-WF1-03`), collection log, whetstone and placed farm objects (huts and stands retire, placed or stored in the pack or chest).
  Each era turn adds one Chronicle entry: steward, year, days, money earned, that chapter's harvests and catches,
  and a commemorative family heirloom (`HEIRLOOMS`, e.g. Ada's flatboat pole). The Journal's Goals tab lists the
  entries so far under the goals, and the finale shows them with each steward. Heirlooms grant nothing.
  Finishing Chapter 6 displays the **Vale Family Chronicle** finale and enters `!S.finished`-guarded Free
  Play.
- **Framing:** each chapter is a new generation of the fictional Vale family on the same creek-bottom farm.

## 10. RNG, determinism, saves

- **RNG:** mulberry32 seeded from the save seed; the day stream is `hash(seed, era, dayIndex)` so weather,
  forage and fish tables for a day don't depend on how many actions happened before. Action rolls
  (extra yield, bite timing) use the running stream in the state, so a replay from the same state is exact.
- **Save:** `localStorage['vov-farm-save']` = `{ v: 1, savedAt, state }` (Story save),
  `localStorage['vov-farm-replay']` (isolated Chapter Select replay slot so Story progress and
  `chaptersReached` stay untouched per `CD-WF0-07` & `CD-WF1-07`; a replay starts with the purse a story arrival
  brings to that chapter: $150 / $1,300 / $3,500 / $4,000 / $12,900 / $20,700 for Chapters 1–6, Owner Decision 166), and `vov-farm-settings`. `save.js`
  migrates older versions step by step (`migrations[v] = (s) => s'`), validates shape, and locks saves
  written by a newer version (`v > VERSION`, `CD-WF0-01`) read-only with an explicit player notice so
  newer saves are never overwritten. Two tabs never clobber each other: a Story save this tab didn't write
  and that is newer (`savedAt`) than the one it loaded or wrote, or another tab's `storage` event, pauses
  autosave and asks "Saved in another tab" (Reload plays on from the newer save, Overwrite saves this game
  over it; Escape decides later and the next autosave asks again). A save without `savedAt` (older builds)
  loads and saves as before. Each chapter's goal targets are recorded in the save when the chapter starts
  (`S.goalTargets = { ch, n }`, Owner Decision 165), so a later retune never moves a chapter already in progress.
  A save from before that field (or whose chapter an older build started) is mid-chapter on the pre-wave-3 sums
  and keeps them until its next era turn: A paying farm and Depression-proof $3,000, the Restoration fund $2,000
  with its $500 / $1,000 / $2,000 steps, lines and $250 / $500 / $1,000 gifts. Older builds ignore the field. Autosave each morning; manual save from the pause menu. All storage
  calls are wrapped in try/catch; the game runs without storage.

## 11. Test hooks

`window.__game` (contract in `shared/test-harness/README.md`): `seed`, `getState` (a compact JSON view),
`setState` (merge-patch onto the live state), `isIdle` (false during transitions, wipes, card fades and
art caching; ambient steam and NPC walking don't count), `step(n)`, `pause`/`resume`, `scene(name |
{ era, at })`, `newGame(opts)`, `act(name, ...args)`. Full spec in `DEV-PLAN.md` §3.
