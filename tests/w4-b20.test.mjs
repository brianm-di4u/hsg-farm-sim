// W4-B20 (wave 4, WF-6 agency_discovery), items W6-P-N04 and W6-S3-10.
// W6-P-N04: every neighbour's Loved gifts can be had in the chapter that neighbour lives in. The obtainable set is
//   not written by hand: each chapter's live game is asked. One of every natural object the chapter's world holds is
//   struck with the game's own tool until it breaks, an empty jug from the chapter's shop is filled at each kind of
//   spring the world has, and the shop list and fish table are read for every season. Forage comes from D.FORAGE (the
//   daily spawn table, in every chapter), crafting from D.RECIPES (with r.alt, and a mill recipe only where the world
//   has a mill). Every neighbour the chapter's game holds (S.npcs) is checked, in every chapter.
// W6-S3-10 (1/2): Journal -> People shows a neighbour's Loves from the first greeting on, never blind guesswork
//   (CD-WF6-06): before it the row says "Loves: say hello to find out", and the first greeting's dialogue names them
//   ("Noted under People"). A save from before the `met` flag counts a neighbour already talked to, gifted or
//   befriended as met, so nobody an older save already knows loses their Loves line.
// W6-S3-10 (2/2): every chapter has at least two inspectable nooks off the main street, and at least one of them is
//   that era's own (its marker text is shown in no other chapter): Ch 1 Calfait Creek Bank on the Gulpha Creek east
//   bank, Ch 2 Whetstone Ledge on the ridge trail, Ch 3 the ballfield, Ch 4-6 the Lake Hamilton Overlook, whose
//   Ch 5 text now tells of Lake Ouachita. Nooks are the existing signpost prop. Each is reached on foot from the farm
//   door through the game's own collision for six seeds (the wave-2 Maple-Leaf Oak clearing was walled in by the
//   seeded ridge forest on 11 of 24 chapter-seeds before its row-4 lane), its prompt names it, and reading it opens
//   the marker with its sourced facts (fact years never after the chapter's year).
// Nothing here is random (the chapter is seeded) and every wait is on state, never on time (rulings 9 and 13).
import { chapter, click } from './helpers.mjs';
import * as D from '../src/js/sim/data.js';

// What the live chapter yields: gathered and spring items, shop ids and fish per season, the cast, the world's mill and lake.
const PROBE = () => {
  const G = window.__game, gm = window.__vovApp.gm, S = gm.S;
  const bag = () => { const m = {}; for (const it of S.inv) if (it) m[it.id] = (m[it.id] || 0) + it.n; return m; };
  const gained = (a, b) => Object.keys(b).filter((id) => b[id] > (a[id] || 0));
  const out = { gathered: {}, springs: {}, shop: [], fish: [], npcs: Object.keys(S.npcs), mill: !!gm.world.places.mill, lake: gm.world.lake.some((v) => v), missingTool: [] };
  // One of each natural object, struck until it breaks.
  const TOOL = { tree: 'axe', stump: 'axe', rock: 'pick', outcrop: 'pick', crystal: 'pick', tuft: 'scythe' };
  const firstOf = {};
  for (const [k, o] of Object.entries(S.objs)) if (!o.placed && TOOL[o.t] && !firstOf[o.t]) firstOf[o.t] = k;
  for (const [type, k] of Object.entries(firstOf)) {
    const [x, y] = k.split(',').map(Number);
    if (!G.act('selectItem', TOOL[type])) { out.missingTool.push(TOOL[type]); continue; }
    const before = bag();
    for (let i = 0; i < 12 && S.objs[k]; i++) { S.energy = 100; G.act('teleport', x, y + 1, 'up'); G.act('useAt', x, y); }
    out.gathered[type] = { broke: !S.objs[k], items: gained(before, bag()) };
  }
  // An empty jug from the shop, filled at each kind of spring.
  const kinds = {};
  for (const [k, sp] of Object.entries(gm.world.special)) if ((sp === 'hotspring' || sp === 'cold') && !kinds[sp]) kinds[sp] = k;
  for (const [sp, k] of Object.entries(kinds)) {
    S.money = Math.max(S.money, 1000);
    if (!G.act('buy', 'emptyjug', 1) || !G.act('selectItem', 'emptyjug')) continue;
    const [x, y] = k.split(',').map(Number);
    const before = bag();
    S.energy = 100; G.act('teleport', x, y + 1, 'up'); G.act('useAt', x, y);
    out.springs[sp] = gained(before, bag());
  }
  // The shop list and fish table in each season (the season follows S.day).
  const day = S.day;
  for (const d of [0, 7, 14, 21]) {
    S.day = d;
    for (const e of G.act('shopList')) out.shop.push(e.id);
    for (const w of out.lake ? ['creek', 'lake'] : ['creek']) for (const [id] of G.act('fishWeights', w)) out.fish.push(id);
  }
  S.day = day;
  return out;
};

