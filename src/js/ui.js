// DOM UI: HUD, hotbar, prompt, toasts and every panel. Panels are rebuilt from state when opened or
// changed; clicks are delegated through data-act attributes (main.js routes them).
import * as sim from './sim/sim.js';
import * as D from './sim/data.js';
import { W, H, G } from './sim/world.js';
import { iconURL, personSprite } from './render/art.js';
import { PX } from './render/assets.js';
import { pxTextSVG, pxText, pxTextWidth, pxSmall, pxSmallWidth } from './render/pxfont.js';
import * as PA from './render/painted.js';
import { UI_THEME, hcTheme, SEM_TOKENS, darkPanel } from './render/palette.js';
import { questBubbleState, buildingClass } from './render/scene.js';

export const qs = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
let app = null;
let FACT = new Map();
export function init(a, facts) { app = a; FACT = new Map(facts.map((f) => [f.id, f])); }
export const fact = (id) => FACT.get(id);

// ---------- theme ----------
// W5-S5-03: the High-contrast HUD setting (body.hc) swaps in hcTheme(ch) and regenerates the notched pixel frames;
// applySettings() calls this again (no argument: the last chapter) when the setting changes.
let themeCh = 3;
export function applyTheme(ch = themeCh) {
  themeCh = ch;
  const t = document.body.classList.contains('hc') ? hcTheme(ch) : UI_THEME[ch] || UI_THEME[3];
  const r = document.documentElement.style;
  r.setProperty('--ui-bg', t.bg); r.setProperty('--ui-fg', t.fg); r.setProperty('--ui-accent', t.accent);
  r.setProperty('--ui-accent-fg', t.accentFg); r.setProperty('--ui-muted', t.muted); r.setProperty('--ui-border', t.border); r.setProperty('--ui-font', t.font); r.setProperty('--ui-display', t.display || t.font); r.setProperty('--ui-display-weight', String(t.displayWeight || 700));
  // W5-S2-04: the semantic tokens follow the chapter's panel polarity (also under high contrast)
  for (const [k, v] of Object.entries(SEM_TOKENS)) r.setProperty('--sem-' + k, darkPanel(ch) ? v.dark : v.light);
  // W5-S4-01: each era's UI moves at its own pace (main.css motion tokens)
  r.setProperty('--dur-mult', (MATERIAL[ch] || MATERIAL[3])[2]);
  if (PX.on) { r.setProperty('--px-frame', `url("${pxFrame(t, ch)}")`); r.setProperty('--px-well', `url("${pxWell(t)}")`); }
  // W5-S2-02: the touch pad, its knob and the A/B buttons wear chamfered era frames (no border-clipping clip-path)
  if (PX.on) { r.setProperty('--px-oct-pad', `url("${pxOct(t, 8, t.bg, 0.5)}")`); r.setProperty('--px-oct', `url("${pxOct(t, 3, t.bg)}")`); r.setProperty('--px-oct-acc', `url("${pxOct(t, 3, t.accent)}")`); }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.bg);
}
// Pixel style frames: 9-slice SVGs drawn on a 2-CSS-px grid (an integer multiple of the world's art pixel), with
// notched corners, a dark outline, a two-unit border in the era's colour with a light top-left and a dark
// bottom-right bevel, and one material detail per era: hide stitching (1807), plank grain (1871), a brass bead
// (1886), a gilt double line (1931), a chrome highlight (1955), an LED inner line (2026).
const MATERIAL = { 1: ['#7a5232', 'stitch', 1.15], 2: ['#8a6440', 'grain', 1.1], 3: ['#b8873a', 'bead', 1], 4: ['#d4af37', 'double', 0.9], 5: ['#9fb8bf', 'chrome', 0.85], 6: ['#4c8fa8', 'led', 0.85] };
const svgURL = (body, n) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" shape-rendering="crispEdges">${body}</svg>`);
const rect = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
function pxFrame(t, ch) {
  // high contrast: an outline in the text colour
  const [mat, kind] = MATERIAL[ch] || MATERIAL[3], n = 12, ink = t.hc ? t.fg : '#120e0a';
  // outline with notched corners
  let b = rect(1, 0, n - 2, n, ink) + rect(0, 1, n, n - 2, ink);
  b += rect(1, 1, n - 2, n - 2, mat) + rect(1, 1, n - 2, 1, '#ffffff55') + rect(1, 1, 1, n - 2, '#ffffff40') + rect(1, n - 2, n - 2, 1, '#00000059') + rect(n - 2, 1, 1, n - 2, '#00000059');
  // W5-S2-02: the hide stitches sit in the four unstretched 4x4 corner slices (the 9-slice stretches x/y 4..7)
  if (kind === 'stitch') b += rect(2, 2, 1, 1, '#e8d8b0') + rect(9, 2, 1, 1, '#e8d8b0') + rect(2, 9, 1, 1, '#e8d8b0') + rect(9, 9, 1, 1, '#e8d8b0');
  if (kind === 'grain') b += rect(1, 2, n - 2, 1, '#00000030');
  if (kind === 'bead') b += rect(2, 2, 1, 1, '#f2d27a');
  if (kind === 'double') b += rect(2, 2, n - 4, 1, '#14121f') + rect(2, 2, 1, n - 4, '#14121f');
  if (kind === 'chrome') b += rect(2, 2, n - 4, 1, '#ffffffaa');
  if (kind === 'led') b += rect(3, 3, n - 6, 1, '#7fe8ff') + rect(3, 3, 1, n - 6, '#7fe8ff');
  // the fill, with an inner shadow line
  b += rect(3, 3, n - 6, n - 6, t.bg) + rect(3, 3, n - 6, 1, '#00000033');
  return svgURL(b, n);
}
// W5-S2-02: a chamfered (octagonal) 9-slice for the touch controls on the same 2-CSS-px grid: a dark outline, a two-unit
// border in the era's colour (light top-left, dark bottom-right), then the fill. c is the chamfer in units; the slice
// is c + 3 and only the corners hold the diagonal, so the stretched edges are uniform.
function pxOct(t, c, fill, alpha = 1) {
  const s = c + 3, n = 2 * s + 4, ink = t.hc ? t.fg : '#120e0a';
  const inside = (x, y, k) => x >= k && y >= k && x <= n - 1 - k && y <= n - 1 - k && Math.min(x, n - 1 - x) + Math.min(y, n - 1 - y) >= c + k;
  // each cell: [colour, opacity, bevel overlay]
  const cell = (x, y) => (!inside(x, y, 0) ? null : !inside(x, y, 1) ? [ink, 1, ''] : !inside(x, y, 3) ? [t.border, 1, x + y < n - 1 ? '#ffffff' : '#000000'] : [fill, alpha, '']);
  let b = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n;) {
      const v = cell(x, y);
      let w = 1;
      while (x + w < n && String(cell(x + w, y)) === String(v)) w++;
      if (v) {
        b += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${v[0]}"${v[1] < 1 ? ` fill-opacity="${v[1]}"` : ''}/>`;
        if (v[2]) b += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${v[2]}" fill-opacity="${v[2] === '#ffffff' ? 0.3 : 0.35}"/>`;
      }
      x += w;
    }
  }
  return svgURL(b, n);
}
// A sunken slot: dark top-left, light bottom-right.
function pxWell(t) {
  const n = 6;
  return svgURL(rect(0, 0, n, n, t.hc ? t.fg : '#00000040') + rect(1, 1, n - 1, n - 1, '#ffffff22') + rect(1, 1, n - 2, n - 2, t.bg) + (t.hc ? '' : rect(1, 1, n - 2, n - 2, '#00000022')), n);
}

