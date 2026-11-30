// W4-B05 (wave 4, WF-1 emergent_systems).
// W1-S4-08: a steam-fog day gives the soak +10 energy (+40 in all) and each fishing water 2 more ripples; acorns go in
// the trough 1 for 1 like hay and feed; every Crafting row says what its recipe does.
// Every check here is deterministic: fixed run seeds, a paused clock, and only the state under test is counted (the
// ripple sets come from the day's own seeded stream, and nothing ambient feeds them).
import * as D from '../src/js/sim/data.js';
import { chapter, click } from './helpers.mjs';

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
];
