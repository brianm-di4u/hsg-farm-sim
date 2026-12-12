// Game data: chapters, crops, items, recipes, shops, fish, people, quests.
// Everything here is game content (invented) unless a line carries a `fact` id, which points into
// data/facts.json (audited, sourced). tools/check-facts.mjs scans this file.

export const SEASONS = ['sp', 'su', 'fa', 'wi'];
export const SEASON_NAME = { sp: 'Spring', su: 'Summer', fa: 'Fall', wi: 'Winter' };
export const DAYS_PER_SEASON = 7;
export const YEAR_DAYS = 28;
export const DAY_START = 360;   // 06:00, minutes since midnight
export const DAY_END = 1560;    // 02:00 next day
export const TICKS_PER_MIN = 15;
export const MAX_ENERGY = 100;

// ---------- chapters ----------
export const CHAPTERS = [null,
  { n: 1, title: 'Steam Valley', year: 1807, corpus: 'ancient · frontier', pal: 'ouachita-forest',
    house: 'cabin', animal: null, lake: false, light: 'fire', tier: 1, street: 'trail',
    startMoney: 150, kit: [['seed:radish', 12], ['seed:corn', 6]],
    // Wave 3 character brief (OQ-WF6-01, W2-S1-04): retain Ada's >=42% L cream yoke collar + tied rear apron bow
    // so her rear-view silhouette stays readable against dark north-ridge pines (25-ridge.png).
    who: 'Ada Vale', look: { shirt: '#7a5a3a', pants: '#4a3a2a', hat: 'none', hair: '#3b2a1c', dress: true, apron: '#e4dccb', rearAnchor: '#e4dccb', skin: 2 },
    intro: [
      'Spring, 1807. Ada Vale poles a flatboat up the Ouachita and turns into a creek the 1804 explorers called Calfait Creek. Steam rises from the hillside to the east.',
      'There is no town yet: a trader\'s camp, a trapper\'s cabin, and a few huts where sick travelers soak in the hot water. The creek bottom is good, rocky ground. It is yours to work.',
    ],
    introFacts: ['f-calfait', 'f-prudhomme'],
    // W2-S4-04: the steward's house, named by the Day-1 arrival toast, and the intro card's one-line spatial
    // invitation: from the house to the farm gate's Farm Bridgehead sign, naming a landmark from its ERA_NOTICE.
    home: 'log cabin',
    invite: 'Your field lies south of the log cabin, and the farm path runs east to the farm gate on Gulpha Creek, where the Farm Bridgehead points the way to the trade camp and the steaming eastern slope.',
    closing: ['f-quapaw-1818', 'f-belding', 'f-reservation', 'f-first-reservation'] },
  { n: 2, title: 'The Reservation', year: 1871, corpus: 'frontier', pal: 'frontier-valley',
    house: 'plank', animal: 'cow', lake: false, light: 'lantern', tier: 1, street: 'dirt',
    startMoney: 200, kit: [['seed:wheat', 10], ['seed:corn', 6]],
    who: 'Caleb Vale', look: { shirt: '#8e3b2b', pants: '#3a3a44', hat: 'brim', hair: '#2a2420', vest: '#4a3c30', skin: 2 },
    intro: [
      'Spring, 1871. The springs belong to the federal reservation, and claimants have fought over title for decades. Valley Street now runs between two rows of plank hotels and bathhouses.',
      'Caleb Vale, Ada\'s grandson, works the same creek-bottom farm. There is a mill on the creek, a stage to Malvern, and a town that buys what it cannot grow.',
    ],
    introFacts: ['f-yellowstone', 'f-new-madrid'],
    home: 'plank farmhouse',
    invite: 'Your field lies south of the plank farmhouse, and the farm path runs east to the farm gate on Gulpha Creek, where the Farm Bridgehead points the way to Valley Street and the creek mill.',
    closing: ['f-garland-county', 'f-arlington-1875', 'f-malvern-rail', 'f-enslaved-1860'] },
  { n: 3, title: 'Golden Age of the Row', year: 1886, corpus: 'gilded-spa', pal: 'gilded-spa',
    house: 'brickless', animal: 'cow', lake: false, light: 'lantern', tier: 2, street: 'gravel',
    startMoney: 300, kit: [['seed:strawberry', 6], ['seed:potato', 8]],
    who: 'Nora Vale', look: { shirt: '#2b4c9b', pants: '#2a2a33', hat: 'bonnet', hair: '#5a3a22', dress: true, apron: '#ece6d8', skin: 2 },
    intro: [
      'Spring, 1886. The railroad has come, and Valley Street is Central Avenue. Grand hotels need fresh food, bathers come by the trainload, and a ballclub has arrived for spring training.',
      'Nora Vale sells to the hotel kitchens. The town has burned before; folks say a brick house is a safe house.',
    ],
    introFacts: ['f-white-stockings', 'f-baden-baden'],
    home: 'plank farmhouse',
    invite: 'Your field lies south of the plank farmhouse, and the farm path runs east to the farm gate on Gulpha Creek, where the Farm Bridgehead points the way to the Central Avenue hotels and the Row.',
    closing: ['f-fire-1913', 'f-shingle-ban', 'f-buckstaff', 'f-free-baths-1919'] },
  { n: 4, title: 'The Open Town', year: 1931, corpus: 'roaring', pal: 'linen-postcard', night: 'deco-neon',
    house: 'bungalow', animal: 'goat', lake: true, light: 'neon', tier: 2, street: 'paved',
    startMoney: 500, kit: [['seed:peanut', 6], ['seed:collards', 6]],
    who: 'Ray Vale', look: { shirt: '#c8452b', pants: '#1f2f5c', hat: 'fedora', hair: '#1f1a16', skin: 2 },
    intro: [
      'Spring, 1931. A new dam has backed the creek bottoms into a lake. The Row is finished, a radio station sings from a hotel roof, and the clubs on Central Avenue never seem to close.',
      'Ray Vale keeps goats and a truck garden, and sells to a tourist court on the highway.',
    ],
    introFacts: ['f-carpenter-dam', 'f-lamar'],
    home: 'bungalow',
    invite: 'Your field lies south of the bungalow, and the farm path runs east to the farm gate on Gulpha Creek, where the Farm Bridgehead points the way to Central Avenue and Lake Hamilton.',
    closing: ['f-redistribution', 'f-polio', 'f-mcmath', 'f-mclaughlin'] },
  { n: 5, title: 'Mid-Century', year: 1955, corpus: 'midcentury', pal: 'motor-hotel',
    house: 'ranch', animal: 'hen', lake: true, light: 'sodium', tier: 3, street: 'asphalt',
    startMoney: 800, kit: [['seed:sweetcorn', 8], ['seed:peanut', 6]],
    who: 'June Vale', look: { shirt: '#3fbfb5', pants: '#34424a', hat: 'none', hair: '#3b2a1c', ponytail: true, ribbonColor: '#e85a4f', skin: 2 },
    intro: [
      'Spring, 1955. Motor hotels line the avenue, a trained-animal show draws families, and a new dam upriver has flooded whole farm communities.',
      'June Vale keeps hens and plans a roadside stand for the tourists driving by.',
    ],
    introFacts: ['f-blakely', 'f-breland'],
    home: 'ranch house',
    invite: 'Your field lies south of the ranch house, and the farm path runs east to the farm gate on Gulpha Creek, where the Farm Bridgehead points the way to the avenue and the lake shore.',
    closing: ['f-fordyce-1962', 'f-rail-1964', 'f-desegregated', 'f-1967', 'f-register-1974', 'f-baths-1979', 'f-visitor-center'] },
  { n: 6, title: 'Today', year: 2026, corpus: 'modern', pal: 'lake-life',
    house: 'restored', animal: 'hen', lake: true, light: 'led', tier: 4, street: 'brick',
    // W1-S4-07: the kit carries the drip line Sam's intro promises.
    startMoney: 1200, kit: [['seed:hops', 4], ['seed:wheat', 10], ['drip', 1]],
    who: 'Sam Vale', look: { shirt: '#f2a541', pants: '#1e4e79', hat: 'cap', hair: '#2a2420', skin: 2 },
    intro: [
      'Spring, 2026. The bathhouses that closed one by one have found new lives: a brewery, a spa, a hotel, a cultural center. Downtown has a farmers\' market and a bathtub race.',
      'Sam Vale farms the old creek-bottom land with a drip line and sells to people who want to know where their food was grown.',
    ],
    introFacts: ['f-superior', 'f-quapaw-spa'],
    home: 'restored farmhouse',
    invite: 'Your field lies south of the restored farmhouse, and the farm path runs east to the farm gate on Gulpha Creek, where the Farm Bridgehead points the way to the farmers\' market and the Lake Hamilton dock.',
    closing: ['f-majestic-fire', 'f-47-springs', 'f-4400-years', 'f-great-american-spa'] },
];
// Owner Decision 166 (W4-B29): a Chapter Select replay starts with the purse a story arrival brings to that chapter:
// the mean money on arrival (family gift and livestock settlement included) of the steady player in
// `node tools/balance.mjs 6`, to the nearest $100. Chapter 1 has no arrival, so it is its starting money. balance.mjs
// re-measures the arrivals and fails its gate when one of these drifts more than 10% from them.
export const REPLAY_PURSE = [null, 150, 1300, 3500, 4000, 12900, 20700];

// W2-S4-04: what the Farm Bridgehead sign at the farm gate (21,14) says of each era (ui.js signScreen). Each intro
// card's invite points to that sign and names a landmark from this notice. Game directions, not historical claims.
export const ERA_NOTICE = {
  1: 'Fresh creek-bottom soil west of the bridge; trade camp across Gulpha Creek; hot springs steam up the eastern slope.',
  2: 'Valley Street merchants buy produce daily; the creek mill grinds corn south of the lower bridge, and the cold spring runs north of the cabin.',
  3: 'Central Avenue hotels and the visiting ballclub seek fresh produce; bronze plaques mark the Row along the promenade.',
  4: 'Lake Hamilton fills the south bottoms; Central Avenue clubs keep late hours after dusk.',
  5: 'Travelers pass daily along the avenue; the roadside stand catches evening trade and the lake shore opens south of town.',
  6: 'Farmers\' market tables fill downtown, restored bathhouses line the Row, and the lakeside path leads to the Lake Hamilton dock.',
};
// W2-S4-04: the Day-1 arrival toast after an intro card's Begin: the steward, the house in view, the way east.
// W2-S5-09: it names the farm-gate bridge over Gulpha Creek (22..23, 13) and what lies past it, so a phone's opening
// frame, which ends short of the creek, still says a town sits east along the path. Chapter 1 has no town yet (its
// intro card says so): the path leads to the trade camp. Game directions, not historical claims.
const ARRIVAL_EAST = [null, 'the trade camp', 'town', 'town', 'town', 'town', 'town'];
export const arrivalLine = (ch) => `Day 1 · ${CHAPTERS[ch].who} steps out of the ${CHAPTERS[ch].home}. The farm path runs east over the Gulpha Creek bridge to ${ARRIVAL_EAST[ch]}.`;

// W1-S1-14: each steward's commemorative family heirloom for the Vale Family Chronicle (game content: invented
// family keepsakes drawn from each chapter's own work, not historical claims). Commemorative only: no stat buff
// of any kind (CD-WF1-03).
export const HEIRLOOMS = [null,
  'Ada\'s flatboat pole',
  'Caleb\'s shingle froe',
  'Nora\'s hotel-kitchen ledger',
  'Ray\'s goat bell',
  'June\'s hand-painted stand sign',
  'Sam\'s market-day apron',
];