// ---------- HUD ----------
const last = {};
const setText = (id, v) => { if (last[id] !== v) { last[id] = v; const el = document.getElementById(id); if (el) el.textContent = v; } };
// W5-S2-03: 12x12 pixel weather icons (crisp SVG on whole pixels) instead of the system emoji; the word stays beside it.
const WX_PAL = { k: '#3a2410', y: '#f4c542', w: '#fff2b0', o: '#d08a20', c: '#2e3440', s: '#f4f6f8', g: '#b8c2cc', b: '#3aa0e8', n: '#4a6a88', f: '#ffffff', m: '#d7dce3', d: '#5a6470' };
const WX_ART = {
  clear: ['.....yy.....', '.y........y.', '..y.kkkk.y..', '...kwwyyk...', '..kwyyyyyk..', 'yykyyyyyykyy', 'yykyyyyyykyy', '..kyyyyyok..', '...kyyook...', '..y.kkkk.y..', '.y........y.', '.....yy.....'],
  rain: ['............', '....ccc.....', '...csssccc..', '..csssssssc.', '.csssssssssc', '.cgggggggggc', '..ccccccccc.', '............', '..b...b...b.', '.b...b...b..', '............', '...b...b....'],
  snow: ['.....nn.....', '..n..ff..n..', '..nf.ff.fn..', '...nffffn...', '.nn.nffn.nn.', 'nffffffffffn', 'nffffffffffn', '.nn.nffn.nn.', '...nffffn...', '..nf.ff.fn..', '..n..ff..n..', '.....nn.....'],
  fog: ['............', '............', '.mmmmmmmm...', '.dddddddd...', '............', '...mmmmmmmm.', '...dddddddd.', '............', 'mmmmmmmmmm..', 'dddddddddd..', '............', '............'],
};
const WX_WORD = { clear: 'Clear', rain: 'Rain', snow: 'Snow', fog: 'Fog' };
const WX_URL = {};
for (const [k, rows] of Object.entries(WX_ART)) {
  let b = '';
  rows.forEach((row, y) => { for (let x = 0; x < 12;) { const c = row[x]; let w = 1; while (row[x + w] === c) w++; if (c !== '.') b += rect(x, y, w, 1, WX_PAL[c]); x += w; } });
  WX_URL[k] = svgURL(b, 12);
}
const wxIcon = (w) => `<img class="wx-ic" alt="" width="12" height="12" src="${WX_URL[w] || WX_URL.clear}">`;
export function hud(gm) {
  const S = gm.S;
  // W5-S1-03: the HUD date counts the season's days (Day X/7) and flags its last day; sim.dateLabel() stays as is.
  const dos = sim.dayOfSeason(S), dps = D.DAYS_PER_SEASON, lastDay = dos === dps, dk = `${S.day}|${S.ch}`;
  if (last.date !== dk) {
    last.date = dk;
    const el = qs('#h-date'), sn = D.SEASON_NAME[sim.season(S)], yr = sim.year(S);
    // W5-S3-02: the year and the last-day words are spans, so the compact phone row can move or shorten them.
    el.innerHTML = `${sn} ${dos}/${dps}<span class="d-yr">, ${yr}</span>${lastDay ? ' <span class="d-last">· Last day</span>' : ''}`;
    el.classList.toggle('last', lastDay);
    el.title = lastDay ? `Last day of ${sn}, ${yr}: out-of-season crops wilt tonight` : `Day ${dos} of ${dps} in ${sn}, ${yr}`;
    setText('h-yr', yr);
  }
  setText('h-time', sim.clock(S));
  const wx = S.weather, en = `${Math.round(S.energy)}/${S.maxEnergy}`, sp = (v, i, c) => `${v.slice(0, i)}<span class="${c}">${v.slice(i)}</span>`;
  if (last.wx !== wx) { last.wx = wx; qs('#h-wx').innerHTML = `${wxIcon(wx)}<span class="wx-w">${WX_WORD[wx] || wx}</span>`; }
  // W5-S4-03: a change of cash rolls the balance (240 ms) and floats a +$N / -$N chip under it; the first value after
  // a load, a new game or an era turn (resetHud) just shows.
  const m = money(S.money);
  if (last['h-money'] !== m) {
    const el = qs('#h-money'), was = last.m;
    last['h-money'] = m; el.textContent = m;
    if (was != null) { roll(el, was, S.money); chip(S.money - was); }
  }
  last.m = S.money;
  const low = S.energy <= 15, eb = qs('#h-ebar');
  if (last.en !== en) {
    last.en = en; qs('#h-energy').innerHTML = sp(en, en.indexOf('/'), 'e-max');
    // W5-S5-02: the bar is a progressbar, and crossing into low energy is announced once.
    eb.setAttribute('aria-valuenow', Math.round(S.energy)); eb.setAttribute('aria-valuemax', S.maxEnergy); eb.setAttribute('aria-valuetext', en + (low ? ', low' : ''));
    if (low && last.low === false) say(`Energy low: ${en}. Eat something or sleep.`);
    last.low = low;
  }
  const pct = Math.round(S.energy / S.maxEnergy * 100);
  // W5-S4-03: the bar eases (220 ms) over a ghost that drains behind it (380 ms); a restore flashes the fill
  if (last.ebar !== pct) {
    if (pct > last.ebar) pulse(eb, 'flash');
    last.ebar = pct; eb.style.width = eb.previousElementSibling.style.width = pct + '%'; qs('.h-energy').classList.toggle('low', low);
  }
  // Goal tracker: the chapter's goals with progress (clickable to open Journal Goals).
  const goals = sim.goalsFor(S.ch);
  const spot = sim.dayOneSpotlight(S);
  const sig = goals.map((q) => q.id + (S.quests[q.id]?.done ? 1 : 0) + sim.progressText(gm, q)).join('|') + '|' + S.ch + '|' + (S.finished ? 1 : 0) + '|' + (spot ? 1 : 0);
  if (last.quest !== sig) {
    // W5-S4-03: progress on the same chapter's goals rings the tracker once (300 ms)
    if (last.quest && last.qch === S.ch) pulse(qs('#h-quest'), 'q-up');
    last.quest = sig; last.qch = S.ch;
    const open = goals.filter((q) => !S.quests[q.id].done);
    const done = goals.length - open.length;
    const hq = qs('#h-quest');
    const homestretch = open.length === 1 && !S.finished;
    const ready = open.length === 0 && !S.finished;
    hq.classList.toggle('homestretch', homestretch);
    hq.classList.toggle('goals-ready', ready);
    hq.classList.toggle('spotlight', spot);
    if (S.finished) {
      hq.setAttribute('aria-label', 'Story complete — Free play. Open Journal goals.');
      hq.innerHTML = `<b><span class="q-long">Chapter ${S.ch} · </span>Free play</b><span class="q">✓ Story complete · Free play</span>`;
    } else if (ready) {
      const msg = S.ch === 6 ? 'All goals done. Sleep to finish the story.' : 'All goals done. Sleep to turn the era.';
      hq.setAttribute('aria-label', `Chapter ${S.ch} goals: ${done} of ${goals.length} complete. ${msg} Open Journal goals.`);
      hq.innerHTML = `<b><span class="q-long">Chapter ${S.ch} goals · </span>${done}/${goals.length}</b><span class="q q-ready">✓ ${msg}</span>`;
    } else if (homestretch) {
      const q = open[0];
      hq.setAttribute('aria-label', `Chapter ${S.ch} goals: ${done} of ${goals.length}. 1 goal left to turn the era: ${q.title}. Open Journal goals.`);
      hq.innerHTML = `<b><span class="q-long">Chapter ${S.ch} · </span>${done}/${goals.length} · <span class="q-pin">1 goal left to turn the era</span></b><span class="q q-final">★ ${esc(q.title)} <span class="muted">${esc(sim.progressText(gm, q))}</span></span>`;
    } else if (spot) {
      // W2-S4-02: Day-1 spotlight. One goal to start with; the other four unfurl once 3 seeds are planted.
      const q = goals.find((g) => g.id === 'c1-plant');
      hq.setAttribute('aria-label', `Chapter ${S.ch} goals: ${done} of ${goals.length} complete. Start here: ${q.title} ${sim.progressText(gm, q)}. Plant 3 seeds to open the other goals. Open Journal goals.`);
      hq.innerHTML = `<b><span class="q-long">Chapter ${S.ch} · </span>Start here</b><span class="q q-spot">◇ ${esc(q.title)} <span class="muted">${esc(sim.progressText(gm, q))}</span></span>`;
    } else {
      hq.setAttribute('aria-label', `Chapter ${S.ch} goals: ${done} of ${goals.length} complete. Open Journal goals.`);
      hq.innerHTML = `<b><span class="q-long">Chapter ${S.ch} goals · </span>${done}/${goals.length}${done >= 3 ? ' · Midpoint' : ''}</b>` + open.slice(0, 3).map((q) => `<span class="q">◇ ${esc(q.title)} <span class="muted">${esc(sim.progressText(gm, q))}</span></span>`).join('');
    }
  }
  // W5-S3-02/W5-S3-03: re-check the HUD's fit and height only when its text, the viewport or the text size changes.
  const fk = [last.date, last.wx, last['h-money'], last.en, last.quest, innerWidth, innerHeight, document.documentElement.dataset.textScale, app && app.fontsReady].join('|');
  if (last.fit !== fk) { last.fit = fk; fitHud(); }
  hotbar(gm);
}
// The phone HUD is a 2-row grid; if its first row cannot fit (a long date or a big purse on a narrow phone) it
// stacks into two aligned rows instead of overflowing. --hud-h docks the toast lane just under the HUD.
export function fitHud() {
  const h = qs('#hud');
  if (h.hidden) { last.fit = null; return; }
  h.classList.remove('stack');
  if (h.scrollWidth > h.clientWidth + 1) h.classList.add('stack');
  document.documentElement.style.setProperty('--hud-h', Math.round(h.getBoundingClientRect().bottom) + 'px');
}
export function hotbar(gm) {
  const S = gm.S;
  const sig = S.inv.slice(0, sim.HOTBAR).map((it) => (it ? it.id + it.n : '-')).join(',') + '|' + S.sel + '|' + S.jug + '|' + S.ch + '|' + (S.flags && S.flags.brassJug ? 1 : 0);
  if (last.hot === sig) return;
  last.hot = sig;
  const cap = D.JUG_CAP[D.CHAPTERS[S.ch].tier] || 20;
  // W2-S1-12: a compact nameplate above the hotbar names the selected item (the slot's aria-label already says it).
  // W5-S1-03: it fades once read and comes back only when the selection changes (slot rebuilds leave it alone).
  const selIt = S.inv[S.sel], name = selIt && S.sel < sim.HOTBAR ? D.itemName(selIt.id, S) : '', hb = qs('#hotbar');
  let pl = qs('#hot-name');
  if (pl && pl.dataset.k !== S.sel + name) { pl.remove(); pl = null; }
  hb.querySelectorAll('.slot').forEach((b) => b.remove());
  // W5-S5-04: the plate also names the verb (drawn by CSS from data-v, so its text stays the item name).
  if (name && !pl) hb.insertAdjacentHTML('afterbegin', `<span id="hot-name" class="hot-name" data-k="${S.sel}${esc(name)}" data-v="${verb(selIt.id)}" aria-hidden="true">${esc(name)}</span>`);
  // W5-S4-03: an empty watering jug says so in its label and rings its meter (main.css .jug-empty)
  const dry = S.jug <= 0 ? ' jug-empty' : '';
  hb.insertAdjacentHTML('beforeend', S.inv.slice(0, sim.HOTBAR).map((it, i) => `<button class="slot${i === S.sel ? ' sel' : ''}${it && it.id === 'jug' ? dry : ''}" data-act="hot" data-arg="${i}" aria-label="Slot ${i + 1}: ${it ? esc(D.itemName(it.id, S)) + (it.n > 1 ? ' ×' + it.n : '') + (it.id === 'jug' && dry ? ' (empty)' : '') : 'empty'}${i === S.sel ? ' (selected)' : ''}">
      ${num(i + 1, 'k')}${it ? `${icon(D.itemIconId(it.id, S))}${it.n > 1 ? `${num(it.n, 'n')}` : ''}` : ''}
      ${it && it.id === 'jug' ? `<span class="jug"><i style="width:${Math.round(S.jug / cap * 100)}%"></i></span>` : ''}</button>`).join(''));
}
const VERB = { hoe: 'Till', jug: 'Water', axe: 'Chop', pick: 'Mine', scythe: 'Cut', rod: 'Fish', seed: 'Plant', placeable: 'Place' };
function verb(id) { const d = D.ITEMS[id]; return VERB[id] || VERB[d.kind] || (d.energy ? 'Eat · ' + keyName(app.settings.keys.eat[0]) : ''); }
// W5-P-N06: a slot pick, even of the slot already selected, shows the faded nameplate again (a fresh copy restarts its
// fade); a changed slot gets its new plate from hotbar() on the next frame.
export function revealName() { const pl = qs('#hot-name'); if (pl) pl.replaceWith(pl.cloneNode(true)); }
export function resetHud() { for (const k of Object.keys(last)) delete last[k]; }

// ---------- prompt ----------
export function describeTargetAction(gm) {
  const S = gm.S;
  if (S.fishing) return { action: 'use', text: S.fishing.phase === 'bite' ? 'BITE! Reel now' : 'Waiting for a bite… (Use reels in early)' };
  const t = sim.target(gm);
  const npc = sim.npcAt(gm, t.x, t.y);
  if (npc) return { action: 'talk', text: `Talk to ${D.PEOPLE[npc].name.split(' ')[0]}` };
  const bi = t.x >= 0 && t.y >= 0 && t.x < 60 && t.y < 44 ? gm.bmap[t.y * 60 + t.x] : -1;
  if (bi >= 0) {
    const b = gm.world.buildings[bi];
    if (b.id === 'farmhouse') return { action: 'talk', text: 'Go to bed' };
    if (b.place === 'store' || b.place === 'tradeCamp') return { action: 'talk', text: sim.shopOpen(S) ? `Shop: ${D.SHOPS[S.ch].name}` : 'Shop (closed now)' };
    if (b.place === 'mill' && S.ch === 2) return { action: 'talk', text: 'Grind corn at the mill' };
    const plaque = D.buildingPlaque(S.ch, b.id);
    if (plaque) return { action: 'talk', text: `Read plaque: ${plaque.title}` };
  }
  const o = sim.objAt(gm, t.x, t.y);
  if (o) {
    if (o.t === 'yard') {
      const label = { wagon: 'Inspect farm wagon', modelA: 'Inspect Model A truck', tractor: 'Inspect farm tractor', greenhouse: 'Inspect greenhouse' }[o.k] || 'Inspect yard gear';
      return { action: 'talk', text: label };
    }
    if (o.t === 'sign') {
      const np = D.nookPlaque(S.ch, o.k);
      if (np) return { action: 'talk', text: `Read marker: ${np.title}` };
    }
    const sel = sim.selected(S);
    if (o.t === 'chest' && o.placed && sel && (sel.id === 'axe' || sel.id === 'pick')) return { action: 'use', text: 'Pick up' };
    const m = { bin: 'Ship items', stand: 'Stock roadside stand', trough: 'Feed and collect', sign: 'Read the sign', fund: 'Restoration fund', chest: 'Open chest' }[o.t];
    if (m) return { action: 'talk', text: m };
  }
  const sp = gm.world.special[t.x + ',' + t.y];
  if (sp === 'soak') return { action: 'talk', text: 'Soak in the hot pool' };
  const k = t.x + ',' + t.y;
  const c = S.crops[k];
  if (c && sim.isRipe(c)) return { action: 'use', text: `Harvest ${D.CROPS[c.id].name.toLowerCase()}` };
  if (S.forage[k]) return { action: 'use', text: `Pick up ${D.itemName(S.forage[k]).toLowerCase()}` };
  const sel = sim.selected(S);
  const g = sim.ground(gm, t.x, t.y);
  if (sel && sel.id === 'jug' && (sim.isWater(g) || g === 6)) return { action: 'use', text: 'Refill watering jug' };
  if (sp === 'hotspring' || sp === 'cold') {
    if (sel && sel.id === 'emptyjug') return { action: 'use', text: 'Fill the jug' };
    if (sp === 'cold') return { action: 'talk', text: D.nookPlaque(S.ch, 'coldspring') ? 'Sip & read Cold Spring' : 'Sip from the cold spring' };
    if (t.x === 56 && t.y === 11) return { action: 'talk', text: 'Inspect upper thermal vent' };
    return { action: 'talk', text: 'Read about the springs' };
  }
  if (sel) {
    const def = D.ITEMS[sel.id];
    if (sel.id === 'hoe') {
      const can = S.ch >= 5
        ? [[0, 0], [1, 0], [2, 0]].some(([i]) => {
            const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[S.player.face];
            return sim.canTill(gm, t.x + d[0] * i, t.y + d[1] * i);
          })
        : sim.canTill(gm, t.x, t.y);
      if (can) return { action: 'use', text: 'Till soil' };
    } else if (sel.id === 'jug') {
      if (S.flags && S.flags.brassJug) {
        const dry = sim.lineTiles(S, t.x, t.y, 2).filter(([tx, ty]) => S.soil[sim.key(tx, ty)] === 1);
        if (dry.length) return { action: 'use', text: S.jug > 0 ? (dry.length > 1 && S.jug > 1 ? 'Water 2 tiles' : 'Water soil') : 'Jug empty (fill at creek)' };
      } else if (S.soil[k] && S.soil[k] < 2) return { action: 'use', text: S.jug > 0 ? 'Water soil' : 'Jug empty (fill at creek)' };
    } else if (sel.id === 'axe') {
      if (o && (o.t === 'tree' || o.t === 'stump') && o.k !== 'magnolia') return { action: 'use', text: 'Chop' };
      if (o && o.placed && o.t !== 'hut' && o.t !== 'stand') return { action: 'use', text: 'Pick up' };
    } else if (sel.id === 'pick') {
      if (o && ['rock', 'outcrop', 'crystal'].includes(o.t)) return { action: 'use', text: 'Mine' };
      if (o && o.placed && o.t !== 'hut' && o.t !== 'stand') return { action: 'use', text: 'Pick up' };
    } else if (sel.id === 'scythe') {
      if (c && c.dead) return { action: 'use', text: 'Clear wilted crop' };
      if (o && o.t === 'tuft') return { action: 'use', text: 'Scythe grass' };
    } else if (sel.id === 'rod' && sim.isWater(g) && !sp) {
      return { action: 'use', text: sim.isRipple(S, t.x, t.y) ? 'Fish the ripples' : 'Cast line' };
    } else if (def && def.kind === 'seed' && S.soil[k] && !c) {
      return { action: 'use', text: `Plant ${D.CROPS[def.crop].name.toLowerCase()}` };
    } else if (def && def.kind === 'placeable' && !sim.blocked(gm, t.x, t.y) && !c && !o && !S.forage[k]) {
      return { action: 'use', text: `Place ${def.name.toLowerCase()}` };
    }
  }
  if (c && c.dead) return { action: 'use', text: 'Clear wilted crop' };
  return { action: 'use', text: '' };
}
export function describeTarget(gm) {
  return describeTargetAction(gm).text;
}

