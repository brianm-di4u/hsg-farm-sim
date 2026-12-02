// The rules. One serializable state object (gm.S) plus derived data (world, nav). No DOM here, so
// tools/balance.mjs can run the same code in Node.
import { rnd, stream, ri, pick, chance, hash } from './rng.js';
import * as D from './data.js';
import { buildWorld, naturalObjects, W, H, G, groundBlocks, isWater, FIELD, PEN, TROUGH, BIN } from './world.js';
import { makeNav, findPath } from './path.js';

export const VERSION = 1;
// tiles per tick
const SPEED = 4.5 / 60;
const NPC_SPEED = 3 / 60;
const INV_SIZE = 24;
export const HOTBAR = 8;
export const key = (x, y) => x + ',' + y;
const DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

// ---------- creation ----------
export { isWater };
export function newGame(opts = {}) {
  const seed = (opts.seed ?? 1) >>> 0;
  const S = {
    v: VERSION, seed, ch: 0, day: 0, totalDays: 0, time: D.DAY_START, tick: 0, weather: 'clear',
    money: 0, energy: D.MAX_ENERGY, maxEnergy: D.MAX_ENERGY, rs: hash(seed, 'run') | 0,
    player: { x: 4.5, y: 13.9, face: 'down', moving: false, walk: 0 }, sel: 0, inv: new Array(INV_SIZE).fill(null), jug: 0,
    soil: {}, crops: {}, objs: {}, forage: {}, ripples: {}, ripplePeriod: 0, animals: [], trough: 0, penOut: {}, chest: new Array(INV_SIZE).fill(null),
    npcs: {}, quests: {}, chapterEarned: 0, bin: [], standStock: [], lastEstate: null, cstats: null, stats: { shipped: 0, earned: 0, caught: 0, harvested: 0 },
    almanac: [], chronicle: [], flags: {}, houseStyle: null, soakDay: -1, soakClock: 'total', springDraws: { hot: 0, cold: 0 }, fishing: null, autoPath: null, summary: null,
    passOut: false, finished: false, chaptersReached: [1], log: [],
  };
  const gm = { S, world: null, nav: makeNav(), navVersion: 0, events: [], anim: { tick: 0 } };
  enterChapter(gm, opts.era || 1, { money: opts.money });
  return gm;
}

// Owner Decision 166 (W4-B29): what a Chapter Select replay of `ch` starts with (data.js REPLAY_PURSE).
export const replayPurse = (ch) => D.REPLAY_PURSE[ch] ?? D.CHAPTERS[ch].startMoney;

export function attach(S) {
  const gm = { S, world: null, nav: makeNav(), navVersion: 0, events: [], anim: { tick: 0 } };
  rebuildWorld(gm);
  S.ripples = S.ripples || {};
  S.ripplePeriod = S.ripplePeriod ?? (S.time >= 720 ? 1 : 0);
  S.springDraws = S.springDraws || { hot: 0, cold: 0 };
  S.chronicle = Array.isArray(S.chronicle) ? S.chronicle : [];
  S.standStock = Array.isArray(S.standStock) ? S.standStock : [];
  S.stats = S.stats || { shipped: 0, earned: 0, caught: 0, harvested: 0 };
  if (!Object.keys(S.ripples).length) spawnRipples(gm, S.ripplePeriod);
  unstickPlayer(gm);
  return gm;
}

// Wave 2 made some walkable tiles solid (the yard centerpieces, the crossroads signposts). A save written
// while the player stood on one would load frozen or sealed off, so on load move them to the nearest tile
// walkable from the farm door (W3-B17). A player already on such a tile is left exactly where they were.
export function unstickPlayer(gm) {
  const p = gm.S.player, home = farmReach(gm);
  const tx = Math.floor(p.x), ty = Math.floor(p.y - 0.1);
  if (playerFits(gm, p.x, p.y) && home[ty * W + tx]) return false;
  for (let r = 1; r < Math.max(W, H); r++) {
    let best = null, bd = Infinity;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = tx + dx, y = ty + dy, d = dx * dx + dy * dy;
      if (d < bd && x >= 0 && x < W && y >= 0 && y < H && home[y * W + x]) { bd = d; best = { x, y }; }
    }
    if (best) { p.x = best.x + 0.5; p.y = best.y + 0.9; p.moving = false; gm.S.autoPath = null; return true; }
  }
  return false;
}
// Tiles walkable from the farm door: a 4-way flood over unblocked tiles (row 0 is out of reach).
export function farmReach(gm) {
  const d = gm.world.places.farmDoor, home = new Uint8Array(W * H), q = [d.y * W + d.x];
  home[q[0]] = 1;
  while (q.length) {
    const i = q.pop(), x = i % W, y = (i - x) / W;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (ny >= 1 && !blocked(gm, nx, ny) && !home[ny * W + nx]) { home[ny * W + nx] = 1; q.push(ny * W + nx); }
    }
  }
  return home;
}

export function rebuildWorld(gm) {
  const S = gm.S;
  gm.world = buildWorld(S.seed, S.ch, { house: S.houseStyle || D.CHAPTERS[S.ch].house });
  gm.bmap = new Int16Array(W * H).fill(-1);
  gm.world.buildings.forEach((b, i) => { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) gm.bmap[y * W + x] = i; });
  gm.fixed = {};
  for (const f of gm.world.fixed) gm.fixed[key(f.x, f.y)] = f;
  gm.navVersion++;
}

const emptyCstats = () => ({ planted: 0, harvested: 0, shipped: {}, shippedKind: {}, crafted: {}, placed: {}, collected: {}, caught: {}, donated: 0, visited: {}, midpoint: false, homestretch: false, goalsNotified: false, fundStage: 0 });

export function enterChapter(gm, ch, opts = {}) {
  const S = gm.S;
  const C = D.CHAPTERS[ch];
  const prevCh = S.ch;
  const first = prevCh === 0;
  const prevAnimals = first ? [] : (S.animals || []).slice();
  const prevStand = first ? [] : (S.standStock || []).slice();
  let estate = null;
  S.ch = ch; S.day = 0; S.time = D.DAY_START; S.tick = 0; S.weather = 'clear';
  if (!S.chaptersReached.includes(ch)) S.chaptersReached.push(ch);
  if (first || opts.money != null) S.money = opts.money ?? C.startMoney;
  // a family gift at each new generation (game)
  else S.money += Math.round(C.startMoney / 2);
  if (!first && prevAnimals.length) {
    const animalEntry = D.SHOPS[prevCh]?.stock.find(([id]) => id === 'animal');
    const unitPrice = animalEntry ? animalEntry[1] : 0;
    const kind = D.CHAPTERS[prevCh]?.animal;
    const payout = Math.round(prevAnimals.length * unitPrice * 0.75);
    // A story era turn pays the settlement; a chapter launched with fixed starter money (replay) does not.
    if (payout > 0 && kind && opts.money == null) {
      S.money += payout;
      estate = { count: prevAnimals.length, kind, name: D.ANIMALS[kind].name, payout };
    }
  }
  S.lastEstate = estate;
  S.energy = S.maxEnergy;
  S.houseStyle = null;
  S.soakDay = -1;
  S.crops = {}; S.soil = {}; S.forage = {}; S.ripples = {}; S.ripplePeriod = 0; S.animals = []; S.trough = 0; S.penOut = {}; S.standStock = [];
  S.quests = {}; S.chapterEarned = 0; S.cstats = emptyCstats(); S.springDraws = { hot: 0, cold: 0 }; S.fishing = null; S.autoPath = null; S.passOut = false;
  // Keep placed farm objects (fences, chests, sprinklers) from earlier chapters; huts and stands retire.
  const kept = {};
  for (const [k, o] of Object.entries(S.objs)) if (o.placed && !['hut', 'stand'].includes(o.t)) kept[k] = o;
  rebuildWorld(gm);
  S.objs = { ...naturalObjects(gm.world, S.seed, ch, !first), ...kept };
  // Tools: one set, era tier from the chapter. Seeds of old crops are sold back at half price.
  const inv = S.inv;
  for (let i = 0; i < inv.length; i++) {
    const it = inv[i]; if (!it) continue;
    if (D.ITEMS[it.id].kind === 'tool') inv[i] = null;
    else if (retiresAtTurn(S, it, ch)) inv[i] = null;
  }
  // W1-P-N04: the chest follows the pack's era-turn rule, so old-era seeds and huts or stands stored there
  // do not slip into the new chapter.
  for (let i = 0; i < S.chest.length; i++) if (S.chest[i] && retiresAtTurn(S, S.chest[i], ch)) S.chest[i] = null;
  let overflowed = compactTools(S, ['hoe', 'jug', 'axe', 'pick', 'scythe', 'rod']) > 0;
  for (const e of prevStand) {
    const left = addItem(S, e.id, e.n);
    if (left > 0) { addToChest(S, e.id, left); overflowed = true; }
  }
  for (const [id, n] of C.kit) {
    const left = addItem(S, id, n);
    if (left > 0) { addToChest(S, id, left); overflowed = true; }
  }
  if (overflowed) toast(gm, 'Extra carryover items were stored in your chest.');
  if (estate) toast(gm, `Livestock estate settlement: ${estate.count} ${estate.name.toLowerCase()}${estate.count > 1 ? 's' : ''} retired to a neighbor (+$${estate.payout.toLocaleString('en-US')}).`, 'good');
  S.jug = D.JUG_CAP[C.tier] || 20;
  S.npcs = {};
  for (const [id, p] of Object.entries(D.PEOPLE)) if (p.ch === ch) {
    const at = placeOf(gm, p.sched[0][1]);
    S.npcs[id] = { pts: 0, talkDay: -1, giftDay: -1, x: at.x + 0.5, y: at.y + 0.9, path: null, place: p.sched[0][1], hidden: true, face: 'down' };
  }
  for (const q of D.QUESTS) if (q.ch === ch) S.quests[q.id] = { done: false };
  S.goalTargets = chapterTargets(ch);
  if (ch === 1) {
    // DIS-03: clear the Day-1 facing tile (4,15) and pre-till a compact 3x2 starter plot (3..5,17..18),
    // keeping row y=16 un-tilled so existing economy/input tests find clear grass on row 16.
    delete S.objs[key(4, 15)];
    for (let y = 17; y <= 18; y++) for (let x = 3; x <= 5; x++) {
      const k2 = key(x, y);
      delete S.objs[k2];
      S.soil[k2] = 1;
    }
    S.player.x = 4.5; S.player.y = 14.9; S.player.face = 'down';
  } else {
    S.player.x = 4.5; S.player.y = 13.9; S.player.face = 'down';
  }
  startDay(gm, true);
  emit(gm, 'chapter', { ch });
}

// An era turn sells old-era seeds back at the new chapter's price and retires huts and stands (they sell for 0).
// Returns true when the stack leaves.
function retiresAtTurn(S, it, ch) {
  const def = D.ITEMS[it.id];
  if (def && def.kind === 'seed' && !D.CROPS[def.crop].ch.includes(ch)) { S.money += D.sellPrice(it.id, ch) * it.n; return true; }
  return it.id === 'hut' || it.id === 'stand';
}

function addToChest(S, id, n = 1) {
  const def = D.ITEMS[id];
  const max = def && def.kind === 'tool' ? 1 : 99;
  for (const it of S.chest) if (it && it.id === id && it.n < max) { const k = Math.min(n, max - it.n); it.n += k; n -= k; if (!n) return 0; }
  for (let i = 0; i < S.chest.length && n > 0; i++) if (!S.chest[i]) { const k = Math.min(n, max); S.chest[i] = { id, n: k }; n -= k; }
  return n;
}

// W5-S1-04: chest moves. Up to n (default the whole stack) goes across, topping up matching stacks before empty
// slots; whatever does not fit stays where it was. Tools stay in the pack. Each returns the count moved.
export function toChest(S, slot, n) {
  const it = S.inv[slot];
  if (!it || D.ITEMS[it.id].kind === 'tool') return 0;
  const k = Math.min(n ?? it.n, it.n), moved = k - addToChest(S, it.id, k);
  it.n -= moved; if (!it.n) S.inv[slot] = null;
  return moved;
}
export function fromChest(S, slot, n) {
  const it = S.chest[slot];
  if (!it) return 0;
  const k = Math.min(n ?? it.n, it.n), moved = k - addItem(S, it.id, k);
  it.n -= moved; if (!it.n) S.chest[slot] = null;
  return moved;
}
export const depositMatching = (S) => S.inv.reduce((a, it, i) => a + (it && S.chest.some((c) => c && c.id === it.id) ? toChest(S, i) : 0), 0);

function compactTools(S, tools) {
  // Put tools in the first slots in a fixed order, shifting other items right; overflow goes to chest.
  const others = S.inv.filter(Boolean);
  S.inv = new Array(INV_SIZE).fill(null);
  tools.forEach((t, i) => { S.inv[i] = { id: t, n: 1 }; });
  let j = tools.length, overflow = 0;
  for (const it of others) {
    while (j < INV_SIZE && S.inv[j]) j++;
    if (j < INV_SIZE) S.inv[j++] = it;
    else {
      const left = addItem(S, it.id, it.n);
      if (left > 0) { addToChest(S, it.id, left); overflow += left; }
    }
  }
  return overflow;
}

export const emit = (gm, type, data = {}) => { gm.events.push({ type, ...data }); };
const toast = (gm, text, kind = 'info') => emit(gm, 'toast', { text, kind });
// W4-S4-05: arg reaches the cue (the rock kind, the person who talks).
const sound = (gm, id, arg) => emit(gm, 'sound', { id, arg });

// ---------- calendar ----------
export const season = (S) => D.SEASONS[Math.floor((S.day % D.YEAR_DAYS) / D.DAYS_PER_SEASON)];
export const nextSeason = (S) => D.SEASONS[(D.SEASONS.indexOf(season(S)) + 1) % D.SEASONS.length];
export const dayOfSeason = (S) => (S.day % D.DAYS_PER_SEASON) + 1;
export const daysLeftInSeason = (S) => D.DAYS_PER_SEASON - 1 - (S.day % D.DAYS_PER_SEASON);
export function willWilt(S, cropId) {
  const c = D.CROPS[cropId];
  return !!(c && c.days > daysLeftInSeason(S) && !c.seasons.includes(nextSeason(S)));
}
export const year = (S) => D.CHAPTERS[S.ch].year + Math.floor(S.day / D.YEAR_DAYS);
export const clock = (S) => { const m = S.time % 1440; const h = Math.floor(m / 60), mm = m % 60; return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); };
export const dateLabel = (S) => `${D.SEASON_NAME[season(S)]} ${dayOfSeason(S)}, ${year(S)}`;
export const hearts = (pts) => Math.min(5, Math.floor(pts / 20));
export const shopOpen = (S) => S.time >= 480 && S.time < (S.ch === 1 ? 1140 : 1020);
// 0 = full daylight … 1 = full night (game curve).
export function darkness(S) {
  const t = S.time;
  if (t < 420) return 0.3 - (t - 360) / 60 * 0.3;
  if (t < 1080) return 0;
  if (t < 1200) return (t - 1080) / 120 * 0.85;
  return 0.85;
}