// ---------- crops (all numbers are game numbers) ----------
// ic: icon shape + colors. seasons: when it grows. days: to ripe. regrow: days to ripe again.
export const CROPS = {
  radish:     { name: 'Washita radish', seasons: ['sp', 'fa'], days: 3, regrow: 0, seed: 4, sell: 10, ch: [1], ic: ['root', '#d8506a', '#5c8a3a'] },
  corn:       { name: 'Corn', seasons: ['sp', 'su'], days: 6, regrow: 0, seed: 7, sell: 21, ch: [1, 2], ic: ['cob', '#e8c84a', '#6a9a3a'] },
  beans:      { name: 'Beans', seasons: ['sp', 'su'], days: 4, regrow: 2, seed: 10, sell: 8, ch: [1, 2], ic: ['pod', '#6aa84a', '#3a6a2a'] },
  squash:     { name: 'Squash', seasons: ['su', 'fa'], days: 5, regrow: 0, seed: 10, sell: 26, ch: [1], ic: ['gourd', '#e09a2a', '#6a8a3a'] },
  wheat:      { name: 'Wheat', seasons: ['sp', 'fa'], days: 4, regrow: 0, seed: 8, sell: 22, ch: [2, 3, 6], ic: ['grain', '#d8b25a', '#a8823a'] },
  potato:     { name: 'Potato', seasons: ['sp'], days: 5, regrow: 0, seed: 14, sell: 34, ch: [2, 3], ic: ['root', '#b08a5a', '#5c8a3a'] },
  cabbage:    { name: 'Cabbage', seasons: ['sp', 'fa', 'wi'], days: 6, regrow: 0, seed: 18, sell: 43, ch: [2, 3], ic: ['head', '#8ac46a', '#4a7a3a'] },
  tomato:     { name: 'Tomato', seasons: ['su', 'fa'], days: 6, regrow: 3, seed: 24, sell: 26, ch: [3, 4], ic: ['round', '#d8402a', '#3a7a2a'] },
  strawberry: { name: 'Strawberry', seasons: ['sp', 'su'], days: 5, regrow: 3, seed: 26, sell: 28, ch: [3], ic: ['berry', '#e0303a', '#3a8a3a'] },
  sweetpotato:{ name: 'Sweet potato', seasons: ['su', 'fa'], days: 6, regrow: 0, seed: 22, sell: 60, ch: [4], ic: ['root', '#c8602a', '#5c8a3a'] },
  pepper:     { name: 'Pepper', seasons: ['su', 'fa'], days: 5, regrow: 3, seed: 22, sell: 24, ch: [4], ic: ['pepper', '#d8302a', '#3a7a2a'] },
  peanut:     { name: 'Peanuts', seasons: ['sp', 'su'], days: 6, regrow: 0, seed: 20, sell: 56, ch: [4, 5], ic: ['nut', '#c8a06a', '#7a5a3a'] },
  collards:   { name: 'Collard greens', seasons: ['fa', 'wi', 'sp'], days: 5, regrow: 0, seed: 16, sell: 46, ch: [4, 5], ic: ['leaf', '#3a8a4a', '#2a5a2a'] },
  sweetcorn:  { name: 'Sweet corn', seasons: ['sp', 'su'], days: 6, regrow: 0, seed: 24, sell: 74, ch: [5], ic: ['cob', '#f0d860', '#6a9a3a'] },
  okra:       { name: 'Okra', seasons: ['su', 'fa'], days: 4, regrow: 2, seed: 30, sell: 22, ch: [5], ic: ['pod', '#5a9a4a', '#2a6a2a'] },
  watermelon: { name: 'Watermelon', seasons: ['su', 'fa'], days: 5, regrow: 0, seed: 50, sell: 115, ch: [5], ic: ['melon', '#3a8a3a', '#d84a4a'] },
  heirloom:   { name: 'Heirloom tomato', seasons: ['su', 'fa'], days: 6, regrow: 3, seed: 60, sell: 64, ch: [6], ic: ['round', '#e0702a', '#3a7a2a'] },
  hops:       { name: 'Hops', seasons: ['sp', 'su'], days: 6, regrow: 3, seed: 58, sell: 60, ch: [6], ic: ['cone', '#9acc5a', '#5a8a3a'] },
  blueberry:  { name: 'Blueberries', seasons: ['sp', 'su'], days: 5, regrow: 3, seed: 56, sell: 58, ch: [6], ic: ['berry', '#4a5ab8', '#3a6a3a'] },
  tulip:      { name: 'Tulips', seasons: ['wi', 'sp'], days: 5, regrow: 0, seed: 60, sell: 125, ch: [6], ic: ['flower', '#e04a7a', '#4a8a3a'] },
};
// Game price scale by chapter: an item's listed price is for its first chapter (`base`); later
// chapters pay more for the same thing (wheat in 2026 sells for more than wheat in 1871).
export const CHAPTER_PRICE = [1, 1, 1.25, 1.6, 2.2, 3.0, 4.0];

// ---------- items ----------
// kind: tool | seed | crop | forage | fish | product | material | craft | food | placeable
export const ITEMS = {
  hoe: { name: 'Hoe', kind: 'tool', ic: ['hoe'] },
  jug: { name: 'Watering jug', kind: 'tool', ic: ['jug'] },
  axe: { name: 'Axe', kind: 'tool', ic: ['axe'] },
  pick: { name: 'Pick', kind: 'tool', ic: ['pick'] },
  scythe: { name: 'Scythe', kind: 'tool', ic: ['scythe'] },
  rod: { name: 'Fishing pole', kind: 'tool', ic: ['rod'] },
  wood: { name: 'Wood', kind: 'material', sell: 2, ic: ['log', '#9a6a3a', '#6a4a2a'] },
  stone: { name: 'Stone', kind: 'material', sell: 2, ic: ['stone', '#9a968c', '#6e6a60'] },
  novaculite: { name: 'Novaculite', kind: 'material', sell: 12, ic: ['shard', '#efeae2', '#c99a92'] },
  quartz: { name: 'Quartz crystal', kind: 'material', sell: 40, ic: ['crystal', '#e8f0f8', '#a8c0d8'] },
  hay: { name: 'Hay', kind: 'material', sell: 1, ic: ['grain', '#d8c27a', '#a8925a'] },
  feed: { name: 'Animal feed', kind: 'material', sell: 2, ic: ['bag', '#c8a86a', '#8a6a3a'] },
  hardware: { name: 'Hardware', kind: 'material', sell: 10, ic: ['gear', '#8a8a92', '#5a5a62'] },
  emptyjug: { name: 'Empty jug', kind: 'material', sell: 2, ic: ['bottle', '#c8b89a', '#8a7a5a'] },
  hotwater: { name: 'Hot spring water', kind: 'product', sell: 10, ic: ['bottle', '#2a9d8f', '#f4f2ec'] },
  coldwater: { name: 'Cold spring water', kind: 'product', sell: 14, ic: ['bottle', '#7ab8e0', '#f4f2ec'] },
  greens: { name: 'Wild greens', kind: 'forage', sell: 8, energy: 8, ic: ['leaf', '#5aa84a', '#2a6a2a'] },
  pineknot: { name: 'Pine knot', kind: 'forage', sell: 6, ic: ['log', '#b07a3a', '#6a4a2a'] },
  hickory: { name: 'Hickory nuts', kind: 'forage', sell: 14, energy: 10, ic: ['nut', '#a8784a', '#6a4a2a'] },
  acorn: { name: 'Acorns', kind: 'forage', sell: 6, ic: ['nut', '#8a6a3a', '#5a4a2a'] },
  blackberry: { name: 'Blackberries', kind: 'forage', sell: 12, energy: 10, ic: ['berry', '#3a2a5a', '#3a6a2a'] },
  mushroom: { name: 'Woodland mushroom', kind: 'forage', sell: 16, energy: 8, ic: ['mushroom', '#c8a888', '#8a6a4a'] },
  oakleaf: { name: 'Maple-leaf oak leaf', kind: 'forage', sell: 30, ic: ['leaf', '#c8501f', '#8a3a1a'] },
  milk: { name: 'Milk', kind: 'product', sell: 30, energy: 15, ic: ['bottle', '#f4f2ec', '#c8c8d0'] },
  goatmilk: { name: 'Goat milk', kind: 'product', sell: 44, energy: 15, ic: ['bottle', '#f4f0e0', '#c8c0a8'] },
  egg: { name: 'Egg', kind: 'product', sell: 30, energy: 10, ic: ['egg', '#f4ecd8', '#d8c8a8'] },
  cornmeal: { name: 'Cornmeal', kind: 'craft', sell: 52, energy: 20, ic: ['bag', '#e8d07a', '#a8904a'] },
  shingles: { name: 'Shingles', kind: 'craft', sell: 10, ic: ['plank', '#b88a5a', '#7a5a3a'] },
  staves: { name: 'Barrel staves', kind: 'craft', sell: 16, ic: ['plank', '#a8784a', '#6a4a2a'] },
  charcoal: { name: 'Charcoal', kind: 'craft', sell: 22, ic: ['stone', '#3a3a3a', '#1a1a1a'] },
  whetstone: { name: 'Whetstone', kind: 'craft', sell: 40, ic: ['shard', '#f4f6f5', '#8a8a8a'] },
  tea: { name: 'Spring-water greens tea', kind: 'food', sell: 30, energy: 40, ic: ['cup', '#2a9d8f', '#f4f2ec'] },
  preserves: { name: 'Preserves', kind: 'craft', sell: 120, energy: 25, ic: ['jar', '#c8304a', '#e8e0d0'] },
  cheese: { name: 'Goat cheese', kind: 'craft', sell: 130, energy: 30, ic: ['wedge', '#f0e0a0', '#c8b070'] },
  picnic: { name: 'Picnic lunch', kind: 'food', sell: 280, energy: 85, ic: ['basket', '#b08a5a', '#d8402a'] },
  fence: { name: 'Fence', kind: 'placeable', sell: 1, ic: ['fence', '#9a7a5a', '#6a4a2a'] },
  chest: { name: 'Chest', kind: 'placeable', sell: 10, ic: ['chest', '#9a6a3a', '#d4af37'] },
  sprinkler: { name: 'Sprinkler', kind: 'placeable', sell: 30, ic: ['sprinkler', '#8a8a92', '#4fc3ff'] },
  drip: { name: 'Drip line', kind: 'placeable', sell: 60, ic: ['sprinkler', '#3a3a3a', '#4fc3ff'] },
  hut: { name: 'Rental hut', kind: 'placeable', sell: 0, ic: ['hut', '#a58a64', '#5a4330'] },
  stand: { name: 'Roadside stand', kind: 'placeable', sell: 0, ic: ['stand', '#f26b5b', '#3fbfb5'] },
  tub: { name: 'Race tub', kind: 'craft', sell: 0, ic: ['tub', '#f4f2ec', '#b5654a'] },
};

