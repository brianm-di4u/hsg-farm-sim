// W4-B05 (wave 4, WF-1 emergent_systems).
// W1-S4-08: a steam-fog day gives the soak +10 energy (+40 in all) and each fishing water 2 more ripples; acorns go in
// the trough 1 for 1 like hay and feed; every Crafting row says what its recipe does.
// Every check here is deterministic: fixed run seeds, a paused clock, and only the state under test is counted (the
// ripple sets come from the day's own seeded stream, and nothing ambient feeds them).
import * as D from '../src/js/sim/data.js';
import { chapter, click, freeField } from './helpers.mjs';

const S = (t, f, a) => t.page.evaluate(f, a);

// The ripple set after the noon refresh, on a day whose weather is forced to `wx` (same seed, chapter and day).
async function noonRipples(t, ch, seed, wx) {
  await chapter(t, ch, { seed, time: 719 });
  await t.game('setState', { weather: wx });
  await t.game('step', 16); // 11:59 -> 12:00: the period-1 ripples spawn under today's weather
  const s = await t.state();
  t.expect(s.time >= 720 && s.weather === wx, `Ch ${ch} seed ${seed}: past noon on a ${wx} day (${s.clock}, ${s.weather})`);
  return s.ripples;
}
const keysOf = (list, water) => list.filter((r) => r.water === water).map((r) => `${r.x},${r.y}`);