// ---------- inventory ----------
export function count(S, id) {
  let n = 0;
  for (const it of S.inv) if (it && matches(it.id, id)) n += it.n;
  return n;
}
export function matches(itemId, want) {
  if (!want.startsWith('kind:')) return itemId === want;
  const def = D.ITEMS[itemId], kd = want.slice(5), g = D.KIND_GROUPS[kd];
  if (!def) return false;
  // W1-S4-07: a group ('kind:produce') takes its kinds plus its listed items; any other kind:x is the item kind x.
  return g ? g.kinds.includes(def.kind) || g.ids.includes(itemId) : def.kind === kd;
}
export function canFit(S, addList, removeList = []) {
  const slots = S.inv.map((it) => (it ? { id: it.id, n: it.n } : null));
  for (const [id, amt] of removeList) {
    let n = amt;
    for (let i = slots.length - 1; i >= 0 && n > 0; i--) {
      const it = slots[i];
      if (it && matches(it.id, id)) { const k = Math.min(n, it.n); it.n -= k; n -= k; if (!it.n) slots[i] = null; }
    }
  }
  for (const [id, amt] of addList) {
    let n = amt;
    if (n <= 0) continue;
    const def = D.ITEMS[id];
    const max = def && def.kind === 'tool' ? 1 : 99;
    for (const it of slots) if (it && it.id === id && it.n < max) { const k = Math.min(n, max - it.n); it.n += k; n -= k; if (!n) break; }
    for (let i = 0; i < slots.length && n > 0; i++) if (!slots[i]) { const k = Math.min(n, max); slots[i] = { id, n: k }; n -= k; }
    if (n > 0) return false;
  }
  return true;
}
function packFull(gm) { toast(gm, 'Pack is full.', 'warn'); sound(gm, 'nope'); return { none: true }; }
export function addItem(S, id, n = 1) {
  const def = D.ITEMS[id];
  const max = def && def.kind === 'tool' ? 1 : 99;
  for (const it of S.inv) if (it && it.id === id && it.n < max) { const k = Math.min(n, max - it.n); it.n += k; n -= k; if (!n) return 0; }
  for (let i = 0; i < S.inv.length && n > 0; i++) if (!S.inv[i]) { const k = Math.min(n, max); S.inv[i] = { id, n: k }; n -= k; }
  // leftover that didn't fit
  return n;
}
export function removeItem(S, id, n = 1) {
  for (let i = S.inv.length - 1; i >= 0 && n > 0; i--) {
    const it = S.inv[i];
    if (it && matches(it.id, id)) { const k = Math.min(n, it.n); it.n -= k; n -= k; if (!it.n) S.inv[i] = null; }
  }
  return n === 0;
}
export const selected = (S) => S.inv[S.sel] || null;
export function swapSlots(S, a, b) { const t = S.inv[a]; S.inv[a] = S.inv[b]; S.inv[b] = t; }

// ---------- map queries ----------
export const ground = (gm, x, y) => (x < 0 || y < 0 || x >= W || y >= H ? G.ROCK : gm.world.g[y * W + x]);
// W4-S5-04: the footstep surface under the player's feet (snow covers soft ground; tilled soil is dirt).
export function stepSurface(gm) {
  const S = gm.S, x = Math.floor(S.player.x), y = Math.floor(S.player.y - 0.1), g = ground(gm, x, y);
  if (g === G.BRIDGE || g === G.DOCK) return 'step_wood';
  if (g === G.STREET || g === G.PLAZA || g === G.TUFA || g === G.ROCK) return 'step_stone';
  if (S.weather === 'snow') return 'step_snow';
  return (g === G.GRASS || g === G.FOREST) && !S.soil[x + ',' + y] ? 'step_grass' : 'step_grit';
}
const BLOCK_OBJ = new Set(['tree', 'stump', 'rock', 'outcrop', 'crystal', 'fence', 'chest', 'hut', 'stand', 'bin', 'trough', 'pen', 'sign', 'fund', 'sprinkler', 'drip', 'yard']);
export function objAt(gm, x, y) { return gm.S.objs[key(x, y)] || gm.fixed[key(x, y)] || null; }
export function blocked(gm, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return true;
  if (groundBlocks(gm.world.g[y * W + x])) return true;
  if (gm.bmap[y * W + x] >= 0) return true;
  const o = objAt(gm, x, y);
  return !!(o && BLOCK_OBJ.has(o.t));
}
export function placeOf(gm, name) {
  const S = gm.S;
  if (name === 'stand') { const k = Object.keys(S.objs).find((k) => S.objs[k].t === 'stand'); if (k) { const [x, y] = k.split(',').map(Number); return { x, y: y + 1 }; } }
  // W1-S5-16: once Ada places the rental hut, Ezra lives there: his home is the hut's front tile (kept clear by place()).
  if (name === 'ezraHome' && S.ch === 1) { const k = Object.keys(S.objs).find((k) => S.objs[k].t === 'hut'); if (k) { const [x, y] = k.split(',').map(Number); return { x, y: y + 1 }; } }
  return gm.world.places[name] || gm.world.places.street;
}
export const waterKind = (gm, x, y) => (gm.world.lake[y * W + x] ? 'lake' : 'creek');
export const inField = (x, y) => x >= FIELD.x0 && x <= FIELD.x1 && y >= FIELD.y0 && y <= FIELD.y1;
export const onFarm = (x, y) => x >= 1 && x <= 21 && y >= 7 && y <= 33;

export function target(gm) {
  const p = gm.S.player;
  const tx = Math.floor(p.x), ty = Math.floor(p.y - 0.1);
  const [dx, dy] = DIR[p.face];
  return { x: tx + dx, y: ty + dy, px: tx, py: ty };
}

// ---------- the tick ----------
// 01:00, one game hour before the 02:00 collapse
export const LATE_WARN = D.DAY_END - 60;
// 23:00
const BEDTIME = D.DAY_END - 180;
// input: { mx, my } movement in -1..1. Modal UI stops the clock (the caller just doesn't tick).
export function tick(gm, input = {}) {
  const S = gm.S;
  // The animation clock (W4-S2-04): steps only with the sim, so pause, modals, the era wipe and a hidden tab freeze it.
  if (gm.anim) gm.anim.tick++;
  if (S.finishedDay) return;
  S.tick++;
  if (S.tick >= D.TICKS_PER_MIN) {
    S.tick = 0; S.time++;
    if (S.time >= D.DAY_END) { sleep(gm, { passOut: true }); return; }
    // W1-S3-07: a gentle bedtime nudge at 23:00, three game hours before the 02:00 collapse; a toast, so play goes on.
    if (S.time === BEDTIME) toast(gm, 'It\'s 23:00. Time to start for home: the day ends at 02:00.');
    if (S.time === LATE_WARN) toast(gm, 'It\'s 01:00. Head home to bed before 02:00, or you\'ll collapse.', 'warn');
    // W4-S4-02: 23:00 and the 01:00 warning
    if (S.time === BEDTIME || S.time === LATE_WARN) sound(gm, 'bedtime');
    const rp = S.time >= 720 ? 1 : 0;
    if (rp !== S.ripplePeriod) spawnRipples(gm, rp);
    visitCheck(gm);
  }
  movePlayer(gm, input);
  moveNpcs(gm);
  fishTick(gm);
  animalTick(gm);
  if (gm.anim) animStep(gm);
}

// ---------- the player's animation state (W4-S2-01) ----------
// A 60 Hz state machine on gm.anim (never saved). A use enters an ACT_* or FISH_* state only when it succeeded, with
// { tool, face, targets } fixed at tick 0; the sim has already committed. `imp` is the contact tick (sound, FX, recoil
// and the soil reveal land there), `len` the whole pose, and moving cancels the recovery into WALK from `cancel`.
export const ANIM_PROFILE = {
  // hoe; axe and pick are heavier (below)
  ACT_STRIKE: { len: 15, imp: 3, cancel: 5 },
  ACT_POUR: { len: 15, imp: 2, cancel: 5 },
  ACT_SWEEP: { len: 14, imp: 2, cancel: 5 },
  ACT_TILLER: { len: 17, imp: 3, cancel: 5 },
  ACT_PLANT_HARVEST: { len: 10, imp: 2, cancel: 3 },
  FISH_CAST: { len: 12, imp: 8, cancel: 5 },
  FISH_REEL: { len: 12, imp: 3, cancel: 5 },
  REFUSE_BUMP: { len: 6, imp: 2, cancel: 0 },
};
export function animSpec(st, tool) {
  const P = ANIM_PROFILE[st];
  return st === 'ACT_STRIKE' && (tool === 'axe' || tool === 'pick') ? { imp: 4, len: 17, cancel: 6 } : P;
}
export function animStart(gm, st, snap = {}) {
  const A = gm.anim, P = animSpec(st, snap.tool);
  return Object.assign(A, { st, t0: A.tick, tool: snap.tool || null, face: snap.face || gm.S.player.face, targets: snap.targets || [], imp: P.imp, len: P.len, cancel: P.cancel });
}
function animStep(gm) {
  const A = gm.anim, S = gm.S, p = S.player, f = S.fishing, k = A.tick - A.t0;
  if (A.st in ANIM_PROFILE && k < A.len && !(p.moving && k >= A.cancel) && !(A.st === 'FISH_CAST' && !f)) return;
  A.nibble = !!(f && f.phase === 'wait' && !f.empty && f.t >= f.biteAt - 6);
  A.st = f ? (f.phase === 'bite' ? 'FISH_BITE' : 'FISH_WAIT') : p.moving ? (S.energy <= 15 ? 'FATIGUED_WALK' : 'WALK') : 'IDLE';
}

// The player's feet box: all four corners must stand on unblocked tiles.
const PLAYER_HW = 0.28, PLAYER_TOP = 0.2;
function playerFits(gm, x, y) {
  return !blocked(gm, Math.floor(x - PLAYER_HW), Math.floor(y - PLAYER_TOP)) && !blocked(gm, Math.floor(x + PLAYER_HW), Math.floor(y - PLAYER_TOP))
    && !blocked(gm, Math.floor(x - PLAYER_HW), Math.floor(y - 0.01)) && !blocked(gm, Math.floor(x + PLAYER_HW), Math.floor(y - 0.01));
}
// W4-S2-02 corner assist: a straight move snagged by one corner of the feet box (the other corner clear and the box
// at most 0.24 tile over the edge) slides 0.045 tile per tick sideways around it.
function cornerSlide(gm, x, y, nx, ny, alongY) {
  const lo = alongY ? Math.floor(ny - PLAYER_TOP) : Math.floor(nx - PLAYER_HW), hi = alongY ? Math.floor(ny - 0.01) : Math.floor(nx + PLAYER_HW);
  if (lo === hi) return 0;
  const c = alongY ? ny : nx, pos = hi + (alongY ? PLAYER_TOP : PLAYER_HW) - c + 0.001, neg = c - (alongY ? 0.01 : -PLAYER_HW) - hi + 0.001;
  for (const d of [pos, -neg]) {
    if (Math.abs(d) > 0.24) continue;
    const n = Math.sign(d) * Math.min(0.045, Math.abs(d));
    if (alongY ? playerFits(gm, nx, ny + d) && playerFits(gm, x, y + n) : playerFits(gm, nx + d, ny) && playerFits(gm, x + n, y)) return n;
  }
  return 0;
}
function movePlayer(gm, input) {
  const S = gm.S, p = S.player;
  let mx = input.mx || 0, my = input.my || 0;
  if ((mx || my) && S.fishing) { S.fishing = null; toast(gm, 'You reel in your line.'); }
  if ((mx || my) && S.autoPath) S.autoPath = null;
  if (!mx && !my && S.autoPath && S.autoPath.length) {
    const n = S.autoPath[0];
    const dx = n.x + 0.5 - p.x, dy = n.y + 0.9 - p.y;
    if (Math.abs(dx) < 0.08 && Math.abs(dy) < 0.08) { S.autoPath.shift(); if (!S.autoPath.length) { S.autoPath = null; if (S.autoFace) { p.face = S.autoFace; S.autoFace = null; } } }
    else { mx = Math.abs(dx) > 0.04 ? Math.sign(dx) : 0; my = Math.abs(dy) > 0.04 ? Math.sign(dy) : 0; if (Math.abs(dx) > 0.04 && Math.abs(dy) > 0.04) my = 0; }
  }
  if (!mx && !my) { p.moving = false; return; }
  const len = Math.hypot(mx, my);
  // the touch pad's precision ring walks at 0.55x (W4-S2-02)
  let sp = SPEED * (S.energy <= 15 ? 0.7 : 1) * Math.min(1, len);
  if (S.autoPath) sp = Math.min(sp, Math.max(Math.abs((S.autoPath[0]?.x ?? 0) + 0.5 - p.x), Math.abs((S.autoPath[0]?.y ?? 0) + 0.9 - p.y), 0.02));
  const vx = mx / len * sp, vy = my / len * sp, A = gm.anim;
  // A diagonal's facing holds for 2 ticks after one of its keys lifts, so letting go of both never flips it.
  if (A && mx && my) A.diagAt = A.tick;
  if (!(A && !(mx && my) && A.tick - A.diagAt <= 2)) {
    if (Math.abs(mx) > Math.abs(my) + 0.01) p.face = mx > 0 ? 'right' : 'left';
    else if (my) p.face = my > 0 ? 'down' : 'up';
    else p.face = mx > 0 ? 'right' : 'left';
  }
  if (playerFits(gm, p.x + vx, p.y)) p.x += vx;
  else if (vx && !vy) p.y += cornerSlide(gm, p.x, p.y, p.x + vx, p.y, 1);
  if (playerFits(gm, p.x, p.y + vy)) p.y += vy;
  else if (vy && !vx) p.x += cornerSlide(gm, p.x, p.y, p.x, p.y + vy, 0);
  p.x = Math.max(0.3, Math.min(W - 0.3, p.x)); p.y = Math.max(1.2, Math.min(H - 0.01, p.y));
  p.moving = true; p.walk = (p.walk + 1) % 10000;
}
function visitCheck(gm) {
  const S = gm.S, p = S.player;
  for (const [id, st] of Object.entries(S.quests)) {
    if (st.done) continue;
    const q = QUEST[id];
    if (q.type === 'visit') { const pl = placeOf(gm, q.place); if (Math.abs(pl.x + 0.5 - p.x) < 2.5 && Math.abs(pl.y + 0.5 - p.y) < 2.5) { S.cstats.visited[q.place] = true; checkQuests(gm); } }
  }
}
export const QUEST = Object.fromEntries(D.QUESTS.map((q) => [q.id, q]));