// Fish: water kinds creek / lake. ch = chapters. sell game prices.
export const FISH = {
  bream: { name: 'Bream', w: ['creek', 'lake'], ch: [1, 2, 3, 4, 5, 6], seasons: SEASONS, sell: 3, p: 5, ic: ['fish', '#c8a040', '#3a6a8a'] },
  catfish: { name: 'Channel catfish', w: ['creek', 'lake'], ch: [1, 2, 3, 4, 5, 6], seasons: ['sp', 'su', 'fa'], sell: 7, p: 3, ic: ['fish', '#7a7a6a', '#4a4a3a'] },
  gar: { name: 'Gar', w: ['creek'], ch: [1, 2, 3], seasons: ['su', 'fa'], sell: 11, p: 1.5, ic: ['fish', '#8a9a6a', '#4a5a3a'] },
  drum: { name: 'Freshwater drum', w: ['creek'], ch: [1, 2, 3], seasons: ['sp', 'su', 'fa', 'wi'], sell: 6, p: 2, ic: ['fish', '#b8b8a8', '#6a6a5a'] },
  bass: { name: 'Largemouth bass', w: ['lake'], ch: [4, 5, 6], seasons: SEASONS, sell: 11, p: 3, ic: ['fish', '#5a8a3a', '#2a4a2a'] },
  crappie: { name: 'White crappie', w: ['lake'], ch: [4, 5, 6], seasons: ['wi', 'sp', 'fa'], sell: 8, p: 3, ic: ['fish', '#d8d8c8', '#5a6a5a'] },
  whitebass: { name: 'White bass', w: ['lake'], ch: [4, 5, 6], seasons: ['sp', 'su'], sell: 9, p: 2, ic: ['fish', '#e8e8e0', '#7a8a9a'] },
  striper: { name: 'Striped bass', w: ['lake'], ch: [5, 6], seasons: ['fa', 'wi', 'sp'], sell: 21, p: 1, ic: ['fish', '#c8d0d8', '#3a3a4a'] },
  walleye: { name: 'Walleye', w: ['lake'], ch: [5, 6], seasons: ['wi', 'sp'], sell: 18, p: 1, ic: ['fish', '#c8b048', '#6a5a2a'] },
  trout: { name: 'Rainbow trout', w: ['creek'], ch: [6], seasons: ['fa', 'wi'], sell: 14, p: 2, ic: ['fish', '#a8c8a0', '#d8607a'] },
};
for (const [id, f] of Object.entries(FISH)) ITEMS[id] = { name: f.name, kind: 'fish', sell: f.sell, energy: 12, ic: f.ic };
for (const [id, c] of Object.entries(CROPS)) {
  ITEMS[id] = { name: c.name, kind: 'crop', sell: c.sell, energy: Math.max(4, Math.round(c.sell / 4)), ic: c.ic };
  ITEMS['seed:' + id] = { name: c.name + ' seeds', kind: 'seed', crop: id, sell: Math.floor(c.seed / 2), ic: ['seed', c.ic[1], c.ic[2]] };
}
// Pre-Art per-tool motion archetype contract handed off to WF-4 W6-S5-05 / Wave 3 W4-S1-01 (CD-WF4-01/02).
export const TOOL_ARCHETYPES = Object.freeze({
  hoe: Object.freeze({ profile: 'overhead_strike', maxMs: 240, arc: 'downward_strike', behindHead: true, handoff: 'WF-4 W6-S5-05' }),
  tiller: Object.freeze({ profile: 'horizontal_sweep_push', maxMs: 280, arc: 'low_two_hand_push', behindHead: false, multiTileFx: true, handoff: 'WF-4 W6-S5-05' }),
  jug: Object.freeze({ profile: 'forward_pour_hold', maxMs: 260, arc: 'forward_tilt_pour', behindHead: false, handoff: 'WF-4 W6-S5-05' }),
  axe: Object.freeze({ profile: 'overhead_strike', maxMs: 270, arc: 'downward_strike', behindHead: true, handoff: 'WF-4 W6-S5-05' }),
  pick: Object.freeze({ profile: 'overhead_strike', maxMs: 280, arc: 'downward_strike', behindHead: true, handoff: 'WF-4 W6-S5-05' }),
  scythe: Object.freeze({ profile: 'horizontal_sweep_push', maxMs: 240, arc: 'horizontal_sweep', behindHead: false, handoff: 'WF-4 W6-S5-05' }),
  rod: Object.freeze({ profile: 'forward_pour_hold', maxMs: 220, arc: 'forward_cast_rod_tip', behindHead: false, lineAnchor: 'rodTip', handoff: 'WF-4 W6-S5-05' }),
});
// WF-1 Locked 6-Era Cross-Discipline Cohesion Matrix (W1-S1-02): binds WF-1 eras to downstream
// WF-3 (1807 Arkansas log/plank hut & era kits), WF-5 (bundled pixel display/wipe typography per CD-WF0-03/CD-WF6-04),
// and WF-4 (procedural WebAudio ambient beds & era chimes obeying CD-WF6-02 and DIS-04).
export const ERA_COHESION = Object.freeze({
  invariants: Object.freeze({
    noNewFontDownloads: true,
    preserveVistasAndEraFrames: true,
    pixelWipeBanner: true,
    noMusicTracks: true,
    dis04AudioGate: true,
    settlerHut1807Asset: 'prop-hut / bld-hut',
  }),
  eras: Object.freeze([
    Object.freeze({
      ch: 1, year: 1807, steward: 'Ada Vale', title: 'Steam Valley',
      wf3Art: 'Arkansas rough-hewn notched-log/plank settler cabin replacing bld-hut.png & <=2-tile prop-hut.png (W3-S3-01)',
      wf5DisplayVar: '--disp-frontier', wf5DisplayFont: 'Pixelify Sans', wf5Frame: 'stitch', vista: 'vista-1',
      wf4Ambience: 'ch1-farm-day', wf4ChimeKey: 'D pentatonic (wood/hollow)', wf4UiClick: 'wood-tap',
    }),
    Object.freeze({
      ch: 2, year: 1871, steward: 'Caleb Vale', title: 'The Reservation',
      wf3Art: 'Pixelized Ch 1-2 thermal pools, plank bridges, and stone-curbed Cold Spring basin (W3-S2-04 / W3-S3-03)',
      wf5DisplayVar: '--disp-frontier', wf5DisplayFont: 'Pixelify Sans', wf5Frame: 'grain', vista: 'vista-2',
      wf4Ambience: 'ch2-mill-day', wf4ChimeKey: 'G folk fifth (plank/mill)', wf4UiClick: 'plank-tick',
    }),
    Object.freeze({
      ch: 3, year: 1886, steward: 'Nora Vale', title: 'Golden Age of the Row',
      wf3Art: '16-bit character atlases & 18 3:4 pixel portraits preserving AC34 chibi scale (W3-S1-01/02, CD-WF6-03)',
      wf5DisplayVar: '--disp-victorian', wf5DisplayFont: 'Pixelify Sans', wf5Frame: 'bead', vista: 'vista-3',
      wf4Ambience: 'ch3-row-day', wf4ChimeKey: 'A warm triad (brass/steam)', wf4UiClick: 'brass-click',
    }),
    Object.freeze({
      ch: 4, year: 1931, steward: 'Ray Vale', title: 'The Open Town',
      wf3Art: 'Inland Lake Hamilton shoreline & Deco night windows preserving CLUB neon (W3-S2-03, CD-WF2-04)',
      wf5DisplayVar: '--disp-deco', wf5DisplayFont: 'Silkscreen', wf5Frame: 'double', vista: 'vista-4',
      wf4Ambience: 'ch4-town-night', wf4ChimeKey: 'F major-6th (Deco muted)', wf4UiClick: 'deco-snap',
    }),
    Object.freeze({
      ch: 5, year: 1955, steward: 'June Vale', title: 'Mid-Century',
      wf3Art: 'Calibrated hydrant/stand/vehicle props & Garden tiller packed icon (W3-S3-02 / W3-S3-12)',
      wf5DisplayVar: '--disp-mid', wf5DisplayFont: 'Jersey 10', wf5Frame: 'chrome', vista: 'vista-5',
      wf4Ambience: 'ch5-farm-rain', wf4ChimeKey: 'Bb bright fourth (chrome/motel)', wf4UiClick: 'chrome-click',
    }),
    Object.freeze({
      ch: 6, year: 2026, steward: 'Sam Vale', title: 'Today',
      wf3Art: 'Open-air Farmers Market roof night-mask exemption & Maurice Restoration Kiosk prop-fund (W3-S2-03 / W3-S3-02)',
      wf5DisplayVar: '--disp-modern', wf5DisplayFont: 'Pixelify Sans', wf5Frame: 'led', vista: 'vista-6',
      wf4Ambience: 'ch6-lake-day', wf4ChimeKey: 'C open major-9th (restored glass)', wf4UiClick: 'glass-tap',
    }),
  ]),
});
const chapterOf = (chOrS) => (typeof chOrS === 'number' ? chOrS : (chOrS && chOrS.ch) || 1);
// Era-aware tool naming & icon lookup (W1-S5-03; coordinates with W1-S4-02 Brass-Spout Jug via S.flags.brassJug).
export function toolDisplay(id, chOrS) {
  const ch = chapterOf(chOrS);
  if (id === 'hoe' && ch >= 5) return { id, iconId: 'tiller', name: 'Garden tiller', archetype: 'tiller' };
  if (id === 'jug' && chOrS && typeof chOrS === 'object' && chOrS.flags && chOrS.flags.brassJug) {
    return { id, iconId: 'jug', name: 'Brass-spout watering jug', archetype: 'jug' };
  }
  const it = ITEMS[id];
  return { id, iconId: id, name: it ? it.name : id, archetype: it && it.kind === 'tool' ? id : null };
}
export const itemName = (id, chOrS) => toolDisplay(id, chOrS).name;
export const itemIconId = (id, chOrS) => toolDisplay(id, chOrS).iconId;
const BASE = { milk: 2, goatmilk: 4, egg: 5, cornmeal: 2, shingles: 2, staves: 2, charcoal: 2, preserves: 3, cheese: 4, picnic: 5,
  hardware: 3, sprinkler: 5, drip: 6, coldwater: 2 };
for (const [id, it] of Object.entries(ITEMS)) it.base = it.kind === 'crop' ? CROPS[id].ch[0] : it.kind === 'seed' ? CROPS[it.crop].ch[0] : (BASE[id] || 1);
// Sell price of an item in a chapter (game prices).
export const sellPrice = (id, ch) => {
  const it = ITEMS[id];
  if (!it || !it.sell) return 0;
  // Wild goods (fish, forage, raw materials, bottled spring water) rise more slowly than farm goods.
  const r = CHAPTER_PRICE[ch] / CHAPTER_PRICE[it.base];
  const wild = ['fish', 'forage', 'material'].includes(it.kind) || id === 'hotwater' || id === 'coldwater';
  return Math.max(1, Math.round(it.sell * (wild ? Math.sqrt(r) : r)));
};
export const seedPrice = (crop, ch) => Math.max(1, Math.round(CROPS[crop].seed * CHAPTER_PRICE[ch] / CHAPTER_PRICE[CROPS[crop].ch[0]]));
export const LEAF_FACT = 'f-maple-leaf-oak';

// Forage tables by season (spawned on ridge/forest tiles each morning).
export const FORAGE = {
  sp: ['greens', 'greens', 'pineknot', 'mushroom'],
  su: ['blackberry', 'blackberry', 'pineknot', 'greens'],
  fa: ['hickory', 'acorn', 'mushroom', 'hickory', 'oakleaf'],
  wi: ['pineknot', 'greens', 'acorn'],
};

// ---------- recipes ----------
// at: where it can be made ('pack' = anywhere from the inventory, 'mill' = the water mill).
export const RECIPES = {
  whetstone: { out: ['whetstone', 1], in: { novaculite: 2, stone: 1 }, ch: [1, 2, 3, 4, 5, 6], at: 'pack' },
  fence: { out: ['fence', 2], in: { wood: 2 }, ch: [1, 2, 3, 4, 5, 6], at: 'pack' },
  chest: { out: ['chest', 1], in: { wood: 20 }, ch: [1, 2, 3, 4, 5, 6], at: 'pack' },
  hut: { out: ['hut', 1], in: { wood: 50, stone: 20 }, ch: [1], at: 'pack' },
  tea: { out: ['tea', 1], in: { greens: 1, hotwater: 1 }, ch: [1, 2, 3, 4, 5, 6], at: 'pack' },
  shingles: { out: ['shingles', 2], in: { wood: 3 }, ch: [2, 3], at: 'pack' },
  staves: { out: ['staves', 2], in: { wood: 4 }, ch: [2, 3], at: 'pack' },
  charcoal: { out: ['charcoal', 1], in: { wood: 5 }, ch: [2, 3, 4], at: 'pack' },
  cornmeal: { out: ['cornmeal', 1], in: { corn: 1 }, ch: [2], at: 'mill' },
  preserves: { out: ['preserves', 1], in: { strawberry: 3 }, ch: [3, 4, 6], at: 'pack', alt: [{ tomato: 4 }, { blueberry: 3 }] },
  cheese: { out: ['cheese', 1], in: { goatmilk: 2 }, ch: [4], at: 'pack' },
  picnic: { out: ['picnic', 1], in: { egg: 1, sweetcorn: 1, watermelon: 1 }, ch: [5], at: 'pack' },
  sprinkler: { out: ['sprinkler', 1], in: { hardware: 1, stone: 5 }, ch: [5, 6], at: 'pack' },
  drip: { out: ['drip', 1], in: { hardware: 2, quartz: 1 }, ch: [6], at: 'pack' },
  stand: { out: ['stand', 1], in: { wood: 30, hardware: 2 }, ch: [5], at: 'pack' },
  tub: { out: ['tub', 1], in: { wood: 30, hardware: 4 }, ch: [6], at: 'pack' },
};

// ---------- shops (per chapter) ----------
// Seeds are added automatically from the chapter's crops (in season). price: game dollars.
export const SHOPS = {
  1: { name: 'Trade camp', keeper: 'margaux', stock: [['emptyjug', 6], ['tea', 70]] },
  2: { name: 'Valley Street store', keeper: null, stock: [['emptyjug', 6], ['feed', 5], ['animal', 500]] },
  3: { name: 'Central Avenue store', keeper: null, stock: [['emptyjug', 6], ['feed', 6], ['hardware', 40], ['brassjug', 350], ['animal', 600], ['brickhouse', 800]] },
  4: { name: 'Feed & seed', keeper: null, stock: [['emptyjug', 8], ['feed', 8], ['hardware', 45], ['brassjug', 350], ['animal', 700]] },
  5: { name: 'Farm supply', keeper: null, stock: [['emptyjug', 8], ['feed', 8], ['hardware', 50], ['animal', 450]] },
  6: { name: 'Hardware & garden', keeper: null, stock: [['emptyjug', 10], ['feed', 10], ['hardware', 60], ['animal', 600]] },
};
export const ANIMALS = {
  cow: { name: 'Milk cow', product: 'milk' },
  goat: { name: 'Goat', product: 'goatmilk' },
  hen: { name: 'Hen', product: 'egg' },
};
export const PEN_MAX = 4;

// ---------- tool energy ----------
export const ENERGY = { hoe: 2, jug: 1, brassJug: 2, axe: 3, pick: 3, scythe: 1, rod: 4, tiller: 3, fillJug: 2 };
export const SPRING_DRAW_CAP = 6;
export const JUG_CAP = [0, 12, 20, 20, 20];
export const SOAK_FEE = [0, 0, 0, 5, 10, 15, 35];
// W1-S4-08: a soak restores SOAK_ENERGY, and SOAK_FOG_BONUS more on a steam-fog day (game numbers). A fog day also
// brings FOG_RIPPLES extra fishing ripples to each water, and acorns go in the trough as feed, 1 for 1.
export const SOAK_ENERGY = 30;
export const SOAK_FOG_BONUS = 10;
export const FOG_RIPPLES = 2;
export const TROUGH_FEED = ['hay', 'feed', 'acorn'];
// W1-S1-18: the soak toast in each era's own setting (game flavor; the places come from the chapter intros and the
// pool the renderer draws: an open hillside pool in Chapters 1-2, a stone basin below the Row from 1886).
export const SOAK_LINE = [null,
  'You ease into a steaming pool on the hillside',
  'A long soak in the open pool as steam drifts past the plank bathhouses',
  'A hot soak in the stone basin below the Row',
  'A hot soak below the finished Row, with steam rising into the town',
  'A hot soak the old-fashioned way, while the motor hotels fill up along the avenue',
  'A hot soak at the springs, where the old bathhouses have found new lives',
];