export const tests = [
  {
    name: 'W1-S4-08 fog: the soak restores +40, a clear day still +30, and the fee is unchanged',
    viewports: ['desktop'],
    async run(t) {
      for (const [ch, fee] of [[1, 0], [3, 5], [6, 35]]) {
        for (const wx of ['clear', 'fog']) {
          await chapter(t, ch, { at: 'soak', money: 100 });
          await t.game('setState', { energy: 40, weather: wx });
          await t.game('act', 'goto', 'soak', 'up');
          await t.game('act', 'interact');
          const s = await t.state();
          const want = wx === 'fog' ? 40 : 30;
          const line = s.toasts.filter((x) => /\+\d+ energy\.$/.test(x)).pop() || '';
          t.equal(s.energy, 40 + want, `Ch ${ch} ${wx}: the soak restores +${want}`);
          t.equal(s.money, 100 - fee, `Ch ${ch} ${wx}: the soak costs $${fee}`);
          t.expect(line.endsWith(fee ? `$${fee}, +${want} energy.` : `. +${want} energy.`), `Ch ${ch} ${wx}: the toast names +${want} (${line})`);
          t.equal(/fog keeps the steam close/.test(line), wx === 'fog', `Ch ${ch} ${wx}: the fog line shows only in fog`);
        }
      }
      // Capped at max energy like any soak.
      await chapter(t, 1, { at: 'soak' });
      await t.game('setState', { energy: 90, weather: 'fog' });
      await t.game('act', 'goto', 'soak', 'up');
      await t.game('act', 'interact');
      t.equal((await t.state()).energy, 100, 'a fog soak still stops at max energy');
    },
  },
  {
    name: 'W1-S4-08 fog: each fishing water gets 2 more ripples, on top of the clear day\'s set (10 seeds, Ch 1 and Ch 4)',
    viewports: ['desktop'],
    async run(t) {
      let checked = 0;
      for (const ch of [1, 4]) {
        for (let seed = 1; seed <= 10; seed++) {
          const clear = await noonRipples(t, ch, seed, 'clear');
          const fog = await noonRipples(t, ch, seed, 'fog');
          for (const water of ch >= 4 ? ['creek', 'lake'] : ['creek']) {
            const c = keysOf(clear, water), f = keysOf(fog, water);
            t.expect(c.length >= 2 && c.length <= 4, `Ch ${ch} seed ${seed} ${water}: a clear day keeps 2-4 ripples (${c.length})`);
            t.equal(f.length, c.length + 2, `Ch ${ch} seed ${seed} ${water}: fog adds 2 ripples (${c.length} -> ${f.length})`);
            t.expect(c.every((k) => f.includes(k)), `Ch ${ch} seed ${seed} ${water}: the clear day's ripples all stay in fog`);
            checked++;
          }
        }
      }
      t.equal(checked, 30, 'checked 30 waters (10 seeds x Ch 1 creek, Ch 4 creek and lake)');
    },
  },
  {
    name: 'W1-S4-08 acorns: one acorn is one feed in the trough, and the fed cow gives milk',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 2, { at: 'trough', money: 3000, time: 600 });
      await S(t, () => { const s = window.__vovApp.gm.S; s.animals = [{ kind: 'cow', x: 14.5, y: 9.6, petDay: -1, born: 0 }]; s.trough = 0; s.penOut = {}; });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'acorn', n: 3 }] });
      await t.game('act', 'goto', 'trough', 'up');
      await t.game('act', 'selectItem', 'acorn');
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.trough, 3, 'three acorns are three feed in the trough');
      t.equal(s.inv.find((i) => i.id === 'acorn')?.n, undefined, 'and they leave the pack');
      t.expect(s.toasts.some((x) => x === 'Put 3 acorns in the trough (3/20).'), `the toast names the acorns (${s.toasts.slice(-2).join(' | ')})`);
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.penOut.milk, 1, 'the cow fed on acorns gave milk');
      t.equal(s.trough, 2, 'she ate one acorn');
      // The trough still takes no other forage, and stops at 20.
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hickory', n: 2 }, { id: 'acorn', n: 30 }], trough: 2 });
      await t.game('act', 'goto', 'trough', 'up');
      await t.game('act', 'selectItem', 'hickory');
      await t.game('act', 'interact');
      t.equal((await t.state()).trough, 2, 'hickory nuts are not feed');
      await t.game('act', 'selectItem', 'acorn');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.trough, 20, 'acorns fill the trough to 20');
      t.equal(s.inv.find((i) => i.id === 'acorn')?.n, 12, 'and the 12 that do not fit stay in the pack');
    },
  },
  {
    name: 'W1-S4-08 crafting: every recipe row in Chapters 1-6 says what the recipe does, not only its price or quest',
    viewports: ['desktop'],
    async run(t) {
      let rows = 0;
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch, { setup: { inv: [{ id: 'hoe' }] } });
        await t.game('scene', 'inventory');
        await click(t, 'invtab', 'craft');
        const lines = await t.page.$$eval('#screen .list .li .grow', (els) => els.map((e) => ({ name: e.querySelector('b').textContent, use: (e.querySelector('.small.muted') || {}).textContent || '' })));
        for (const { name, use } of lines) {
          const effect = use.split(' · ').filter((p) => !/^sells \$[\d,]+$/.test(p) && !/^For /.test(p));
          t.expect(effect.length >= 1 && effect[0].length > 8, `Ch ${ch} ${name}: "${use}" says what it does`);
          rows++;
        }
        const txt = await t.page.textContent('#screen');
        if (ch === 2) t.expect(/Split from wood: worth more than the wood it takes/.test(txt) && /Burned from wood/.test(txt), 'Ch 2 shingles, staves and charcoal say what they are');
        if (ch === 6) t.expect(/Race it in the Running of the Tubs/.test(txt), 'Ch 6 race tub says what it is for');
        await t.game('act', 'closeAll');
      }
      t.expect(rows >= 30, `checked ${rows} recipe rows`);
      // The wood goods really are worth more than the wood they take, in every chapter that makes them.
      for (const id of ['shingles', 'staves', 'charcoal']) {
        const r = D.RECIPES[id];
        for (const ch of r.ch) {
          const out = D.sellPrice(id, ch) * r.out[1], wood = D.sellPrice('wood', ch) * r.in.wood;
          t.expect(out > wood, `Ch ${ch} ${id}: ${r.out[1]} sell for $${out}, more than ${r.in.wood} wood ($${wood})`);
        }
      }
    },
  },
  {
    name: 'W1-S5-16 Ezra lives in Ada\'s placed rental hut: home is its front tile, reachable from the farm door, rent stays $8',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { time: 600, setup: { inv: [{ id: 'hoe' }, { id: 'wood', n: 50 }, { id: 'stone', n: 20 }] } });
      const before = await t.game('act', 'placeOf', 'ezraHome');
      const town = (await t.state()).places.ezraHome;
      t.equal(`${before.x},${before.y}`, `${town.x},${town.y}`, 'before the hut, Ezra\'s home is the east huts');
      await t.game('scene', 'inventory');
      await click(t, 'invtab', 'craft');
      t.expect(/Place for Ezra to live in: \$8 rent a day/.test(await t.page.textContent('#screen')), 'the hut\'s Crafting row says Ezra lives there, $8 rent a day');
      await t.game('act', 'closeAll');
      await t.game('act', 'craft', 'hut');
      await t.game('act', 'teleport', 18, 9, 'down');
      await t.game('act', 'selectItem', 'hut');
      await t.game('act', 'use');
      t.equal((await t.game('act', 'objAt', 18, 10))?.t, 'hut', 'hut placed at (18,10)');
      const home = await t.game('act', 'placeOf', 'ezraHome');
      t.equal(`${home.x},${home.y}`, '18,11', 'Ezra\'s home is now the hut\'s front tile');
      t.equal(await t.game('act', 'blocked', 18, 11), false, 'and that tile is walkable');
      // Ruling 5: the tile is reachable from the farm door (flood fill over walkable tiles).
      const reach = await S(t, ([gx, gy]) => {
        const g = window.__game, door = window.__vovApp.gm.world.places.farmDoor;
        const seen = new Set([door.x + ',' + door.y]), q = [[door.x, door.y]];
        while (q.length) {
          const [x, y] = q.shift();
          if (x === gx && y === gy) return true;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
            if (seen.has(k) || g.act('blocked', nx, ny)) continue;
            seen.add(k); q.push([nx, ny]);
          }
        }
        return false;
      }, [home.x, home.y]);
      t.expect(reach, 'the hut\'s front tile is reachable from the farm door');

      // At 18:30 he heads home: he walks to the hut, and the Journal map names it.
      await t.game('act', 'closeAll'); // the goal card the hut opened would stop the clock
      await t.game('setState', { time: 1109 });
      let ez = null;
      for (let i = 0; i < 40; i++) {
        await t.game('step', 150);
        ez = (await t.state()).npcs.find((n) => n.id === 'ezra');
        if (ez.place === 'ezraHome' && ez.tx === 18 && ez.ty === 11) break;
      }
      const now = await t.state();
      t.expect(now.time > 1110 && now.time < 1320, `the clock ran past 18:30 (${now.clock})`);
      t.expect(ez.place === 'ezraHome' && ez.tx === 18 && ez.ty === 11, `Ezra walks home to the hut's front tile (${ez.tx},${ez.ty}, ${ez.place})`);
      await t.game('scene', 'journal');
      await click(t, 'jtab', 'map');
      const map = await t.page.textContent('#screen');
      t.expect(/Ezra · (Rental hut|Indoors)/.test(map) && !/Ezra · East huts/.test(map), `the map shows Ezra at the rental hut (${(map.match(/Ezra · [A-Za-z ]+/) || [''])[0]})`);
      await t.game('act', 'closeAll');

      // The next dawn he starts the day there, and the rent is still $8.
      const m = (await t.state()).money;
      await t.game('act', 'sleepSkip');
      let s = await t.state();
      ez = s.npcs.find((n) => n.id === 'ezra');
      t.equal(`${ez.tx},${ez.ty}`, '18,11', 'at dawn Ezra is home at the hut');
      t.equal(s.summary.rent, 8, 'Ezra still pays $8 rent');
      t.equal(s.money, m + 8, 'rent credited');
      // A saved and reloaded game keeps him there (nothing new is saved: the home follows the placed hut).
      await t.game('act', 'save');
      await t.game('act', 'reloadSave');
      const again = await t.game('act', 'placeOf', 'ezraHome');
      t.equal(`${again.x},${again.y}`, '18,11', 'after a reload his home is still the hut');
      // Chapter 2 has no Ezra and no hut: the town place is untouched.
      await chapter(t, 2);
      const c2 = await t.game('act', 'placeOf', 'ezraHome');
      const pl2 = (await t.state()).places, town2 = pl2.ezraHome || pl2.street;
      t.equal(`${c2.x},${c2.y}`, `${town2.x},${town2.y}`, 'outside Chapter 1 ezraHome is the world place');
    },
  },
  {
    name: 'W1-S1-14 Chronicle: each era turn records harvests, catches and an heirloom, shown in the Journal, with no stat buff',
    async run(t) {
      await chapter(t, 1, { time: 600, setup: { inv: [{ id: 'hoe' }] } });
      const fs = await freeField(t, 4, 18, 2);
      t.equal(fs.length, 2, 'two free field tiles');
      await t.game('setState', { crops: fs.map((f) => ({ x: f.x, y: f.y, id: 'radish', age: 3, watered: true })) });
      for (const f of fs) {
        await t.game('act', 'teleport', f.x, f.y - 1, 'down');
        await t.game('act', 'select', 7); // an empty hand harvests
        await t.game('act', 'use');
      }
      let s = await t.state();
      const harvested = s.stats.harvested;
      t.expect(harvested >= 2 && harvested <= 4, `two ripe radishes harvested (${harvested})`);
      await S(t, () => { window.__vovApp.gm.S.cstats.caught = { bream: 2, catfish: 1 }; });
      const before = { maxEnergy: s.maxEnergy, flags: JSON.stringify(s.flags) };
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await t.game('act', 'endWipe');
      await t.game('act', 'closeAll');
      s = await t.state();
      t.equal(s.ch, 2, 'turned to Chapter 2');
      const rec = s.chronicle.find((c) => c.ch === 1);
      t.expect(rec && rec.who === 'Ada Vale' && rec.year === 1807, 'Chapter 1 entry recorded for Ada Vale, 1807');
      t.equal(rec && rec.harvests, harvested, 'the entry counts the chapter\'s harvests');
      t.equal(rec && rec.catches, 3, 'and its catches (2 bream + 1 catfish)');
      t.equal(rec && rec.heirloom, 'Ada\'s flatboat pole', 'and Ada\'s commemorative heirloom');
      // Commemorative only (CD-WF1-03): no energy, flag or price change rides on the entry.
      t.equal(s.maxEnergy, before.maxEnergy, 'no +maxEnergy');
      t.equal(JSON.stringify(Object.keys(s.flags).filter((k) => /heir|chron/i.test(k))), '[]', 'no heirloom or chronicle flag');
      t.equal(s.chapterEarned, 0, 'the new chapter starts its own count');

      // The Journal's Goals tab shows the Chronicle so far.
      await t.game('scene', 'journal');
      const txt = await t.page.textContent('#screen');
      t.expect(/Vale Family Chronicle/.test(txt) && /1 of 6 stewards/.test(txt), `the Goals tab shows the Chronicle (${(txt.match(/Vale Family Chronicle.{0,40}/) || [''])[0]})`);
      t.expect(txt.includes('1807 · Ada Vale') && txt.includes(`${harvested} harvested · 3 caught`) && txt.includes('Heirloom: Ada\'s flatboat pole'), 'with Ada\'s record and heirloom');
      t.expect(txt.indexOf('Vale Family Chronicle') > txt.indexOf('to turn the era'), 'below the chapter\'s goals');
      await t.shot('w4b05-journal-chronicle');
      await t.checkLayout();
      await t.game('act', 'closeAll');

      // Chapter 1 before any turn has no Chronicle block.
      await chapter(t, 1);
      await t.game('scene', 'journal');
      t.expect(!/Vale Family Chronicle/.test(await t.page.textContent('#screen')), 'no Chronicle block before the first era turn');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W1-S1-14 finale: each steward shows harvests, catches and heirloom; an entry saved before this batch still reads',
    async run(t) {
      await chapter(t, 6);
      await t.game('setState', {
        totalDays: 100,
        chronicle: [
          { ch: 1, year: 1807, who: 'Ada Vale', title: 'Steam Valley', days: 17, earned: 1240 }, // an older save's entry
          { ch: 2, year: 1871, who: 'Caleb Vale', title: 'The Reservation', days: 18, earned: 3120, harvests: 140, catches: 9, heirloom: 'Caleb\'s shingle froe' },
          { ch: 3, year: 1886, who: 'Nora Vale', title: 'Golden Age of the Row', days: 19, earned: 2980, harvests: 150, catches: 4, heirloom: 'Nora\'s hotel-kitchen ledger' },
          { ch: 4, year: 1931, who: 'Ray Vale', title: 'The Open Town', days: 18, earned: 3410, harvests: 120, catches: 12, heirloom: 'Ray\'s goat bell' },
          { ch: 5, year: 1955, who: 'June Vale', title: 'Mid-Century', days: 17, earned: 3820, harvests: 1234, catches: 7, heirloom: 'June\'s hand-painted stand sign' },
        ],
      });
      await S(t, () => { window.__vovApp.gm.S.cstats.harvested = 31; window.__vovApp.gm.S.cstats.caught = { bass: 5 }; });
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      const s = await t.state();
      t.expect(s.finished && s.chronicle.length === 6, 'the story is finished with six entries');
      const sam = s.chronicle.find((c) => c.ch === 6);
      t.expect(sam && sam.harvests === 31 && sam.catches === 5 && sam.heirloom === 'Sam\'s market-day apron', `Sam's entry (${JSON.stringify(sam)})`);
      const rows = await t.page.$$eval('#screen .chron-era', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      t.equal(rows.length, 6, 'six stewards in the finale');
      t.expect(rows[0].includes('17d · $1,240') && !/harvested/.test(rows[0]) && rows[0].includes('Heirloom: Ada\'s flatboat pole'), `an older entry shows its days and earnings and Ada's heirloom (${rows[0]})`);
      t.expect(rows[4].includes('1,234 harvested · 7 caught') && rows[4].includes('Heirloom: June\'s hand-painted stand sign'), `June's row (${rows[4]})`);
      t.expect(rows[5].includes('31 harvested · 5 caught') && rows[5].includes('Heirloom: Sam\'s market-day apron'), `Sam's row (${rows[5]})`);
      const heir = await t.page.$$eval('#screen .chron-heir', (els) => els.map((e) => { const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return r.left - p.left; }));
      t.expect(heir.length === 6 && heir.every((d) => d < 16), `each heirloom sits on its own line under its steward (${heir.map((d) => d.toFixed(0)).join(',')})`);
      await t.shot('w4b05-finale-chronicle');
      await t.checkLayout();
      t.equal(await t.page.$eval('[data-act="cardnext"]', (b) => b.textContent), 'Keep farming', 'the finale still ends with Keep farming');
    },
  },
];