export function npcPlaceNow(S, id) {
  const p = D.PEOPLE[id];
  let place = p.sched[0][1];
  for (const [t, pl] of p.sched) if (S.time >= t) place = pl;
  if (S.weather === 'rain' && !['inn', 'hotel', 'club', 'store', 'bathhouse', 'radio', 'motel', 'brewery', 'market', 'zoo', 'court', 'drug', 'stage', 'depot', 'tradeCamp', 'drivein'].includes(place)) place = p.home;
  if (S.time >= 1320 && !(id === 'sal' && S.time < 1500)) place = p.home;
  return place;
}
// People who share a place stand side by side (a fixed offset per person in the chapter's cast).
function spotFor(gm, id, place) {
  const base = placeOf(gm, place);
  if (place === D.PEOPLE[id].home) return base;
  const cast = Object.keys(gm.S.npcs);
  const i = cast.indexOf(id);
  for (const dx of [[0, 1, -1][i % 3], 0]) { const x = base.x + dx; if (!blocked(gm, x, base.y)) return { x, y: base.y }; }
  return base;
}
function moveNpcs(gm) {
  const S = gm.S;
  const blk = (x, y) => blocked(gm, x, y);
  for (const [id, n] of Object.entries(S.npcs)) {
    const want = npcPlaceNow(S, id);
    if (want !== n.place || (!n.path && n.placeArrived !== want)) {
      n.place = want; n.placeArrived = null;
      const to = spotFor(gm, id, want);
      const sx = Math.floor(n.x), sy = Math.floor(n.y - 0.1);
      n.path = findPath(gm.nav, gm.navVersion, W, H, blk, sx, sy, to.x, to.y);
      n.path = n.path ? n.path.slice() : null;
      n.hidden = false;
      if (!n.path) { n.x = to.x + 0.5; n.y = to.y + 0.9; n.placeArrived = want; }
    }
    if (n.path && n.path.length) {
      const t = n.path[0];
      const dx = t.x + 0.5 - n.x, dy = t.y + 0.9 - n.y;
      // W4-S1-04: the last third of the last tile eases out (down to 0.45x) into the stop.
      const d = Math.hypot(dx, dy), v = n.path.length === 1 ? Math.max(NPC_SPEED * 0.45, Math.min(NPC_SPEED, d * 0.15)) : NPC_SPEED;
      if (d <= v) { n.x = t.x + 0.5; n.y = t.y + 0.9; n.path.shift(); }
      else { n.x += dx / d * v; n.y += dy / d * v; n.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); }
      n.moving = true;
      if (!n.path.length) { n.path = null; n.placeArrived = n.place; n.moving = false; n.face = 'down'; }
    } else n.moving = false;
    n.hidden = n.place === D.PEOPLE[id].home && !n.path && (S.time >= 1320 || S.time < 400);
  }
}

// ---------- energy ----------
export function tillerEnergyCost(S, tileCount = 1) {
  const base = S.ch >= 5 && tileCount > 1 ? D.ENERGY.tiller : D.ENERGY.hoe;
  return S.flags && S.flags.whet ? Math.max(1, base - 1) : base;
}
function spend(gm, tool) {
  const S = gm.S;
  let c = D.ENERGY[tool] || 0;
  if (S.flags.whet && ['hoe', 'axe', 'pick', 'tiller'].includes(tool)) c = Math.max(1, c - 1);
  if (S.energy < c) { toast(gm, 'Too tired. Eat something, soak in the springs, or sleep.', 'warn'); sound(gm, 'nope'); return false; }
  // W4-S4-02: crossing into low energy (the HUD's ! badge)
  if (S.energy > 15 && S.energy - c <= 15) sound(gm, 'low_energy');
  S.energy -= c;
  return true;
}

// ---------- actions ----------
// use(): context first (person, object, building), then the selected item on the target tile.
// W4-S4-02: a refusal that made no sound of its own says 'nope' (REFUSE_BUMP already shows every one).
export function use(gm, at) {
  const n = gm.events.length, r = use1(gm, at);
  if (r && r.none && !gm.events.slice(n).some((e) => e.type === 'sound')) sound(gm, 'nope');
  return r;
}
function use1(gm, at) {
  const S = gm.S;
  if (S.fishing) return reel(gm);
  const t = at || target(gm);
  const npc = npcAt(gm, t.x, t.y);
  if (npc) return { talk: npc };
  // W1-P-N04 (Owner Decision 169): with the axe or pick selected, Use lifts a placed chest (Interact still opens it).
  const o = objAt(gm, t.x, t.y), sel = selected(S);
  if (o && o.placed && o.t === 'chest' && sel && (sel.id === 'axe' || sel.id === 'pick')) return useItemAt(gm, t.x, t.y);
  const r = interactAt(gm, t.x, t.y);
  if (r) return r;
  return useItemAt(gm, t.x, t.y);
}

export function npcAt(gm, x, y) {
  for (const [id, n] of Object.entries(gm.S.npcs)) {
    if (n.hidden) continue;
    if (Math.abs(n.x - (x + 0.5)) < 0.75 && Math.abs(n.y - 0.5 - (y + 0.5)) < 0.8) return id;
  }
  return null;
}

export function interactAt(gm, x, y) {
  const S = gm.S;
  const bi = x >= 0 && y >= 0 && x < W && y < H ? gm.bmap[y * W + x] : -1;
  if (bi >= 0) {
    const b = gm.world.buildings[bi];
    if (b.id === 'farmhouse') return { bed: true };
    if (b.place === 'store' || b.place === 'tradeCamp') {
      if (!shopOpen(S)) { toast(gm, `The ${D.SHOPS[S.ch].name.toLowerCase()} is closed. Open 8:00 to ${S.ch === 1 ? '19:00' : '17:00'}.`); sound(gm, 'nope'); return { done: true }; }
      return { shop: true };
    }
    if (b.place === 'mill' && S.ch === 2) return mill(gm);
    if (D.buildingPlaque(S.ch, b.id)) return { sign: `plaque:${S.ch}:${b.id}` };
    if (b.label) { toast(gm, `${titleCase(b.label)}.`); return { done: true }; }
    return null;
  }
  const o = objAt(gm, x, y);
  if (o) {
    if (o.t === 'bin') return { bin: true };
    if (o.t === 'trough') return trough(gm);
    if (o.t === 'sign') return { sign: D.nookPlaque(S.ch, o.k) ? `nook:${o.k}` : o.k };
    if (o.t === 'fund') return { fund: true };
    if (o.t === 'chest') return { chest: true };
    if (o.t === 'hut') { toast(gm, S.ch === 1 ? 'Ezra rents this hut. He pays every morning.' : 'An old rental hut.'); return { done: true }; }
    if (o.t === 'stand') return { stand: true };
    if (o.t === 'yard') {
      const mem = {
        wagon: S.ch === 2
          ? 'Caleb\'s plank farm wagon—built to haul cornmeal from the creek mill and produce down Valley Street.'
          : 'Caleb\'s old farm wagon, mended by Nora for morning produce runs to the Central Avenue hotels.',
        modelA: 'Ray\'s Model A farm truck—dusty fenders, dependable bed, and plenty of room for market crates.',
        tractor: 'June\'s red farm tractor—turns the creek-bottom rows faster than any mule team before it.',
        greenhouse: 'Sam\'s backyard greenhouse—starting heirloom seedlings and tulips over the same creek-bottom soil Ada worked.',
      }[o.k] || 'A piece of Vale family farm gear.';
      toast(gm, mem);
      return { done: true };
    }
  }
  const sp = gm.world.special[key(x, y)];
  if (sp === 'soak') return soak(gm);
  const sel = selected(S);
  if ((sp === 'hotspring' || sp === 'cold') && sel && sel.id === 'emptyjug') return fillJug(gm, sp === 'cold' ? 'coldwater' : 'hotwater');
  if (sp === 'cold' && (!sel || sel.id !== 'jug')) {
    // Zero-stamina atmospheric crisp-sip toast preserving PRD §9's 70% energy floor (CD-WF2-07).
    toast(gm, 'You cup a crisp, cold sip from the ridge spring.');
    if (D.nookPlaque(S.ch, 'coldspring')) return { sign: 'nook:coldspring' };
    return { done: true };
  }
  if (sp === 'hotspring' && (!sel || sel.id !== 'jug')) {
    if (x === 56 && y === 11) return { sign: 'nook:upperVent' };
    return { sign: 'springs' };
  }
  return null;
}
const titleCase = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

function fillJug(gm, out) {
  const S = gm.S;
  const basin = out === 'coldwater' ? 'cold' : 'hot';
  S.springDraws = S.springDraws || { hot: 0, cold: 0 };
  const drawn = S.springDraws[basin] || 0;
  if (drawn >= D.SPRING_DRAW_CAP) {
    toast(gm, `The ${basin === 'cold' ? 'cold' : 'hot'} spring basin needs time to refill (${D.SPRING_DRAW_CAP} jugs a day).`, 'warn');
    sound(gm, 'nope');
    return { none: true };
  }
  if (!canFit(S, [[out, 1]], [['emptyjug', 1]])) return packFull(gm);
  if (!spend(gm, 'fillJug')) return { none: true };
  S.springDraws[basin] = drawn + 1;
  removeItem(S, 'emptyjug', 1); addItem(S, out, 1); sound(gm, 'splash');
  toast(gm, out === 'hotwater' ? 'Filled a jug with steaming spring water.' : 'Filled a jug with cold spring water.');
  return { done: true };
}

export function shopDiscount(S) {
  if (!S || !S.npcs) return 0;
  for (const [id, n] of Object.entries(S.npcs)) {
    const f = D.PEOPLE[id]?.favor;
    if (f && f.type === 'shop' && hearts(n.pts) >= 3) return f.pct || 0.1;
  }
  return 0;
}
export function soakDiscount(S) {
  if (!S || !S.npcs) return 0;
  for (const [id, n] of Object.entries(S.npcs)) {
    const f = D.PEOPLE[id]?.favor;
    if (f && f.type === 'soak' && hearts(n.pts) >= 3) return f.pct || 0.1;
  }
  return 0;
}
export function shopPrice(S, base) {
  const d = shopDiscount(S);
  return d ? Math.max(1, Math.round(base * (1 - d))) : base;
}
export function soakFee(S) {
  const base = D.SOAK_FEE[S.ch] || 0;
  if (!base) return 0;
  const d = soakDiscount(S);
  return d ? Math.max(1, Math.floor(base * (1 - d))) : base;
}

function soak(gm) {
  const S = gm.S;
  if (S.soakDay === S.totalDays) { toast(gm, 'You already soaked today.'); return { done: true }; }
  const fee = soakFee(S);
  if (S.money < fee) { toast(gm, `A soak costs $${fee}.`); return { done: true }; }
  S.money -= fee; S.soakDay = S.totalDays;
  // W1-S4-08: on a steam-fog day the soak restores D.SOAK_FOG_BONUS more (+40 in all).
  const fog = S.weather === 'fog';
  const gain = D.SOAK_ENERGY + (fog ? D.SOAK_FOG_BONUS : 0);
  S.energy = Math.min(S.maxEnergy, S.energy + gain);
  sound(gm, 'soak');
  const line = (D.SOAK_LINE[S.ch] || 'A long hot soak') + (fog ? '. The fog keeps the steam close' : '');
  toast(gm, fee ? `${line}. $${fee}, +${gain} energy.` : `${line}. +${gain} energy.`, 'good');
  return { done: true };
}

function mill(gm) {
  const S = gm.S;
  const n = count(S, 'corn');
  if (!n) { toast(gm, 'The miller grinds corn into meal. Bring corn.'); return { done: true }; }
  if (!canFit(S, [['cornmeal', n]], [['corn', n]])) return packFull(gm);
  removeItem(S, 'corn', n); addItem(S, 'cornmeal', n);
  S.cstats.crafted.cornmeal = (S.cstats.crafted.cornmeal || 0) + n;
  sound(gm, 'grind'); toast(gm, `Ground ${n} corn into ${n} cornmeal.`, 'good');
  checkQuests(gm);
  return { done: true };
}

function trough(gm) {
  const S = gm.S;
  const sel = selected(S);
  let did = false, full = false, took = false, fed = false;
  const remain = {};
  for (const [id, n] of Object.entries(S.penOut)) if (n > 0) {
    const left = addItem(S, id, n);
    const got = n - left;
    if (got > 0) {
      S.cstats.collected[id] = (S.cstats.collected[id] || 0) + got;
      toast(gm, `Collected ${got} ${D.itemName(id).toLowerCase()}.`, 'good'); did = took = true;
    }
    if (left > 0) { remain[id] = left; full = true; }
  }
  S.penOut = remain;
  if (full) { toast(gm, 'Pack is full.', 'warn'); if (!did) sound(gm, 'nope'); }
  if (S.animals.length) { S.animals.forEach((a) => { a.petDay = S.day; }); if (!did && !full) toast(gm, 'You scratch the animals behind the ears. They look happy.'); did = true; }
  // W1-S4-08: hay, bought feed and foraged acorns all fill the trough, 1 for 1.
  if (sel && D.TROUGH_FEED.includes(sel.id)) {
    const room = 20 - S.trough;
    const k = Math.min(room, sel.n);
    if (k > 0) { removeItem(S, sel.id, k); S.trough += k; toast(gm, `Put ${k} ${{ hay: 'hay', feed: 'feed', acorn: k === 1 ? 'acorn' : 'acorns' }[sel.id]} in the trough (${S.trough}/20).`); did = fed = true; }
  }
  if (!did && !full) toast(gm, S.ch === 1 ? 'An empty spot for a pen.' : `The trough has ${S.trough} feed. Animals: ${S.animals.length}/${D.PEN_MAX}. Buy animals at the store.`);
  // W4-S5-04: collecting is a pickup, filling the trough a hay rustle, petting a soft chirp; an empty pen is silent.
  if (took) sound(gm, 'pickup');
  if (fed) sound(gm, 'feed');
  else if (!took && S.animals.length) sound(gm, 'pet');
  checkQuests(gm);
  return { done: true };
}