// ---------- people ----------
// skin: index into the skin palette. Schedules: [minuteOfDay, placeId]. Places come from world.js.
// gifts: love / like / dislike item ids or kinds ('kind:crop'). Lines: { h: min hearts, t, s?: season, fact? }.
export const PEOPLE = {
  // Chapter 1
  josiah: { ch: 1, name: 'Josiah Crane', role: 'Trapper; rents out his spare cabin', home: 'josiahHome',
    look: { shirt: '#6a5a3a', pants: '#4a3a2a', hat: 'cap-fur', hair: '#6a6a6a', skin: 1, beard: true },
    sched: [[360, 'josiahHome'], [450, 'creek'], [690, 'tradeCamp'], [840, 'ridge'], [1080, 'josiahHome']],
    gifts: { love: ['hickory', 'catfish'], like: ['kind:fish', 'corn', 'tea'], dislike: ['acorn'] },
    favor: { type: 'parcel', label: 'Firewood & hickory parcel (once)', items: [['hickory', 2], ['wood', 8]], line: 'Here\'s split firewood and hickory nuts for a steady creek neighbor.' },
    thanks: 'Good work, Ada. You hold your own on this creek—take your share.',
    react: {
      love: 'Josiah lights up. "Now that\'s creek-country gold—best thing you could\'ve brought me."',
      like: 'Josiah nods with a grin. "Mighty fine. That\'ll keep me going on the ridge trail."',
      neutral: 'Josiah tips his fur cap. "Much obliged, Ada. Useful enough around camp."',
      dislike: 'Josiah squints at it. "Got plenty of those lying under every tree out here."',
    },
    mid: 'You\'re making a real homestead out of that creek bottom, Ada. Folks coming up the trail are already asking about your place.',
    lines: [
      { h: 0, t: 'Name\'s Josiah. I trap up and down this creek. Folks come for the hot water and stay a week in my spare cabin.' },
      { h: 0, t: 'Ridge rock up north, the white kind, takes an edge like nothing else. Sharpen your tools on it and the work goes easier.' },
      { h: 0, s: 'fa', t: 'Hickories are dropping. Best eating in these hills, if the squirrels leave you any.' },
      { h: 1, t: 'Catfish lie deep under the bridge in the heat of the day. Morning\'s better.' },
      { h: 2, t: 'Explorers came up this creek three winters back, they say, with thermometers and jars. Wrote down that the water was near boiling.', fact: 'f-temp-1804' },
      { h: 3, t: 'You\'re steady, Ada. I\'d trust you with my traps.' },
    ] },
  margaux: { ch: 1, name: 'Margaux Delacroix', role: 'River trader; runs the trade camp', home: 'margauxHome',
    look: { shirt: '#2b4c6b', pants: '#5a3a3a', hat: 'scarf', hair: '#2a1a12', dress: true, skin: 2 },
    sched: [[360, 'margauxHome'], [480, 'tradeCamp'], [1020, 'creek'], [1140, 'margauxHome']],
    gifts: { love: ['whetstone', 'novaculite'], like: ['squash', 'hickory', 'kind:fish'], dislike: ['pineknot'] },
    favor: { type: 'shop', pct: 0.1, label: '10% off at the Trade camp', line: 'Friends don\'t pay full river-trader markups—take 10% off at my trade camp.' },
    thanks: 'Magnifique! My flatboat rides low and proud with this load—here is your coin.',
    react: {
      love: 'Margaux lights up. "Oh, très bien! Downriver buyers would fight over this, and I\'m keeping it."',
      like: 'Margaux smiles warmly. "A smart choice, Ada. Good trade goods are always welcome."',
      neutral: 'Margaux tucks it into her satchel. "Merci. A fair gift from a fair neighbor."',
      dislike: 'Margaux wrinkles her nose. "Non, non—keep the pitch and splinters off my ledger."',
    },
    mid: 'Half the valley is talking about the Vale farm now. Keep this pace up and you\'ll outgrow my trade boat.',
    lines: [
      { h: 0, t: 'Bonjour. I trade up and down the river: seed, salt, jugs. I buy what grows and what swims.' },
      { h: 0, t: 'Whetstones sell well downriver. Trappers need a fine edge for their knives.' },
      { h: 1, t: 'Travelers tell a tale that the springs were neutral ground where enemies laid down arms. The historians say it is a later embellishment.', legend: true },
      { h: 1, t: 'Another tale says a Spanish explorer bathed here in 1541. Pretty story. No firm proof.', fact: 'f-desoto-legend', legend: true },
      { h: 2, t: 'Bring me corn and fish and I can fill a whole boat for Natchez.' },
      { h: 3, t: 'You bargain fairly. Rare on this river.' },
    ] },
  ezra: { ch: 1, name: 'Ezra Pell', role: 'Health seeker taking the waters', home: 'ezraHome',
    look: { shirt: '#c8c0b0', pants: '#5a5a5a', hat: 'brim', hair: '#a89a8a', skin: 0 },
    sched: [[360, 'ezraHome'], [480, 'soak'], [660, 'springs'], [900, 'tradeCamp'], [1020, 'soak'], [1110, 'ezraHome']],
    gifts: { love: ['tea', 'hotwater'], like: ['greens', 'radish', 'beans'], dislike: ['stone'] },
    favor: { type: 'parcel', label: 'Wild greens & spare jugs (once)', items: [['greens', 3], ['emptyjug', 2]], line: 'Fresh ridge greens and two spare jugs—my thanks for looking out for an old traveler.' },
    thanks: 'Bless you, Ada—a dry roof over my aching bones is worth more than silver.',
    react: {
      love: 'Ezra lights up. "Just what my joints were praying for! You\'ve got a healer\'s instinct."',
      like: 'Ezra sighs happily. "That\'s gentle on an old traveler. Thank you kindly."',
      neutral: 'Ezra adjusts his brimmed hat. "Thoughtful of you to think of me between chores."',
      dislike: 'Ezra winces softly. "My knees already feel heavy as gravel without carrying more."',
    },
    mid: 'I can smell woodsmoke and turned earth all the way from the pools. You\'re giving this valley roots, Ada.',
    lines: [
      { h: 0, t: 'My joints ache, so I came a long way to sit in hot water. The hut I\'m in leaks.' },
      { h: 0, t: 'Someone ought to build a proper hut or two for us. We\'d pay rent gladly.' },
      { h: 1, t: 'A trapper by the name of Percival, they say, built cabins at the springs to rent to folks like me.', fact: 'f-percival' },
      { h: 2, t: 'The steam in the morning hangs in the valley like a cloud. You can see it from the ridge.' },
      { h: 3, t: 'I walk farther every day. Maybe it\'s the water. Maybe it\'s your greens.' },
    ] },
  // Chapter 2
  corinna: { ch: 2, name: 'Corinna Bell', role: 'Keeps a boardinghouse on Valley Street', home: 'inn',
    look: { shirt: '#6a3a5a', pants: '#3a2a3a', hat: 'bonnet', hair: '#4a2a1a', dress: true, apron: '#ddd4c0', skin: 1 },
    sched: [[360, 'inn'], [600, 'store'], [720, 'inn'], [960, 'mill'], [1080, 'inn']],
    gifts: { love: ['cornmeal', 'milk'], like: ['potato', 'cabbage', 'wheat'], dislike: ['charcoal'] },
    favor: { type: 'parcel', label: 'Pantry wheat & hay parcel (once)', items: [['wheat', 2], ['hay', 4]], line: 'Spare grain and barn hay from my boardinghouse shed, Caleb—a neighbor\'s share.' },
    thanks: 'Fresh meal for the supper pans! My boarders will sing your praises—here\'s your pay.',
    react: {
      love: 'Corinna lights up. "Oh, Caleb, straight to my kitchen shelf! Nothing beats farm-fresh for the table."',
      like: 'Corinna smooths her apron. "That\'ll stretch tonight\'s stew nicely. Thank you, dear."',
      neutral: 'Corinna sets it by the pantry. "How polite of you to stop by Valley Street with this."',
      dislike: 'Corinna waves it away from her linen. "Keep that soot out of my boardinghouse, please."',
    },
    mid: 'Every boarder at my table knows the Vale name now, Caleb. Valley Street runs steadier when your wagon rolls in.',
    lines: [
      { h: 0, t: 'Twenty-four hotels and boardinghouses in this valley and every one wants cornbread.' },
      { h: 0, t: 'Take your corn to the mill on the creek. Meal keeps; ears don\'t.' },
      { h: 1, t: 'My boarders come for the baths and complain about the stage from Malvern. Twenty-one miles of ruts.' },
      { h: 2, t: 'During the war this whole town emptied out. Most of us came back to ashes.' },
      { h: 3, t: 'You\'re welcome at my table any day, Caleb Vale.' },
    ] },
  amos: { ch: 2, name: 'Amos Thorne', role: 'Drives the stage to Malvern', home: 'stage',
    look: { shirt: '#5a4a3a', pants: '#2a2a2a', hat: 'brim', hatStyle: 'coachman', hatColor: '#4e4238', neckerchief: '#c83030', hair: '#1a1a1a', skin: 3, beard: true },
    sched: [[360, 'stage'], [540, 'street'], [780, 'stage'], [1020, 'inn'], [1140, 'stage']],
    gifts: { love: ['staves', 'tea'], like: ['shingles', 'corn', 'kind:fish'], dislike: ['greens'] },
    favor: { type: 'parcel', label: 'Malvern stage feed sack (once)', items: [['feed', 6]], line: 'Extra sack of feed off the Malvern stage—figured your pen could use it.' },
    thanks: 'Tight shingles and straight grain—that\'ll keep the Malvern rain off Valley Street. Your pay, Caleb.',
    react: {
      love: 'Amos lights up. "Now you\'re talking! That\'s a real treat after twenty miles of mud and ruts."',
      like: 'Amos chuckles. "Sturdy stuff. I\'ll stow it right beside the driver\'s box."',
      neutral: 'Amos tips his hat. "Obliged, neighbor. Better than a broken wheel spoke."',
      dislike: 'Amos laughs dryly. "Leave the weeds to the horses, Caleb—I eat heartier fare."',
    },
    mid: 'Even the riders off the Malvern stage are asking whose farm that is by the creek. You\'ve turned a real corner.',
    lines: [
      { h: 0, t: 'Stage to Malvern and back. Most of a day each way when the creeks are up.' },
      { h: 0, t: 'Every roof on this street needs shingles. Split me some and I\'ll see they get nailed down.' },
      { h: 1, t: 'Talk is a railroad\'s coming. Then where will I be?' },
      { h: 2, t: 'Robbers, floods, broken axles. I\'ve seen \'em all on that road.' },
      { h: 3, t: 'You\'re the only farmer who never haggles. I like that.' },
    ] },
  lucius: { ch: 2, name: 'Lucius Greer', role: 'Druggist who wants to bottle spring water', home: 'drug',
    look: { shirt: '#f0ece0', pants: '#2a2a3a', hat: 'none', hair: '#8a7a6a', vest: '#2e2a30', skin: 0, glasses: true },
    sched: [[360, 'drug'], [600, 'coldspring'], [780, 'drug'], [1020, 'springs'], [1110, 'drug']],
    gifts: { love: ['coldwater', 'quartz'], like: ['hotwater', 'greens', 'mushroom'], dislike: ['hay'] },
    favor: { type: 'shop', pct: 0.1, label: '10% off at the Valley Street store', line: 'Put in a good word with the Valley Street merchant—10% off for a Vale.' },
    thanks: 'Crystal clear and cool as mountain shade! My first crates will carry this water proud—take your pay.',
    react: {
      love: 'Lucius lights up. "Remarkable! Pure as anything in my apothecary—truly first-rate, Caleb."',
      like: 'Lucius polishes his spectacles. "Most promising. I shall examine this closely at the counter."',
      neutral: 'Lucius gives a measured nod. "A civil gesture. My thanks for calling by the drugstore."',
      dislike: 'Lucius coughs lightly. "Goodness, hay dust plays havoc with my bottling labels."',
    },
    mid: 'Business is humming along the street, Caleb, and your farm is right at the heart of it. Keep going.',
    lines: [
      { h: 0, t: 'Hot water heals the bathers. Cold water, sir, can travel. I mean to bottle it.' },
      { h: 0, t: 'The cold spring up on the ridge north of your place runs sweet. Fill jugs there for me?' },
      { h: 1, t: 'A pharmacist named Greene and his brother started selling bottled spring water this very year, I hear.', fact: 'f-bottling-1871' },
      { h: 2, t: 'That water is cold, not hot. Cold travels better in a crate.', fact: 'f-cold-spring' },
      { h: 3, t: 'If my bottles ever reach Washington, I\'ll tell them a Vale filled the first ones.' },
    ] },
  // Chapter 3
  duval: { ch: 3, name: 'Augustin Duval', role: 'Head chef at the grand hotel', home: 'hotel',
    look: { shirt: '#f4f2ec', pants: '#2a2a2a', hat: 'toque', hair: '#3a2a1a', skin: 1 },
    sched: [[360, 'hotel'], [540, 'store'], [660, 'hotel'], [960, 'street'], [1080, 'hotel']],
    gifts: { love: ['strawberry', 'preserves'], like: ['tomato', 'milk', 'cabbage'], dislike: ['acorn'] },
    favor: { type: 'shop', pct: 0.1, label: '10% off at the Central Avenue store', line: 'My hotel supplier extends the house rate to you, Nora—10% off at the store.' },
    thanks: 'Superbe! Tonight\'s dining room will taste the Ouachitas on every plate—accept your payment, Nora.',
    react: {
      love: 'Augustin lights up. "Ah, magnifique! The aroma, the balance—worthy of the grandest table on the Row!"',
      like: 'Augustin nods approvingly. "Good color, honest flavor. My sous-chefs can work with this."',
      neutral: 'Augustin sets it on the marble counter. "Merci, Nora. Simple, yet serviceable."',
      dislike: 'Augustin lifts both hands in dismay. "Non, madame—my guests are bathers, not squirrels!"',
    },
    mid: 'Word has reached every kitchen on Central Avenue, Nora. With a farm like yours, this valley truly shines.',
    lines: [
      { h: 0, t: 'Three hundred guests and every one expects a Baden-Baden table. I need tomatoes and berries.', fact: 'f-baden-baden' },
      { h: 0, t: 'The train brings guests by the hundred. It does not bring fresh berries.' },
      { h: 1, t: 'A course is twenty-one baths, they say. Twenty-one days of my cooking. I must not repeat a menu.', fact: 'f-course' },
      { h: 2, t: 'Build in brick, mon amie. This town has burned before and will again.' },
      { h: 3, t: 'Your strawberries are the best on Central Avenue. I tell everyone.' },
    ] },
  hattie: { ch: 3, name: 'Hattie Coleman', role: 'Bath attendant on the Row', home: 'hattieHome',
    look: { shirt: '#ffffff', pants: '#3a5a7a', hat: 'cap', hatColor: '#f4f2ec', hair: '#1a1210', dress: true, apron: '#f6f4ee', skin: 4 },
    sched: [[360, 'hattieHome'], [450, 'bathhouse'], [780, 'springs'], [840, 'bathhouse'], [1080, 'hattieHome']],
    gifts: { love: ['tea', 'blackberry'], like: ['milk', 'strawberry', 'hotwater'], dislike: ['charcoal'] },
    favor: { type: 'soak', pct: 0.1, label: '10% off hot-spring soaks', line: 'Whenever you come by the Row for a soak, Nora, you get my neighbor\'s rate—10% off.' },
    thanks: 'Right on time before the afternoon rush—the tanks stay piping hot thanks to you, Nora.',
    react: {
      love: 'Hattie lights up. "Oh, Nora, you remembered! After a long shift in the steam room, this is pure comfort."',
      like: 'Hattie smiles warmly. "That\'s mighty thoughtful of you. I\'ll enjoy this after my shift."',
      neutral: 'Hattie folds a fresh towel over her arm. "Thank you, Nora. Kind of you to bring it by."',
      dislike: 'Hattie shakes her head. "Lord knows I scrub enough smudges off bathhouse tile already."',
    },
    mid: 'Half the Row is talking about your steady work, Nora. Folks can feel the whole town coming into its golden years.',
    lines: [
      { h: 0, t: 'I\'ve worked these tubs eleven years. Hot packs, towels, the timing of it. Bathers come in stiff and walk out loose.' },
      { h: 0, t: 'Fill jugs at the hot spring for me when you pass. The house tank runs low by afternoon.' },
      { h: 1, t: 'Most attendants on the Row are Black, like me. In these years we may only bathe outside the hours the doctors call best, ten to noon.', ref: 'c-best-hours' },
      { h: 2, t: 'The government built a free bathhouse for folks who can\'t pay. Congress passed it back in 1878.', fact: 'f-free-bathhouse' },
      { h: 3, t: 'One day there\'ll be a bathhouse that\'s ours from the cellar up. I mean to see it.' },
      { h: 4, t: 'You listen, Nora. That counts for a lot.' },
    ] },
  walt: { ch: 3, name: 'Walt Brennan', role: 'Trainer for a visiting ballclub', home: 'depot',
    look: { shirt: '#e8e0d0', pants: '#3a3a5a', hat: 'cap', hair: '#a86a3a', skin: 0 },
    sched: [[360, 'depot'], [480, 'ballfield'], [720, 'store'], [840, 'ballfield'], [1080, 'depot']],
    gifts: { love: ['milk', 'cabbage'], like: ['potato', 'wheat', 'tomato'], dislike: ['greens'] },
    favor: { type: 'parcel', label: 'Ballclub feed & hay parcel (once)', items: [['feed', 6], ['hay', 4]], line: 'The boys hauled extra feed and hay—yours for keeping the club fed, Nora.' },
    thanks: 'That\'s big-league fuel right there! The club\'ll run twice as hard up the mountain—here\'s your purse.',
    react: {
      love: 'Walt lights up. "Home run, Nora! That\'s the exact stuff that keeps a ballclub in fighting shape."',
      like: 'Walt grins under his cap. "Solid hustle. The boys and I will put this to good use."',
      neutral: 'Walt tosses it from hand to hand. "Appreciate you swinging by the diamond, Nora."',
      dislike: 'Walt winces. "Rabbit food? Try feeding that to nine hungry infielders!"',
    },
    mid: 'The boys on the ballclub swear by your produce, Nora. One more big push and you\'ll have the whole town cheering.',
    lines: [
      { h: 0, t: 'Our boys came south to boil out the winter. Spring training, the papers call it.', fact: 'f-white-stockings' },
      { h: 0, t: 'Ballplayers eat like horses. Milk and cabbage, a whole wagonload.' },
      { h: 1, t: 'They run up the mountain trails every morning and soak every afternoon.' },
      { h: 2, t: 'The railroad from Malvern is narrow gauge, three feet. Rattles your teeth.', fact: 'f-narrow-gauge' },
      { h: 3, t: 'If we win the pennant, I\'m sending you a ball.' },
    ] },
  // Chapter 4
  ora: { ch: 4, name: 'Ora Fenwick', role: 'Runs a tourist court with her husband Dell', home: 'court',
    look: { shirt: '#3c9a4a', pants: '#4a5675', hat: 'none', hair: '#c8a060', dress: true, apron: '#efe7d2', skin: 0 },
    sched: [[360, 'court'], [540, 'store'], [660, 'court'], [1020, 'street'], [1110, 'court']],
    gifts: { love: ['goatmilk', 'cheese'], like: ['sweetpotato', 'pepper', 'tomato'], dislike: ['hay'] },
    favor: { type: 'shop', pct: 0.1, label: '10% off at Feed & seed', line: 'Dell and I put you on our tourist-court account—take 10% off at Feed & seed, Ray.' },
    thanks: 'Dell\'s already firing up the supper skillet—travelers are gonna rave about this! Here\'s your share, Ray.',
    react: {
      love: 'Ora lights up. "Well look at that, Ray! Straight from your farm to our cabins—you spoiled us."',
      like: 'Ora beams. "Oh, that\'s lovely! Folks off the highway will love smelling this on the stove."',
      neutral: 'Ora sets it by the porch bell. "Sweet of you to think of Dell and me, Ray."',
      dislike: 'Ora laughs softly. "Honey, save the barn sweepings for the goats—I just swept the cabins!"',
    },
    mid: 'Dell says folks driving in for the new lake keep asking where we get our food. You\'ve put the Vale place on the map, Ray.',
    lines: [
      { h: 0, t: 'Six cabins and a barbecue pit out by the highway. Travelers want supper and they want it smoky.' },
      { h: 0, t: 'Bring me goat milk and sweet potatoes and I\'ll keep the plates full.' },
      { h: 1, t: 'There\'s a court across town that got its sauce recipe from a guest who couldn\'t pay his ten-dollar bill. Best trade they ever made.', fact: 'f-mcclards' },
      { h: 2, t: 'Dell says the radio brings more customers than the billboards.' },
      { h: 3, t: 'You\'re family here, Ray.' },
    ] },
  sal: { ch: 4, name: 'Sal Romano', role: 'Croupier at a Central Avenue club', home: 'salHome',
    sched: [[360, 'salHome'], [720, 'street'], [900, 'store'], [1140, 'club'], [1500, 'salHome']],
    // W3-S1-08 (WF-3 CONTRACT §1 traits): a crisp white shirt (>= 42% L collar and cuffs) under the black tux vest, so
    // Sal still reads at night outside the club; the vest and trousers keep the old #14121f.
    look: { shirt: '#f2efe8', vest: '#14121f', pants: '#14121f', hat: 'fedora', hair: '#1a1a1a', skin: 1 },
    gifts: { love: ['pepper', 'cheese'], like: ['tomato', 'kind:fish', 'peanut'], dislike: ['greens'] },
    favor: { type: 'parcel', label: 'Back-room nuts & hardware parcel (once)', items: [['hickory', 3], ['hardware', 1]], line: 'A square deal for a square neighbor—roasted hickory nuts and spare hardware from the back room.' },
    thanks: 'You kept the late kitchen humming and showed up on the dot. Square deal, Ray—take your cut.',
    react: {
      love: 'Sal lights up. "Now that\'s aces, Ray. Best hand anyone\'s dealt me on Central Avenue all week."',
      like: 'Sal adjusts his fedora. "Classy move, kid. I\'ll see it goes straight to the back booth."',
      neutral: 'Sal gives a quiet nod. "Appreciate it, Ray. You always play it straight."',
      dislike: 'Sal raises an eyebrow. "Salad? Come on, Ray, it\'s past midnight on the avenue."',
    },
    mid: 'You\'ve got the whole avenue watching, Ray. Even the late crowd at the club knows the Vale farm delivers.',
    lines: [
      { h: 0, t: 'I deal cards till dawn. Nobody in this town sleeps, and the law looks the other way.' },
      { h: 0, t: 'Find me after eight at the club. The cook wants peppers for the late suppers.' },
      { h: 1, t: 'Don\'t believe every story about the big-city fellows who winter here. Half of it\'s made up for the tourists.' },
      { h: 2, t: 'One day this town\'ll get cleaned up. Then what will I do? Farm, maybe.' },
      { h: 3, t: 'You\'re square, Ray. In this town that\'s rare.' },
    ] },
  june: { ch: 4, name: 'June Talley', role: 'Announcer at the radio station', home: 'juneHome',
    look: { shirt: '#f6c933', pants: '#1f2f5c', hat: 'none', hair: '#8a3a2a', dress: true, skin: 3 },
    sched: [[360, 'juneHome'], [420, 'radio'], [780, 'street'], [900, 'radio'], [1140, 'juneHome']],
    gifts: { love: ['peanut', 'tomato'], like: ['sweetpotato', 'pepper', 'goatmilk'], dislike: ['stone'] },
    favor: { type: 'parcel', label: 'Sponsor seed packet parcel (once)', items: [['seed:peanut', 4], ['seed:collards', 4]], line: 'Our farm-report sponsor sent extra seed packets—passing them along to our favorite grower!' },
    thanks: 'What a basket—listeners across Garland County are going to hear all about the Vale farm! Here\'s your sponsor check.',
    react: {
      love: 'June lights up. "Hot off the wire, Ray—this is my absolute favorite! Saving it for right after the broadcast."',
      like: 'June smiles brightly. "Tune in tomorrow, because you just made my whole studio afternoon."',
      neutral: 'June sets it beside her script stack. "Thanks, Ray! Always glad to see a friendly face at the station."',
      dislike: 'June taps it lightly on the desk. "A rock? Afraid that makes terrible radio, Ray."',
    },
    mid: 'I gave your farm a shout-out on the morning broadcast, Ray! Listeners across the valley are cheering you on.',
    lines: [
      { h: 0, t: 'Good morning, valley! That\'s my line. I read the news, the weather and the hog prices.' },
      { h: 0, t: 'I want a farm report on the air. Bring a basket of four different crops and I\'ll sponsor you.' },
      { h: 1, t: 'The station started in 1924. Its first director ran it for ten years.', fact: 'f-kths' },
      { h: 2, t: 'Dance bands play the hotel roof on Saturday nights. You can hear them clear across the lake.' },
      { h: 3, t: 'You\'re my favorite guest, Ray. Don\'t tell the mayor.' },
    ] },
  // Chapter 5
  lorraine: { ch: 5, name: 'Lorraine Pace', role: 'Owns a motor hotel on the avenue', home: 'motel',
    look: { shirt: '#e26d8e', pants: '#34424a', hat: 'none', hair: '#e8c870', dress: true, skin: 0 },
    sched: [[360, 'motel'], [600, 'store'], [720, 'motel'], [960, 'drivein'], [1080, 'motel']],
    gifts: { love: ['picnic', 'watermelon'], like: ['egg', 'sweetcorn', 'peanut'], dislike: ['hay'] },
    favor: { type: 'shop', pct: 0.1, label: '10% off at Farm supply', line: 'I told Farm supply to bill you at the motor-hotel rate—10% off whenever you shop, June.' },
    thanks: 'The breakfast counter is saved—our motor-court guests will clean every plate! Here\'s your payment, June.',
    react: {
      love: 'Lorraine lights up. "Oh, marvelous! Pure vacation magic—I\'m taking this straight out to the pool deck."',
      like: 'Lorraine smiles warmly. "First-class farm goods, June. My counter cooks will be thrilled."',
      neutral: 'Lorraine sets it on the front desk. "How neighborly of you to drop this by the motor hotel."',
      dislike: 'Lorraine blinks in surprise. "Oh my—let\'s keep the straw off the lobby terrazzo, shall we?"',
    },
    mid: 'Half the guests at the motor hotel ask about the Vale farm before they even unpack. You\'re making this season shine, June.',
    lines: [
      { h: 0, t: 'Ten stories, covered parking and a pool. Folks drive in from three states.' },
      { h: 0, t: 'My breakfast counter goes through a dozen eggs an hour. I need eggs and sweet corn.' },
      { h: 1, t: 'The baths aren\'t what they were. Doctors have new medicines now.' },
      { h: 2, t: 'They built a dam up the river and made a lake with about two hundred islands.', fact: 'f-200-islands' },
      { h: 3, t: 'There\'s always a room for a Vale.' },
    ] },
  ambry: { ch: 5, name: 'Dr. Nell Ambry', role: 'Animal trainer for a roadside animal show', home: 'zoo',
    look: { shirt: '#f4c542', pants: '#34424a', hat: 'none', hair: '#3a2a1a', skin: 3, glasses: true },
    sched: [[360, 'zoo'], [660, 'street'], [780, 'zoo'], [1020, 'stand'], [1110, 'zoo']],
    gifts: { love: ['sweetcorn', 'peanut'], like: ['egg', 'okra', 'watermelon'], dislike: ['charcoal'] },
    favor: { type: 'parcel', label: 'Show-grain feed parcel (once)', items: [['feed', 8]], line: 'Spare grain from the animal show—your hens will appreciate the reward, June.' },
    thanks: 'Spot-on delivery! With ears this sweet, my hens will master two new routines by Friday—here\'s your fee.',
    react: {
      love: 'Dr. Ambry lights up. "Textbook reinforcement! You have impeccable timing—thank you, June."',
      like: 'Dr. Ambry adjusts her glasses with a smile. "Very good choice. Practical, crisp, and well-timed."',
      neutral: 'Dr. Ambry notes it with a polite nod. "Thank you, June. Every small gesture counts."',
      dislike: 'Dr. Ambry frowns slightly. "Charcoal smudges my clipboards and none of the hens will touch it."',
    },
    mid: 'Steady work, great timing — the whole avenue sees what you\'re building out by the creek, June.',
    lines: [
      { h: 0, t: 'I train hens to ring bells and walk a tightrope. Reward the right move at the right moment. That\'s all it is.' },
      { h: 0, t: 'Corn is the best reward there is. Ten ears and my hens will work all week.' },
      { h: 1, t: 'The real animal show in town was started by a husband and wife who studied psychology.', fact: 'f-breland' },
      { h: 2, t: 'Their teacher was a famous psychologist. Their method is the method I use.', fact: 'f-skinner' },
      { h: 3, t: 'You have good timing, June. I could make a trainer of you.' },
    ] },
  rusty: { ch: 5, name: 'Rusty Cole', role: 'Farmer moved here when a new lake flooded his valley', home: 'rustyHome',
    look: { shirt: '#5a7a9a', pants: '#3a4a5a', hat: 'brim', hair: '#a85a2a', overalls: '#3d5a86', skin: 1 },
    sched: [[360, 'rustyHome'], [480, 'field'], [720, 'store'], [900, 'lake'], [1080, 'rustyHome']],
    gifts: { love: ['watermelon', 'kind:fish'], like: ['okra', 'egg', 'collards'], dislike: ['quartz'] },
    favor: { type: 'parcel', label: 'Shed lumber & hardware parcel (once)', items: [['wood', 12], ['hardware', 1]], line: 'Extra lumber and hardware from my shed—neighbors help neighbors get settled.' },
    thanks: 'Wait till the kids slice into these melons—you just made a flooded-out family feel right at home, June.',
    react: {
      love: 'Rusty lights up. "Well I\'ll be—that tastes just like summer back in the old valley. Thanks a heap, June."',
      like: 'Rusty grins under his wide hat. "Good honest country fare. Mighty kind of you to share."',
      neutral: 'Rusty gives a slow nod. "Obliged, June. Good neighbors are harder to find than good soil."',
      dislike: 'Rusty turns it over in his calloused palm. "Pretty rock, sure, but you can\'t plant it or fry it."',
    },
    mid: 'Watching your place thrive makes starting over out here feel a whole lot brighter, June. Keep at it.',
    lines: [
      { h: 0, t: 'My granddad\'s farm is under forty feet of lake water now. The government paid us and moved us.' },
      { h: 0, t: 'Starting over is hard. Some watermelons would make the kids feel at home.' },
      { h: 1, t: 'Whole towns went under. Folks still visit the cemeteries that were moved uphill.' },
      { h: 2, t: 'The fishing\'s good in the new lake, I\'ll give it that. Stripers in the cold months.' },
      { h: 3, t: 'Neighbors like you make a new place feel old.' },
    ] },
  // Chapter 6
  priya: { ch: 6, name: 'Priya Natarajan', role: 'Brewer in a restored bathhouse', home: 'priyaHome',
    look: { shirt: '#b5654a', pants: '#1e4e79', hat: 'none', hair: '#1a1210', apron: '#5a4030', ponytail: true, skin: 3 },
    sched: [[360, 'priyaHome'], [480, 'brewery'], [780, 'market'], [900, 'brewery'], [1200, 'priyaHome']],
    gifts: { love: ['hops', 'blueberry'], like: ['wheat', 'heirloom', 'hotwater'], dislike: ['hay'] },
    favor: { type: 'soak', pct: 0.1, label: '10% off hot-spring soaks', line: 'Bathhouse Row neighbors look out for each other—10% off your hot-spring soaks, Sam.' },
    thanks: 'Local hops and local wheat—we\'re mashing in a Vale Creek batch tomorrow! Here\'s your payout, Sam.',
    react: {
      love: 'Priya lights up. "Oh, yes! Wait till I test this with the thermal brew—you nailed my favorite."',
      like: 'Priya grins over her brew log. "Awesome pick, Sam. Fresh valley ingredients make everything better."',
      neutral: 'Priya sets it by the taproom bar. "Hey, thanks for thinking of us, Sam!"',
      dislike: 'Priya laughs politely. "Haha, no hay near the brew kettles—the health inspector would have words."',
    },
    mid: 'Everyone stopping by the taproom is talking about the Vale farm, Sam. You\'re tying the whole valley together.',
    lines: [
      { h: 0, t: 'We brew with thermal water. It arrives hot, so the first step costs less energy.', fact: 'f-140' },
      { h: 0, t: 'Local hops and local wheat. That\'s the dream. Ten of each?' },
      { h: 1, t: 'The building closed for baths decades ago. Now it\'s a brewery. Old buildings can learn new tricks.', fact: 'f-superior' },
      { h: 2, t: 'Tourists ask if the water tastes like minerals. It tastes like beer.' },
      { h: 3, t: 'Next seasonal is named after your farm. No arguments.' },
    ] },
  marcus: { ch: 6, name: 'Marcus Bell', role: 'Manages the downtown farmers\' market', home: 'marcusHome',
    look: { shirt: '#4c8fa8', pants: '#3a3a3a', hat: 'cap', hair: '#1a1210', skin: 4 },
    sched: [[360, 'marcusHome'], [420, 'market'], [840, 'street'], [960, 'market'], [1140, 'marcusHome']],
    gifts: { love: ['heirloom', 'tulip'], like: ['kind:crop', 'egg'], dislike: ['stone'] },
    favor: { type: 'shop', pct: 0.1, label: '10% off at Hardware & garden', line: 'Market-grower discount is on your tab now—10% off at Hardware & garden, Sam.' },
    thanks: 'Twenty fresh crates and the Vale banner goes right up front—downtown\'s going to love this! Here\'s your payout, Sam.',
    react: {
      love: 'Marcus lights up. "Now that\'s market-day perfection! People line up early on Saturday for stuff this good."',
      like: 'Marcus gives an approving nod. "Quality local harvest right there. Always proud to feature your farm."',
      neutral: 'Marcus tucks it behind the info table. "Appreciate it, Sam—good seeing you downtown."',
      dislike: 'Marcus chuckles awkwardly. "Uh, I don\'t think the Saturday crowd is shopping for gravel, Sam."',
    },
    mid: 'The downtown crowd can\'t stop talking about your harvest, Sam. We\'re on the home stretch of a landmark season.',
    lines: [
      { h: 0, t: 'Saturday mornings this lot fills with tables. People want to meet the person who grew it.' },
      { h: 0, t: 'Bring me twenty crops or homemade goods for the market stand and I\'ll put your farm\'s name on the banner.' },
      { h: 1, t: 'The Maurice restoration is a big one. We\'re passing the hat for the stained glass.', fact: 'f-maurice' },
      { h: 2, t: 'A Bell has lived on this valley for a long time, my grandma says. Maybe we\'re related to someone you know.' },
      { h: 3, t: 'You\'re the backbone of this market, Sam.' },
    ] },
  jo: { ch: 6, name: 'Jo Tanaka', role: 'Captain of a bathtub-race team', home: 'joHome',
    look: { shirt: '#b5568f', pants: '#2a2a3a', hat: 'helmet', hair: '#1a1a1a', skin: 1 },
    sched: [[360, 'joHome'], [480, 'trail'], [720, 'brewery'], [900, 'street'], [1140, 'joHome']],
    gifts: { love: ['blueberry', 'tea'], like: ['heirloom', 'kind:fish', 'tulip'], dislike: ['hay'] },
    favor: { type: 'parcel', label: 'Pit-crew hardware & snack parcel (once)', items: [['hardware', 2], ['hickory', 2]], line: 'Pit-crew care package, Sam—spare hardware and trail nuts on the team!' },
    thanks: 'Look at that tub—fast, sturdy, and ready to fly down Central Avenue! Here\'s the team\'s share, Sam.',
    react: {
      love: 'Jo lights up. "Whoa, clutch gift! That\'s peak post-ride fuel—you\'re officially MVP of the pit crew!"',
      like: 'Jo pumps a fist. "Nice! Toss that in my pack for the ridge trails—thanks, Sam."',
      neutral: 'Jo adjusts the helmet strap. "Hey, cool—appreciate the drop-in, Sam."',
      dislike: 'Jo squints at the straw. "Wait, hay? Pretty sure that\'s going to clog our tub axles."',
    },
    mid: 'The whole team\'s fired up watching you roll through these goals, Sam. Bring it home!',
    lines: [
      { h: 0, t: 'Every spring teams push bathtubs down Central Avenue. It\'s exactly as silly as it sounds.', fact: 'f-tubs' },
      { h: 0, t: 'Our tub cracked. Build us a new one? Wood and hardware, and make it fast.' },
      { h: 1, t: 'Also, the shortest St. Patrick\'s parade in the world runs on Bridge Street. Ninety-eight feet of glory.', fact: 'f-bridge-street' },
      { h: 2, t: 'I ride the trails north of town on weekends. You can see the whole valley.' },
      { h: 3, t: 'Win or lose, you\'re on the team.' },
    ] },
};