// The chapter's obtainable item ids (plus 'kind:<kind>' when any item of that kind is obtainable).
function obtainable(ch, p) {
  const s = new Set();
  for (const g of Object.values(p.gathered)) g.items.forEach((id) => s.add(id));
  for (const items of Object.values(p.springs)) items.forEach((id) => s.add(id));
  for (const id of p.shop) {
    if (id.startsWith('seed:')) s.add(id.slice(5));
    else if (id === 'animal') s.add(D.ANIMALS[D.CHAPTERS[ch].animal].product);
    else if (D.ITEMS[id]) s.add(id);
  }
  p.fish.forEach((id) => s.add(id));
  for (const list of Object.values(D.FORAGE)) list.forEach((id) => s.add(id));
  for (let changed = true; changed;) {
    changed = false;
    for (const r of Object.values(D.RECIPES)) {
      if (!r.ch.includes(ch) || s.has(r.out[0]) || (r.at === 'mill' && !p.mill)) continue;
      if ([r.in, ...(r.alt || [])].some((ing) => Object.keys(ing).every((k) => s.has(k)))) { s.add(r.out[0]); changed = true; }
    }
  }
  for (const id of [...s]) {
    const kind = D.CROPS[id] ? 'crop' : D.FISH[id] ? 'fish' : D.ITEMS[id] && D.ITEMS[id].kind;
    if (kind) s.add('kind:' + kind);
  }
  return s;
}

const giftName = (g) => (g.startsWith('kind:') ? 'any ' + g.slice(5) : D.ITEMS[g].name.toLowerCase());
const lovesLine = (id) => `Loves: ${D.PEOPLE[id].gifts.love.map(giftName).join(', ')}`;
const andList = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
// Journal -> People: each row's text by neighbour id (rows follow S.npcs).
async function peopleRows(t) {
  await t.game('scene', 'journal');
  await t.page.click('[data-act="jtab"][data-arg="people"]');
  await t.page.waitForSelector('#screen li.li');
  const ids = await t.page.evaluate(() => Object.keys(window.__vovApp.gm.S.npcs));
  const txt = await t.page.$$eval('#screen li.li', (li) => li.map((x) => x.textContent));
  return Object.fromEntries(ids.map((id, i) => [id, txt[i] || '']));
}

