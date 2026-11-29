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
];