// ---------- toasts and the #sr live region ----------
// W5-S4-01: restart a one-shot CSS beat (a refuse nudge, the A button's repeat ring, a toast bump)
export function pulse(el, c) { if (el) { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); } }
export function say(text) { const sr = qs('#sr'); sr.textContent = ''; sr.textContent = text; }
const rmOn = () => document.documentElement.classList.contains('rm');
const mult = () => (MATERIAL[themeCh] || MATERIAL[3])[2];
// W5-S4-03/W5-S4-04: count a cash figure from `from` to the value already shown over ms x the era pace (cubic out,
// whole dollars), starting after `delay` ms; nothing under reduced motion. The text is final before the first frame.
export function roll(el, from, to, ms = 240, delay = 0) {
  if (!el || rmOn() || from === to) return;
  const t0 = performance.now() + delay * mult(), d = ms * mult(), end = el.textContent;
  cancelAnimationFrame(el._r);
  const f = (now) => { const p = Math.max(0, Math.min(1, (now - t0) / d)); el.textContent = p < 1 ? money(from + (to - from) * (1 - (1 - p) ** 3)) : end; if (p < 1 && el.isConnected) el._r = requestAnimationFrame(f); };
  el._r = requestAnimationFrame(f);
  busyTo = Math.max(busyTo, t0 + d + 20);
}
// W5-S4-04: a ceremony's rows come in one after another (main.css: delay --i x its stagger, x the era pace); its
// button row is not staggered, so it is drawn, focused and live on the first frame. Returns the rows.
function stagger(sel, ms, max) {
  const r = [...qs('#screen').querySelectorAll(sel)];
  r.forEach((e, i) => e.style.setProperty('--i', Math.min(i, max)));
  if (!rmOn()) busyTo = Math.max(busyTo, performance.now() + (Math.min(r.length - 1, max) * ms + 110) * mult());
  return r;
}
// W5-S4-03: the +$N / -$N chip under the cash rises 10 px in 2 px steps and fades (650 ms); changes add up while it
// shows. Reduced motion: a still "(+$N)" for 900 ms.
function chip(d) {
  const st = qs('.h-stats'), rm = rmOn();
  let c = st.querySelector('.m-chip');
  if (!c) { c = document.createElement('span'); c.className = 'm-chip'; c.setAttribute('aria-hidden', 'true'); st.append(c); c._d = 0; }
  const v = c._d += Math.round(d), s = (v < 0 ? '-' : '+') + money(Math.abs(v));
  c.textContent = rm ? `(${s})` : s;
  pulse(c, 'go'); clearTimeout(c._t); c._t = setTimeout(() => c.remove(), rm ? 900 : 650 * mult());
}
// W5-S4-05: a toast drops in (main.css), bumps 2 px on each repeat and fades out over 120 ms; at once under reduced motion.
const drop = (el) => { if (rmOn()) return el.remove(); delete el.dataset.text; el.classList.add('out'); setTimeout(() => el.remove(), 140); };
export function toast(text, kind = 'info') {
  const box = qs('#toasts');
  // The same message again just bumps a counter on the toast already showing.
  let el = [...box.children].find((c) => c.dataset.text === text);
  if (el) { el.dataset.n = (+el.dataset.n || 1) + 1; el.textContent = text + '  ×' + el.dataset.n; clearTimeout(el._t); pulse(el, 'bump'); }
  else { el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = text; el.dataset.text = text; box.appendChild(el); }
  while (box.children.length > 3) box.firstChild.remove();
  el._t = setTimeout(() => drop(el), el.dataset.n || kind !== 'quest' ? 2800 : 4200);
  say(text);
  app.toastLog.push(text); if (app.toastLog.length > 30) app.toastLog.shift();
}

// ---------- screens ----------
// W5-S1-03: a screen first focuses its primary content control (its [data-focus], active tab, primary or first live
// button); Close comes first only on read-only screens (CD-WF5-07).
const firstFocus = (s) => s.querySelector('[data-focus]') || s.querySelector('.tab.on') || s.querySelector('button.primary:not([disabled])') || s.querySelector('button:not([disabled]):not([data-act="close"])') || s.querySelector('button');
// W5-S5-02: refresh() re-renders the open screen in place (W5-S4-02): its panel stays, and its scroll position and the
// focused [data-act][data-arg] control survive (the first live control with the same data-act if that one is gone).
let upd = false, busyTo = 0;
export function refresh(fn) { upd = true; try { fn(); } finally { upd = false; } }
// W5-S4-02: true while a screen's open settle or close fade plays (the test hook's isIdle() waits for it)
export const busy = () => performance.now() < busyTo;
export function show(html, cls = '') {
  const s = qs('#screen'), old = upd && !s.hidden && s.className === 'screen ' + cls && s.firstElementChild;
  if (old) {
    const a = document.activeElement, k = s.contains(a) && a.dataset.act, arg = a.dataset.arg, sc = () => [s, ...s.querySelectorAll('.panel, .list')];
    const tops = sc().map((e) => e.scrollTop), t = document.createElement('template');
    t.innerHTML = html;
    const nu = t.content.firstElementChild;
    if (nu && nu.tagName === old.tagName && t.content.childElementCount === 1) {
      for (const n of old.getAttributeNames()) old.removeAttribute(n);
      for (const n of nu.getAttributeNames()) old.setAttribute(n, nu.getAttribute(n));
      old.replaceChildren(...nu.childNodes);
    } else s.innerHTML = html;
    dialogRole(s, cls);
    sc().forEach((e, i) => { if (tops[i]) e.scrollTop = tops[i]; });
    watchEdges(s);
    const q = k && `[data-act="${CSS.escape(k)}"]`, f = q && (s.querySelector(q + (arg != null ? `[data-arg="${CSS.escape(arg)}"]` : '') + ':not([disabled])') || s.querySelector(q + ':not([disabled])'));
    (f || firstFocus(s))?.focus({ preventScroll: true });
    return;
  }
  // W5-S4-02: a first open settles in (main.css, 130 ms, never blocking input); refresh() patches without it
  if (cls !== 'title' && !rmOn()) busyTo = performance.now() + 160;
  s.className = 'screen ' + cls;
  s.innerHTML = html;
  s.hidden = false;
  dialogRole(s, cls);
  watchEdges(s);
  firstFocus(s)?.focus({ preventScroll: true });
}
// W5-S3-05: the panel stays the one scroll region (touch pan-y, wheel, arrow keys, and refresh() keeping its
// scrollTop); its .panel-head sticks to the top. .scrolled rules the head off once the body has moved under it, .more
// shows the bottom fade only while more sits below (never over the last row at the end), and --head-h is the head's
// height for scroll-padding-top, so a control focused by Tab never tucks under the head. Measured on open, refresh,
// scroll, and any resize of the panel or its rows (the viewport, an opened <details>).
let edgeRO = null;
function panelEdges() {
  const p = qs('#screen')?.querySelector(':scope > .panel');
  if (!p) return;
  const h = p.querySelector(':scope > .panel-head');
  p.classList.toggle('scrolled', !!h && p.scrollTop > 0);
  p.classList.toggle('more', p.scrollHeight - p.clientHeight - p.scrollTop > 1);
  if (h) p.style.setProperty('--head-h', h.offsetHeight + 'px');
}
function watchEdges(s) {
  if (!edgeRO && typeof ResizeObserver === 'function') {
    edgeRO = new ResizeObserver(() => panelEdges());
    s.addEventListener('scroll', panelEdges, { capture: true, passive: true });
  }
  const p = s.querySelector(':scope > .panel');
  if (edgeRO) { edgeRO.disconnect(); if (p) [p, ...p.children].forEach((e) => edgeRO.observe(e)); }
  panelEdges();
}
// W5-S5-02: every screen but the Title is a modal dialog, named by its own aria-label or its heading.
function dialogRole(s, cls) {
  const d = s.firstElementChild;
  if (!d || cls === 'title') return;
  const h = !d.hasAttribute('aria-label') && d.querySelector('h2, .who');
  if (h) { h.id = 'dlg-title'; d.setAttribute('aria-labelledby', 'dlg-title'); }
  d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
}
// W5-S5-02: Pack, Shop and Journal tabs are an ARIA tablist (main.js moves between them with the arrow keys).
const tabBar = (act, cur, list) => `<div class="tabs" role="tablist">${list.map(([v, label]) => `<button class="tab ${cur === v ? 'on' : ''}" role="tab" aria-selected="${cur === v}" data-act="${act}" data-arg="${v}">${label}</button>`).join('')}</div>`;
// W5-S4-02: closing fades an inert copy (no ids, actions or roles) for 80 ms under whatever opens next; the real
// screen closes at once.
export function hide() {
  const s = qs('#screen');
  if (!s.hidden && s.className !== 'screen title' && !rmOn()) {
    const g = s.cloneNode(true), sc = s.querySelectorAll('.panel, .list'), cv = s.querySelectorAll('canvas');
    g.removeAttribute('id'); g.classList.add('out'); g.inert = true; g.setAttribute('aria-hidden', 'true');
    for (const e of g.querySelectorAll('[id], [data-act], [role]')) { e.removeAttribute('id'); e.removeAttribute('data-act'); e.removeAttribute('role'); }
    g.querySelectorAll('canvas').forEach((c, i) => { try { c.getContext('2d').drawImage(cv[i], 0, 0); } catch { /* an empty canvas */ } });
    s.before(g);
    g.querySelectorAll('.panel, .list').forEach((e, i) => { e.scrollTop = sc[i].scrollTop; });
    busyTo = performance.now() + 100; setTimeout(() => g.remove(), 110);
  }
  edgeRO?.disconnect();
  s.hidden = true; s.innerHTML = ''; s.className = 'screen';
}

const closeBtn = '<button class="btn" data-act="close">Close <span class="kbd">Esc</span></button>';
// W5-S3-05: .panel-head stays stuck to the top of its panel while the rest scrolls under it (main.css).
const head = (title, extra = '') => `<div class="row spread panel-head"><h2>${esc(title)}</h2><div class="row">${extra}${closeBtn}</div></div>`;

export function titleScreen(hasSave, saveInfo, replayInfo = null) {
  show(`<div class="title-wrap">
    <div class="brand"><h1>Valley of Vapors</h1><div class="sub">Through the Ages</div></div>
    <div class="title-menu">
      ${hasSave ? `<button class="btn primary" data-act="continue" data-focus>Continue</button>` : `<button class="btn" disabled>Continue</button>`}
      <button class="btn ${hasSave ? '' : 'primary'}" data-act="newgame" ${hasSave ? '' : 'data-focus'}>New game</button>
      <button class="btn" data-act="open" data-arg="chapters">Chapter select</button>
      ${replayInfo ? `<button class="btn" data-act="continuereplay">Resume replay (Ch. ${replayInfo.ch})</button>` : ''}
      <button class="btn" data-act="open" data-arg="settings">Settings</button>
      <button class="btn" data-act="open" data-arg="help">Help</button>
      <button class="btn" data-act="open" data-arg="about">About</button>
    </div>
    ${saveInfo ? `<div class="title-note">${esc(saveInfo)}</div>` : ''}
    <div class="title-note">A farming and life sim across six eras of the Hot Springs valley. Characters and prices are game content; history cards cite their sources.</div>
  </div>`, 'title');
}

export function confirmNewGameScreen(s) {
  const C = D.CHAPTERS[s.ch] || D.CHAPTERS[1];
  show(`<div class="panel" style="max-width:28rem" role="dialog" aria-label="Replace saved game?">
    <h2>Replace saved game?</h2>
    <p>You have a saved story in <b>Chapter ${s.ch}: ${esc(C.title)}</b> (${esc(sim.dateLabel(s))} · ${money(s.money)}).</p>
    <p>Starting a new story game will replace that save. Your reached chapters stay unlocked in Chapter select.</p>
    <div class="row" style="justify-content:flex-end">
      <button class="btn primary" data-act="close" data-focus>Cancel</button>
      <button class="btn" data-act="confirmnew">Replace saved game</button>
    </div></div>`);
}

// W6-S6-05: another tab saved newer progress; autosave waits here until the player picks one.
export function tabConflictScreen() {
  show(`<div class="panel" style="max-width:28rem" role="dialog" aria-label="Saved in another tab">
    <h2>Saved in another tab</h2>
    <p>This game was saved in another tab with newer progress. Autosave is paused here, so nothing is lost.</p>
    <p class="small muted">Reload plays on from the newer save. Overwrite keeps this game and saves over the other tab's progress.</p>
    <div class="row" style="justify-content:flex-end">
      <button class="btn primary" data-act="tabreload" data-focus>Reload</button>
      <button class="btn" data-act="taboverwrite">Overwrite</button>
    </div></div>`);
}

export function chaptersScreen(reached) {
  show(`<div class="panel">${head('Chapter select')}
    <p class="muted small">Replay any chapter you have reached in a separate replay slot. Your story save stays untouched.</p>
    <ul class="list">${D.CHAPTERS.slice(1).map((c) => {
      const ok = reached.includes(c.n);
      return `<li class="li"><div class="grow"><b>${c.n}. ${esc(c.title)}</b> <span class="muted small">(${c.year})</span><div class="small muted">${ok ? esc(c.intro[0].slice(0, 110)) + '…' : 'Not reached yet.'}</div></div>
        ${sbtn('chapter', c.n, 'Play', !ok)}</li>`;
    }).join('')}</ul></div>`);
}