// ---------- quests ----------
// W1-S4-07: wildcard groups a delivery quest can ask for ('kind:<group>'); any other 'kind:x' is the item kind x.
// 'kind:produce' (Chapter 6's market day) takes any crop plus the farm's artisan goods, each counting 1:1.
export const KIND_GROUPS = { produce: { kinds: ['crop'], ids: ['preserves', 'cheese', 'picnic', 'tea'] } };
// type: plant | ship | craft | place | deliver | collect | catch | species | earn | hearts | visit | variety | donate | buyhouse
// goal: counts toward the chapter's era turn. at: optional minimum time for delivery.
export const QUESTS = [
  // Chapter 1
  { id: 'c1-plant', ch: 1, goal: true, title: 'Break ground', desc: 'Till the creek bottom and plant 9 seeds.', type: 'plant', n: 9, reward: { money: 30 } },
  { id: 'c1-ship', ch: 1, goal: true, title: 'First harvest', desc: 'Ship or sell 50 crops.', type: 'ship', kind: 'crop', n: 50, reward: { money: 50 } },
  { id: 'c1-whet', ch: 1, goal: true, title: 'Razor stone', desc: 'Mine novaculite on the north ridge and craft a whetstone (2 novaculite + 1 stone).', type: 'craft', item: 'whetstone', n: 1, reward: { money: 20 }, facts: ['f-razor-stone', 'f-whetstone-1818'] },
  { id: 'c1-hut', ch: 1, goal: true, giver: 'ezra', title: 'A hut for the ailing', desc: 'Craft a rental hut (50 wood + 20 stone) and place it on your land. Ezra will rent it.', type: 'place', item: 'hut', n: 1, reward: { money: 40, pts: 15 }, facts: ['f-percival'] },
  { id: 'c1-trade', ch: 1, goal: true, giver: 'margaux', title: 'The trader\'s order', desc: 'Bring Margaux 10 corn, 4 squash and 5 fish of any kind.', type: 'deliver', items: { corn: 10, squash: 4, 'kind:fish': 5 }, reward: { money: 120, pts: 15 } },
  { id: 'c1-springs', ch: 1, title: 'Read the springs', desc: 'Visit the steaming springs on the east hillside.', type: 'visit', place: 'springs', reward: { money: 10 }, facts: ['f-jefferson', 'f-four-springs', 'f-temp-1804'] },
  { id: 'c1-quarry', ch: 1, title: 'The old quarry', desc: 'Read the sign at the old quarry pits on the ridge. Leave the site as you found it.', type: 'visit', place: 'quarry', reward: { money: 10 }, facts: ['c-archaeology', 'f-novaculite-quarries'] },
  { id: 'c1-friend', ch: 1, title: 'Friend of the creek', desc: 'Reach 2 hearts with Josiah.', type: 'hearts', npc: 'josiah', n: 2, reward: { money: 40 } },
  // Chapter 2
  { id: 'c2-mill', ch: 2, goal: true, giver: 'corinna', title: 'Grist for the mill', desc: 'Grind corn at the creek mill and bring Corinna 10 cornmeal.', type: 'deliver', items: { cornmeal: 10 }, reward: { money: 100, pts: 15 } },
  { id: 'c2-shingles', ch: 2, goal: true, giver: 'amos', title: 'Shingles for Valley Street', desc: 'Split 20 shingles from wood and bring them to Amos.', type: 'deliver', items: { shingles: 20 }, reward: { money: 80, pts: 15 } },
  { id: 'c2-milk', ch: 2, goal: true, title: 'A milk cow', desc: 'Buy a cow at the store, keep her trough full and collect 10 milk.', type: 'collect', item: 'milk', n: 10, reward: { money: 40 } },
  { id: 'c2-cold', ch: 2, goal: true, giver: 'lucius', title: 'Cold water', desc: 'Fill empty jugs at the cold spring on the north ridge and bring Lucius 6.', type: 'deliver', items: { coldwater: 6 }, reward: { money: 90, pts: 15 }, facts: ['f-bottling-1871', 'f-cold-spring'] },
  { id: 'c2-earn', ch: 2, goal: true, title: 'A paying farm', desc: 'Earn $4,000 from sales this chapter.', type: 'earn', n: 4000, reward: { money: 0 } },
  { id: 'c2-capital', ch: 2, title: 'Capital for a summer', desc: 'Ask Corinna about the war years.', type: 'hearts', npc: 'corinna', n: 2, reward: { money: 40 }, facts: ['f-capital-1862'] },
  // Chapter 3
  { id: 'c3-hotel', ch: 3, goal: true, giver: 'duval', title: 'The hotel table', desc: 'Bring Chef Duval 10 tomatoes and 5 strawberries.', type: 'deliver', items: { tomato: 10, strawberry: 5 }, reward: { money: 420, pts: 15 } },
  { id: 'c3-team', ch: 3, goal: true, giver: 'walt', title: 'Training table', desc: 'Bring Walt 6 milk and 6 cabbages for the ballclub.', type: 'deliver', items: { milk: 6, cabbage: 6 }, reward: { money: 380, pts: 15 } },
  { id: 'c3-hot', ch: 3, goal: true, giver: 'hattie', title: 'Hot water route', desc: 'Fill 5 empty jugs at the hot spring and bring them to Hattie.', type: 'deliver', items: { hotwater: 5 }, reward: { money: 150, pts: 15 }, facts: ['f-crystal', 'f-pythian'] },
  { id: 'c3-brick', ch: 3, goal: true, title: 'Brick by brick', desc: 'Buy a brick farmhouse at the store ($800 and 20 stone).', type: 'buyhouse', reward: { money: 0 }, facts: ['f-shingle-ban'] },
  { id: 'c3-trust', ch: 3, goal: true, title: 'Hattie\'s trust', desc: 'Reach 3 hearts with Hattie.', type: 'hearts', npc: 'hattie', n: 3, reward: { money: 80 } },
  { id: 'c3-hospital', ch: 3, title: 'The new hospital', desc: 'Walk the promenade past the hospital grounds.', type: 'visit', place: 'promenade', reward: { money: 20 }, facts: ['f-army-navy', 'f-gator-farm'] },
  // Chapter 4
  { id: 'c4-bass', ch: 4, goal: true, title: 'The lake fills', desc: 'Catch 3 largemouth bass in the new lake south of the farm.', type: 'catch', item: 'bass', n: 3, reward: { money: 120 }, facts: ['f-carpenter-dam', 'f-7200'] },
  { id: 'c4-court', ch: 4, goal: true, giver: 'ora', title: 'Tourist-court supper', desc: 'Bring Ora 6 goat milk and 6 sweet potatoes.', type: 'deliver', items: { goatmilk: 6, sweetpotato: 6 }, reward: { money: 520, pts: 15 }, facts: ['f-mcclards-goat'] },
  { id: 'c4-report', ch: 4, goal: true, giver: 'june', title: 'Farm report', desc: 'Bring June a basket of 4 different crops (one of each).', type: 'variety', kind: 'crop', n: 4, reward: { money: 300, pts: 15 }, facts: ['f-kths'] },
  { id: 'c4-sal', ch: 4, goal: true, giver: 'sal', title: 'Late supper', desc: 'Bring Sal 8 peppers at the club after 8 p.m.', type: 'deliver', items: { pepper: 8 }, at: 1200, reward: { money: 360, pts: 15 } },
  { id: 'c4-earn', ch: 4, goal: true, title: 'Depression-proof', desc: 'Earn $12,000 from sales this chapter.', type: 'earn', n: 12000, reward: { money: 0 } },
  { id: 'c4-ccc', ch: 4, title: 'Lakes and parks', desc: 'Visit the lake shore.', type: 'visit', place: 'lake', reward: { money: 20 }, facts: ['f-remmel', 'f-ccc'] },
  // Chapter 5
  { id: 'c5-stand', ch: 5, goal: true, title: 'Roadside stand', desc: 'Craft a roadside stand (30 wood + 2 hardware) and place it by the road.', type: 'place', item: 'stand', n: 1, reward: { money: 100 } },
  { id: 'c5-motel', ch: 5, goal: true, giver: 'lorraine', title: 'Motel breakfast', desc: 'Bring Lorraine 12 eggs and 6 ears of sweet corn.', type: 'deliver', items: { egg: 12, sweetcorn: 6 }, reward: { money: 700, pts: 15 } },
  { id: 'c5-train', ch: 5, goal: true, giver: 'ambry', title: 'Training corn', desc: 'Bring Dr. Ambry 10 ears of sweet corn.', type: 'deliver', items: { sweetcorn: 10 }, reward: { money: 600, pts: 15 }, facts: ['f-skinner'] },
  { id: 'c5-rusty', ch: 5, goal: true, giver: 'rusty', title: 'New neighbors', desc: 'Bring Rusty 5 watermelons.', type: 'deliver', items: { watermelon: 5 }, reward: { money: 500, pts: 15 }, facts: ['f-three-sisters'] },
  { id: 'c5-lake', ch: 5, goal: true, title: 'Lake day', desc: 'Catch 3 different kinds of fish.', type: 'species', n: 3, reward: { money: 150 } },
  { id: 'c5-garden', ch: 5, title: 'A garden on the lake', desc: 'Visit the lake shore.', type: 'visit', place: 'lake', reward: { money: 30 }, facts: ['f-garvan-1956', 'f-quartz'] },
  // Chapter 6
  { id: 'c6-brew', ch: 6, goal: true, giver: 'priya', title: 'Thermal brew', desc: 'Bring Priya 10 hops and 10 wheat.', type: 'deliver', items: { hops: 10, wheat: 10 }, reward: { money: 1200, pts: 15 }, facts: ['f-140'] },
  { id: 'c6-market', ch: 6, goal: true, giver: 'marcus', title: 'Market day', desc: 'Bring Marcus 20 crops or homemade goods (preserves, goat cheese, picnic lunches, tea) for the market stand.', type: 'deliver', items: { 'kind:produce': 20 }, reward: { money: 900, pts: 15 } },
  { id: 'c6-tub', ch: 6, goal: true, giver: 'jo', title: 'Running of the Tubs', desc: 'Craft a race tub (30 wood + 4 hardware) and bring it to Jo.', type: 'deliver', items: { tub: 1 }, reward: { money: 400, pts: 15 }, facts: ['f-tubs', 'f-tubs-2006'] },
  { id: 'c6-fund', ch: 6, goal: true, title: 'Restoration fund', desc: 'Donate $22,000 at the fund box on the Row.', type: 'donate', n: 22000, reward: { money: 0 }, facts: ['f-maurice'] },
  { id: 'c6-friends', ch: 6, goal: true, title: 'Good neighbors', desc: 'Reach 3 hearts with any two people.', type: 'hearts', npc: '*', count: 2, n: 3, reward: { money: 200 } },
  { id: 'c6-spa', ch: 6, title: 'The restored Row', desc: 'Walk the Row and read the plaques.', type: 'visit', place: 'promenade', reward: { money: 30 }, facts: ['f-quapaw-spa', 'f-hale', 'f-ozark', 'f-garvan-210'] },
];