export function useItemAt(gm, x, y) {
  const S = gm.S;
  const k = key(x, y);
  const crop = S.crops[k];
  if (crop && !crop.dead && isRipe(crop)) return harvest(gm, x, y);
  if (S.forage[k]) return pickForage(gm, x, y);
  const sel = selected(S);
  if (!sel) { if (crop && crop.dead) return clearDead(gm, x, y); return { none: true }; }
  const def = D.ITEMS[sel.id];
  const g = ground(gm, x, y);
  const o = S.objs[k];
  switch (sel.id) {
    case 'hoe': return hoe(gm, x, y);
    case 'jug': {
      if (isWater(g) || g === G.POOL) { S.jug = D.JUG_CAP[D.CHAPTERS[S.ch].tier] || 20; sound(gm, 'jug_fill'); toast(gm, 'Jug filled.'); return { done: true }; }
      if (S.flags && S.flags.brassJug) {
        const tiles = lineTiles(S, x, y, 2);
        const dry = tiles.filter(([tx, ty]) => S.soil[key(tx, ty)] === 1);
        const cand = dry.length ? dry : (S.soil[k] ? [[x, y]] : []);
        if (!cand.length) return { none: true };
        if (S.jug <= 0) { toast(gm, 'The jug is empty. Fill it at the creek.', 'warn'); sound(gm, 'empty_jug'); return { none: true }; }
        const ok = cand.slice(0, S.jug);
        if (!spend(gm, ok.length > 1 ? 'brassJug' : 'jug')) return { none: true };
        S.jug -= ok.length;
        for (const [tx, ty] of ok) S.soil[key(tx, ty)] = 2;
        sound(gm, 'water');
        return { done: true, fx: 'water', tiles: ok };
      }
      if (!S.soil[k]) return { none: true };
      if (S.jug <= 0) { toast(gm, 'The jug is empty. Fill it at the creek.', 'warn'); sound(gm, 'empty_jug'); return { none: true }; }
      if (!spend(gm, 'jug')) return { none: true };
      S.jug--; S.soil[k] = 2; sound(gm, 'water');
      return { done: true, fx: 'water' };
    }
    case 'axe': return chop(gm, x, y);
    case 'pick': return mine(gm, x, y);
    case 'scythe': {
      if (crop && crop.dead) return clearDead(gm, x, y);
      if (o && o.t === 'tuft') {
        const savedRs = S.rs;
        const amt = 1 + (chance(S, 0.5) ? 1 : 0);
        if (!canFit(S, [['hay', amt]])) { S.rs = savedRs; return packFull(gm); }
        if (!spend(gm, 'scythe')) { S.rs = savedRs; return { none: true }; }
        delete S.objs[k]; addItem(S, 'hay', amt); sound(gm, 'swish'); gm.navVersion++; return { done: true };
      }
      return { none: true };
    }
    case 'rod': return cast(gm, x, y);
  }
  if (def.kind === 'seed') return plant(gm, x, y, def.crop);
  if (def.kind === 'placeable') return place(gm, x, y, sel.id);
  if (crop && crop.dead) return clearDead(gm, x, y);
  if (def.energy) return { eat: sel.id };
  return { none: true };
}

function hoe(gm, x, y) {
  const S = gm.S;
  const tiles = S.ch >= 5 ? lineTiles(S, x, y, 3) : [[x, y]];
  const ok = tiles.filter(([tx, ty]) => canTill(gm, tx, ty));
  if (!ok.length) {
    const o = S.objs[key(x, y)];
    if (o && (o.t === 'tuft' || o.t === 'rock')) toast(gm, o.t === 'tuft' ? 'Clear the grass with the scythe first.' : 'Break the rock with the pick first.');
    else if (!inField(x, y) && ground(gm, x, y) === G.GRASS) toast(gm, 'Till inside your field (south of the cabin).');
    return { none: true };
  }
  if (!spend(gm, S.ch >= 5 && ok.length > 1 ? 'tiller' : 'hoe')) return { none: true };
  for (const [tx, ty] of ok) S.soil[key(tx, ty)] = S.weather === 'rain' || S.weather === 'snow' ? 2 : 1;
  // W4-S4-05: the Ch 5-6 Garden Tiller churns in three pulses.
  sound(gm, S.ch >= 5 ? 'tiller' : 'till');
  return { done: true, fx: 'dirt', tiles: ok };
}
export function lineTiles(S, x, y, n = 3) {
  const [dx, dy] = DIR[S.player.face];
  return Array.from({ length: n }, (_, i) => [x + dx * i, y + dy * i]);
}
// W2-S1-12: a hoe press here would only answer "Till inside your field": bare grass outside FIELD with
// nothing else to use or talk to on the tile (the target bracket shows an amber x there).
export function hoeMisfire(gm, x, y) {
  const S = gm.S, k = key(x, y);
  if (inField(x, y) || ground(gm, x, y) !== G.GRASS) return false;
  if (S.objs[k] || S.crops[k] || S.forage[k] || gm.fixed[k] || gm.world.special[k] || npcAt(gm, x, y)) return false;
  return !(x >= 0 && y >= 0 && x < W && y < H && gm.bmap[y * W + x] >= 0);
}
export function canTill(gm, x, y) {
  const S = gm.S;
  if (!inField(x, y)) return false;
  if (ground(gm, x, y) !== G.GRASS) return false;
  if (S.soil[key(x, y)] || S.crops[key(x, y)] || S.objs[key(x, y)] || gm.fixed[key(x, y)]) return false;
  return true;
}

function plant(gm, x, y, cropId) {
  const S = gm.S, k = key(x, y);
  if (!S.soil[k]) { toast(gm, S.ch >= 5 ? 'Seeds go in tilled soil. Use the garden tiller first.' : 'Seeds go in tilled soil. Use the hoe first.'); return { none: true }; }
  if (S.crops[k]) return { none: true };
  const c = D.CROPS[cropId];
  if (!c.seasons.includes(season(S))) { toast(gm, `${c.name} won't grow in ${D.SEASON_NAME[season(S)]}. It grows in ${c.seasons.map((s) => D.SEASON_NAME[s]).join(' and ')}.`, 'warn'); return { none: true }; }
  removeItem(S, 'seed:' + cropId, 1);
  S.crops[k] = { id: cropId, age: 0, h: 0 };
  S.cstats.planted++;
  sound(gm, 'plant');
  // W2-S4-02: the third seed of Chapter 1's first day ends the Break ground spotlight; the tracker unfurls.
  if (S.ch === 1 && S.day === 0 && S.cstats.planted === 3 && S.quests['c1-plant'] && !S.quests['c1-plant'].done) toast(gm, 'Good start. The rest of this chapter\'s goals are open now in the goal tracker and the Journal.', 'good');
  if (willWilt(S, cropId)) {
    const left = daysLeftInSeason(S);
    toast(gm, `Warning: ${c.name} needs ${c.days} days (${left} ${left === 1 ? 'night' : 'nights'} left before ${D.SEASON_NAME[nextSeason(S)]}) and will wilt before ripening.`, 'warn');
  }
  checkQuests(gm);
  return { done: true };
}
export const isRipe = (c) => !c.dead && c.age >= D.CROPS[c.id].days;
export function cropStage(c) {
  if (c.dead) return -1;
  const d = D.CROPS[c.id].days;
  if (c.age >= d) return 4;
  return Math.min(3, Math.floor(c.age / d * 4));
}
function harvest(gm, x, y) {
  const S = gm.S, k = key(x, y), c = S.crops[k], def = D.CROPS[c.id];
  const savedRs = S.rs;
  const n = 1 + (rnd(S) < 0.1 ? 1 : 0);
  if (!canFit(S, [[c.id, n]])) { S.rs = savedRs; return packFull(gm); }
  addItem(S, c.id, n);
  S.stats.harvested += n;
  S.cstats.harvested = (S.cstats.harvested || 0) + n; // this chapter's harvests, for its Chronicle entry (W1-S1-14)
  if (def.regrow) { c.age = def.days - def.regrow; c.h++; }
  else { delete S.crops[k]; S.soil[k] = 1; }
  sound(gm, 'pickup');
  emit(gm, 'pop', { x, y, item: c.id, n });
  checkQuests(gm);
  return { done: true };
}
// Clearing a wilted crop leaves the tilled soil in place and bundles the dry stalks into 1 hay for the trough.
// With a full pack the crop still clears (nothing the player holds is lost) and the toast says why no hay came.
function clearDead(gm, x, y) {
  const S = gm.S;
  delete S.crops[key(x, y)]; sound(gm, 'swish');
  if (canFit(S, [['hay', 1]])) { addItem(S, 'hay', 1); emit(gm, 'pop', { x, y, item: 'hay', n: 1 }); }
  else toast(gm, 'Pack is full, so the dry stalks stay on the field as mulch.', 'warn');
  return { done: true };
}
function pickForage(gm, x, y) {
  const S = gm.S, k = key(x, y), id = S.forage[k];
  if (!canFit(S, [[id, 1]])) return packFull(gm);
  delete S.forage[k]; addItem(S, id, 1); sound(gm, 'pickup');
  emit(gm, 'pop', { x, y, item: id, n: 1 });
  if (id === 'oakleaf' && !S.almanac.includes(D.LEAF_FACT)) emit(gm, 'card', { title: 'A rare leaf', facts: [D.LEAF_FACT] });
  return { done: true };
}
function chop(gm, x, y) {
  const S = gm.S, k = key(x, y), o = S.objs[k];
  if (!o) return { none: true };
  if (o.t === 'tree' && o.k === 'magnolia') { toast(gm, 'Leave the town\'s magnolias be.'); return { none: true }; }
  if (o.placed) return pickUp(gm, x, y);
  if (o.t !== 'tree' && o.t !== 'stump') return { none: true };
  const savedRs = S.rs;
  let loot = null;
  if (o.hp <= 1) {
    if (o.t === 'tree') { loot = [['wood', 5]]; if (o.k === 'pine' && chance(S, 0.3)) loot.push(['pineknot', 1]); }
    else loot = [['wood', 2]];
    if (!canFit(S, loot)) { S.rs = savedRs; return packFull(gm); }
  } else if (!canFit(S, [['wood', o.t === 'tree' ? 5 : 2]])) {
    return packFull(gm);
  }
  if (!spend(gm, 'axe')) { S.rs = savedRs; return { none: true }; }
  o.hp--; sound(gm, o.hp > 0 || o.t !== 'tree' ? 'chop' : 'tree_fall');
  if (o.hp <= 0) {
    if (o.t === 'tree') S.objs[k] = { t: 'stump', hp: 2, since: S.totalDays };
    else { delete S.objs[k]; gm.navVersion++; }
    for (const [id, n] of loot) { addItem(S, id, n); emit(gm, 'pop', { x, y, item: id, n }); }
  }
  return { done: true, fx: 'chip' };
}
function mine(gm, x, y) {
  const S = gm.S, k = key(x, y), o = S.objs[k];
  if (!o) return { none: true };
  if (o.placed) return pickUp(gm, x, y);
  if (!['rock', 'outcrop', 'crystal'].includes(o.t)) return { none: true };
  const loot = o.t === 'rock' ? [['stone', 3]] : o.t === 'outcrop' ? [['novaculite', 2], ['stone', 1]] : [['quartz', 1], ['stone', 1]];
  if (!canFit(S, loot)) return packFull(gm);
  if (!spend(gm, 'pick')) return { none: true };
  o.hp--; sound(gm, o.hp > 0 ? (o.t === 'outcrop' ? 'clink_novaculite' : 'clink') : 'rock_break', o.t);
  if (o.hp <= 0) {
    delete S.objs[k]; gm.navVersion++;
    for (const [id, n] of loot) { addItem(S, id, n); emit(gm, 'pop', { x, y, item: id, n }); }
  }
  return { done: true, fx: 'spark' };
}
function pickUp(gm, x, y) {
  const S = gm.S, k = key(x, y), o = S.objs[k];
  if (o.t === 'hut' || o.t === 'stand') { toast(gm, 'That stays where it is.'); return { none: true }; }
  // W1-P-N04 (Owner Decision 169): any chest can be lifted while another stays placed; only the last placed chest must be empty.
  const otherChest = o.t === 'chest' && Object.entries(S.objs).some(([ok, ob]) => ok !== k && ob && ob.t === 'chest');
  if (o.t === 'chest' && !otherChest && S.chest.some(Boolean)) { toast(gm, 'Empty the chest first.'); return { none: true }; }
  if (!canFit(S, [[o.t, 1]])) return packFull(gm);
  delete S.objs[k]; addItem(S, o.t, 1); gm.navVersion++; sound(gm, 'pickup');
  return { done: true };
}
function place(gm, x, y, id) {
  const S = gm.S, k = key(x, y);
  if (blocked(gm, x, y) || S.crops[k] || S.objs[k] || S.forage[k]) { toast(gm, 'Something is in the way.'); return { none: true }; }
  const g = ground(gm, x, y);
  if (id === 'stand') { if (!(onFarm(x, y) || (y >= 12 && y <= 14 && x <= 22))) { toast(gm, 'Put the stand on your land, by the road.'); return { none: true }; } }
  else if (!onFarm(x, y)) { toast(gm, 'Build on your own land (west of the creek).'); return { none: true }; }
  if (g !== G.GRASS && g !== G.PATH && g !== G.DIRT) { toast(gm, 'Not on that ground.'); return { none: true }; }
  if ((id === 'hut' || id === 'stand') && blocked(gm, x, y + 1)) { toast(gm, 'Leave the tile in front clear.'); return { none: true }; }
  // W1-P-N04: nor may anything later fill the tile in front of a placed hut or stand (Dr. Ambry visits the stand there).
  const behind = S.objs[key(x, y - 1)];
  if (behind && behind.placed && (behind.t === 'hut' || behind.t === 'stand') && BLOCK_OBJ.has(id)) { toast(gm, `Leave the tile in front of the ${behind.t} clear.`); return { none: true }; }
  removeItem(S, id, 1);
  S.objs[k] = { t: id, placed: true };
  if (S.soil[k] && id !== 'sprinkler' && id !== 'drip') delete S.soil[k];
  S.cstats.placed[id] = (S.cstats.placed[id] || 0) + 1;
  gm.navVersion++; sound(gm, 'place');
  if (id === 'hut') {
    toast(gm, 'Ezra moves into the new hut. Rent: $8 a day.', 'good');
    // W1-S5-16: his home is now the hut (placeOf 'ezraHome'): a fresh path takes him there now if he is home, else when he next heads home.
    const ez = S.npcs.ezra;
    if (ez) { ez.path = null; ez.placeArrived = null; }
  }
  checkQuests(gm);
  return { done: true };
}
export function eat(gm, id) {
  const S = gm.S, def = D.ITEMS[id];
  if (!def || !def.energy || !count(S, id)) return false;
  if (S.energy >= S.maxEnergy) { toast(gm, 'You\'re not hungry.'); return false; }
  removeItem(S, id, 1);
  S.energy = Math.min(S.maxEnergy, S.energy + def.energy);
  sound(gm, 'eat'); toast(gm, `Ate ${def.name.toLowerCase()}. +${def.energy} energy.`);
  return true;
}