export function helpScreen() {
  const k = app.settings.keys;
  const kb = (a) => k[a].map((x) => `<span class="kbd">${esc(keyName(x))}</span>`).join(' ');
  show(`<div class="panel">${head('Help')}
    <h3>Controls</h3>
    <table class="keys">
      <tr><td>Move</td><td>${kb('up')} ${kb('left')} ${kb('down')} ${kb('right')} · touch pad · tap a tile to walk there</td></tr>
      <tr><td>Use tool / item</td><td>${kb('use')} · <b>A</b> button · click or tap a tile next to you · hold to keep working (hoe, water, chop, plant, harvest)</td></tr>
      <tr><td>Talk / interact</td><td>${kb('talk')} · <b>B</b> button</td></tr>
      <tr><td>Hotbar</td><td><span class="kbd">1</span>–<span class="kbd">8</span>, ${kb('prev')} ${kb('next')}, mouse wheel, tap a slot</td></tr>
      <tr><td>Eat selected</td><td>${kb('eat')}</td></tr>
      <tr><td>Pack · Journal · Menu</td><td>${kb('inv')} · ${kb('journal')} · ${kb('pause')}</td></tr>
      <tr><td>Mute sound</td><td>${kb('mute')} · Menu → Mute sound · Settings → Sound</td></tr>
      <tr><td>In menus</td><td><span class="kbd">Esc</span> closes · <span class="kbd">Tab</span> moves between buttons · <span class="kbd">←</span> <span class="kbd">→</span> switch tabs</td></tr>
      <tr><td>Skip the era wipe</td><td><span class="kbd">Space</span> · <span class="kbd">Enter</span> · click or tap</td></tr>
    </table>
    <h3>How to farm</h3>
    <p>Hoe the soil in your field, plant seeds that grow in the current season, and water them with the jug every day (rain does it for you). Ripe crops wear a gold ring with a star. Sleep to end the day; staying up past 2:00 costs money.</p>
    <p>Energy drops as you work. Eat food, soak in a hot pool once a day, or sleep. A whetstone made from ridge novaculite makes your tools cheaper to use.</p>
    <h3>Selling and storing</h3>
    <p>The shipping bin by your house pays overnight. <b>Ship</b> sends a whole stack and <b>Ship 1</b> sends one. <b>Ship produce</b> sends your crops, fish and forage, but keeps what an open delivery quest needs while <b>Keep delivery-quest items</b> is on. In a chest, click a stack to move it all; Shift+Click, or turn on <b>Move 1</b>, to move one.</p>
    <p>Talking to a neighbor never takes anything: their request shows <b>Hand over</b> buttons that name what they take, the whole order or the part you carry for now, and for a request for different crops you choose each one.</p>
    <h3>Eras</h3>
    <p>Each chapter has five goals. When they are done, go to bed and choose <b>Sleep and turn the era</b> (in Chapter 6, <b>Sleep and finish the story</b>). A history card closes the chapter, the valley redraws in the next era, and the next generation of the Vale family takes over the farm. You can stay in a chapter as long as you like.</p>
    <h3>What is real</h3>
    <p>History cards and lines marked with a source are real and cite where they come from. <span class="tag">Legend</span> marks stories that historians say are not true. The Vale family, every neighbor, all prices, crop times and recipes are <b>game content</b>, invented for play.</p>
  </div>`);
}

export function aboutScreen() {
  show(`<div class="panel">${head('About')}
    <p><b>Valley of Vapors: Through the Ages</b> is an original, open-source (MIT) farming and life sim, part of the Hot Springs Games collection. It is not affiliated with any park, business or commercial game.</p>
    <p>History comes from the collection's research corpus and the audited trivia bank (Encyclopedia of Arkansas, National Park Service, USGS, Wikipedia and others); each card names its source. Native history is presented from National Park Service and Encyclopedia of Arkansas sources; the old quarry in the game is a place to read about, not to dig.</p>
    <p>Code ideas: tilemaps (MDN), grid search (Red Blob Games), fixed-step loop pattern (MainLoop.js, Glenn Fiedler), mulberry32 PRNG (Tommy Ettinger, via bryc/code, public domain). Details in SAMPLES.md.</p>
    <p class="muted small">The map condenses the valley: the farm, Bathhouse Row, the springs and the lake sit closer together than they really do, and the lake stands for the reservoirs that Remmel Dam (1924) and Carpenter Dam (1931) made below town.</p>
    <p class="muted small">Pixel art, scenery and every character, from the stewards and named people of every chapter to the passing townsfolk, were made for this game with AI image tools; fonts are open-source (SIL OFL, see SAMPLES.md); all sounds are synthesized. Characters and prices are invented.</p>
  </div>`);
}

export function pauseScreen(canSave, saveNotice = '', isReplay = false) {
  const mk = (app.settings.keys.mute || [])[0];
  show(`<div class="panel" style="max-width:24rem">${head('Paused')}
    <div style="display:grid;gap:8px">
      <button class="btn primary" data-act="close" data-focus>Resume</button>
      <button class="btn" data-act="save" ${canSave ? '' : 'disabled'}>${isReplay ? 'Save replay' : 'Save now'}</button>
      <button class="btn" data-act="open" data-arg="journal">Journal</button>
      <button class="btn" data-act="open" data-arg="settings">Settings</button>
      <button class="btn" data-act="open" data-arg="help">Help</button>
      <button class="btn" data-act="mutetoggle">${app.settings.mute ? 'Unmute sound' : 'Mute sound'}${mk ? ` <span class="kbd">${esc(keyName(mk))}</span>` : ''}</button>
      <button class="btn" data-act="title">${canSave ? (isReplay ? 'Save replay & return to title' : 'Save and quit to title') : 'Quit to title (not saved)'}</button>
    </div>${!canSave ? `<p class="small muted">${esc(saveNotice || 'Saving is unavailable in this browser (storage blocked). Progress lasts until you close the page.')}</p>` : isReplay ? '<p class="small muted">Chapter replay: your story save stays untouched.</p>' : ''}</div>`);
}

// ---------- inventory and crafting ----------
// W5-S3-04: the pack as two labelled groups, the hotbar's slots 1-8 above the rest (main.css: 4x2 + 4x4 behind a 2 px
// rule on phones, 8x1 + 8x2 behind a dashed one on desktop), so the Pack and Chest screens match the 8-slot hotbar.
function packGroups(S, cell) {
  const grp = (cls, label, a, b) => `<div class="inv-grp ${cls}" role="group" aria-label="${label}"><div class="inv-l small muted" aria-hidden="true">${label}</div><div class="grid">${S.inv.slice(a, b).map((it, k) => cell(it, a + k)).join('')}</div></div>`;
  return `<div class="packgrid">${grp('inv-hb', `Hotbar (1–${sim.HOTBAR})`, 0, sim.HOTBAR)}${grp('inv-bp', `Pack (${sim.HOTBAR + 1}–${S.inv.length})`, sim.HOTBAR, S.inv.length)}</div>`;
}
export function inventoryScreen(gm, tab = 'items', pick = null) {
  const S = gm.S;
  const slots = packGroups(S, (it, i) => `<button class="slot${i === S.sel ? ' sel' : ''}${i === pick ? ' pick' : ''}" data-act="slot" data-arg="${i}" aria-label="Slot ${i + 1}: ${it ? esc(D.itemName(it.id, S)) + ' ×' + it.n : 'empty'}">
    ${i < sim.HOTBAR ? `${num(i + 1, 'k')}` : ''}${it ? `${icon(D.itemIconId(it.id, S))}${it.n > 1 ? `${num(it.n, 'n')}` : ''}` : ''}</button>`);
  const it = pick != null ? S.inv[pick] : sim.selected(S);
  const det = it ? itemDetail(gm, it) : '<span class="muted">Select an item. Click two slots to swap them; slots 1–8 are the hotbar.</span>';
  const tabs = tabBar('invtab', tab, [['items', 'Pack'], ['craft', 'Crafting']]);
  let body;
  if (tab === 'craft') {
    const fmtIng = (ing) => Object.entries(ing).map(([i, n]) => `<span class="${sim.count(S, i) >= n ? '' : 'muted'}">${n} ${esc(D.itemName(i).toLowerCase())} (${sim.count(S, i)})</span>`).join(', ');
    body = `<ul class="list">${sim.recipesFor(S).map(([id, r]) => {
      const ok = sim.canCraft(S, id);
      const ins = sim.recipeVariants(r).map(fmtIng).join(' <span class="muted">or</span> ');
      return `<li class="li">${icon(r.out[0])}<div class="grow"><b>${esc(D.itemName(r.out[0]))}${r.out[1] > 1 ? ' ×' + r.out[1] : ''}</b><div class="small">${r.at === 'mill' ? 'At the creek mill: ' : ''}${ins}</div><div class="small muted">${esc(useLine(S, r.out[0]))}</div></div>
        ${r.at === 'pack' ? `<button class="btn sm ${ok ? 'primary' : ''}" data-act="craft" data-arg="${id}" ${ok ? '' : 'disabled'}>Craft</button>` : ''}</li>`;
    }).join('')}</ul><p class="small muted">Recipes are game content.</p>`;
  } else body = `${slots}<div class="detail">${det}</div>`;
  show(`<div class="panel">${head('Pack', `<span class="muted">${money(S.money)}</span>`)}${tabs}${body}</div>`);
}
// W5-S1-04: one functional line per recipe: what the good does, its energy, the open quest that wants it, its price.
// W1-S4-08: the wood goods and the race tub say what they are for too, so every D.RECIPES row has an effect.
const RUSE = {
  fence: 'Place to edge a field or pen', chest: 'Place on your land: 24 storage slots, shared by every chest', hut: 'Place for Ezra to live in: $8 rent a day', sprinkler: 'Place: waters the 4 soil tiles beside it each morning', drip: 'Place: waters the 8 soil tiles around it each morning', stand: 'Place: sells stocked goods overnight at +25%',
  shingles: 'Split from wood: worth more than the wood it takes', staves: 'Split from wood: worth more than the wood it takes', charcoal: 'Burned from wood: worth more than the wood it takes', tub: 'Race it in the Running of the Tubs',
};
function useLine(S, id) {
  const d = D.ITEMS[id], p = D.sellPrice(id, S.ch);
  const q = D.QUESTS.find((x) => x.ch === S.ch && x.items && x.items[id] && S.quests[x.id] && !S.quests[x.id].done);
  const use = id === 'whetstone' ? (S.flags.whet ? 'Your tools are already sharp' : 'Hoe, axe and pick cost 1 less energy') : RUSE[id];
  return [use, d.energy && `Eat for +${d.energy} energy`, q && `For ${q.title}`, p && `sells ${money(p)}`].filter(Boolean).join(' · ');
}
function itemDetail(gm, it) {
  const S = gm.S, def = D.ITEMS[it.id];
  const p = D.sellPrice(it.id, S.ch);
  const crop = def.kind === 'seed' ? D.CROPS[def.crop] : null;
  const tillerNote = it.id === 'hoe' && S.ch >= 5 ? ' · tills up to 3 tiles in a row' : '';
  const jugNote = it.id === 'jug' && S.flags && S.flags.brassJug ? ' · waters up to 2 tiles ahead' : '';
  return `<div class="row">${icon(D.itemIconId(it.id, S), 'big')}<div class="grow"><b>${esc(D.itemName(it.id, S))}</b> ×${it.n}
    <div class="small muted">${esc(kindLabel(def.kind))}${tillerNote}${jugNote}${p ? ` · sells for ${money(p)}` : ''}${def.energy ? ` · +${def.energy} energy` : ''}${crop ? ` · ${crop.days} days, ${crop.seasons.map((s) => D.SEASON_NAME[s]).join('/')}${crop.regrow ? `, regrows every ${crop.regrow}` : ''}` : ''}${it.id === 'jug' ? ` · ${S.jug} water` : ''}</div></div>
    ${def.energy ? sbtn('eat', it.id, 'Eat') : ''}</div>`;
}
const kindLabel = (k) => ({ tool: 'Tool', seed: 'Seeds', crop: 'Crop', forage: 'Foraged', fish: 'Fish', product: 'Farm product', material: 'Material', craft: 'Crafted good', food: 'Food', placeable: 'Place on your land' }[k] || k);