// Chapter 6 Restoration Fund milestone reactions (game content). FUND_REACTIONS is keyed by milestone, the legacy
// milestones' lines included.
export const FUND_MILESTONES = [
  { at: 5000, label: '$5,000', note: 'First milestone reached — folks along Bathhouse Row are talking about the stained-glass restoration.' },
  { at: 11000, label: '$11,000', note: 'Halfway to the goal — the downtown crowd is rallying behind the Maurice fund.' },
  { at: 22000, label: '$22,000', note: 'Full goal met! Bathhouse Row celebrates the Maurice restoration.' },
];
// The fund box's gift buttons for that goal.
export const FUND_GIFTS = [500, 1000, 5000];
// Owner Decision 165 (W4-B29): the goal sums before W3-B16 (ec93dfd) raised them. A save from before W4-B29 recorded no
// targets (sim.goalTargets), so the chapter it is in keeps these, with the fund's old milestones, reactions and gifts;
// every chapter started from then on (and every new game) uses the sums in QUESTS.
export const LEGACY_GOAL_N = { 'c2-earn': 3000, 'c4-earn': 3000, 'c6-fund': 2000 };
export const LEGACY_FUND_MILESTONES = [
  { at: 500, label: '$500', note: 'First milestone reached — folks along Bathhouse Row are talking about the stained-glass restoration.' },
  { at: 1000, label: '$1,000', note: 'Halfway to the goal — the downtown crowd is rallying behind the Maurice fund.' },
  { at: 2000, label: '$2,000', note: 'Full goal met! Bathhouse Row celebrates the Maurice restoration.' },
];
export const LEGACY_FUND_GIFTS = [250, 500, 1000];
export const FUND_REACTIONS = {
  priya: {
    500: 'Saw the first $500 hit the Maurice fund — folks on the Row are already buzzing about it.',
    1000: 'Halfway to the Maurice restoration goal! Everyone at the brewery raised a glass to the Vale farm.',
    2000: 'You made the full $2,000 restoration goal, Sam! Watching Bathhouse Row come back to life is something else.',
    5000: 'Saw the first $5,000 hit the Maurice fund — folks on the Row are already buzzing about it.',
    11000: 'Halfway to the Maurice restoration goal! Everyone at the brewery raised a glass to the Vale farm.',
    22000: 'You made the full $22,000 restoration goal, Sam! Watching Bathhouse Row come back to life is something else.',
  },
  marcus: {
    500: 'Passing $500 on the restoration fund gave the whole market a lift today, Sam.',
    1000: 'A thousand dollars toward the restoration fund — people at the market can\'t believe how fast it\'s climbing.',
    2000: 'Two thousand raised and the restoration fund is met! Sam, my grandma would be so proud of this valley.',
    5000: 'Passing $5,000 on the restoration fund gave the whole market a lift today, Sam.',
    11000: 'Eleven thousand dollars toward the restoration fund — people at the market can\'t believe how fast it\'s climbing.',
    22000: 'Twenty-two thousand raised and the restoration fund is met! Sam, my grandma would be so proud of this valley.',
  },
  jo: {
    500: 'Five hundred in the restoration fund already! Central Avenue\'s cheering for you.',
    1000: 'You hit $1,000 on the restoration fund! The whole Row is pulling together now.',
    2000: 'Goal met on the restoration fund! You\'ve given Bathhouse Row a future to match its past.',
    5000: 'Five thousand in the restoration fund already! Central Avenue\'s cheering for you.',
    11000: 'You hit $11,000 on the restoration fund! The whole Row is pulling together now.',
    22000: 'Goal met on the restoration fund! You\'ve given Bathhouse Row a future to match its past.',
  },
};