export const tests = [
  {
    name: 'W6-P-N04 every neighbour\'s Loved gifts are obtainable in their chapter, from the live game\'s gathering, springs, shop, fish, forage and crafting',
    viewports: ['desktop'],
    async run(t) {
      const problems = [];
      let checked = 0;
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch, { at: 'farmDoor', time: 600 });
        const p = await t.page.evaluate(PROBE);
        await t.game('act', 'closeAll');
        const have = obtainable(ch, p);
        t.log(`Ch ${ch}: gathered ${JSON.stringify(Object.fromEntries(Object.entries(p.gathered).map(([k, g]) => [k, g.items])))}, springs ${JSON.stringify(p.springs)}, ${have.size} obtainable ids`);
        t.equal(p.missingTool.length, 0, `Ch ${ch}: the axe, pick and scythe are in the pack (${p.missingTool.join(', ')})`);
        t.expect(Object.values(p.gathered).every((g) => g.broke), `Ch ${ch}: every natural object struck broke (${JSON.stringify(p.gathered)})`);
        t.expect(have.has('wood') && have.has('stone') && have.has('hotwater'), `Ch ${ch}: the probe gathered wood and stone and filled hot spring water (${[...have].filter((x) => !x.startsWith('kind:')).sort().join(' ')})`);
        // Every neighbour the chapter's game holds, and only that chapter's neighbours.
        const cast = Object.keys(D.PEOPLE).filter((id) => D.PEOPLE[id].ch === ch).sort();
        t.equal(p.npcs.slice().sort().join(','), cast.join(','), `Ch ${ch}: the live cast is the chapter's neighbours`);
        for (const id of p.npcs) {
          checked++;
          for (const love of D.PEOPLE[id].gifts.love) if (!have.has(love)) problems.push(`Ch ${ch} ${id}: Loved "${love}" cannot be had`);
        }
      }
      t.equal(checked, Object.keys(D.PEOPLE).length, `all ${checked} neighbours checked across the six chapters`);
      t.equal(problems.length, 0, `every Loved gift is obtainable in its chapter (${problems.join('; ')})`);
    },
  },
  {
    name: 'W6-S3-10 Journal People shows Loves from the first greeting on, and the greeting names them',
    async run(t) {
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch, { at: 'town', time: 600 });
        await t.game('act', 'closeAll');
        let rows = await peopleRows(t);
        for (const [id, txt] of Object.entries(rows)) {
          t.expect(/Loves: say hello to find out/.test(txt) && !txt.includes(lovesLine(id)), `Ch ${ch} ${id}: before a greeting the row asks for a hello (${txt.slice(-80)})`);
        }
        if (ch === 1) { await t.checkLayout(); await t.shot('w4-b20-people-before'); }
        await t.game('act', 'closeAll');
        for (const id of Object.keys(rows)) {
          const d = await t.game('act', 'talk', id);
          const want = `${andList(D.PEOPLE[id].gifts.love.map(giftName))}. Noted under People.`;
          t.equal(JSON.stringify(d.loves), JSON.stringify(D.PEOPLE[id].gifts.love), `Ch ${ch} ${id}: the first greeting carries the Loves`);
          const note = await t.page.textContent('#screen .dialog .loves');
          t.expect(note && note.startsWith('Journal') && note.endsWith(` loves ${want}`), `Ch ${ch} ${id}: the dialogue names them (${note})`);
          if (ch === 1 && id === 'josiah') { await t.checkLayout(); await t.shot('w4-b20-first-greeting'); }
          if (id === 'ambry') t.expect(note.includes('Dr. Ambry loves'), `Dr. Nell Ambry goes by Dr. Ambry (${note})`);
          await t.game('act', 'closeAll');
          const again = await t.game('act', 'talk', id);
          t.expect(!again.loves && !(await t.page.$('#screen .dialog .loves')), `Ch ${ch} ${id}: a later greeting does not repeat the note`);
          await t.game('act', 'closeAll');
        }
        rows = await peopleRows(t);
        for (const [id, txt] of Object.entries(rows)) t.expect(txt.includes(lovesLine(id)) && !/say hello/.test(txt), `Ch ${ch} ${id}: after the greeting the row lists ${lovesLine(id)}`);
        if (ch === 1 || ch === 6) { await t.checkLayout(); await t.shot(`w4-b20-people-after-ch${ch}`); }
        await t.game('act', 'closeAll');
      }
    },
  },
  {
    name: 'W6-S3-10 a save from before the met flag keeps the Loves of neighbours it already knows',
    viewports: ['desktop'],
    async run(t) {
      await t.seed(31);
      await t.game('newGame', {});
      await t.game('act', 'closeAll');
      t.expect(await t.game('act', 'save'), 'the game saves');
      // Rewrite the save as an older build left it: no `met` flag anywhere; Josiah talked to on day 2, Ezra given a
      // gift on day 1, Margaux never met.
      await t.page.evaluate(() => {
        const raw = JSON.parse(localStorage.getItem('vov-farm-save'));
        const n = raw.state.npcs;
        for (const v of Object.values(n)) delete v.met;
        Object.assign(n.josiah, { talkDay: 2, giftDay: -1, pts: 0 });
        Object.assign(n.ezra, { talkDay: -1, giftDay: 1, pts: 0 });
        Object.assign(n.margaux, { talkDay: -1, giftDay: -1, pts: 0 });
        localStorage.setItem('vov-farm-save', JSON.stringify(raw));
      });
      await t.reload();
      await click(t, 'continue');
      await t.game('act', 'closeAll');
      const N = await t.page.evaluate(() => window.__vovApp.gm.S.npcs);
      t.expect(!('met' in N.josiah) && N.josiah.talkDay === 2 && N.ezra.giftDay === 1, 'the older save loaded without met flags');
      const rows = await peopleRows(t);
      t.expect(rows.josiah.includes(lovesLine('josiah')), `Josiah, talked to in the older save, keeps his Loves (${rows.josiah.slice(-60)})`);
      t.expect(rows.ezra.includes(lovesLine('ezra')), `Ezra, given a gift in the older save, keeps his Loves (${rows.ezra.slice(-60)})`);
      t.expect(/say hello to find out/.test(rows.margaux), 'Margaux, never met, waits for a hello');
      await t.game('act', 'closeAll');
      t.expect(!(await t.game('act', 'talk', 'josiah')).loves, 'greeting Josiah again repeats no note');
      await t.game('act', 'closeAll');
      t.expect((await t.game('act', 'talk', 'margaux')).loves, 'greeting Margaux for the first time names her Loves');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W6-S3-10 every chapter has an era nook of its own off the main street, reached from the farm door, read in place',
    async run(t) {
      const FACTS = await t.page.evaluate(() => Object.fromEntries(FACTS.facts.map((f) => [f.id, f.year])));
      const textOf = (ch, k) => { const n = D.nookPlaque(ch, k); return n && `${n.title}|${n.note}`; };
      const seen = {};
      for (let ch = 1; ch <= 6; ch++) {
        for (const k of Object.keys(D.NOOK_PLAQUES)) { const x = textOf(ch, k); if (x) (seen[x] = seen[x] || new Set()).add(ch); }
      }
      // The nooks a chapter's world places (signs with a nook plaque, the cold spring and the upper vent).
      const NEW = { 1: 'creekCamp', 2: 'whetstoneLedge', 5: 'lakeOverlook' };
      for (let ch = 1; ch <= 6; ch++) {
        let era = 0, offStreet = 0;
        for (const seed of [3, 7, 11, 19, 23, 42]) {
          await chapter(t, ch, { seed, at: 'farmDoor', time: 600 });
          await t.game('act', 'closeAll');
          const w = await t.page.evaluate(() => {
            // The game's own collision (act('blocked')), with the per-call redraw held off while the flood runs.
            const app = window.__vovApp, gm = app.gm, { W, H, g } = gm.world, scn = app.ui.scene;
            const memo = new Map(), blk = (x, y) => { const k = x + ',' + y; if (!memo.has(k)) memo.set(k, window.__game.act('blocked', x, y)); return memo.get(k); };
            app.ui.scene = 'probe';
            const flood = (wall) => {
              const d = gm.world.places.farmDoor, seen = new Uint8Array(W * H), q = [d.y * W + d.x];
              seen[q[0]] = 1;
              while (q.length) {
                const i = q.pop(), x = i % W, y = (i - x) / W;
                for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
                  if (ny < 1 || nx < 0 || nx >= W || ny >= H || seen[ny * W + nx] || wall(nx, ny)) continue;
                  seen[ny * W + nx] = 1; q.push(ny * W + nx);
                }
              }
              return seen;
            };
            const seen = flood(blk);
            app.ui.scene = scn;
            // Nearest main-street tile (STREET 3, PLAZA 14) to each sign.
            const street = [];
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y * W + x] === 3 || g[y * W + x] === 14) street.push([x, y]);
            return gm.world.fixed.filter((f) => f.t === 'sign').map((f) => ({
              k: f.k, x: f.x, y: f.y,
              reach: [[0, 1, 'up'], [0, -1, 'down'], [1, 0, 'left'], [-1, 0, 'right']].filter(([dx, dy]) => seen[(f.y + dy) * W + f.x + dx]).map(([dx, dy, face]) => [f.x + dx, f.y + dy, face]),
              street: street.length ? Math.min(...street.map(([x, y]) => Math.max(Math.abs(x - f.x), Math.abs(y - f.y)))) : 99,
            }));
          });
          const nooks = w.filter((f) => D.nookPlaque(ch, f.k));
          // Every nook is reached on foot, the ridge-forest Maple-Leaf Oak clearing included (its row-4 lane).
          for (const f of nooks) t.expect(f.reach.length > 0, `Ch ${ch} seed ${seed}: ${f.k} at (${f.x},${f.y}) is reached on foot from the farm door`);
          if (seed !== 3) continue;
          const all = nooks.map((f) => f.k).concat(D.nookPlaque(ch, 'coldspring') ? ['coldspring'] : [], ['upperVent']);
          offStreet = nooks.filter((f) => f.street >= 3).length + (D.nookPlaque(ch, 'coldspring') ? 1 : 0);
          const own = all.filter((k) => seen[textOf(ch, k)].size === 1);
          era = own.length;
          t.log(`Ch ${ch}: nooks ${all.join(', ')}; era-own ${own.join(', ')}; street distance ${nooks.map((f) => `${f.k} ${f.street}`).join(', ')}`);
          for (const k of all) for (const id of D.nookPlaque(ch, k).facts) t.expect(FACTS[id] <= D.CHAPTERS[ch].year, `Ch ${ch} ${k}: ${id} (${FACTS[id]}) is not after ${D.CHAPTERS[ch].year}`);
          // Read the era nooks this batch added or changed, in place.
          if (NEW[ch]) {
            const f = nooks.find((n) => n.k === NEW[ch]);
            t.expect(f && f.street >= 3, `Ch ${ch}: ${NEW[ch]} stands off the main street (${f && f.street} tiles)`);
            const [x, y, face] = f.reach[0];
            await t.game('act', 'teleport', x, y, face);
            const np = D.nookPlaque(ch, NEW[ch]);
            const desc = await t.game('act', 'describe');
            t.expect(String(desc).includes(`Read marker: ${np.title}`), `Ch ${ch}: the prompt names ${np.title} (${desc})`);
            await t.game('step', 2);
            await t.shot(`w4-b20-nook-ch${ch}-world`);
            await t.game('act', 'interact');
            const s = await t.state();
            t.equal(s.modal, 'sign', `Ch ${ch}: ${np.title} opens its marker`);
            const txt = await t.page.textContent('#screen');
            t.expect(txt.includes(np.title) && txt.includes(np.note) && txt.includes(`Valley Landmark · Chapter ${ch} (${D.CHAPTERS[ch].year})`), `Ch ${ch}: the marker shows its title, note and era`);
            t.equal((txt.match(/Source:/g) || []).length, np.facts.length, `Ch ${ch}: every fact on the marker names its source`);
            t.expect(!/runs[\\/]|research[\\/]|\.md\b|\.json\b/.test(txt), `Ch ${ch}: no repo path reaches the marker`);
            t.expect(np.facts.every((id) => s.almanacIds.includes(id)), `Ch ${ch}: reading it logs ${np.facts.join(', ')} in the Almanac`);
            await t.checkLayout();
            await t.shot(`w4-b20-nook-ch${ch}-marker`);
            await t.game('act', 'closeAll');
          }
        }
        t.expect(era >= 1, `Ch ${ch}: at least one nook is this era's own (${era})`);
        t.expect(offStreet >= 2, `Ch ${ch}: at least two inspectable nooks stand off the main street (${offStreet})`);
      }
    },
  },
];