// ---------- shipping bin ----------
// One row shape for the bin, stand and shop-sell lists.
const li = (id, label, price, btns) => `<li class="li">${icon(id)}<div class="grow">${label}</div>${price ? `<span class="price">${price}</span>` : ''}${btns}</li>`;
const each = (p) => `<div class="small muted">${money(p)} each</div>`;
const sbtn = (act, arg, txt, off) => `<button class="btn sm" data-act="${act}" data-arg="${arg}"${off ? ' disabled' : ''}>${txt}</button>`;
const tog = (act, on, txt) => `<button class="tab ${on ? 'on' : ''}" data-act="${act}" aria-pressed="${!!on}">${on ? '✓ ' : ''}${txt}</button>`;
export function binScreen(gm, keepQuest = false) {
  const S = gm.S;
  const sellable = S.inv.map((it, i) => ({ it, i })).filter(({ it }) => it && D.ITEMS[it.id].kind !== 'tool' && D.sellPrice(it.id, S.ch));
  const total = S.bin.reduce((a, e) => a + D.sellPrice(e.id, S.ch) * e.n, 0);
  show(`<div class="panel">${head('Shipping bin')}
    <p class="small muted">Items in the bin are sold overnight. Ship sends the whole stack and Ship 1 sends one; Take back returns it.</p>
    <h3>Your pack</h3><div class="row spread bin-acts">${tog('keepquest', keepQuest, 'Keep delivery-quest items')}<button class="btn sm" data-act="shipall" data-focus>Ship produce</button></div>
    <ul class="list">${sellable.map(({ it, i }) => {
      const qTag = sim.isDeliveryQuestItem(S, it.id) ? ' <span class="tag">Quest</span>' : '';
      return li(it.id, `${esc(D.itemName(it.id))} ×${it.n}${qTag}${each(D.sellPrice(it.id, S.ch))}`, '', (it.n > 1 ? sbtn('ship1', i, 'Ship 1') : '') + sbtn('ship', i, 'Ship'));
    }).join('') || '<li class="muted">Nothing to ship.</li>'}</ul>
    <h3>In the bin · ${money(total)} tonight</h3>
    <ul class="list">${S.bin.map((e, i) => li(e.id, `${esc(D.itemName(e.id))} ×${e.n}`, money(D.sellPrice(e.id, S.ch) * e.n), sbtn('unship', i, 'Take back'))).join('') || '<li class="muted">Empty.</li>'}</ul>
  </div>`);
}

// ---------- roadside stand ----------
export function standScreen(gm) {
  const S = gm.S;
  const stock = Array.isArray(S.standStock) ? S.standStock : [];
  const eligible = S.inv.map((it, i) => ({ it, i })).filter(({ it }) => it && sim.canStockStand(S, it.id));
  const total = stock.reduce((a, e) => a + sim.standPrice(e.id, S.ch) * e.n, 0);
  const full = stock.length >= sim.STAND_SLOTS;
  show(`<div class="panel">${head('Roadside stand')}
    <p class="small muted">Stock up to ${sim.STAND_SLOTS} produce or artisan stacks to sell overnight at +25% markup (on top of the $40 daily cash box).</p>
    <h3>On the stand (${stock.length}/${sim.STAND_SLOTS}) · ${money(total)} tonight</h3>
    <ul class="list">${stock.map((e, i) => li(e.id, `${esc(D.itemName(e.id))} ×${e.n}`, money(sim.standPrice(e.id, S.ch) * e.n), sbtn('standtake', i, 'Take back'))).join('') || '<li class="muted">Empty (still pays $40 base cash box overnight).</li>'}</ul>
    <h3>Eligible in pack (+25% markup)</h3>
    <ul class="list">${eligible.map(({ it, i }) => {
      const canAdd = !full || stock.some((b) => b.id === it.id);
      return li(it.id, `${esc(D.itemName(it.id))} ×${it.n}${each(sim.standPrice(it.id, S.ch))}`, '', sbtn('standadd', i, 'Stock', !canAdd));
    }).join('') || '<li class="muted">No produce or artisan goods in your pack.</li>'}</ul>
  </div>`);
}

// ---------- chest ----------
// W5-S1-04: Move 1 toggle (or Shift+Click) splits a stack, Deposit matching tops up what the chest already holds,
// and the footer details the last item moved.
export function chestScreen(gm, move1 = false, pick = null) {
  const S = gm.S;
  const cell = (it, act, i) => `<button class="slot" data-act="${act}" data-arg="${i}" aria-label="${it ? esc(D.itemName(it.id, S)) + ' ×' + it.n : 'empty'}">${it ? `${icon(D.itemIconId(it.id, S))}${it.n > 1 ? `${num(it.n, 'n')}` : ''}` : ''}</button>`;
  const inChest = (id) => S.chest.reduce((a, c) => a + (c && c.id === id ? c.n : 0), 0);
  const canDep = S.inv.some((it) => it && inChest(it.id));
  const def = pick && D.ITEMS[pick], p = pick && D.sellPrice(pick, S.ch);
  const foot = def ? `<div class="row">${icon(D.itemIconId(pick, S))}<div class="grow"><b>${esc(D.itemName(pick, S))}</b><div class="small muted">${esc(kindLabel(def.kind))}${p ? ` · sells ${money(p)} each` : ''} · pack ${sim.count(S, pick)} · chest ${inChest(pick)}</div></div></div>` : '<span class="muted">Click an item to move its stack. Shift+Click, or turn on Move 1, to move one.</span>';
  show(`<div class="panel">${head('Chest')}<div class="row spread"><h3>Chest</h3><div class="row">${tog('move1', move1, 'Move 1')}${sbtn('deposit', '', 'Deposit matching', !canDep)}</div></div>
    <div class="grid">${S.chest.map((it, i) => cell(it, 'cslot', i)).join('')}</div>
    <h3>Pack</h3>${packGroups(S, (it, i) => cell(it, 'pslot', i))}<div class="detail">${foot}</div></div>`);
}