// Cross-chapter spring facts shown at the hot spring sign (f-cold-ozone gated strictly to Ch 6 per CD-WF2-07).
// In-world signs never quote a source that did not exist yet in their chapter: facts that say "USGS says" or
// "The National Park Service says" show from Ch 4 (1931; the Park Service dates from 1916), and "the
// Encyclopedia of Arkansas calls" only in Ch 6 (W2-B19-hotfix, CD-WF0-05).
export const SOURCE_SAYS_FROM_CH = { 'f-47-springs': 4, 'f-700000': 4, 'f-first-reservation': 6 };
export const SPRING_FACTS = ['f-143', 'f-700000', 'f-tufa', 'f-faults', 'f-cold-ozone'];
export const springFactsFor = (ch) => SPRING_FACTS.filter((id) => (id !== 'f-cold-ozone' || ch >= 6) && ch >= (SOURCE_SAYS_FROM_CH[id] || 1));
export const SKINS = ['#f2d6c0', '#e0b896', '#c08a62', '#8a5a3a', '#5a3a26'];

// Chronologically gated audited plaques for every named Bathhouse Row & historic town landmark (W2-S5-02 / W1-S5-04).
// Every cited fact satisfies fact.year <= CHAPTERS[ch].year (verified by tools/check-facts.mjs).
export const BUILDING_PLAQUES = {
  2: {
    bath1: { title: 'Valley Street Hot Baths', note: 'Rows of hotels and bathhouses lined Valley Street below the steaming hillside.', facts: ['f-reservation'] },
    bath2: { title: 'Vapor Baths', note: 'Early bathhouses drew mineral water directly from the tufa slope.', facts: ['f-temp-1804', 'f-tufa'] },
    bath3: { title: 'Plank Bathhouse', note: 'Health seekers traveled miles by stagecoach to soak in the thermal springs.', facts: ['f-percival', 'f-four-springs'] },
    bath4: { title: 'Reservation Bath House', note: 'Claimants contested the hot springs land for decades after the federal reservation.', facts: ['f-new-madrid', 'f-quapaw-1818'] },
    inn: { title: 'Valley Street Boardinghouse', note: 'Boardinghouses and early timber hotels housed bathers arriving by stage.', facts: ['f-belding', 'f-enslaved-1860'] },
    stage: { title: 'Malvern Stage Office', note: 'The stage from Malvern took most of a day over the rough road to the springs.', facts: ['f-percival', 'f-belding'] },
    drug: { title: 'Valley Street Drugstore', note: 'Local druggists supplied bathers and began bottling cold spring water for shipment.', facts: ['f-bottling-1871', 'f-cold-spring'] },
  },
  3: {
    freebath: { title: 'Government Free Bathhouse', note: 'Federal policy set aside free thermal baths for visitors who could not pay.', facts: ['f-free-bathhouse', 'f-reservation'] },
    bathhouse: { title: 'Central Avenue Bathhouse', note: 'Larger Victorian bathhouses rose along Central Avenue as rail travel expanded the spa.', facts: ['f-great-american-spa', 'f-malvern-rail'] },
    bath3: { title: 'Brick Hot Baths', note: 'Hot Springs Creek now runs through an underground arch beneath the avenue.', facts: ['f-143', 'f-temp-1804'] },
    bath4: { title: 'Victorian Bath House', note: 'The federal hot springs reservation predated the national parks.', facts: ['f-yellowstone'] },
    hotel: { title: 'Grand Hotel', note: 'Resort hotels on Central Avenue welcomed guests stepping off the Malvern train.', facts: ['f-arlington-1875', 'f-baden-baden'] },
    depot: { title: 'Hot Springs Railroad Depot', note: 'The rail line from Malvern turned a rough stagecoach trip into a resort arrival.', facts: ['f-malvern-rail', 'f-narrow-gauge'] },
    mill: { title: 'Old Gulpha Creek Mill', note: 'This mill wheel turns on Gulpha Creek, the stream the Dunbar–Hunter party called Calfait Creek.', facts: ['f-calfait'] },
  },
  4: {
    bath1: { title: 'Superior Bathhouse', note: 'Part of the masonry Bathhouse Row completed along Central Avenue.', facts: ['f-lamar', 'f-course'] },
    bath2: { title: 'Quapaw Bathhouse', note: 'Tiled dome and arched facade on the finished Bathhouse Row promenade.', facts: ['f-buckstaff', 'f-free-baths-1919'] },
    bath3: { title: 'Ozark Bathhouse', note: 'Spanish Revival stucco facade along Bathhouse Row during the spa heyday.', facts: ['f-crystal', 'f-pythian'] },
    bath4: { title: 'Hale Bathhouse', note: 'Built in the early 1890s, the Hale is older than its neighbors on the finished Row.', facts: ['f-lamar', 'f-buckstaff'] },
    club: { title: 'Central Avenue Club', note: 'Late-night clubs and music halls glowed along Central Avenue after dusk.', facts: ['f-great-american-spa'] },
    hotel: { title: 'Central Avenue Hotel', note: 'Multi-story resort hotels overlooked the Row and drew travelers from across the country.', facts: ['f-arlington-1875', 'f-army-navy'] },
    court: { title: 'Highway Tourist Court', note: 'Motor travelers stayed at roadside tourist courts, and one court\'s goat barbecue grew famous.', facts: ['f-mcclards', 'f-mcclards-goat'] },
    radio: { title: 'Valley Radio Station', note: 'Live big-band music went out over the air from the Arlington Hotel ballroom.', facts: ['f-arlington-1875'] },
  },
  5: {
    bath1: { title: 'Superior Bathhouse', note: 'A brick Bathhouse Row landmark standing beside the busy mid-century highway.', facts: ['f-lamar', 'f-course'] },
    bath2: { title: 'Quapaw Bathhouse', note: 'Domed Bathhouse Row landmark welcoming both spa visitors and highway tourists.', facts: ['f-buckstaff', 'f-free-baths-1919'] },
    bath3: { title: 'Ozark Bathhouse', note: 'Historic Bathhouse Row facade looking out over Central Avenue.', facts: ['f-redistribution', 'f-polio'] },
    bath4: { title: 'Hale Bathhouse', note: 'Historic masonry bathhouse standing along the park promenade.', facts: ['f-mcmath', 'f-mclaughlin'] },
    drivein: { title: 'Central Avenue Drive-In', note: 'Neon marquees and highway diners lined the approach into mid-century Hot Springs.', facts: ['f-mcclards', 'f-kths'] },
    motel: { title: 'Avenue Motor Hotel', note: 'Mid-century motor hotels catered to families driving in for the mountain lakes.', facts: ['f-blakely', 'f-200-islands', 'f-three-sisters'] },
    zoo: { title: 'Trained Animal Show', note: 'Roadside attractions on Central Avenue drew traveling families beyond the baths.', facts: ['f-breland', 'f-skinner', 'f-gator-farm'] },
  },
  6: {
    brewery: { title: 'Superior Bathhouse Brewery', note: 'The historic Superior Bathhouse now brews craft beer using thermal spring water.', facts: ['f-superior', 'f-140'] },
    spa: { title: 'Quapaw Baths & Spa', note: 'Restored thermal pools beneath the Quapaw Bathhouse dome.', facts: ['f-quapaw-spa', 'f-buckstaff', 'f-desegregated'] },
    center: { title: 'Ozark Cultural Center', note: 'The Ozark Bathhouse now serves as a National Park cultural and art space.', facts: ['f-ozark', 'f-register-1974', 'f-visitor-center'] },
    hale: { title: 'Hotel Hale', note: 'The restored Hale Bathhouse welcomes overnight guests with thermal mineral tubs.', facts: ['f-hale', 'f-fordyce-1962', 'f-baths-1979'] },
    market: { title: 'Downtown Farmers\' Market', note: 'Local growers gather downtown beside historic Central Avenue traditions.', facts: ['f-tubs', 'f-tubs-2006', 'f-bridge-street'] },
  },
};
export const buildingPlaque = (ch, bId) => (BUILDING_PLAQUES[ch] && BUILDING_PLAQUES[ch][bId]) || null;

