// W4-B04 (wave 4, WF-1 vision_pillars).
// W1-S4-07: Chapter 6's starter kit carries the drip line Sam's intro promises, and Marcus's Market day (c6-market)
// takes the farm's artisan goods (preserves, goat cheese, picnic lunches, tea) 1:1 alongside crops.
// Every check is deterministic: a fixed run seed, a paused clock, and pack contents set by the test.
import { chapter, click } from './helpers.mjs';

const ARTISAN = ['preserves', 'cheese', 'picnic', 'tea'];
const market = (s) => s.quests.find((q) => q.id === 'c6-market');
const n = (s, id) => s.inv.filter((i) => i.id === id).reduce((a, i) => a + i.n, 0);

export const tests = [
  {
    name: 'W1-S4-07 Chapter 6 starts with a drip line that waters its 8 neighbours, by Chapter Select and by the story turn',
    viewports: ['desktop'],
    async run(t) {
      // 1. Chapter Select / a fresh Chapter 6: the kit is the seeds plus one drip line.
      await chapter(t, 6, { weather: 'clear' });
      let s = await t.state();
      t.equal(n(s, 'drip'), 1, 'the Chapter 6 kit holds 1 drip line');
      t.equal(n(s, 'seed:hops'), 4, 'the kit still holds 4 hops seeds');
      t.equal(n(s, 'seed:wheat'), 10, 'the kit still holds 10 wheat seeds');
      // 2. It places like any drip line and waters the 8 tiles around it the next morning.
      const spot = await t.page.evaluate(() => {
        const S = window.__vovApp.gm.S, free = (x, y) => { const k = x + ',' + y; return !S.objs[k] && !S.crops[k] && !S.soil[k] && !window.__game.act('blocked', x, y); };
        for (let y = 18; y <= 28; y++) for (let x = 5; x <= 17; x++) {
          let ok = true;
          for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 2 && ok; dx++) ok = free(x + dx, y + dy);
          if (ok) return { x, y };
        }
        return null;
      });
      t.expect(!!spot, 'found a clear 5x5 patch in the field');
      await t.game('act', 'teleport', spot.x, spot.y - 1, 'down');
      await t.game('act', 'selectItem', 'drip');
      await t.game('act', 'use');
      const placed = await t.page.evaluate(([x, y]) => { const o = window.__vovApp.gm.S.objs[x + ',' + y]; return o ? o.t + (o.placed ? ':placed' : '') : null; }, [spot.x, spot.y]);
      t.equal(placed, 'drip:placed', `the kit's drip line is placed at (${spot.x},${spot.y})`);
      s = await t.state();
      t.equal(n(s, 'drip'), 0, 'placing it uses the kit drip line');
      // Dry, tilled soil all round it (ring 1) and two steps out (ring 2), then a dry morning.
      const ring = (r) => { const out = []; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) out.push((spot.x + dx) + ',' + (spot.y + dy)); return out; };
      await t.page.evaluate(([a, b]) => { const S = window.__vovApp.gm.S; for (const k of [...a, ...b]) S.soil[k] = 1; }, [ring(1), ring(2)]);
      // Bare tilled soil can revert overnight (15% a tile, seeded), so only tiles still tilled in the morning are counted.
      const wet = async () => t.page.evaluate(([a, b]) => { const S = window.__vovApp.gm.S, till = (l) => l.filter((k) => S.soil[k]); return { weather: S.weather, t1: till(a).length, r1: a.filter((k) => S.soil[k] === 2).length, t2: till(b).length, r2: b.filter((k) => S.soil[k] === 2).length }; }, [ring(1), ring(2)]);
      // Sleep until a dry morning (rain and snow wet every tile, which would prove nothing); the run seed is fixed.
      let w = { weather: 'rain' };
      for (let i = 0; i < 8 && (w.weather === 'rain' || w.weather === 'snow'); i++) {
        await t.page.evaluate(([a, b]) => { const S = window.__vovApp.gm.S; for (const k of [...a, ...b]) S.soil[k] = 1; }, [ring(1), ring(2)]);
        await t.game('act', 'sleepSkip');
        w = await wet();
      }
      t.expect(w.weather !== 'rain' && w.weather !== 'snow', `a dry morning came (${w.weather})`);
      t.expect(w.t1 >= 4 && w.t2 >= 8, `enough tilled tiles are left to judge (${w.t1}/8 beside it, ${w.t2}/16 two out)`);
      t.equal(w.r1, w.t1, `the drip line waters every tilled tile of the 8 around it (${w.r1}/${w.t1})`);
      t.equal(w.r2, 0, 'and nothing two tiles out');

      // 3. The story turn from Chapter 5 hands Sam the same drip line (pack or chest).
      await chapter(t, 5);
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await t.game('act', 'endWipe');
      await t.game('act', 'closeAll');
      s = await t.state();
      t.equal(s.ch, 6, 'turned into Chapter 6');
      const chest = await t.page.evaluate(() => window.__vovApp.gm.S.chest.filter(Boolean).filter((i) => i.id === 'drip').reduce((a, i) => a + i.n, 0));
      t.equal(n(s, 'drip') + chest, 1, 'the story arrival carries the kit drip line');
    },
  },
  {
    name: 'W1-S4-07 Market day takes preserves, goat cheese, picnic lunches and tea 1:1 alongside crops, and nothing else',
    viewports: ['desktop'],
    async run(t) {
      const give = async (inv) => {
        await chapter(t, 6, { at: 'market', time: 600 });
        await t.game('setState', { inv: [{ id: 'hoe' }, ...inv] });
        await t.game('act', 'talk', 'marcus');
        const s = await t.state();
        await t.game('act', 'closeAll');
        return s;
      };
      // The journal says what counts.
      await chapter(t, 6);
      await t.game('scene', 'journal');
      const jt = await t.page.textContent('#screen');
      t.expect(/Bring Marcus 20 crops or homemade goods \(preserves, goat cheese, picnic lunches, tea\) for the market stand\./.test(jt), 'the journal names the homemade goods Market day takes');
      await t.game('act', 'closeAll');
      let s;
      // 12 crops + 8 artisan goods = 20: delivered, and every one of them is taken.
      const mix = [{ id: 'heirloom', n: 12 }, { id: 'preserves', n: 3 }, { id: 'cheese', n: 2 }, { id: 'picnic', n: 1 }, { id: 'tea', n: 2 }];
      s = await give(mix);
      t.expect(market(s).done, '12 crops + 3 preserves + 2 cheese + 1 picnic + 2 tea complete Market day');
      t.expect(['heirloom', ...ARTISAN].every((id) => n(s, id) === 0), 'all 20 are handed over, one for one');
      // Artisan goods alone count too.
      s = await give([{ id: 'preserves', n: 8 }, { id: 'cheese', n: 4 }, { id: 'picnic', n: 3 }, { id: 'tea', n: 5 }]);
      t.expect(market(s).done, '20 artisan goods alone complete Market day');
      // 19 is not 20, and other goods (eggs, cornmeal, fish, forage, goat milk) do not count.
      s = await give([{ id: 'heirloom', n: 10 }, { id: 'preserves', n: 9 }, { id: 'egg', n: 5 }, { id: 'cornmeal', n: 5 }, { id: 'bass', n: 5 }, { id: 'greens', n: 5 }, { id: 'goatmilk', n: 5 }]);
      t.expect(!market(s).done, '19 crops and artisan goods plus eggs, cornmeal, fish, forage and goat milk do not complete it');
      t.equal(n(s, 'heirloom') + n(s, 'preserves'), 19, 'nothing is taken when the count falls short');
      // The tracker counts them the same way.
      await chapter(t, 6, { at: 'market', time: 600 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'tulip', n: 5 }, { id: 'preserves', n: 4 }, { id: 'tea', n: 1 }, { id: 'egg', n: 9 }] });
      s = await t.state();
      t.equal(JSON.stringify(market(s).progress), '[10,20]', 'the Market day tracker counts 5 tulips + 4 preserves + 1 tea (not the 9 eggs) as 10 of 20');
    },
  },
  {
    name: 'W1-S4-07 the bin tags artisan goods for Market day and Keep holds back only the crops still needed',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 6);
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'heirloom', n: 20 }, { id: 'preserves', n: 5 }] });
      await t.game('act', 'goto', 'bin', 'up');
      await t.game('act', 'interact');
      const html = await t.page.innerHTML('#screen');
      t.expect(/Preserves ×5\s*<span class="tag">Quest<\/span>/.test(html), 'the bin tags preserves as a Market day item');
      t.equal(await t.page.getAttribute('[data-act="keepquest"]', 'aria-pressed'), 'true', 'Keep delivery-quest items is on (ruling 7)');
      await click(t, 'shipall');
      const s = await t.state();
      t.equal(n(s, 'heirloom'), 15, 'Keep holds back 15 crops: the 5 preserves already count toward the 20');
      t.equal(s.bin.find((b) => b.id === 'heirloom')?.n, 5, 'the 5 spare heirlooms ship');
      t.equal(n(s, 'preserves'), 5, 'Ship produce leaves the preserves in the pack');
      await t.game('act', 'closeAll');
    },
  },
];