// ---------- shop ----------
export function shopScreen(gm, tab = 'buy') {
  const S = gm.S;
  const disc = sim.shopDiscount(S);
  const tabs = tabBar('shoptab', tab, [['buy', 'Buy'], ['sell', 'Sell']]);
  let body;
  if (tab === 'buy') {
    body = `<ul class="list">${sim.shopList(S).map((e) => {
      const name = e.name || D.itemName(e.id);
      // Packed art where there is some (livestock shows the animal itself), the code-drawn icon otherwise.
      const animal = D.CHAPTERS[S.ch].animal;
      const ic = e.id === 'animal' ? PA.iconHtml(animal) || `<img alt="" src="${iconURL(D.ANIMALS[animal].product)}">` : icon(e.id === 'brickhouse' ? 'stone' : e.id === 'brassjug' ? 'jug' : e.id);
      const cropId = e.id.startsWith('seed:') ? e.id.slice(5) : null;
      const crop = cropId ? D.CROPS[cropId] : null;
      const wiltWarn = !!(cropId && sim.willWilt(S, cropId));
      const one = e.id === 'animal' || e.id === 'brickhouse' || e.id === 'brassjug';
      const have = one ? '' : `You have ${sim.count(S, e.id)}`;
      return `<li class="li">${ic}<div class="grow"><b>${esc(name)}</b>${crop ? `<div class="small muted">${crop.days} days · ${crop.seasons.map((s) => D.SEASON_NAME[s]).join('/')}${crop.regrow ? ` · regrows every ${crop.regrow}` : ''} · sells ${money(D.sellPrice(cropId, S.ch))} · ${have}</div>${wiltWarn ? `<div class="small"><span class="tag">Wilt risk</span> Won't ripen before ${esc(D.SEASON_NAME[sim.nextSeason(S)])} (${sim.daysLeftInSeason(S)}d left)</div>` : ''}` : e.id === 'animal' ? `<div class="small muted">${S.animals.length}/${D.PEN_MAX} in the pen</div>` : e.id === 'brassjug' ? '<div class="small muted">Waters up to 2 tiles ahead for 2 energy (permanent)</div>' : have && `<div class="small muted">${have}</div>`}</div>
        <span class="price">${money(e.price)}</span>${sbtn('buy', e.id + '|1', 'Buy', S.money < e.price)}${one ? '' : sbtn('buy', e.id + '|5', '×5', S.money < e.price * 5)}</li>`;
    }).join('')}</ul>`;
  } else {
    const items = S.inv.filter((it) => it && D.ITEMS[it.id].kind !== 'tool' && D.sellPrice(it.id, S.ch));
    const seen = new Set(), L = gm.lastSale;
    // W5-S1-04: one Undo for the last sale; a sale that completed a quest stays sold.
    const undo = L && L.day === S.day ? `<div class="row spread"><span class="small muted">Sold ${L.k} ${esc(D.itemName(L.id))} for ${money(L.amt)}${L.locked ? ' · it completed a quest, so it stays sold' : ''}</span>${sbtn('undosale', '', 'Undo last sale', !sim.canUndoSale(gm))}</div>` : '';
    body = `${undo}<ul class="list">${items.filter((it) => !seen.has(it.id) && seen.add(it.id)).map((it) => li(it.id, `${esc(D.itemName(it.id))} ×${sim.count(S, it.id)}`, money(D.sellPrice(it.id, S.ch)), sbtn('sell', it.id + '|1', 'Sell 1') + sbtn('sell', it.id + '|99', 'All'))).join('') || '<li class="muted">Nothing to sell.</li>'}</ul>`;
  }
  const extra = `${disc ? '<span class="tag">−10% friend favor</span>' : ''}<span class="muted">${money(S.money)}</span>`;
  show(`<div class="panel">${head(D.SHOPS[S.ch].name, extra)}${tabs}${body}<p class="small muted">Prices are game prices, not historical ones.</p></div>`);
}

// ---------- journal ----------
const PLACE_LABEL = {
  josiahHome: 'Trapper cabin', margauxHome: 'Trade camp', ezraHome: 'East huts',
  creek: 'Gulpha Creek', tradeCamp: 'Trade camp', ridge: 'North Ridge', soak: 'Soak pool',
  springs: 'Hot Springs', coldspring: 'Cold Spring', inn: 'Boardinghouse', store: 'Store',
  mill: 'Creek Mill', stage: 'Stage office', street: 'Central Ave', drug: 'Drugstore',
  hotel: 'Grand Hotel', hattieHome: 'Town home', bathhouse: 'Bathhouse Row',
  depot: 'Railroad Depot', ballfield: 'Ballfield', court: 'Tourist Court',
  club: 'Central Ave Club', radio: 'Radio Station', motel: 'Motor Hotel',
  drivein: 'Drive-In', zoo: 'Animal Show', stand: 'Roadside stand', field: 'Farm field',
  lake: 'Lake Hamilton', brewery: 'Brewery', market: 'Farmers\' Market', trail: 'Ridge Trail',
  promenade: 'Bathhouse Row', quarry: 'Old Quarry',
};
const fmtMin = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function scheduleHint(p) {
  const stops = [];
  const seen = new Set();
  for (const [t, pl] of p.sched || []) {
    if (pl === p.home) continue;
    const base = PLACE_LABEL[pl] || pl;
    const label = t >= 1080 ? `${base} (after ${fmtMin(t)})` : base;
    if (!seen.has(base)) { seen.add(base); stops.push(label); }
  }
  if (!stops.length && p.home) stops.push(PLACE_LABEL[p.home] || 'Home');
  return `Usually at: ${stops.join(', ')}`;
}
function drawValleyMap(canvas, gm) {
  const S = gm.S, w = gm.world, ctx = canvas.getContext('2d');
  // 60*6 = 360, 44*6 = 264 exact integer pixels per tile
  const s = 6;
  ctx.imageSmoothingEnabled = false;
  const GCOL = {
    [G.GRASS]: '#6a9648', [G.FOREST]: '#3a5d34', [G.PATH]: '#c8a878', [G.STREET]: '#8e887e',
    [G.WATER]: '#3c8ab4', [G.DEEP]: '#245d86', [G.POOL]: '#58d8dc', [G.TUFA]: '#cfc4a8',
    [G.BRIDGE]: '#9e7244', [G.QUARRY]: '#b8b0a0', [G.ROCK]: '#56524c', [G.SAND]: '#d6be8a',
    [G.RAIL]: '#665a50', [G.DIRT]: '#b69062', [G.PLAZA]: '#bab2a0', [G.DOCK]: '#a8845c',
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      ctx.fillStyle = GCOL[w.g[y * W + x]] || '#6a9648';
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  // Subtle farm field outline (FIELD: x=2..20, y=15..31).
  ctx.strokeStyle = 'rgba(42,68,26,0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect(2 * s + 0.5, 15 * s + 0.5, 19 * s - 1, 17 * s - 1);
  // Buildings colored by functional class.
  for (const b of w.buildings) {
    const cls = buildingClass(S.ch, b);
    ctx.fillStyle = '#1a1612';
    ctx.fillRect(b.x * s - 1, b.y * s - 1, b.w * s + 2, b.h * s + 2);
    ctx.fillStyle = b.id === 'farmhouse' ? '#c86a3a' : cls === 'A' ? '#f4c542' : cls === 'B' ? '#d4b48c' : '#9a9284';
    ctx.fillRect(b.x * s, b.y * s, b.w * s, b.h * s);
  }
  // Zone labels drawn cleanly in crisp pixel text with dark backing chips.
  const zones = [
    ['COLD SPRING', 2, 1],
    ['QUARRY', 40, 1],
    ['FARM', 7, 22],
    [S.ch === 1 ? 'TRADE CAMP' : 'BATHHOUSE ROW', S.ch === 1 ? 26 : 29, S.ch === 1 ? 16 : 6],
    ['SPRINGS', 50, 18],
  ];
  if (S.ch === 2 || S.ch === 3) zones.push(['MILL', 24, 34]);
  if (S.ch === 3) zones.push(['BALLFIELD', 39, 38]);
  if (S.ch >= 4) zones.push(['LAKE HAMILTON', 24, 39]);
  for (const [txt, tx, ty] of zones) {
    const tw = pxSmallWidth(txt), px = Math.max(2, Math.min(canvas.width - tw - 6, Math.round(tx * s)));
    const py = Math.max(2, Math.min(canvas.height - 11, Math.round(ty * s)));
    ctx.fillStyle = 'rgba(20,16,12,0.78)';
    ctx.fillRect(px - 2, py - 1, tw + 4, 9);
    pxSmall(ctx, txt, px, py + 1, '#fff6df', 1);
  }
  // Live NPC pins with '!' / '✓' badges from questBubbleState().
  for (const [id, n] of Object.entries(S.npcs)) {
    const nx = Math.round(n.x * s), ny = Math.round(n.y * s);
    const qb = questBubbleState(S, id);
    ctx.fillStyle = '#1a1612';
    ctx.fillRect(nx - 4, ny - 4, 8, 8);
    ctx.fillStyle = qb ? qb.bg : (n.hidden ? '#9c968c' : '#7ac8ff');
    ctx.fillRect(nx - 3, ny - 3, 6, 6);
    if (qb && (qb.text === '!' || qb.text === '✓')) {
      const gw = pxTextWidth(qb.text), bw = Math.max(7, gw + 4);
      const bx = Math.max(1, Math.min(canvas.width - bw - 1, nx - (bw >> 1)));
      const by = Math.max(1, ny - 14);
      ctx.fillStyle = '#1a1612'; ctx.fillRect(bx - 1, by - 1, bw + 2, 11);
      ctx.fillStyle = qb.bg; ctx.fillRect(bx, by, bw, 9);
      pxText(ctx, qb.text, bx + Math.floor((bw - gw) / 2), by + 1, qb.fg, 1);
    }
  }
  // Player pin (bright white/crimson diamond marker).
  const px = Math.round(S.player.x * s), py = Math.round(S.player.y * s);
  ctx.fillStyle = '#1a1612';
  ctx.fillRect(px - 5, py - 5, 10, 10);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px - 4, py - 4, 8, 8);
  ctx.fillStyle = '#e03a3a';
  ctx.fillRect(px - 2, py - 2, 4, 4);
}
// W1-S1-14: the Vale Family Chronicle so far, under the chapter's goals: each finished chapter's steward, record and
// heirloom (nothing until Chapter 1 is finished).
function chronLedger(S) {
  const recs = (S.chronicle || []).slice().sort((a, b) => a.ch - b.ch);
  if (!recs.length) return '';
  const rows = recs.map((r) => `<li class="li chron-rec"><div class="grow"><b>${esc(String(r.year))} · ${esc(r.who)}</b> <span class="small muted">${esc(r.title)}</span><div class="small">${esc(chronMeta(r))}</div><div class="small muted">Heirloom: ${esc(heirloomOf(r))}</div></div></li>`).join('');
  return `<details class="alm-group chron-ledger" open><summary><span>Vale Family Chronicle</span><span class="small muted">${recs.length} of 6 stewards</span></summary><ul class="list">${rows}</ul></details>`;
}
// W6-S3-06: the family's lifetime totals so far (S.stats, the counts the finale card shows), from Chapter 1 on.
function lifeLedger(S) {
  const st = S.stats || {}, n = (v) => (v || 0).toLocaleString('en-US');
  return `<p class="small life-ledger"><b>Family ledger</b> · ${n(S.totalDays)} days farmed · ${n(st.harvested)} harvested · ${n(st.shipped)} shipped · ${n(st.caught)} fish caught · ${money(Math.round(st.earned || 0))} earned</p>`;
}
export function journalScreen(gm, tab = 'goals') {
  const S = gm.S, C = D.CHAPTERS[S.ch];
  const openSide = D.QUESTS.filter((q) => q.ch === S.ch && !q.goal && S.quests[q.id] && !S.quests[q.id].done).length;
  const tabLabel = {
    goals: 'Goals',
    quests: `Quests${openSide ? ` <span class="q-badge" aria-label="${openSide} open">${openSide}</span>` : ''}`,
    people: 'People',
    map: 'Map',
    almanac: 'Almanac',
  };
  const tabs = tabBar('jtab', tab, Object.entries(tabLabel));
  let body = '';
  const qli = (q) => { const st = S.quests[q.id]; return `<li class="li ${st.done ? 'done' : ''}"><div class="grow"><b>${st.done ? '✓' : '◇'} ${esc(q.title)}</b> ${q.giver ? `<span class="small muted">· ${esc(D.PEOPLE[q.giver].name)}</span>` : ''}<div class="small">${esc(sim.questDesc(S, q))}</div></div><span class="small">${st.done ? 'Done' : esc(sim.progressText(gm, q))}</span></li>`; };
  if (tab === 'goals') {
    const goals = sim.goalsFor(S.ch);
    const open = goals.filter((q) => !S.quests[q.id].done);
    const done = goals.length - open.length;
    const footer = sim.goalsDone(S)
      ? (S.finished ? '<b>Story complete · Free play.</b>' : S.ch === 6 ? '<b>Every goal is done.</b> Go to bed and choose “Finish the story”.' : '<b>All goals done.</b> Go to bed and choose “Sleep and turn the era”.')
      : open.length === 1
        ? `<b>1 goal left to turn the era:</b> ${esc(open[0].title)}.`
        : done >= 3
          ? `<b>Midpoint reached (${done}/${goals.length}).</b> Neighbors across the valley are taking notice — finish the remaining goals to turn the era.`
          : 'Finish all five goals to turn the era.';
    body = `<p><b>Chapter ${S.ch}: ${esc(C.title)}</b> <span class="muted">(${C.year}, ${esc(C.who)})</span></p>
      <ul class="list">${goals.map(qli).join('')}</ul>
      <p class="small">${footer}</p>${lifeLedger(S)}${chronLedger(S)}`;
  } else if (tab === 'quests') {
    body = `<ul class="list">${D.QUESTS.filter((q) => q.ch === S.ch && !q.goal).map(qli).join('')}</ul>`;
  } else if (tab === 'people') {
    body = `<ul class="list">${Object.entries(S.npcs).map(([id, n]) => {
      const p = D.PEOPLE[id], h = sim.hearts(n.pts);
      const fav = p.favor ? `<div class="small ${h >= 3 ? '' : 'muted'}">${h >= 3 ? (p.favor.type === 'parcel' && n.favorClaimed ? '✓ 3♥ favor received: ' : '✓ 3♥ favor active: ') : '3♥ favor: '}${esc(p.favor.label)}</div>` : '';
      return `<li class="li"><canvas class="pp" data-pid="${id}" width="48" height="64" aria-hidden="true"></canvas><div class="grow"><b>${esc(p.name)}</b><div class="small muted">${esc(p.role)}</div><div class="small muted">${esc(scheduleHint(p))}</div>${sim.metNPC(n) ? `<div class="small">Loves: ${p.gifts.love.map((g) => esc(giftName(g))).join(', ')}</div>` : '<div class="small muted">Loves: say hello to find out</div>'}${fav}</div><span class="hearts" aria-label="${h} of 5 hearts">${'♥'.repeat(h)}${'♡'.repeat(5 - h)}</span></li>`;
    }).join('')}</ul><p class="small muted">Talk once a day and give one gift a day to make friends. All people are fictional.</p>`;
  } else if (tab === 'map') {
    const npcRows = Object.entries(S.npcs).map(([id, n]) => {
      const p = D.PEOPLE[id];
      const qb = questBubbleState(S, id);
      const badge = qb && (qb.text === '!' || qb.text === '✓') ? ` <span class="tag">${esc(qb.text)}</span>` : '';
      // W1-S5-16: with Ada's rental hut placed, Ezra's home is that hut, not the east huts.
      const where = n.hidden ? 'Indoors' : n.place === 'ezraHome' && S.ch === 1 && Object.values(S.objs).some((o) => o.t === 'hut') ? 'Rental hut' : (PLACE_LABEL[n.place] || n.place);
      return `<span class="vmap-npc"><b>${esc(p.name.split(' ')[0])}</b>${badge} · ${esc(where)}</span>`;
    }).join('');
    body = `<div class="vmap-wrap"><canvas class="vmap" width="360" height="264" role="img" aria-label="Valley map for Chapter ${S.ch}: ${esc(C.title)}"></canvas></div>
      <div class="vmap-legend small"><span class="vmap-key"><i style="background:#e03a3a;border-color:#fff"></i> You</span><span class="vmap-key"><i style="background:#f4c542"></i> Shop / Mill</span><span class="vmap-key"><i style="background:#f4c542"></i> ! Request</span><span class="vmap-key"><i style="background:#7ee88a"></i> ✓ Ready</span></div>
      <div class="vmap-npcs small muted">${npcRows}</div>`;
  } else {
    const owned = new Set(S.almanac);
    const groups = almanacAtlas();
    const sections = [];
    for (let ch = 1; ch <= 6; ch++) {
      const entries = groups[ch] || [];
      if (!entries.length) continue;
      const found = entries.filter((e) => owned.has(e.id)).length;
      const open = ch === S.ch || found > 0;
      const Cg = D.CHAPTERS[ch];
      const ordered = [...entries.filter((e) => owned.has(e.id)), ...entries.filter((e) => !owned.has(e.id))];
      const rows = ordered.map((e) => (owned.has(e.id)
        ? factHtml(e.id)
        : `<div class="alm-teaser"><span class="tag">?</span><span>Undiscovered · ${esc(e.hint)}</span></div>`)).join('');
      sections.push(`<details class="alm-group" data-ch="${ch}"${open ? ' open' : ''}><summary><span>Chapter ${ch}: ${esc(Cg.title)} (${Cg.year})</span><span class="small muted">${found}/${entries.length}</span></summary>${rows}</details>`);
    }
    body = `<p class="small muted">${S.almanac.length} of ${FACT.size} facts collected. Explore plaques, valley nooks, and neighbors to fill each era.</p>${sections.join('')}`;
  }
  show(`<div class="panel">${head('Journal')}${tabs}${body}</div>`);
  if (tab === 'map') {
    const mc = document.querySelector('canvas.vmap');
    if (mc) drawValleyMap(mc, gm);
  }
  document.querySelectorAll('canvas.pp').forEach((c) => { const id = c.dataset.pid; const ctx = c.getContext('2d'); portrait(ctx, id, 48, 64, 64) || ctx.drawImage(personSprite(id, D.PEOPLE[id].look, 'down', 0, 64), 0, 0, 48, 64); });
}
export function repaintPortraits() {
  document.querySelectorAll('canvas.pp').forEach((c) => { const ctx = c.getContext('2d'); ctx.clearRect(0, 0, c.width, c.height); portrait(ctx, c.dataset.pid, 48, 64, 64); });
  const c = document.querySelector('.dialog .portrait');
  if (c && c.dataset.pid) paintDlgPortrait(c);
}
// W5-P-N05 / CD-WF5-04: the Dialogue portrait slot is 96x128 (2x the 48x64 bust) and 48x64 (1x) on phones and in
// compact landscape (main.css's two small-screen queries). Its canvas always has the slot's own size, so the browser
// never rescales it; turning the phone across the line resizes and repaints it.
const SMALL_DLG = typeof matchMedia === 'function' ? matchMedia('(max-width: 699px), (max-height: 500px)') : null;
const dlgScale = () => (SMALL_DLG && SMALL_DLG.matches ? 1 : 2);
function paintDlgPortrait(c) {
  const k = dlgScale(), w = 48 * k, h = 64 * k, id = c.dataset.pid;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h); ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(0, 0, w, h);
  portrait(ctx, id, w, h, 80 * k) || ctx.drawImage(personSprite(id, D.PEOPLE[id].look, 'down', 0, 40 * k), 4 * k, k, 40 * k, 60 * k);
}
if (SMALL_DLG && SMALL_DLG.addEventListener) SMALL_DLG.addEventListener('change', () => { const c = document.querySelector('.dialog .portrait'); if (c && c.dataset.pid) paintDlgPortrait(c); });
// A person's portrait in a 48x64 (Journal) or 96x128 (Dialogue) slot: the packed 3:4 bust (W3-S1-02) drawn whole at
// 1x or 2x with no smoothing (CD-WF5-04); while it decodes, or for anyone without one, the upper body of the map
// sprite, scaled up. False when no art has loaded.
function portrait(ctx, id, w, h, u) {
  const bust = PA.portraitSprite(id);
  if (bust) {
    const k = Math.max(1, Math.floor(Math.min(w / bust.width, h / bust.height)));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bust, (w - bust.width * k) >> 1, h - bust.height * k, bust.width * k, bust.height * k);
    return true;
  }
  const sp = PA.personSprite(id, D.PEOPLE[id].look, 'down', 'idle', u);
  if (!sp) return false;
  if (PX.on) {
    // W5-P-N05 / CD-WF3-04: the pixel sprite is zoomed by a whole number only, the one nearest the old 78% crop: the
    // whole figure at 1x in a 48x64 slot (a 2x crop would cut the head), head and shoulders (32x43) at 3x in a 96x128.
    const sw = sp.c.width, sh = sp.c.height, k = Math.max(1, Math.round(w / (sw * 0.78)));
    const cw = Math.min(sw, Math.floor(w / k)), chh = Math.min(sh, Math.ceil(h / k)), sy = Math.min(Math.round(sh * 0.03), sh - chh);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sp.c, (sw - cw) >> 1, sy, cw, chh, (w - cw * k) >> 1, Math.max(0, (h - chh * k) >> 1), cw * k, chh * k);
    return true;
  }
  const cw = sp.c.width * 0.78, ch = cw * h / w;
  ctx.imageSmoothingQuality = 'high';
  // pixel style: blocky enlargement, like the sprite on the map
  ctx.imageSmoothingEnabled = !PX.on;
  ctx.drawImage(sp.c, (sp.c.width - cw) / 2, sp.c.height * 0.03, cw, ch, 0, 0, w, h);
  return true;
}
// An item icon: the painted file when there is one, else the drawn icon as a data URL.
// A slot's key number or stack count: in the pixel style a crisp bitmap chip (DOM text gets colour fringes).
const num = (t, cls) => (PX.on ? `<img class="${cls} pxnum" alt="" src="${pxTextSVG(String(t))}">` : `<span class="${cls}">${t}</span>`);
function icon(id, cls = '') { return PA.iconHtml(id, cls) || `<img alt="" class="${cls}" data-icon="${esc(id)}" src="${iconURL(id)}"${cls === 'big' ? ' width="40" height="40"' : ''}>`; }
// The name a neighbour goes by in a one-line note: the first name, or "Dr. Ambry" for Dr. Nell Ambry.
const callName = (nm) => (/^Dr\.\s/.test(nm) ? `Dr. ${nm.split(' ').pop()}` : nm.split(' ')[0]);
const andList = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const giftName = (g) => (g.startsWith('kind:') ? 'any ' + g.slice(5) : D.itemName(g).toLowerCase());
let _almanacAtlas = null;
function almanacAtlas() {
  if (_almanacAtlas) return _almanacAtlas;
  // id -> { ch, prio, hint }
  const best = new Map();
  const put = (id, ch, prio, hint) => {
    if (!FACT.has(id)) return;
    const cur = best.get(id);
    if (!cur || ch < cur.ch || (ch === cur.ch && prio < cur.prio)) best.set(id, { ch, prio, hint });
  };
  // Priority 1: valley discovery nooks & signs.
  for (let ch = 1; ch <= 6; ch++) {
    for (const [nk, label] of [
      ['coldspring', 'NW Cold Spring Hollow'],
      ['ballfield', 'Spring Training Ballfield marker'],
      ['lakeOverlook', 'Lake Hamilton Overlook'],
      ['upperVent', 'East Upper Thermal Vent'],
      ['mapleOak', 'North Ridge · Maple-Leaf Oak clearing'],
      ['creekCamp', 'Gulpha Creek east bank · Calfait Creek marker'],
      ['whetstoneLedge', 'Ridge Trail · Whetstone Ledge marker'],
    ]) {
      const np = D.nookPlaque(ch, nk);
      if (np) for (const id of np.facts) put(id, ch, 1, label);
    }
    for (const id of D.springFactsFor(ch)) put(id, ch, 1, 'Hot Springs slope sign');
  }
  for (const id of ['c-archaeology', 'f-novaculite-quarries', 'f-razor-stone']) put(id, 1, 1, 'North Ridge · Heritage Quarry sign');
  // Priority 2: Bathhouse Row & historic town plaques.
  for (let ch = 2; ch <= 6; ch++) {
    for (const pl of Object.values(D.BUILDING_PLAQUES[ch] || {})) {
      for (const id of pl.facts) put(id, ch, 2, `${pl.title} plaque`);
    }
  }
  // Priority 3: quests & neighbors.
  for (const q of D.QUESTS) for (const id of q.facts || []) put(id, q.ch, 3, `Quest · ${q.title}`);
  for (const p of Object.values(D.PEOPLE)) {
    for (const b of p.lines || []) {
      if (b.fact) put(b.fact, p.ch, 3, `Talk to ${p.name}`);
      if (b.ref) put(b.ref, p.ch, 3, `Talk to ${p.name}`);
    }
  }
  // Priority 4: chapter intro & closing cards.
  for (let ch = 1; ch <= 6; ch++) {
    const c = D.CHAPTERS[ch];
    for (const id of c.introFacts || []) put(id, ch, 4, `Chapter ${ch} intro card`);
    for (const id of c.closing || []) put(id, ch, 4, `Chapter ${ch} closing card`);
  }
  const groups = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (const f of FACTS.facts) {
    const m = best.get(f.id) || { ch: 1, hint: 'Valley landmark' };
    groups[m.ch].push({ id: f.id, hint: m.hint });
  }
  _almanacAtlas = groups;
  return groups;
}