// Chronologically & power-budget safe valley discovery nooks (W2-S5-03 / CD-WF2-07).
// Every cited fact satisfies fact.year <= CHAPTERS[ch].year (verified by tools/check-facts.mjs).
export const NOOK_PLAQUES = {
  coldspring: (ch) => {
    if (ch < 2) return null;
    const facts = ch >= 6 ? ['f-cold-spring', 'f-bottling-1871', 'f-cold-ozone'] : ['f-cold-spring', 'f-bottling-1871'];
    return {
      title: 'Cold Spring Hollow',
      note: 'Clear mountain water wells up cold along the north ridge beside the footpath.',
      facts,
    };
  },
  ballfield: (ch) => (ch === 3 ? {
    title: 'Spring Training Ballfield',
    note: 'Visiting ballclubs drilled on this valley diamond and soaked in the thermal baths.',
    facts: ['f-white-stockings'],
  } : null),
  lakeOverlook: (ch) => {
    if (ch < 4) return null;
    // W6-S3-10: Ch 5 reads its own era here (research/history-timeline.md: Blakely Mountain Dam, 1948-1953, flooded
    // farm communities to make Lake Ouachita), as Ch 4 (the new reservoir) and Ch 6 (the gardens) already did.
    const facts = ch >= 6 ? ['f-carpenter-dam', 'f-7200', 'f-garvan-210'] : ch === 5 ? ['f-carpenter-dam', 'f-7200', 'f-blakely'] : ['f-carpenter-dam', 'f-7200'];
    return {
      title: 'Lake Hamilton Overlook',
      note: ch >= 6
        ? 'Shoreline docks, public parks, and woodland gardens now ring the reservoir.'
        : ch === 5
          ? 'A dam on the Ouachita made this reservoir, and the newer Blakely Mountain Dam has flooded whole farm communities to make Lake Ouachita.'
          : 'Backwater from the Ouachita dams turned the south bottoms into a wide reservoir.',
      facts,
    };
  },
  // W6-S3-10: an era nook of its own for the chapters that had none, on the signpost prop off the main street.
  // Ch 1, the Gulpha Creek east bank (research/history-timeline.md: the party camped at Calfait (Gulpha) Creek on
  // Dec. 7, 1804, and Dunbar and Hunter walked to the springs the next day).
  creekCamp: (ch) => (ch === 1 ? {
    title: 'Calfait Creek Bank',
    note: 'In December 1804 the Dunbar–Hunter party, sent by President Jefferson, camped on this creek and walked up to the springs.',
    facts: ['f-calfait', 'f-jefferson'],
  } : null),
  // Ch 2, the ridge trail (research/history-timeline.md: whetstone mining began as early as 1818 in the region).
  whetstoneLedge: (ch) => (ch === 2 ? {
    title: 'Whetstone Ledge',
    note: 'Diggers have cut whetstones from the white novaculite of these hills since as early as 1818.',
    facts: ['f-whetstone-1818', 'f-razor-stone'],
  } : null),
  upperVent: (ch) => ({
    title: 'East Upper Thermal Vent',
    note: 'Steaming mineral water seeps out of the tufa high on the hillside.',
    facts: ['f-143', 'f-tufa', 'f-47-springs'].filter((id) => ch >= (SOURCE_SAYS_FROM_CH[id] || 1)),
  }),
  mapleOak: () => ({
    title: 'Maple-Leaf Oak Clearing',
    note: 'Quiet north-ridge clearing where rare scalloped oak leaves drift down each autumn.',
    facts: ['f-maple-leaf-oak'],
  }),
};
export const nookPlaque = (ch, kind) => {
  const entry = NOOK_PLAQUES[kind];
  if (!entry) return null;
  return typeof entry === 'function' ? entry(ch) : entry;
};
