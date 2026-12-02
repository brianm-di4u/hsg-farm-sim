// W4-B25 (wave 4, WF-6 vision_cohesion).
// W6-S3-07: First harvest's words match its rule (a sale counts like a bin shipment), and every chapter transition card
//   tells the truth about the era turn. W4-B02 (7abba2a) built both: c1-ship reads "Ship or sell 50 crops.", and the
//   Chapter 1-5 closing card hands the farm to the next steward, says the fields lie fallow and what stays, then (with
//   animals in the pen) the 75% livestock settlement; the next chapter's opening card repeats the settlement (W2-B13).
//   These checks pin the words against what the turn really does, chapter by chapter, through the real Sleep and turn
//   the era path: the crops and soil are gone, the pen is empty, the purse rises by exactly the family gift plus the
//   payout the card named, placed fences, chests and sprinklers are still there and a placed hut is not.
// Every check is deterministic: a fixed run seed, a paused clock, nothing random or ambient counted, no fixed waits of
// its own (click() is the shared helper).
import * as D from '../src/js/sim/data.js';
import { chapter, click, freeField } from './helpers.mjs';

const live = (t) => t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovApp.gm.S)));
const TOOLS = ['hoe', 'jug', 'axe', 'pick', 'scythe', 'rod'].map((id) => ({ id }));
const plural = (n, name) => `${n} ${name.toLowerCase()}${n > 1 ? 's' : ''}`;
const dollars = (n) => `$${n.toLocaleString('en-US')}`;

// Set up chapter `ch` mid-chapter: a planted, watered field, two animals in the pen where the era has them, and a placed
// fence, chest, sprinkler and hut. Returns the keys of the placed objects.
async function farmFor(t, ch) {
  await chapter(t, ch, { at: 'farmDoor', money: 5000, setup: { inv: TOOLS } });
  if (D.CHAPTERS[ch].animal) t.equal(await t.game('act', 'buy', 'animal', 2), true, `Ch ${ch}: two ${D.ANIMALS[D.CHAPTERS[ch].animal].name.toLowerCase()}s bought`);
  const tiles = await freeField(t, 3, 20, 8);
  t.expect(tiles.length === 8, `Ch ${ch}: eight free field tiles found`);
  const placed = await t.page.evaluate(([tiles, crop]) => {
    const S = window.__vovApp.gm.S;
    const k = ({ x, y }) => x + ',' + y;
    // four planted, watered tiles
    for (const p of tiles.slice(0, 4)) { S.soil[k(p)] = 2; S.crops[k(p)] = { id: crop, age: 1, h: 0 }; }
    const out = {};
    ['fence', 'chest', 'sprinkler', 'hut'].forEach((t, i) => { const kk = k(tiles[4 + i]); S.objs[kk] = { t, placed: true }; out[t] = kk; });
    return out;
  }, [tiles, Object.keys(D.CROPS).find((c) => D.CROPS[c].ch.includes(ch))]);
  return placed;
}