export function factHtml(id) {
  const f = FACT.get(id);
  if (!f) return '';
  // The full address stays available (tooltip, and copyable as selected text) but the card shows only its site.
  const site = String(f.sourceUrl || '').replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
  return `<div class="fact">${f.legend ? '<span class="tag">Legend</span>' : ''}${esc(f.text)}<span class="src" title="${esc(f.sourceUrl)}">Source: ${esc(f.source)} · <span class="site">${esc(site)}</span></span></div>`;
}

// ---------- settings ----------
export const ACTIONS = { up: 'Move up', down: 'Move down', left: 'Move left', right: 'Move right', use: 'Use tool / item', talk: 'Talk / interact', eat: 'Eat selected', prev: 'Previous hotbar slot', next: 'Next hotbar slot', inv: 'Pack', journal: 'Journal', pause: 'Menu / close', mute: 'Mute / unmute sound' };
export function keyName(code) { return code.replace(/^Key/, '').replace(/^Digit/, '').replace('Arrow', '').replace('Space', 'Space').replace('Escape', 'Esc'); }
// W5-S1-05: one labelled sub-row per setting, so each choice reads as its own pair or trio.
const sub = (label, btns) => `<div class="setrow" role="group" aria-label="${label}"><span class="sl">${label}</span><div class="tabs">${btns}</div></div>`;
// W5-S1-05: the art style is fixed when the page starts, so a Graphics choice that differs from what is on screen
// waits for a reload; ?art=0 keeps Simple whatever the setting says.
const artOff = () => /[?&]art=0\b/.test(location.search);
const gfxPending = () => (!artOff() && app.settings.gfx !== 'simple') !== PX.on;
function gfxNote() {
  const st = (t) => `<p class="small" role="status">${t}</p>`;
  if (artOff() && app.settings.gfx !== 'simple') return st('This page link (?art=0) keeps Simple graphics.');
  if (!gfxPending()) return '';
  const name = app.settings.gfx === 'simple' ? 'Simple' : 'Pixel';
  if (!app.storageOK) return st(`Storage is blocked, so ${name} graphics can't be kept after a reload.`);
  if (!app.gm || app.ui.scene !== 'game') return st(`${name} graphics after a reload.`);
  return st(`${name} graphics after a reload. ${app.canSave() ? 'Your game is saved first.' : 'Progress since your last save will be lost.'}`);
}
// W5-S5-04: while a key is awaited the row offers a tappable Cancel; `note` says what the last key press did.
export function settingsScreen(waiting, note = '') {
  const s = app.settings;
  const opt = (act, val, cur, label) => `<button class="tab ${cur === val ? 'on' : ''}" data-act="${act}" data-arg="${val}" aria-pressed="${cur === val}">${label}</button>`;
  show(`<div class="panel">${head('Settings')}
    <h3>Text size</h3><div class="tabs">${opt('text', '1', String(s.text), '100%')}${opt('text', '1.25', String(s.text), '125%')}${opt('text', '1.5', String(s.text), '150%')}</div>
    <h3>Motion</h3><div class="tabs">${opt('motion', 'auto', s.motion, 'Follow system')}${opt('motion', 'reduced', s.motion, 'Reduced')}${opt('motion', 'full', s.motion, 'Full')}</div>
    <h3>Touch controls</h3><div class="tabs">${opt('touch', 'auto', s.touch, 'Auto')}${opt('touch', 'on', s.touch, 'Always show')}${opt('touch', 'off', s.touch, 'Hide')}</div>
    <h3>Sound</h3>${sub('Mute', opt('mute', 'off', s.mute ? 'on' : 'off', 'Sound on') + opt('mute', 'on', s.mute ? 'on' : 'off', 'Muted'))}${sub('Volume', opt('vol', '0.25', String(s.volume), 'Quiet') + opt('vol', '0.5', String(s.volume), 'Normal') + opt('vol', '1', String(s.volume), 'Loud'))}${sub('Ambience', opt('amb', '0', String(s.ambVol), 'Off') + opt('amb', '0.5', String(s.ambVol), 'Soft') + opt('amb', '1', String(s.ambVol), 'Full'))}
    <h3>Graphics</h3><div class="setrow"><div class="tabs">${opt('gfx', 'pixel', s.gfx || 'pixel', 'Pixel')}${opt('gfx', 'simple', s.gfx || 'pixel', 'Simple (faster)')}</div>${gfxPending() ? (app.storageOK ? '<button class="btn sm" data-act="gfxreload">Reload to apply</button>' : '') : ''}</div>${gfxNote()}
    <h3>Assists</h3>${sub('Fishing window', opt('assist', 'on', s.assist ? 'on' : 'off', 'Wider') + opt('assist', 'off', s.assist ? 'on' : 'off', 'Normal'))}${sub('HUD contrast', opt('contrast', 'on', s.contrast ? 'on' : 'off', 'High') + opt('contrast', 'off', s.contrast ? 'on' : 'off', 'Standard'))}
    <h3>Keys</h3>${note ? `<p class="small" role="status">${esc(note)}</p>` : ''}
    <table class="keys">${Object.entries(ACTIONS).map(([a, label]) => `<tr><td>${label}</td><td>${s.keys[a].map((k) => `<span class="kbd">${esc(keyName(k))}</span>`).join(' ')}</td><td>${waiting === a ? `<button class="btn sm" data-act="rebind" data-arg="${a}" aria-pressed="true">Press a key…</button> <button class="btn sm" data-act="rebindcancel">Cancel</button>` : `<button class="btn sm" data-act="rebind" data-arg="${a}">Change</button>`}</td></tr>`).join('')}</table>
    <div class="row" style="margin-top:8px"><button class="btn sm" data-act="resetkeys">Reset keys</button></div>
  </div>`);
}