// ---------- fishing ----------
export const isRipple = (S, x, y) => !!(S.ripples && S.ripples[key(x, y)]);
export function spawnRipples(gm, period = 0) {
  const S = gm.S;
  S.ripples = {};
  S.ripplePeriod = period;
  const r = stream(S.seed, 'ripples', S.ch, S.day, period);
  const zones = S.ch >= 4 ? ['creek', 'lake'] : ['creek'];
  const reachable = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !blocked(gm, x + dx, y + dy));
  for (const zone of zones) {
    const cands = [];
    for (let y = 7; y < H - 1; y++) {
      if (zone === 'creek' && y > 32) continue;
      for (let x = 1; x < W - 1; x++) {
        const g = ground(gm, x, y);
        if (!isWater(g) || gm.world.special[key(x, y)] || waterKind(gm, x, y) !== zone) continue;
        if (reachable(x, y)) cands.push([x, y]);
      }
    }
    if (!cands.length) continue;
    // Fisher-Yates shuffle with the deterministic period sub-stream.
    for (let i = cands.length - 1; i > 0; i--) {
      const j = Math.floor(rnd(r) * (i + 1));
      const tmp = cands[i]; cands[i] = cands[j]; cands[j] = tmp;
    }
    // W1-S4-08: a steam-fog day brings D.FOG_RIPPLES more ripples to each water (the draw itself is unchanged).
    const want = Math.min(cands.length, ri(r, 2, 4) + (S.weather === 'fog' ? D.FOG_RIPPLES : 0));
    const minDist = zone === 'lake' ? 4 : 3;
    const chosen = [];
    for (const pt of cands) {
      if (chosen.length >= want) break;
      if (chosen.every(([cx, cy]) => Math.abs(cx - pt[0]) + Math.abs(cy - pt[1]) >= minDist)) chosen.push(pt);
    }
    for (const pt of cands) {
      if (chosen.length >= want) break;
      if (!chosen.some(([cx, cy]) => cx === pt[0] && cy === pt[1])) chosen.push(pt);
    }
    for (const [x, y] of chosen) S.ripples[key(x, y)] = zone;
  }
}
function cast(gm, x, y) {
  const S = gm.S, g = ground(gm, x, y);
  if (!isWater(g) || gm.world.special[key(x, y)]) { toast(gm, 'Cast into the creek or the lake.'); return { none: true }; }
  const water = waterKind(gm, x, y);
  const tbl = fishTable(S.ch, water, season(S));
  if (!tbl.length || !tbl.every(([id]) => canFit(S, [[id, 1]]))) return packFull(gm);
  if (!spend(gm, 'rod')) return { none: true };
  const ripple = isRipple(S, x, y);
  const biteAt = ripple ? ri(S, 45, 120) : ri(S, 60, 210);
  const empty = ripple ? false : rnd(S) < 0.15;
  S.fishing = { phase: 'wait', t: 0, biteAt, win: S.assist ? 54 : 36, water, x, y, empty, ripple };
  sound(gm, 'cast');
  return { done: true };
}
function fishTick(gm) {
  const S = gm.S, f = S.fishing;
  if (!f) return;
  f.t++;
  if (f.phase === 'wait' && f.t >= f.biteAt) {
    if (f.empty) {
      S.energy = Math.min(S.maxEnergy, S.energy + 2);
      S.fishing = null;
      toast(gm, 'Nothing is biting. Fish feed where the water ripples. (+2 energy back)'); sound(gm, 'fish_dud');
      return;
    }
    f.phase = 'bite'; sound(gm, 'bite'); emit(gm, 'bite');
  }
  else if (f.phase === 'bite' && f.t > f.biteAt + f.win) { S.fishing = null; toast(gm, 'It got away.'); sound(gm, 'fish_dud'); }
}
export function reel(gm) {
  const S = gm.S, f = S.fishing;
  if (!f) return { none: true };
  if (f.phase === 'wait') { S.fishing = null; toast(gm, 'Too early. Wait for the bobber to dip.'); sound(gm, 'fish_early'); return { done: true }; }
  const savedRs = S.rs;
  const id = rollFish(S, f.water, { x: f.x, y: f.y, ripple: !!f.ripple });
  if (!canFit(S, [[id, 1]])) { S.rs = savedRs; S.fishing = null; return packFull(gm); }
  S.fishing = null;
  addItem(S, id, 1);
  S.cstats.caught[id] = (S.cstats.caught[id] || 0) + 1; S.stats.caught++;
  sound(gm, 'catch'); toast(gm, `Caught a ${D.FISH[id].name.toLowerCase()}!`, 'good');
  emit(gm, 'pop', { x: f.x, y: f.y, item: id, n: 1, to: [S.player.x, S.player.y] });
  checkQuests(gm);
  return { done: true, caught: id };
}
export function fishTable(ch, water, sea) {
  return Object.entries(D.FISH).filter(([, f]) => f.ch.includes(ch) && f.w.includes(water) && f.seasons.includes(sea));
}
export function fishWeights(S, water, opts = {}) {
  const t = fishTable(S.ch, water, season(S));
  const morning = S.time < 660;
  const nearBridge = water === 'creek' && opts.y != null && (Math.abs(opts.y - 13) <= 2 || Math.abs(opts.y - 27) <= 2);
  return t.map(([id, f]) => {
    let w = f.p;
    if (opts.ripple && f.p <= 2) w *= 2.0;
    if (id === 'catfish') {
      if (morning) w *= 1.75;
      if (nearBridge) w *= 1.6;
    }
    return [id, w];
  });
}
export function rollFish(S, water, opts = {}) {
  const t = fishWeights(S, water, opts);
  const tot = t.reduce((a, [, w]) => a + w, 0);
  let r = rnd(S) * tot;
  for (const [id, w] of t) { r -= w; if (r <= 0) return id; }
  return t[t.length - 1][0];
}

// ---------- animals ----------
// W4-S1-04: livestock walk every tick at their own pace (tiles/s). A new spot is rolled only on every 6th tick, from a
// stream of its own (seed, chapter, day, minute, tick, animal), so the pen never draws on the game's stream (AC27).
const PACE = { cow: 0.65, goat: 1.05, hen: 1.35 };
function animalTick(gm) {
  const S = gm.S;
  S.animals.forEach((a, i) => {
    if (!a.tx || (a.x === a.tx && a.y === a.ty)) {
      if (S.tick % 6) return;
      const r = stream('pen', S.seed, S.ch, S.day, S.time, S.tick, i);
      if (rnd(r) < 0.02) { a.tx = PEN.x0 + 0.5 + rnd(r) * (PEN.x1 - PEN.x0); a.ty = PEN.y0 + 0.7 + rnd(r) * (PEN.y1 - PEN.y0); }
      return;
    }
    const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy), v = (PACE[a.kind] || 1) / 60;
    if (d <= v) { a.x = a.tx; a.y = a.ty; } else { a.x += dx / d * v; a.y += dy / d * v; }
    a.face = dx > 0 ? 'right' : 'left';
  });
}