export const tests = [
  {
    name: 'W6-S3-07 First harvest says ship or sell, and a sale and a bin shipment both count',
    viewports: ['desktop'],
    async run(t) {
      const q = D.QUESTS.find((x) => x.id === 'c1-ship');
      t.equal(q.desc, 'Ship or sell 50 crops.', 'the goal text names both ways');
      await chapter(t, 1, { at: 'tradeCamp', time: 600, setup: { inv: [...TOOLS, { id: 'radish', n: 5 }] } });
      // the shipped page says it too (the Journal's Goals reads the built data, not the source module above)
      await t.game('scene', 'journal');
      const j = await t.page.textContent('#screen');
      t.expect(/First harvest/.test(j) && j.includes('Ship or sell 50 crops.') && !/from the bin/.test(j), 'the Journal reads "Ship or sell 50 crops."');
      await t.game('act', 'closeAll');
      t.equal(await t.game('act', 'sell', 'radish', 2), true, 'two radishes sold at the trade camp');
      t.equal(await t.game('act', 'ship', 'radish', 3), true, 'three radishes put in the shipping bin');
      await t.game('act', 'sleepSkip');
      const s = await t.state();
      t.equal(s.quests.find((x) => x.id === 'c1-ship').progress[0], 5, 'First harvest counts the sale and the overnight shipment (2 + 3)');
    },
  },
  {
    name: 'W6-S3-07 each era turn does what its cards say: fallow fields, the pen settled at 75%, what stays and what retires',
    viewports: ['desktop'],
    async run(t) {
      for (let ch = 1; ch <= 5; ch++) {
        const C = D.CHAPTERS[ch], N = D.CHAPTERS[ch + 1];
        const keys = await farmFor(t, ch);
        const before = await live(t);
        t.expect(Object.keys(before.crops).length === 4 && Object.keys(before.soil).length >= 4, `Ch ${ch}: the field is planted before the turn`);
        const nAnimals = before.animals.length;
        t.equal(nAnimals, C.animal ? 2 : 0, `Ch ${ch}: ${C.animal ? 'two animals' : 'no animals'} in the pen`);

        // The real path: Sleep and turn the era -> morning summary -> closing card.
        await t.game('act', 'completeGoals');
        await t.game('act', 'goto', 'farmDoor', 'up');
        await t.game('act', 'interact');
        await click(t, 'sleepturn');
        await click(t, 'cardnext');
        const closeTxt = await t.page.textContent('#screen');
        t.expect(closeTxt.includes(`Chapter ${ch} closes`), `Ch ${ch}: the closing card is up`);
        t.expect(closeTxt.includes(`In ${N.year} the farm passes to ${N.who}.`), `Ch ${ch}: the card hands the farm to ${N.who} in ${N.year}`);
        t.expect(closeTxt.includes('The fields lie fallow in the years between, so the new steward breaks fresh ground.'), `Ch ${ch}: the card says the fields lie fallow`);
        t.expect(closeTxt.includes('Placed fences, chests and sprinklers stay; huts and stands retire.'), `Ch ${ch}: the card says what stays and what retires`);
        const m = closeTxt.match(/Retiring livestock \((\d+) ([a-z ]+)\) will pass to a neighbor for \$([\d,]+) \(75% estate settlement\) as the era turns\./);
        const entry = D.SHOPS[ch].stock.find(([id]) => id === 'animal');
        const expectPay = entry && nAnimals ? Math.round(nAnimals * entry[1] * 0.75) : 0;
        if (expectPay) {
          t.expect(!!m, `Ch ${ch}: the card carries the livestock line after the handoff`);
          t.expect(m && +m[1] === nAnimals && m[2] === plural(nAnimals, D.ANIMALS[C.animal].name).replace(/^\d+ /, ''), `Ch ${ch}: it counts and names the pen (${m && m[1]} ${m && m[2]})`);
          t.expect(m && closeTxt.indexOf('the farm passes to') < closeTxt.indexOf('Retiring livestock'), `Ch ${ch}: the livestock line follows the handoff`);
        } else t.expect(!m && !/Retiring livestock/.test(closeTxt), `Ch ${ch}: no livestock line with an empty pen`);
        const cardPay = m ? +m[3].replace(/,/g, '') : 0;
        t.equal(cardPay, expectPay, `Ch ${ch}: the card's payout is 75% of the pen's shop value (${dollars(expectPay)})`);

        // The money right before the turn (overnight shipping and rent have already been paid).
        const moneyBefore = (await live(t)).money;
        await click(t, 'cardnext');
        await t.game('act', 'endWipe');
        const after = await live(t);
        t.equal(after.ch, ch + 1, `Ch ${ch}: the era turned to Chapter ${ch + 1}`);
        // What the card said, the turn did.
        t.equal(Object.keys(after.crops).length, 0, `Ch ${ch + 1}: no crop carried over (fallow)`);
        t.equal(Object.keys(after.soil).length, 0, `Ch ${ch + 1}: no tilled or watered soil carried over (fresh ground)`);
        t.equal(after.animals.length, 0, `Ch ${ch + 1}: the old pen is empty`);
        t.equal(after.money - moneyBefore, Math.round(N.startMoney / 2) + cardPay, `Ch ${ch + 1}: the purse rose by the family gift ${dollars(Math.round(N.startMoney / 2))} plus exactly the card's ${dollars(cardPay)}`);
        t.equal(after.lastEstate ? after.lastEstate.payout : 0, cardPay, `Ch ${ch + 1}: the recorded settlement equals the card's figure`);
        for (const k of ['fence', 'chest', 'sprinkler']) t.expect(after.objs[keys[k]] && after.objs[keys[k]].t === k && after.objs[keys[k]].placed, `Ch ${ch + 1}: the placed ${k} stayed`);
        t.expect(!(after.objs[keys.hut] && after.objs[keys.hut].t === 'hut'), `Ch ${ch + 1}: the placed hut retired`);
        // The opening card names the new steward and repeats the same settlement.
        const introTxt = await t.page.textContent('#screen');
        t.expect(introTxt.includes(`Chapter ${ch + 1} · ${N.year}`) && introTxt.includes(`You play ${N.who}.`), `Ch ${ch + 1}: the opening card names ${N.who}`);
        if (cardPay) t.expect(introTxt.includes(`Estate settlement: ${plural(nAnimals, D.ANIMALS[C.animal].name)} retired to a neighbor for ${dollars(cardPay)} (75% of purchase value).`), `Ch ${ch + 1}: the opening card repeats ${dollars(cardPay)}`);
        else t.expect(!/Estate settlement/.test(introTxt), `Ch ${ch + 1}: no settlement line without animals`);
        await t.game('act', 'closeAll');
      }
    },
  },
  {
    name: 'W6-S3-07 the closing and opening cards read whole on a phone and on desktop',
    async run(t) {
      await farmFor(t, 2);
      await t.game('act', 'completeGoals');
      await t.game('act', 'goto', 'farmDoor', 'up');
      await t.game('act', 'interact');
      await click(t, 'sleepturn');
      await click(t, 'cardnext');
      // The handoff and livestock note sits inside the panel, and the panel can scroll it and the button into view.
      const fit = async (re) => t.page.evaluate((src) => {
        const re = new RegExp(src);
        const panel = document.querySelector('#screen .panel');
        const p = [...panel.querySelectorAll('p')].find((x) => re.test(x.textContent));
        const btn = panel.querySelector('[data-act="cardnext"]');
        if (!p || !btn) return { ok: false };
        p.scrollIntoView({ block: 'nearest' });
        const pr = p.getBoundingClientRect(), vr = panel.getBoundingClientRect();
        const pIn = pr.left >= vr.left - 1 && pr.right <= vr.right + 1 && pr.width > 0 && pr.right <= innerWidth + 1;
        btn.scrollIntoView({ block: 'nearest' });
        const br = btn.getBoundingClientRect();
        return { ok: pIn && br.bottom <= innerHeight + 1 && br.top >= 0 && br.right <= innerWidth + 1, h: br.height, overflowX: document.documentElement.scrollWidth > innerWidth };
      }, re.source);
      const c = await fit(/the farm passes to Nora Vale[\s\S]*Retiring livestock \(2 milk cows\)/);
      t.expect(c.ok, 'the closing note (handoff and livestock) and Turn the era are on screen within the panel');
      t.expect(!c.overflowX, 'no sideways scroll on the closing card');
      t.expect(c.h >= 44, `Turn the era is a 44 px target (${c.h})`);
      await t.page.evaluate(() => { document.querySelector('#screen .panel').scrollTop = 0; });
      await t.shot('w4b25-closing-handoff-top');
      await fit(/the farm passes to/);
      await t.shot('w4b25-closing-handoff-note');
      await click(t, 'cardnext');
      await t.game('act', 'endWipe');
      const i = await fit(/Estate settlement: 2 milk cows retired to a neighbor for \$750/);
      t.expect(i.ok, 'the opening card settlement line and Begin are on screen within the panel');
      t.expect(!i.overflowX, 'no sideways scroll on the opening card');
      await t.page.evaluate(() => { document.querySelector('#screen .panel').scrollTop = 0; });
      await t.shot('w4b25-opening-estate-top');
      await fit(/Estate settlement/);
      await t.shot('w4b25-opening-estate-line');
    },
  },
];