// ---------- dialogue and prompts ----------
export function dialogScreen(d, gm) {
  const S = gm.S;
  const sel = sim.selected(S);
  // W5-P-N03: one gift a day, so no dead Give button after it
  const gifted = S.npcs[d.npc]?.giftDay === S.day;
  const canGive = !gifted && sel && D.ITEMS[sel.id].kind !== 'tool';
  const facts = (d.facts || []).map(factHtml).join('');
  // W6-S3-06: talking takes nothing. Goods change hands only on these buttons, each naming exactly what it takes: a
  // whole order, the part of it carried now ("for now"), or, for a variety request, one crop of the player's choosing.
  const goods = (take) => take.map(([it, n]) => `${D.itemName(it, S)} ×${n}`).join(', ');
  const hand = (d.handIn || []).flatMap((o) => [
    ...(o.take.length && (o.full || !o.crops) ? [`<button class="btn ${o.full ? 'full' : 'part'}" data-act="handin" data-arg="${esc(d.npc)}|${esc(o.questId)}">Hand over ${esc(goods(o.take))}${o.full ? '' : ' for now'}</button>`] : []),
    ...(o.crops || []).map((c) => `<button class="btn sm pick" data-act="handin" data-arg="${esc(d.npc)}|${esc(o.questId)}|${esc(c.id)}">Hand over ${esc(D.itemName(c.id, S))} ×1${c.for ? ` (${esc(c.for)} needs these)` : ''}</button>`),
  ]).join('');
  show(`<div class="dialog" role="dialog" aria-label="${esc(d.name)}"><canvas class="portrait" data-pid="${d.npc}" width="${48 * dlgScale()}" height="${64 * dlgScale()}" aria-hidden="true"></canvas>
    <div class="panel"><div class="row spread"><div><div class="who">${esc(d.name)} <span class="hearts small" aria-label="${d.hearts} hearts">${'♥'.repeat(d.hearts)}${'♡'.repeat(5 - d.hearts)}</span></div><div class="role">${esc(d.role)}</div></div></div>
    ${d.lines.map((l, i) => `<p class="text">${d.legend && i === d.lines.length - 1 ? '<span class="tag">Legend</span>' : ''}${esc(l)}</p>`).join('')}
    ${(d.reminders || []).map((r) => `<p class="text small"><span class="tag">Request</span>${esc(r)}</p>`).join('')}
    ${d.loves ? `<p class="text small loves"><span class="tag">Journal</span>${esc(callName(d.name))} loves ${esc(andList(d.loves.map(giftName)))}. Noted under People.</p>` : ''}
    ${d.giftText ? `<p class="text"><i>${esc(d.giftText)}</i></p>` : ''}
    ${facts ? `<details><summary class="small">Source</summary>${facts}</details>` : ''}
    ${hand ? `<div class="row handin" role="group" aria-label="Hand over">${hand}</div>` : ''}
    <div class="row">${d.confirmDeliver && !d.done ? `<button class="btn" data-act="deliver" data-arg="${esc(d.npc)}|${esc(d.confirmDeliver.questId)}">Deliver anyway</button>` : ''}${d.giftText ? '' : canGive ? `<button class="btn" data-act="give" data-arg="${d.npc}">Give ${esc(D.itemName(sel.id).toLowerCase())}</button>` : gifted ? '<span class="tag muted gifted">✓ Gifted today</span>' : ''}<button class="btn primary" data-act="close" data-focus>Bye</button></div></div></div>`, 'dlg');
  const c = document.querySelector('.dialog .portrait');
  if (c) paintDlgPortrait(c);
}
export function bedScreen(gm) {
  const S = gm.S;
  const turn = sim.goalsDone(S) && !S.finished;
  show(`<div class="panel" style="max-width:28rem"><h2>Go to bed?</h2>
    <p>It is ${sim.clock(S)}. Sleeping ends the day: shipped items are paid, crops grow, and the game saves.</p>
    ${turn ? `<p><b>${S.ch === 6 ? 'Every goal of the last chapter is done.' : 'All five goals are done.'}</b> ${S.ch === 6 ? 'You can finish the story tonight.' : `You can turn the era tonight: the farm passes to the next generation in ${D.CHAPTERS[S.ch + 1].year}.`}</p>` : ''}
    <div style="display:grid;gap:8px">${turn ? `<button class="btn primary" data-act="sleepturn" data-focus>${S.ch === 6 ? 'Sleep and finish the story' : 'Sleep and turn the era'}</button>` : ''}
      <button class="btn ${turn ? '' : 'primary'}" data-act="sleep" ${turn ? '' : 'data-focus'}>Sleep</button><button class="btn" data-act="close">Not yet</button></div></div>`);
}
export function fundScreen(gm) {
  const S = gm.S, q = sim.QUEST['c6-fund'], st = S.quests['c6-fund'];
  const donated = S.cstats.donated || 0;
  const hit = sim.fundMilestone(donated, S);
  const steps = sim.fundMilestones(S).map((m) => {
    const ok = donated >= m.at;
    return `<li class="li ${ok ? 'done' : ''}"><div class="grow"><b>${ok ? '✓' : '◇'} ${esc(m.label)}</b><div class="small${ok ? '' : ' muted'}">${esc(m.note)}</div></div></li>`;
  }).join('');
  show(`<div class="panel" style="max-width:30rem">${head('Restoration fund')}
    ${factHtml('f-maurice')}
    <p>Raised from you so far: <b>${money(donated)}</b> of the ${money(sim.goalN(S, q))} goal.</p>
    <div class="row">${sim.fundGifts(S).map((a) => `<button class="btn" data-act="donate" data-arg="${a}" ${S.money >= a ? '' : 'disabled'}>Give ${money(a)}</button>`).join('')}</div>
    ${hit ? `<p class="small"><b>Latest update (${esc(hit.label)}):</b> ${esc(hit.note)}</p>` : ''}
    <ul class="list" style="margin-top:8px">${steps}</ul>
    ${st && st.done ? '<p><b>Goal met. Thank you!</b></p>' : ''}</div>`);
}
export function signScreen(kind, gm) {
  const ch = gm?.S?.ch || 1;
  if (typeof kind === 'string' && kind.startsWith('plaque:')) {
    const [, chStr, bId] = kind.split(':');
    const pCh = +chStr || ch;
    const pl = D.buildingPlaque(pCh, bId);
    if (pl) {
      show(`<div class="panel" style="max-width:34rem">${head(pl.title)}
        <p class="muted small">Historic Plaque · Chapter ${pCh} (${D.CHAPTERS[pCh].year})</p>
        <p class="small">${esc(pl.note)}</p>
        ${pl.facts.map(factHtml).join('')}</div>`);
      return;
    }
  }
  if (typeof kind === 'string' && kind.startsWith('nook:')) {
    const np = D.nookPlaque(ch, kind.slice(5));
    if (np) {
      show(`<div class="panel" style="max-width:34rem">${head(np.title)}
        <p class="muted small">Valley Landmark · Chapter ${ch} (${D.CHAPTERS[ch].year})</p>
        <p class="small">${esc(np.note)}</p>
        ${np.facts.map(factHtml).join('')}</div>`);
      return;
    }
  }
  if (kind === 'quarry') {
    show(`<div class="panel" style="max-width:34rem">${head('The old quarry')}
      <p class="muted small">A heritage site. Please leave it as you found it: nothing here may be dug or taken.</p>
      ${factHtml('c-archaeology')}${factHtml('f-novaculite-quarries')}${factHtml('f-razor-stone')}
      <p class="small">Novaculite for whetstones comes from the white outcrops elsewhere on the ridge.</p></div>`);
  } else if (kind === 'bridgehead') {
    show(`<div class="panel" style="max-width:32rem">${head('Farm Bridgehead')}
      <p class="small"><b>West:</b> Vale homestead, shipping bin, field, and NW Cold Spring footpath (west of the cabin).</p>
      <p class="small"><b>East:</b> Gulpha Creek bridge to ${ch === 1 ? 'the trade camp, ridge trail, and hot springs' : ch === 2 ? 'Valley Street, Bathhouse Row, and hot springs' : 'Central Avenue, Bathhouse Row, and hot springs'}.</p>
      <p class="small"><b>South:</b> Creek bank${ch >= 4 ? ' and Lake Hamilton' : ch >= 2 ? ' and the south bridge to the creek mill' : ' and south footbridge'}.</p>
      <p class="small muted"><b>Era notice:</b> ${esc(D.ERA_NOTICE[ch] || D.ERA_NOTICE[1])}</p></div>`);
  } else if (kind === 'ridgeTrail') {
    show(`<div class="panel" style="max-width:32rem">${head('Ridge & Quarry Trailhead')}
      <p class="small"><b>${ch === 1 ? 'North-West' : 'North'}:</b> North Ridge, novaculite outcrops, and the old heritage quarry${ch >= 6 ? ' · mountain-bike trailhead' : ''}.</p>
      <p class="small"><b>East:</b> ${ch === 1 ? 'Steaming hot springs slope and soak pool.' : 'Bathhouse Row and the hot springs slope.'}</p>
      <p class="small"><b>West:</b> Gulpha Creek bridge and the Vale farm.</p>
      <p class="small"><b>South:</b> ${ch === 1 ? 'The river trader\'s camp and south bridge.' : `Central Avenue${ch >= 4 ? ' and Lake Hamilton' : ch === 3 ? ', depot, and ballfield' : ' and the creek mill'}.`}</p></div>`);
  } else if (kind === 'southSpur') {
    show(`<div class="panel" style="max-width:32rem">${head('Avenue South Spur')}
      <p class="small"><b>North:</b> ${ch === 2 ? 'Valley Street shops and bathhouses.' : 'Central Avenue, shops, and Bathhouse Row.'}</p>
      <p class="small"><b>West:</b> South bridge across Gulpha Creek to the Vale farm${ch <= 3 ? ' and Creek Mill spur' : ''}.</p>
      <p class="small"><b>South:</b> ${ch === 2 ? 'The Creek Mill on the south bank.' : ch === 3 ? 'The old Creek Mill, rail line, and Spring Training ballfield.' : ch <= 5 ? 'The rail line and Lake Hamilton shore.' : 'Lake Hamilton lakeside path and public dock.'}</p>
      <p class="small"><b>East:</b> ${ch === 3 ? 'Railroad depot and east-side homes.' : ch === 4 ? 'Radio station and east-side homes.' : 'East-side homes and south avenue.'}</p></div>`);
  } else {
    show(`<div class="panel" style="max-width:34rem">${head('The hot springs')}
      <p class="muted small">Steam rises where the water meets the air: the "Valley of Vapors."</p>
      ${D.springFactsFor(ch).map(factHtml).join('')}
      <p class="small">Fill empty jugs here for hot spring water. The soak pool is just down the slope.</p></div>`);
  }
}
// W1-S1-14: one Chronicle record in words: days, earnings, harvests and catches (entries saved before W4-B05 have no
// harvest or catch counts, so those parts are left out), and the steward's commemorative heirloom.
export function chronMeta(rec) {
  return [`${rec.days}d`, money(rec.earned), rec.harvests != null && `${rec.harvests.toLocaleString('en-US')} harvested`, rec.catches != null && `${rec.catches.toLocaleString('en-US')} caught`].filter(Boolean).join(' · ');
}
export const heirloomOf = (rec) => rec.heirloom || D.HEIRLOOMS[rec.ch] || '';
export function cardScreen(card) {
  let chronHtml = '';
  if (card.chronicle) {
    const ch = card.chronicle;
    const st = ch.stats || {};
    const byCh = new Map((ch.entries || []).map((e) => [e.ch, e]));
    const totalFacts = FACT.size || 84;
    const stats = [
      ['Days farmed', (ch.totalDays || 0).toLocaleString('en-US')],
      ['Harvested', (st.harvested || 0).toLocaleString('en-US')],
      ['Shipped', (st.shipped || 0).toLocaleString('en-US')],
      ['Fish caught', (st.caught || 0).toLocaleString('en-US')],
      ['Total earned', money(st.earned || 0)],
      ['Almanac', `${ch.almanac || 0}/${totalFacts}`],
    ];
    const eraRows = D.CHAPTERS.slice(1).map((C) => {
      const rec = byCh.get(C.n);
      const meta = rec ? chronMeta(rec) : C.title;
      return `<li class="chron-era"><b>${C.year} · ${esc(C.who)}</b><span class="small muted">${esc(meta)}</span>${rec ? `<span class="small chron-heir">Heirloom: ${esc(heirloomOf(rec))}</span>` : ''}</li>`;
    }).join('');
    chronHtml = `<div class="chronicle">
      <div class="chron-stats">${stats.map(([k, v]) => `<div class="chron-stat"><span class="small muted">${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
      <h3>Six generations of Vale stewards</h3>
      <ul class="chron-eras">${eraRows}</ul>
    </div>`;
  }
  show(`<div class="panel" style="max-width:38rem" role="dialog" aria-label="${esc(card.title)}">
    ${card.kicker ? `<div class="card-era">${esc(card.kicker)}</div>` : ''}<h2>${esc(card.title)}</h2>
    ${(card.paras || []).map((p) => `<p>${esc(p)}</p>`).join('')}
    ${chronHtml}
    ${(card.facts || []).map(factHtml).join('')}
    ${card.note ? `<p class="small muted">${esc(card.note)}</p>` : ''}
    ${card.invite ? `<p class="card-invite">${esc(card.invite)}</p>` : ''}
    <div class="row" style="justify-content:flex-end"><button class="btn primary" data-act="cardnext" data-focus>${esc(card.button || 'Continue')}</button></div></div>`);
  // W5-S4-04: the six stewards come in 120 ms apart
  if (card.chronicle) stagger('.chron-era', 120, 5);
}
export function summaryScreen(gm, sum) {
  const S = gm.S;
  const tot = sum.total + sum.rent + (sum.standSales || 0);
  show(`<div class="panel cer" style="max-width:30rem" role="dialog" aria-label="Morning summary">
    <div class="card-era">Good morning</div><h2>${esc(sim.dateLabel(S))}</h2>
    ${sum.passOut ? `<p><b>You collapsed after 2:00.</b> ${sum.carrier ? `${esc(sum.carrier)}, your neighbor, found you and carried you home.` : 'Someone carried you home.'} You lost ${money(sum.lost)} and woke tired (60% energy). A hot soak at the springs restores +30 energy${sim.soakFee(S) ? ` (${money(sim.soakFee(S))})` : ''}.</p>` : ''}
    ${sum.unfed ? `<p><span class="tag">Hungry pen</span> ${sum.unfed} ${esc(String(sum.animal || 'animal').toLowerCase())}${sum.unfed > 1 ? 's' : ''} went unfed overnight and gave nothing. Put hay, feed or acorns in the trough.</p>` : ''}
    <h3>Shipped yesterday (${esc(sum.date)})</h3>
    <ul class="list">${sum.shipped.map((e) => `<li class="li">${icon(e.id)}<div class="grow">${esc(D.itemName(e.id))} ×${e.n}</div><span class="price">${money(e.total)}</span></li>`).join('') || '<li class="muted">Nothing shipped.</li>'}</ul>
    ${sum.rent ? `<p>Rent and stand cash box: <b>${money(sum.rent)}</b></p>` : ''}
    ${sum.standSales ? `<p>Roadside stand sales (+25%): <b>${money(sum.standSales)}</b> (${(sum.standSold || []).map((e) => `${esc(D.itemName(e.id))} ×${e.n}`).join(', ')})</p>` : ''}
    <p>Earned: <b class="earned">${money(tot)}</b> · Cash: <b>${money(S.money)}</b></p>
    ${sum.wilted ? `<p>${sum.wilted} out-of-season crop${sum.wilted > 1 ? 's' : ''} wilted with the change of season. Clear them with the scythe for hay; the tilled soil stays.</p>` : ''}
    <p>Weather today: ${wxIcon(S.weather)}${WX_WORD[S.weather] || S.weather}${S.weather === 'rain' ? ' (crops are watered)' : S.weather === 'snow' ? ' (crops are watered by the snowmelt)' : ''}.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn primary" data-act="cardnext" data-focus>Start the day</button></div></div>`);
  // W5-S4-04: the rows come in 60 ms apart (the last by 420 ms) and Earned counts up (240 ms) as its row arrives
  const rows = stagger('.cer > :not(.row)', 60, 7), e = qs('#screen .earned');
  roll(e, 0, tot, 240, 60 * Math.min(7, rows.indexOf(e.parentNode)));
}
