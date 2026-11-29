// W4-B02 (wave 4, WF-1 mechanics_tone_unity).
// W1-S1-18: the hot-spring soak speaks in each era's own setting (SOAK_LINE), fee and +30 energy unchanged.
// Every check here is deterministic: a fixed run seed, a paused clock, no ambient or random state counted.
import { chapter } from './helpers.mjs';

const SOAK_FEE = [0, 0, 0, 5, 10, 15, 35];

export const tests = [
  {
    name: 'W1-S1-18 soak: six eras, six different soak lines, each with its fee and +30 energy',
    viewports: ['desktop'],
    async run(t) {
      const lines = [];
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch, { at: 'soak', money: 100 });
        await t.game('setState', { energy: 40 });
        await t.game('act', 'goto', 'soak', 'up');
        await t.game('act', 'interact');
        const s = await t.state();
        // the toast log keeps the last 8 across chapters: this soak's line is the newest
        const line = s.toasts.filter((x) => /\+30 energy\.$/.test(x)).pop();
        t.expect(!!line, `Ch ${ch}: the soak toast appears (${line})`);
        t.equal(s.energy, 70, `Ch ${ch}: the soak still restores +30 energy`);
        t.equal(s.money, 100 - SOAK_FEE[ch], `Ch ${ch}: the soak still costs $${SOAK_FEE[ch]}`);
        if (SOAK_FEE[ch]) t.expect(line && line.includes(`$${SOAK_FEE[ch]}, +30 energy.`), `Ch ${ch}: the toast names the $${SOAK_FEE[ch]} fee`);
        else t.expect(line && !/\$/.test(line), `Ch ${ch}: a free soak names no fee`);
        t.expect(line && !/^A (long )?hot soak(, \$\d+)?\. \+30 energy\.$/.test(line), `Ch ${ch}: not the old era-agnostic line`);
        t.expect(line && !/\(game( price)?\)|research\//i.test(line), `Ch ${ch}: no meta tags in the live toast (CD-WF1-08)`);
        lines.push(line ? line.replace(/\. (\$\d+, )?\+30 energy\.$/, '') : '');
      }
      t.equal(new Set(lines).size, 6, `six distinct era soak lines (${lines.join(' | ')})`);
      t.expect(/hillside/.test(lines[0]) && /plank bathhouses/.test(lines[1]) && /Row/.test(lines[2]) && /restored|new lives/.test(lines[5]), 'the lines follow the eras: hillside pool, plank bathhouses, the Row, the springs today');
    },
  },
  {
    name: 'W1-S1-17 First harvest says ship or sell, and the closing card hands the farm to the next steward',
    viewports: ['desktop'],
    async run(t) {
      // The goal's words match its rule: a sale at the trade camp counts like a bin shipment.
      await chapter(t, 1, { at: 'tradeCamp', time: 600, setup: { inv: [{ id: 'hoe' }, { id: 'radish', n: 4 }] } });
      await t.game('scene', 'journal');
      const j = await t.page.textContent('#screen');
      t.expect(/First harvest/.test(j) && /Ship or sell 50 crops\./.test(j), 'the journal reads "Ship or sell 50 crops."');
      t.expect(!/from the bin by the cabin/.test(j), 'the old bin-only wording is gone');
      await t.game('act', 'closeAll');
      t.equal(await t.game('act', 'sell', 'radish', 4), true, 'four radishes sold at the trade camp');
      const q = (await t.state()).quests.find((x) => x.id === 'c1-ship');
      t.equal(q.progress[0], 4, 'the sale counts toward First harvest');

      // Closing cards of Chapters 1-5 carry the handoff note; Chapter 6 (the finale) does not.
      const NEXT = { 1: [1871, 'Caleb Vale'], 2: [1886, 'Nora Vale'], 3: [1931, 'Ray Vale'], 4: [1955, 'June Vale'], 5: [2026, 'Sam Vale'] };
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch);
        await t.game('act', 'closingCard');
        const txt = await t.page.textContent('#screen');
        if (ch < 6) {
          const [yr, who] = NEXT[ch];
          t.expect(txt.includes(`In ${yr} the farm passes to ${who}.`), `Ch ${ch}: the card names the next steward (${who}, ${yr})`);
          t.expect(/fields lie fallow/.test(txt) && /huts and stands retire/.test(txt), `Ch ${ch}: it says the fields lie fallow and what stays`);
          t.expect(!/Retiring livestock/.test(txt), `Ch ${ch}: no livestock line without animals`);
        } else t.expect(!/the farm passes to/.test(txt), 'Ch 6: the finale card has no handoff');
        await t.game('act', 'closeAll');
      }
      // With animals in the pen the note adds the 75% livestock settlement after the handoff.
      await chapter(t, 2, { at: 'farmDoor', money: 1500 });
      await t.game('act', 'buy', 'animal', 2);
      t.equal((await t.state()).animals, 2, 'two cows bought');
      await t.game('act', 'closingCard');
      const txt = await t.page.textContent('#screen');
      t.expect(/In 1886 the farm passes to Nora Vale\..*Retiring livestock \(2 milk cows\) will pass to a neighbor for \$750 \(75% estate settlement\)/s.test(txt), 'Ch 2 with two cows: handoff, then the livestock settlement');
      await t.shot('w4b02-closing-handoff');
    },
  },
];