// ---------- shop, bin, crafting ----------
export function shopList(S) {
  const sea = season(S);
  const list = [];
  for (const [id, c] of Object.entries(D.CROPS)) if (c.ch.includes(S.ch) && c.seasons.includes(sea)) {
    const base = D.seedPrice(id, S.ch);
    list.push({ id: 'seed:' + id, price: shopPrice(S, base), basePrice: base });
  }
  for (const [id, base] of D.SHOPS[S.ch].stock) {
    const price = shopPrice(S, base);
    if (id === 'animal') { const a = D.CHAPTERS[S.ch].animal; if (a) list.push({ id: 'animal', name: D.ANIMALS[a].name, price, basePrice: base }); }
    else if (id === 'brickhouse') { if (!S.houseStyle) list.push({ id: 'brickhouse', name: 'Brick farmhouse (+20 stone)', price, basePrice: base }); }
    else if (id === 'brassjug') { if (!(S.flags && S.flags.brassJug)) list.push({ id: 'brassjug', name: 'Brass-spout watering jug', price, basePrice: base }); }
    else list.push({ id, price, basePrice: base });
  }
  return list;
}
export function buy(gm, id, n = 1) {
  const S = gm.S;
  // W5-S1-04: a purchase ends the undo window
  gm.lastSale = null;
  const e = shopList(S).find((x) => x.id === id);
  if (!e) return false;
  const cost = e.price * n;
  if (S.money < cost) { toast(gm, 'Not enough money.', 'warn'); sound(gm, 'nope'); return false; }
  if (id === 'animal') {
    const a = D.CHAPTERS[S.ch].animal;
    if (S.animals.length + n > D.PEN_MAX) { toast(gm, 'The pen holds four.', 'warn'); sound(gm, 'nope'); return false; }
    S.money -= cost;
    for (let i = 0; i < n; i++) S.animals.push({ kind: a, x: PEN.x0 + 1.5 + S.animals.length, y: PEN.y0 + 1.6, petDay: -1, born: S.day });
    toast(gm, `A ${D.ANIMALS[a].name.toLowerCase()} joins the farm. Keep feed in the trough.`, 'good'); sound(gm, 'buy_animal');
    return true;
  }
  if (id === 'brickhouse') {
    if (count(S, 'stone') < 20) { toast(gm, 'You need 20 stone for the foundation.', 'warn'); sound(gm, 'nope'); return false; }
    S.money -= cost; removeItem(S, 'stone', 20); S.houseStyle = 'brick'; rebuildWorld(gm);
    S.flags.brick = true; toast(gm, 'Masons raise a brick farmhouse.', 'good'); sound(gm, 'build_brick');
    checkQuests(gm);
    return true;
  }
  if (id === 'brassjug') {
    if (S.flags.brassJug) return false;
    S.money -= cost;
    S.flags.brassJug = true;
    S.jug = Math.max(S.jug, D.JUG_CAP[D.CHAPTERS[S.ch].tier] || 20);
    toast(gm, 'Upgraded to the Brass-spout watering jug: waters up to 2 tiles ahead.', 'good'); sound(gm, 'coin');
    return true;
  }
  const left = addItem(S, id, n);
  const got = n - left;
  if (!got) { toast(gm, 'Your pack is full.', 'warn'); sound(gm, 'nope'); return false; }
  S.money -= e.price * got; sound(gm, 'coin');
  return true;
}
export function sell(gm, id, n = 1) {
  const S = gm.S, have = count(S, id), k = Math.min(n, have), p = D.sellPrice(id, S.ch);
  if (!k || !p) return false;
  removeItem(S, id, k);
  credit(gm, p * k); sound(gm, 'coin');
  tally(S, id, k);
  const q0 = doneQuests(S);
  checkQuests(gm);
  // W5-S1-04: remember the sale for one Undo, unless it completed a quest (no sell-undo-sell quest loop).
  gm.lastSale = { id, k, amt: p * k, day: S.day, locked: doneQuests(S) > q0 };
  return true;
}
const doneQuests = (S) => Object.values(S.quests).filter((q) => q.done).length;
function tally(S, id, k) {
  S.cstats.shipped[id] = (S.cstats.shipped[id] || 0) + k;
  const kind = D.ITEMS[id].kind; S.cstats.shippedKind[kind] = (S.cstats.shippedKind[kind] || 0) + k;
  S.stats.shipped = (S.stats.shipped || 0) + k;
}
// Atomic rollback of the last shop sale: money, chapter and lifetime earnings, shipped counts, and the goods.
export const canUndoSale = (gm) => { const L = gm.lastSale, S = gm.S; return !!(L && !L.locked && L.day === S.day && S.money >= L.amt && canFit(S, [[L.id, L.k]])); };
export function undoSale(gm) {
  const S = gm.S, L = gm.lastSale;
  if (!canUndoSale(gm)) return false;
  credit(gm, -L.amt); tally(S, L.id, -L.k);
  addItem(S, L.id, L.k);
  gm.lastSale = null; sound(gm, 'drop');
  return true;
}
function credit(gm, amt) { const S = gm.S; S.money += amt; S.chapterEarned += amt; S.stats.earned += amt; }
export function toBin(gm, slot, n) {
  const S = gm.S, it = S.inv[slot];
  if (!it) return false;
  const def = D.ITEMS[it.id];
  if (!D.sellPrice(it.id, S.ch) || def.kind === 'tool') { toast(gm, 'That can\'t be shipped.'); sound(gm, 'nope'); return false; }
  const k = Math.min(n ?? it.n, it.n);
  const e = S.bin.find((b) => b.id === it.id);
  if (e) e.n += k; else S.bin.push({ id: it.id, n: k });
  it.n -= k; if (!it.n) S.inv[slot] = null;
  sound(gm, 'drop');
  return true;
}
export function binQuestNeeds(S) {
  const named = {};
  const kinds = {}, varietyGot = new Set();
  let variety = 0;
  for (const q of D.QUESTS) {
    if (q.ch !== S.ch || !S.quests[q.id] || S.quests[q.id].done) continue;
    if (q.type === 'deliver' && q.items) {
      for (const [it, k] of Object.entries(questRemaining(S, q).items)) {
        if (it.startsWith('kind:')) { const kd = it.slice(5); kinds[kd] = (kinds[kd] || 0) + k; }
        else named[it] = (named[it] || 0) + k;
      }
    } else if (q.type === 'variety') {
      // W6-S3-06: a crop already handed over for it is not needed again.
      const rem = questRemaining(S, q);
      if (rem.n > variety) { variety = rem.n; Object.keys(rem.got).forEach((id) => varietyGot.add(id)); }
    }
  }
  return { named, kinds, variety, varietyGot };
}
export function isDeliveryQuestItem(S, itemId) {
  const def = D.ITEMS[itemId];
  if (!def) return false;
  const need = binQuestNeeds(S);
  if (need.named[itemId] > 0) return true;
  if (Object.keys(need.kinds).some((kd) => need.kinds[kd] > 0 && matches(itemId, 'kind:' + kd))) return true;
  if (need.variety > 0 && def.kind === 'crop' && !need.varietyGot.has(itemId)) return true;
  return false;
}
export function shipProduce(gm, keepQuest = false) {
  const S = gm.S;
  if (!keepQuest) {
    let shipped = 0;
    S.inv.forEach((it, i) => {
      if (it && ['crop', 'fish', 'forage'].includes(D.ITEMS[it.id].kind)) {
        const n = it.n;
        if (toBin(gm, i)) shipped += n;
      }
    });
    return { shipped, kept: 0 };
  }
  const need = binQuestNeeds(S);
  const remNamed = { ...need.named };
  const remKinds = { ...need.kinds };
  let remVariety = need.variety;
  const varietyKept = new Set();
  const keepSlot = new Array(S.inv.length).fill(0);
  // 1. Reserve exact named delivery items first.
  S.inv.forEach((it, i) => {
    if (!it || !['crop', 'fish', 'forage'].includes(D.ITEMS[it.id].kind)) return;
    const want = remNamed[it.id] || 0;
    if (want > 0) {
      const k = Math.min(want, it.n);
      keepSlot[i] += k;
      remNamed[it.id] -= k;
    }
  });
  // 2. Reserve 1 each of distinct crops for variety quests.
  if (remVariety > 0) {
    S.inv.forEach((it, i) => {
      if (!it || remVariety <= 0) return;
      const def = D.ITEMS[it.id];
      if (def.kind !== 'crop' || varietyKept.has(it.id) || need.varietyGot.has(it.id)) return;
      const avail = it.n - keepSlot[i];
      if (avail > 0) {
        keepSlot[i] += 1;
        varietyKept.add(it.id);
        remVariety--;
      }
    });
  }
  // 3. Reserve wildcard kind:* counts from remaining produce. W1-S4-07: goods this never ships that a group
  // takes (the market's preserves, cheese, picnics and tea) already count toward it, so fewer crops are held back.
  for (const kd of Object.keys(remKinds)) {
    for (const it of S.inv) if (it && !['crop', 'fish', 'forage'].includes(D.ITEMS[it.id].kind) && matches(it.id, 'kind:' + kd)) remKinds[kd] -= it.n;
  }
  S.inv.forEach((it, i) => {
    if (!it || !['crop', 'fish', 'forage'].includes(D.ITEMS[it.id].kind)) return;
    const kd = Object.keys(remKinds).find((k) => remKinds[k] > 0 && matches(it.id, 'kind:' + k));
    const want = kd ? remKinds[kd] : 0;
    const avail = it.n - keepSlot[i];
    if (want > 0 && avail > 0) {
      const k = Math.min(want, avail);
      keepSlot[i] += k;
      remKinds[kd] -= k;
    }
  });
  let shipped = 0, kept = 0;
  S.inv.forEach((it, i) => {
    if (!it || !['crop', 'fish', 'forage'].includes(D.ITEMS[it.id].kind)) return;
    const amt = it.n - keepSlot[i];
    kept += keepSlot[i];
    if (amt > 0 && toBin(gm, i, amt)) shipped += amt;
  });
  return { shipped, kept };
}
export function fromBin(gm, i) {
  const S = gm.S, e = S.bin[i];
  if (!e) return false;
  const left = addItem(S, e.id, e.n);
  if (left === e.n) { toast(gm, 'Pack is full.', 'warn'); sound(gm, 'nope'); return false; }
  if (left) e.n = left; else S.bin.splice(i, 1);
  return true;
}
export const STAND_SLOTS = 3;
export const STAND_MARKUP = 1.25;
export const standPrice = (id, ch) => Math.round(D.sellPrice(id, ch) * STAND_MARKUP);
export function canStockStand(S, id) {
  const def = D.ITEMS[id];
  return !!(def && ['crop', 'product', 'craft', 'food'].includes(def.kind) && D.sellPrice(id, S.ch) > 0);
}
export function toStand(gm, slot, n) {
  const S = gm.S, it = S.inv[slot];
  if (!it) return false;
  if (!canStockStand(S, it.id)) { toast(gm, 'Stock produce or artisan goods on the stand.', 'warn'); sound(gm, 'nope'); return false; }
  S.standStock = Array.isArray(S.standStock) ? S.standStock : [];
  const e = S.standStock.find((b) => b.id === it.id);
  if (!e && S.standStock.length >= STAND_SLOTS) { toast(gm, `The roadside stand holds ${STAND_SLOTS} stacks.`, 'warn'); sound(gm, 'nope'); return false; }
  const k = Math.min(n ?? it.n, it.n);
  if (e) e.n += k; else S.standStock.push({ id: it.id, n: k });
  it.n -= k; if (!it.n) S.inv[slot] = null;
  sound(gm, 'drop');
  return true;
}
export function fromStand(gm, i) {
  const S = gm.S;
  S.standStock = Array.isArray(S.standStock) ? S.standStock : [];
  const e = S.standStock[i];
  if (!e) return false;
  const left = addItem(S, e.id, e.n);
  if (left === e.n) { toast(gm, 'Pack is full.', 'warn'); sound(gm, 'nope'); return false; }
  if (left) e.n = left; else S.standStock.splice(i, 1);
  return true;
}
export function recipesFor(S) { return Object.entries(D.RECIPES).filter(([, r]) => r.ch.includes(S.ch)); }
export function recipeVariants(r) { return r ? [r.in, ...(r.alt || [])] : []; }
export function recipeMatch(S, id) {
  const r = D.RECIPES[id];
  if (!r || !r.ch.includes(S.ch) || r.at !== 'pack') return null;
  for (const ing of recipeVariants(r)) {
    if (Object.entries(ing).every(([i, n]) => count(S, i) >= n)) return ing;
  }
  return null;
}
export function canCraft(S, id) {
  return !!recipeMatch(S, id);
}
export function craft(gm, id) {
  const S = gm.S;
  const r = D.RECIPES[id];
  if (!r || !r.ch.includes(S.ch) || r.at !== 'pack') { toast(gm, 'Missing ingredients.', 'warn'); sound(gm, 'nope'); return false; }
  const matching = recipeVariants(r).filter((ing) => Object.entries(ing).every(([i, n]) => count(S, i) >= n));
  if (!matching.length) { toast(gm, 'Missing ingredients.', 'warn'); sound(gm, 'nope'); return false; }
  const chosen = matching.find((ing) => canFit(S, [[r.out[0], r.out[1]]], Object.entries(ing)));
  if (!chosen) { toast(gm, 'Pack is full.', 'warn'); sound(gm, 'nope'); return false; }
  for (const [i, n] of Object.entries(chosen)) removeItem(S, i, n);
  addItem(S, r.out[0], r.out[1]);
  S.cstats.crafted[r.out[0]] = (S.cstats.crafted[r.out[0]] || 0) + r.out[1];
  if (id === 'whetstone' && !S.flags.whet) { S.flags.whet = true; toast(gm, 'Your tools take a razor edge: the hoe, axe and pick cost 1 less energy.', 'good'); }
  sound(gm, 'craft');
  checkQuests(gm);
  return true;
}
// Owner Decision 165 (W4-B29): the chapter's goal targets, recorded in the save when the chapter starts
// (S.goalTargets = { ch, n: { questId: target } }), so a later retune never moves a chapter already in progress. A save
// from before W4-B29 has none; save.validate gives the chapter it is in the pre-wave-3 sums (legacy = true).
export function chapterTargets(ch, legacy = false) {
  const n = {};
  for (const q of D.QUESTS) if (q.ch === ch && typeof q.n === 'number') n[q.id] = legacy && D.LEGACY_GOAL_N[q.id] != null ? D.LEGACY_GOAL_N[q.id] : q.n;
  return { ch, n };
}
export function goalN(S, q) {
  const t = S && S.goalTargets;
  return t && t.ch === S.ch && t.n && typeof t.n[q.id] === 'number' ? t.n[q.id] : q.n;
}
// The goal text with the save's own target in it (the descriptions name the current sums).
export function questDesc(S, q) {
  const n = goalN(S, q);
  return n === q.n ? q.desc : q.desc.replace('$' + q.n.toLocaleString('en-US'), '$' + n.toLocaleString('en-US'));
}
const legacyFund = (S) => goalN(S, QUEST['c6-fund']) === D.LEGACY_GOAL_N['c6-fund'];
export const fundMilestones = (S) => (S && legacyFund(S) ? D.LEGACY_FUND_MILESTONES : D.FUND_MILESTONES);
export const fundGifts = (S) => (S && legacyFund(S) ? D.LEGACY_FUND_GIFTS : D.FUND_GIFTS);
export function fundMilestone(donated, S) {
  let hit = null;
  for (const m of fundMilestones(S)) if (donated >= m.at) hit = m;
  return hit;
}
export function donate(gm, amt) {
  const S = gm.S;
  if (S.money < amt) { toast(gm, 'Not enough money.', 'warn'); sound(gm, 'nope'); return false; }
  const before = S.cstats.donated;
  S.money -= amt; S.cstats.donated += amt;
  const after = S.cstats.donated;
  toast(gm, `Donated $${amt} to the restoration fund.`, 'good'); sound(gm, 'donate_chime');
  let reached = null;
  for (const m of fundMilestones(S)) if (before < m.at && after >= m.at) reached = m;
  if (reached) {
    S.cstats.fundStage = Math.max(S.cstats.fundStage || 0, reached.at);
    emit(gm, 'fundMilestone', { at: reached.at, label: reached.label });
    toast(gm, `Restoration fund ${reached.label}: ${reached.note}`, 'quest');
  }
  checkQuests(gm);
  return true;
}

// ---------- people ----------
// W6-S3-10: a neighbour is met once greeted. Saves from before W2-P-N04 have no `met` flag, so a talk, a gift or
// friendship points already earned count as met too (the quest bubble reads talkDay the same way).
export const metNPC = (n) => !!(n && (n.met || n.talkDay >= 0 || n.giftDay >= 0 || n.pts > 0));
export function talk(gm, id) {
  const S = gm.S, n = S.npcs[id], p = D.PEOPLE[id];
  if (!n) return null;
  const out = { npc: id, name: p.name, role: p.role, lines: [], facts: [] };
  // W6-S3-10: the first greeting tells the steward what this neighbour loves (Journal -> People lists it from now on).
  if (!metNPC(n)) out.loves = p.gifts.love.slice();
  // Face the player.
  const pl = S.player;
  n.face = Math.abs(pl.x - n.x) > Math.abs(pl.y - n.y) ? (pl.x > n.x ? 'right' : 'left') : (pl.y > n.y ? 'down' : 'up');
  // W6-S3-06: a talk takes nothing. The open requests and what could be handed over now go to the dialogue, whose
  // Hand over buttons (handIn) are the only way goods change hands; reminders follow the person's own line.
  const view = handInView(gm, id);
  out.handIn = view.handIn;
  if (view.confirmDeliver) out.confirmDeliver = view.confirmDeliver;
  const reminders = [];
  n.met = true;
  if (n.talkDay !== S.day) { n.talkDay = S.day; addPts(gm, id, 3); }
  // Modest, non-compounding 3-heart NPC favors (10% shop/soak discount or once/chapter gift parcel).
  if (hearts(n.pts) >= 3 && p.favor) {
    if (p.favor.type === 'parcel' && !n.favorClaimed) {
      if (canFit(S, p.favor.items)) {
        for (const [fid, fn] of p.favor.items) addItem(S, fid, fn);
        n.favorClaimed = true;
        out.lines.push(p.favor.line);
        out.favor = { type: 'parcel', items: p.favor.items };
        const gotTxt = p.favor.items.map(([fid, fn]) => `${fn} ${D.itemName(fid, S).toLowerCase()}`).join(', ');
        toast(gm, `${p.name.split(' ')[0]}'s 3-heart favor: ${gotTxt}.`, 'good');
      } else {
        reminders.push(`${p.name.split(' ')[0]} has a 3-heart gift parcel for you — make room in your pack.`);
      }
    } else if ((p.favor.type === 'shop' || p.favor.type === 'soak') && !n.favorNoted) {
      n.favorNoted = true;
      out.lines.push(p.favor.line);
      out.favor = { type: p.favor.type, pct: p.favor.pct };
      toast(gm, `${p.name.split(' ')[0]}'s 3-heart favor unlocked: ${p.favor.label}.`, 'good');
    }
  }
  // Reactive Chapter 6 Restoration Fund progress reactions ($5,000 / $11,000 / $22,000; $500 / $1,000 / $2,000 for a
  // chapter kept on the pre-wave-3 goal, Owner Decision 165).
  if (S.ch === 6) {
    const fm = fundMilestone(S.cstats?.donated || 0, S);
    const react = fm && D.FUND_REACTIONS[id] && D.FUND_REACTIONS[id][fm.at];
    if (react && fm.at > (n.fundReacted || 0)) {
      n.fundReacted = fm.at;
      out.lines.push(react);
      out.fundStage = fm.at;
    }
  }
  // Reactive 3/5-goal chapter midpoint dialogue across all chapter neighbors.
  const midReady = chapterMidpoint(S);
  if (midReady && p.mid && !n.midTalked) {
    n.midTalked = true;
    out.lines.push(p.mid);
    out.midpoint = true;
  }
  const h = hearts(n.pts);
  const sea = season(S);
  const cands = p.lines.filter((l) => l.h <= h && (!l.s || l.s === sea));
  if (midReady && p.mid && n.midTalked && !out.midpoint) cands.push({ h: 0, t: p.mid });
  if (cands.length) {
    const best = cands.filter((l) => l.h === Math.max(...cands.map((c) => c.h)));
    const pool = (S.day + hash(id) % 3) % 2 === 0 ? best : cands;
    const l = pool[(S.day + (hash(id, S.day) % 5)) % pool.length];
    out.lines.push(l.t);
    if (l.fact) out.facts.push(l.fact);
    if (l.ref) out.facts.push(l.ref);
    if (l.legend) out.legend = true;
  }
  out.reminders = [...view.reminders, ...reminders];
  out.otherReminders = reminders;
  out.hearts = hearts(n.pts);
  sound(gm, 'talk', id);
  return out;
}
const clockOf = (m) => `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`;
function thanks(p, q) {
  const line = (p && typeof p.thanks === 'object' ? (p.thanks[q.id] || p.thanks.default) : p && p.thanks)
    || `${['Perfect.', 'Wonderful.', 'Just what I needed.', 'Thank you kindly.'][q.id.length % 4]} Here, this is yours.`;
  return q.reward && q.reward.money ? `${line} (+$${q.reward.money})` : line;
}
export function reservedForOtherQuests(S, excludeQuestId = null) {
  const res = {};
  for (const q of D.QUESTS) {
    if (q.ch !== S.ch || q.id === excludeQuestId || !S.quests[q.id] || S.quests[q.id].done) continue;
    if (q.type === 'deliver' && q.items) {
      for (const [it, k] of Object.entries(questRemaining(S, q).items)) {
        if (!it.startsWith('kind:')) res[it] = (res[it] || 0) + k;
      }
    }
  }
  return res;
}
function varietyPlan(S, reserved) {
  const ids = [...new Set(S.inv.filter((it) => it && D.ITEMS[it.id].kind === 'crop').map((it) => it.id))];
  const clean = [], surplus = [], reservedOnly = [];
  for (const id of ids) {
    const keep = reserved[id] || 0;
    if (!keep) clean.push(id);
    else if (count(S, id) > keep) surplus.push(id);
    else reservedOnly.push(id);
  }
  return { unreserved: [...clean, ...surplus], all: [...clean, ...surplus, ...reservedOnly], reservedOnly };
}
export function canDeliver(S, q, allowReserved = false) {
  return handInPlan(S, q, allowReserved).complete;
}
// W6-S3-06: what a delivery request still wants, less what was handed over already (S.quests[id].got: item or
// kind:* key -> count for an order, crop id -> 1 for a variety request). Saves from before have no `got`: nothing yet.
const gotOf = (S, q) => (S.quests[q.id] && S.quests[q.id].got) || {};
export function questRemaining(S, q) {
  const got = gotOf(S, q);
  if (q.type === 'variety') return { n: Math.max(0, q.n - Object.keys(got).length), got };
  const items = {};
  for (const [it, k] of Object.entries(q.items || {})) { const r = k - (got[it] || 0); if (r > 0) items[it] = r; }
  return { items, got };
}
// The exact goods a hand-over would take now: [id, n, want] rows, and whether they finish the request. Named items
// first; a kind:* want takes goods no other open request needs, then the surplus over what they need, then (only when
// the player chose "Deliver anyway") the rest. A variety request takes one each of crops not given yet, or only `pick`.
export function handInPlan(S, q, allowReserved = false, pick = null) {
  const rem = questRemaining(S, q), res = reservedForOtherQuests(S, q.id), take = [];
  if (q.type === 'variety') {
    const { unreserved, all } = varietyPlan(S, res);
    const fresh = (id) => !rem.got[id];
    const ids = pick ? (all.includes(pick) && fresh(pick) && rem.n > 0 ? [pick] : []) : (allowReserved ? all : unreserved).filter(fresh).slice(0, rem.n);
    for (const id of ids) take.push([id, 1, id]);
    return { take, complete: rem.n > 0 && ids.length >= rem.n };
  }
  const used = {}, left = (id) => count(S, id) - (used[id] || 0);
  const grab = (id, n, want) => { if (n > 0) { take.push([id, n, want]); used[id] = (used[id] || 0) + n; } return Math.max(0, n); };
  let complete = true;
  for (const [want, k] of Object.entries(rem.items)) {
    if (want.startsWith('kind:')) continue;
    if (grab(want, Math.min(k, left(want)), want) < k) complete = false;
  }
  for (const [want, k] of Object.entries(rem.items)) {
    if (!want.startsWith('kind:')) continue;
    let need = k;
    const ids = [...new Set(S.inv.filter((it) => it && matches(it.id, want)).map((it) => it.id))];
    const held = ids.filter((id) => res[id] > 0);
    for (const id of ids.filter((id) => !(res[id] > 0))) need -= grab(id, Math.min(need, left(id)), want);
    for (const id of held) need -= grab(id, Math.min(need, left(id) - res[id]), want);
    if (allowReserved) for (const id of held) need -= grab(id, Math.min(need, left(id)), want);
    if (need > 0) complete = false;
  }
  return { take, complete };
}
function reservedConflictsForQuest(S, q) {
  const res = reservedForOtherQuests(S, q.id);
  if (q.type === 'variety') {
    const { unreserved, reservedOnly } = varietyPlan(S, res), rem = questRemaining(S, q), fresh = (id) => !rem.got[id];
    return reservedOnly.filter(fresh).slice(0, Math.max(0, rem.n - unreserved.filter(fresh).length));
  }
  const out = [];
  for (const [want] of Object.entries(questRemaining(S, q).items)) {
    if (!want.startsWith('kind:')) continue;
    for (const [id, k] of Object.entries(res)) {
      if (k > 0 && matches(id, want) && count(S, id) > 0 && !out.includes(id)) out.push(id);
    }
  }
  return out;
}
// W6-S3-06: a talk takes nothing. What the player may hand this neighbour now, for the dialogue's buttons: per open
// delivery request, the goods a hand-over would take (all of them, or a part for now), the crops a variety request can
// still use (each its own choice), the request's reminder, and the reserved-goods "Deliver anyway" offer.
export function handInView(gm, id) {
  const S = gm.S, reminders = [], offers = [];
  let confirmDeliver = null;
  for (const q of D.QUESTS) {
    if (q.ch !== S.ch || q.giver !== id || !S.quests[q.id] || S.quests[q.id].done) continue;
    if (q.type !== 'deliver' && q.type !== 'variety') continue;
    if (q.at && S.time < q.at) { reminders.push(`Come find me after ${clockOf(q.at)}. ${q.desc}`); continue; }
    const plan = handInPlan(S, q);
    const o = { questId: q.id, title: q.title, full: plan.complete, take: plan.take.map(([it, n]) => [it, n]) };
    if (q.type === 'variety') {
      const res = reservedForOtherQuests(S, q.id), rem = questRemaining(S, q);
      o.crops = [...new Set(S.inv.filter((it) => it && D.ITEMS[it.id].kind === 'crop' && !rem.got[it.id]).map((it) => it.id))]
        .map((cid) => ({ id: cid, for: res[cid] > 0 && count(S, cid) <= res[cid] ? reservedBy(S, q.id, cid) : null }));
    }
    if (plan.take.length || (o.crops && o.crops.length)) offers.push(o);
    if (!plan.complete && canDeliver(S, q, true)) {
      const conflicts = reservedConflictsForQuest(S, q);
      confirmDeliver = { questId: q.id, title: q.title, items: conflicts };
      const names = conflicts.map((x) => D.itemName(x).toLowerCase()).join(', ');
      reminders.push(`Holding off on ${q.title}: delivering now would use ${names || 'items'} needed for another goal.`);
    } else reminders.push(`${q.desc} ${progressText(gm, q)}`);
  }
  return { reminders, handIn: offers, confirmDeliver };
}
// The first name of the neighbour whose open order still needs this item (for a variety button's note).
function reservedBy(S, excludeId, item) {
  const q = D.QUESTS.find((x) => x.ch === S.ch && x.id !== excludeId && x.type === 'deliver' && S.quests[x.id] && !S.quests[x.id].done && questRemaining(S, x).items[item] > 0);
  return q && q.giver ? D.PEOPLE[q.giver].name.split(' ')[0] : null;
}
// Hand goods over, only ever on the player's word (a dialogue button, or the balance bot standing in for it):
// whatever the plan takes now. The last of a request completes it, with the same reward as always; a part is kept
// on the request and counts toward it. `full` hands over only a whole request (Deliver anyway, the bot).
export function handIn(gm, id, questId, opts = {}) {
  const S = gm.S, p = D.PEOPLE[id], q = QUEST[questId];
  if (!p || !q || (q.type !== 'deliver' && q.type !== 'variety') || q.ch !== S.ch || q.giver !== id || !S.quests[q.id] || S.quests[q.id].done) return null;
  if (q.at && S.time < q.at) return null;
  const plan = handInPlan(S, q, !!opts.allowReserved, opts.pick || null);
  if (!plan.take.length || (opts.full && !plan.complete)) return null;
  const st = S.quests[q.id], got = { ...(st.got || {}) };
  for (const [it, n, want] of plan.take) { removeItem(S, it, n); got[want] = (got[want] || 0) + n; }
  st.got = got;
  const given = plan.take.map(([it, n]) => [it, n]);
  if (plan.complete) {
    completeQuest(gm, q);
    return { done: q.id, given, text: thanks(p, q), hearts: hearts(S.npcs[id].pts) };
  }
  sound(gm, 'drop');
  const rem = questRemaining(S, q), list = given.map(([it, n]) => `${D.itemName(it, S)} ×${n}`).join(', ');
  const still = q.type === 'variety' ? `${q.n - rem.n} of ${q.n} different crops handed over.`
    : `Still wanted: ${Object.entries(rem.items).map(([it, n]) => `${deliverItemLabel(it)} ×${n}`).join(', ')}.`;
  return { done: null, part: q.id, given, text: `You hand over ${list} for ${q.title}. ${still}`, hearts: hearts(S.npcs[id].pts) };
}
export function deliverQuest(gm, id, questId, opts = {}) {
  return handIn(gm, id, questId, { allowReserved: !!opts.allowReserved, full: true });
}
export function addPts(gm, id, k) {
  const n = gm.S.npcs[id]; if (!n) return;
  const before = hearts(n.pts);
  n.pts = Math.max(0, Math.min(100, n.pts + k));
  if (hearts(n.pts) > before) { toast(gm, `${D.PEOPLE[id].name}: ${'♥'.repeat(hearts(n.pts))}`, 'good'); emit(gm, 'heart', { npc: id }); }
  checkQuests(gm);
}
export function giftReaction(id, item) {
  const g = D.PEOPLE[id].gifts;
  const hit = (list) => list.some((w) => matches(item, w));
  if (hit(g.love)) return 'love';
  if (hit(g.dislike)) return 'dislike';
  if (hit(g.like)) return 'like';
  return 'neutral';
}
export function give(gm, id, itemId) {
  const S = gm.S, n = S.npcs[id];
  if (!n || !itemId || !count(S, itemId)) return null;
  if (D.ITEMS[itemId].kind === 'tool') return null;
  if (n.giftDay === S.day) { toast(gm, `You already gave ${D.PEOPLE[id].name.split(' ')[0]} a gift today.`); return { already: true }; }
  const r = giftReaction(id, itemId);
  removeItem(S, itemId, 1);
  n.giftDay = S.day;
  const before = hearts(n.pts);
  addPts(gm, id, { love: 12, like: 6, neutral: 2, dislike: -4 }[r]);
  // W4-S3-04: a Loved gift shows a compact heart burst (render only); a heart level-up shows its own bigger burst instead.
  if (r === 'love' && hearts(n.pts) === before) emit(gm, 'giftHearts', { npc: id });
  sound(gm, { love: 'gift_love', like: 'gift', neutral: 'gift_neutral', dislike: 'nope' }[r]);
  const p = D.PEOPLE[id];
  const first = p.name.split(' ')[0];
  const fallback = { love: `${first} lights up. "I love this!"`, like: `${first} smiles. "Thank you."`, neutral: `${first} nods. "That's kind of you."`, dislike: `${first} frowns. "Oh. Well."` };
  const text = (p.react && p.react[r]) || fallback[r];
  return { reaction: r, text };
}

// ---------- quests ----------
const deliverItemLabel = (it) => (it.startsWith('kind:') ? it.slice(5).replace(/^./, (c) => c.toUpperCase()) : D.itemName(it));
export function questProgressItems(gm, q) {
  if (!q || q.type !== 'deliver') return null;
  const e = Object.entries(q.items);
  if (e.length <= 1) return null;
  const got = gotOf(gm.S, q);
  return e.map(([it, k]) => ({ id: it, name: deliverItemLabel(it), have: Math.min(k, (got[it] || 0) + count(gm.S, it)), need: k }));
}
export function questProgress(gm, q) {
  const S = gm.S, cs = S.cstats, n = goalN(S, q);
  switch (q.type) {
    case 'plant': return [cs.planted, n];
    case 'ship': return [cs.shippedKind[q.kind] || 0, n];
    case 'craft': return [cs.crafted[q.item] || 0, n];
    case 'place': return [cs.placed[q.item] || 0, n];
    case 'collect': return [cs.collected[q.item] || 0, n];
    case 'catch': return [cs.caught[q.item] || 0, n];
    case 'species': return [Object.keys(cs.caught).length, n];
    case 'earn': return [S.chapterEarned, n];
    case 'donate': return [cs.donated, n];
    case 'visit': return [cs.visited[q.place] ? 1 : 0, 1];
    case 'buyhouse': return [S.houseStyle === 'brick' ? 1 : 0, 1];
    case 'hearts': {
      if (q.npc === '*') { const c = Object.values(S.npcs).filter((np) => hearts(np.pts) >= n).length; return [c, q.count]; }
      return [hearts((S.npcs[q.npc] || { pts: 0 }).pts), n];
    }
    case 'deliver': {
      // W6-S3-06: goods already handed over count with the ones in the pack.
      const e = Object.entries(q.items), got = gotOf(S, q), has = (it, k) => Math.min(k, (got[it] || 0) + count(S, it));
      const items = e.length > 1 ? e.map(([it, k]) => ({ id: it, name: deliverItemLabel(it), have: has(it, k), need: k })) : null;
      const have = items ? items.reduce((a, x) => a + x.have, 0) : e.reduce((a, [it, k]) => a + has(it, k), 0);
      const need = items ? items.reduce((a, x) => a + x.need, 0) : e.reduce((a, [, k]) => a + k, 0);
      return items ? [have, need, items] : [have, need];
    }
    case 'variety': { const ids = new Set([...Object.keys(gotOf(S, q)), ...S.inv.filter((it) => it && D.ITEMS[it.id].kind === 'crop').map((it) => it.id)]); return [Math.min(n, ids.size), n]; }
  }
  return [0, 1];
}
export function progressText(gm, q) {
  const [a, b, items] = questProgress(gm, q);
  if (items && items.length > 1) return `(${items.map((x) => `${x.name} ${x.have}/${x.need}`).join(' · ')})`;
  return `(${Math.min(a, b).toLocaleString('en-US')}/${b.toLocaleString('en-US')})`;
}
export function checkQuests(gm) {
  const S = gm.S;
  for (const q of D.QUESTS) {
    if (q.ch !== S.ch || !S.quests[q.id] || S.quests[q.id].done) continue;
    if (q.type === 'deliver' || q.type === 'variety') continue;
    const [a, b] = questProgress(gm, q);
    if (a >= b) completeQuest(gm, q);
  }
}
function completeQuest(gm, q) {
  const S = gm.S;
  S.quests[q.id].done = true; S.quests[q.id].day = S.day;
  if (q.reward.money) credit(gm, q.reward.money);
  toast(gm, `${q.goal ? 'Goal' : 'Quest'} complete: ${q.title}${q.reward.money ? ` (+$${q.reward.money})` : ''}`, 'quest');
  sound(gm, 'quest');
  if (q.facts && q.facts.length) emit(gm, 'card', { title: q.title, facts: q.facts });
  if (q.reward.pts && q.giver) addPts(gm, q.giver, q.reward.pts);
  if (q.goal) {
    const goals = goalsFor(S.ch);
    const done = goalsDoneCount(S);
    if (done >= 3 && !S.cstats.midpoint) {
      S.cstats.midpoint = true;
      emit(gm, 'midpoint', { ch: S.ch, done, total: goals.length });
      if (done < goals.length) toast(gm, `Chapter ${S.ch} midpoint (${done}/${goals.length} goals): neighbors across the valley are taking notice!`, 'quest');
    }
    if (done === goals.length - 1 && !S.cstats.homestretch) {
      S.cstats.homestretch = true;
      toast(gm, '1 goal left to turn the era!', 'quest');
    }
  }
  if (goalsDone(S) && !S.finished && !S.cstats.goalsNotified) {
    S.cstats.goalsNotified = true;
    emit(gm, 'goals', { ch: S.ch });
  }
}
export const goalsFor = (ch) => D.QUESTS.filter((q) => q.ch === ch && q.goal);
// W2-S4-02 spatial accordion: on Chapter 1's first day the goal tracker spotlights Break ground alone until 3 seeds
// are in; from then (or from Day 2) it shows the chapter's goals as usual.
export const dayOneSpotlight = (S) => S.ch === 1 && S.day === 0 && !S.finished && !!S.quests['c1-plant'] && !S.quests['c1-plant'].done && ((S.cstats && S.cstats.planted) || 0) < 3;
// W2-S4-02: while First harvest is open, harvested crops in the pack make the shipping bin glint.
export const binGlint = (S) => S.ch === 1 && !S.finished && !!S.quests['c1-ship'] && !S.quests['c1-ship'].done && S.inv.some((it) => it && D.ITEMS[it.id] && D.ITEMS[it.id].kind === 'crop');
export const goalsDoneCount = (S) => goalsFor(S.ch).filter((q) => S.quests[q.id] && S.quests[q.id].done).length;
export const chapterMidpoint = (S) => goalsDoneCount(S) >= 3;
export const goalsDone = (S) => goalsFor(S.ch).every((q) => S.quests[q.id] && S.quests[q.id].done);

// ---------- days ----------
export function sleep(gm, opts = {}) {
  const S = gm.S;
  const sum = { date: dateLabel(S), shipped: [], total: 0, rent: 0, standSold: [], standSales: 0, wilted: 0, passOut: !!opts.passOut, lost: 0, carrier: null, unfed: 0, animal: null };
  // A 02:00 collapse names the era neighbor who carried the player home: the closest friend this chapter.
  if (opts.passOut) {
    let best = null;
    for (const [id, n] of Object.entries(S.npcs || {})) if (D.PEOPLE[id] && (!best || (n.pts || 0) > best.pts)) best = { id, pts: n.pts || 0 };
    if (best) sum.carrier = D.PEOPLE[best.id].name.split(' ')[0];
  }
  // Shipping.
  for (const e of S.bin) {
    const p = D.sellPrice(e.id, S.ch);
    sum.shipped.push({ id: e.id, n: e.n, each: p, total: p * e.n });
    sum.total += p * e.n;
    S.cstats.shipped[e.id] = (S.cstats.shipped[e.id] || 0) + e.n;
    const kind = D.ITEMS[e.id].kind; S.cstats.shippedKind[kind] = (S.cstats.shippedKind[kind] || 0) + e.n;
    S.stats.shipped = (S.stats.shipped || 0) + e.n;
  }
  S.bin = [];
  if (sum.total) credit(gm, sum.total);
  if (S.ch === 1 && Object.values(S.objs).some((o) => o.t === 'hut')) { sum.rent = 8; credit(gm, 8); }
  if (Object.values(S.objs).some((o) => o.t === 'stand')) {
    sum.rent += 40; credit(gm, 40);
    for (const e of S.standStock || []) {
      const p = standPrice(e.id, S.ch);
      const sub = p * e.n;
      sum.standSold.push({ id: e.id, n: e.n, each: p, total: sub });
      sum.standSales += sub;
      S.cstats.shipped[e.id] = (S.cstats.shipped[e.id] || 0) + e.n;
      const kind = D.ITEMS[e.id].kind; S.cstats.shippedKind[kind] = (S.cstats.shippedKind[kind] || 0) + e.n;
      S.stats.shipped = (S.stats.shipped || 0) + e.n;
    }
    S.standStock = [];
    if (sum.standSales) credit(gm, sum.standSales);
  }
  if (opts.passOut) { sum.lost = Math.min(100, Math.floor(S.money * 0.1)); S.money -= sum.lost; }
  // Crops grow where watered.
  for (const [k, c] of Object.entries(S.crops)) {
    if (c.dead) continue;
    if (S.soil[k] === 2) c.age++;
  }
  // Soil dries; bare tilled soil may revert.
  const dr = stream(S.seed, 'soil', S.ch, S.day);
  for (const k of Object.keys(S.soil)) {
    if (S.crops[k]) S.soil[k] = 1;
    else if (rnd(dr) < 0.15) delete S.soil[k];
    else S.soil[k] = 1;
  }
  // Animals produce if fed.
  for (const a of S.animals) {
    if (S.trough > 0) {
      S.trough--;
      const prod = D.ANIMALS[a.kind].product;
      S.penOut[prod] = (S.penOut[prod] || 0) + (a.petDay >= 0 && a.petDay >= S.day - 1 && chance(S, 0.5) ? 2 : 1);
    } else sum.unfed++;
  }
  if (sum.unfed) sum.animal = D.ANIMALS[S.animals[0].kind].name;
  S.day++; S.totalDays++;
  const newSea = season(S);
  if (S.day % D.DAYS_PER_SEASON === 0) {
    for (const c of Object.values(S.crops)) if (!c.dead && !D.CROPS[c.id].seasons.includes(newSea)) { c.dead = true; sum.wilted++; }
  }
  S.summary = sum;
  S.passOut = !!opts.passOut;
  startDay(gm, false);
  if (opts.passOut) S.energy = Math.round(S.maxEnergy * 0.6);
  S.player.x = 4.5; S.player.y = 13.9; S.player.face = 'down';
  emit(gm, 'slept', { summary: sum, turn: !!opts.turn && !S.finished });
  checkQuests(gm);
  return sum;
}

export function startDay(gm, first) {
  const S = gm.S;
  S.time = D.DAY_START; S.tick = 0; S.springDraws = { hot: 0, cold: 0 }; S.fishing = null; S.autoPath = null;
  S.energy = S.maxEnergy;
  const r = stream(S.seed, 'wx', S.ch, S.day);
  const sea = season(S);
  const p = { sp: 0.35, su: 0.22, fa: 0.25, wi: 0.25 }[sea];
  let wx = 'clear';
  if (!first && rnd(r) < p) wx = sea === 'wi' && rnd(r) < 1 / 12 ? 'snow' : 'rain';
  else if (!first && (sea === 'sp' || sea === 'fa') && rnd(r) < 0.3) wx = 'fog';
  S.weather = wx;
  if (wx === 'rain' || wx === 'snow') for (const k of Object.keys(S.soil)) S.soil[k] = 2;
  // Sprinklers water around them.
  for (const [k, o] of Object.entries(S.objs)) {
    if (o.t !== 'sprinkler' && o.t !== 'drip') continue;
    const [x, y] = k.split(',').map(Number);
    const r8 = o.t === 'drip';
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (!r8 && dx && dy) continue;
      const kk = key(x + dx, y + dy);
      if (S.soil[kk]) S.soil[kk] = 2;
    }
  }
  // Forage: clear yesterday's, spawn today's on free forest/creek/west-woods tiles (keeping total 4..7/day unchanged).
  S.forage = {};
  const fr = stream(S.seed, 'forage', S.ch, S.day);
  const table = D.FORAGE[sea];
  const n = ri(fr, 4, 7);
  const canForage = (x, y, allowGrass) => {
    const gv = ground(gm, x, y);
    if (allowGrass ? (gv !== G.GRASS && gv !== G.FOREST) : gv !== G.FOREST) return false;
    const k = key(x, y);
    if (S.forage[k] || S.objs[k] || gm.fixed[k] || S.soil[k] || S.crops[k] || blocked(gm, x, y)) return false;
    return !blocked(gm, x, y + 1) || !blocked(gm, x, y - 1);
  };
  const putForage = (x, y) => {
    let id = pick(fr, table);
    if (id === 'oakleaf' && rnd(fr) > 0.35) id = 'acorn';
    S.forage[key(x, y)] = id;
  };
  // Redistribute 2 of the existing daily spawns onto creek banks (x=21/24) and west/south farm woods (W2-S5-03).
  let placed = 0;
  const edgeZones = [
    () => [rnd(fr) < 0.65 ? 21 : 24, ri(fr, 7, 31)],
    () => (rnd(fr) < 0.55 ? [1, ri(fr, 14, 31)] : [ri(fr, 2, 20), ri(fr, 32, 33)]),
  ];
  for (let z = 0; z < edgeZones.length && placed < 2 && placed < n; z++) {
    for (let tries = 0; tries < 80; tries++) {
      const [x, y] = edgeZones[z]();
      if (!canForage(x, y, true)) continue;
      putForage(x, y);
      placed++;
      break;
    }
  }
  for (let tries = 0; placed < n && tries < 200; tries++) {
    const x = ri(fr, 1, 57), y = ri(fr, 1, 6);
    if (!canForage(x, y, false)) continue;
    putForage(x, y);
    placed++;
  }
  // Grass tufts on the farm margins (hay for animals), and stumps regrow into trees.
  const tr = stream(S.seed, 'tufts', S.ch, S.day);
  for (let i = 0, tries = 0; i < 3 && tries < 60; tries++) {
    const x = ri(tr, 2, 21), y = ri(tr, 14, 33);
    const k = key(x, y);
    if (ground(gm, x, y) !== G.GRASS || S.objs[k] || S.soil[k] || S.crops[k] || blocked(gm, x, y) || (x === 4 && y < 15) || (first && x === 4 && y === 15)) continue;
    S.objs[k] = { t: 'tuft' }; i++;
  }
  for (const [k, o] of Object.entries(S.objs)) if (o.t === 'stump' && S.totalDays - (o.since || 0) >= 7) S.objs[k] = { t: 'tree', k: 'pine', hp: 3 };
  if (S.day % 7 === 0 && !first) {
    const rr = stream(S.seed, 'rocks', S.ch, S.day);
    // never on or beside a signpost, which would close off ground (W3-B17)
    const bySign = (x, y) => gm.world.fixed.some((f) => f.t === 'sign' && Math.abs(f.x - x) <= 1 && Math.abs(f.y - y) <= 1);
    for (let i = 0; i < 4; i++) { const x = ri(rr, 25, 50), y = ri(rr, 1, 6), k = key(x, y); if (ground(gm, x, y) === G.FOREST && !S.objs[k] && !S.forage[k] && !bySign(x, y)) S.objs[k] = { t: rnd(rr) < 0.5 ? 'outcrop' : 'rock', hp: 3 }; }
  }
  gm.navVersion++;
  spawnRipples(gm, 0);
  for (const n of Object.values(S.npcs)) { n.path = null; n.placeArrived = null; }
  // Put people where their schedule says at dawn.
  for (const [id, n] of Object.entries(S.npcs)) {
    const at = placeOf(gm, D.PEOPLE[id].sched[0][1]);
    n.x = at.x + 0.5; n.y = at.y + 0.9; n.place = D.PEOPLE[id].sched[0][1]; n.placeArrived = n.place; n.hidden = true;
  }
}

// Turn the era: the closing card facts come back so the UI can show them.
export function turnEra(gm) {
  const S = gm.S;
  if (!goalsDone(S) || S.finished) return null;
  const from = S.ch;
  const C = D.CHAPTERS[from];
  const closing = C.closing;
  for (const f of closing) if (!S.almanac.includes(f)) S.almanac.push(f);
  S.chronicle = Array.isArray(S.chronicle) ? S.chronicle : [];
  if (!S.chronicle.some((c) => c.ch === from)) {
    // W1-S1-14: the steward's harvests, catches and commemorative heirloom too; a ledger only, it grants nothing.
    const cs = S.cstats || {};
    const catches = Object.values(cs.caught || {}).reduce((a, n) => a + n, 0);
    S.chronicle.push({ ch: from, year: C.year, who: C.who, title: C.title, days: S.day, earned: Math.round(S.chapterEarned), harvests: cs.harvested || 0, catches, heirloom: D.HEIRLOOMS[from] });
  }
  if (from === 6) { S.finished = true; emit(gm, 'finale'); return { from, to: null, closing }; }
  enterChapter(gm, from + 1);
  return { from, to: from + 1, closing, estate: S.lastEstate };
}
export function readFacts(S, ids) { for (const f of ids) if (!S.almanac.includes(f)) S.almanac.push(f); }
