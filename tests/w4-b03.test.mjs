// W4-B03 (wave 4, WF-1 opposition_pacing).
// W1-S3-07: the HUD shows how far into its 7-day season the day is (Day X/7, a last-day flag) while sim.dateLabel()
// stays as it was, and a gentle, non-blocking bedtime nudge toast fires once at 23:00, before the 01:00 warning and
// the 02:00 collapse.
// Every check here is deterministic: a fixed run seed, a paused clock stepped tick by tick, and only the bedtime
// toasts are counted (no ambient or random state). The toast log is emptied before each counted window, so the
// 8-entry state slice can never push a nudge out of view.
import { chapter } from './helpers.mjs';

const NUDGE = /^It's 23:00\. Time to start for home: the day ends at 02:00\.$/;
const nudges = (s) => s.toasts.filter((x) => /23:00/.test(x)).length;
const clearToasts = (t) => t.page.evaluate(() => { window.__vovApp.toastLog.length = 0; });

export const tests = [
  {
    name: 'W1-S3-07 season progress in the HUD and one non-blocking 23:00 bedtime nudge in every chapter',
    viewports: ['desktop'],
    async run(t) {
      // 1. The HUD date counts the season's days; sim.dateLabel() is unchanged.
      await chapter(t, 1);
      await t.game('setState', { day: 4 });
      await t.game('step', 1);
      let s = await t.state();
      const d5 = (await t.page.textContent('#h-date')).trim();
      t.expect(/^Spring 5\/7, 1807$/.test(d5), `Day 5 reads "Spring 5/7, 1807" in the HUD (${d5})`);
      t.equal(s.date, 'Spring 5, 1807', 'sim.dateLabel() still reads "Spring 5, 1807"');
      await t.game('setState', { day: 6 });
      await t.game('step', 1);
      const d7 = await t.page.textContent('#h-date');
      t.expect(/Spring 7\/7/.test(d7) && /Last day/.test(d7), `Day 7 carries the last-day flag (${d7})`);

      // 2. The 23:00 nudge, chapter by chapter.
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch, { time: 1379 });
        await clearToasts(t);
        s = await t.state();
        const before = nudges(s);
        t.equal(before, 0, `Ch ${ch}: the counted window starts empty`);
        t.equal(s.clock, '22:59', `Ch ${ch}: the day starts the check at 22:59`);
        // 14 ticks: still 22:59, no nudge yet
        await t.game('step', 14);
        s = await t.state();
        t.equal(nudges(s), before, `Ch ${ch}: no nudge before 23:00`);
        // The 15th tick turns the clock to 23:00. The step and a hold on the nudge's 2.8 s dismiss timer run in one
        // page call, so a slow shared machine can't let the toast leave before the DOM checks and the screenshot.
        await t.page.evaluate(() => {
          window.__game.step(1);
          const n = [...document.querySelectorAll('#toasts .toast')].find((e) => /23:00/.test(e.textContent));
          if (n) clearTimeout(n._t);
        });
        s = await t.state();
        t.equal(s.clock, '23:00', `Ch ${ch}: the clock reads 23:00`);
        t.equal(nudges(s), before + 1, `Ch ${ch}: exactly one bedtime nudge at 23:00`);
        const line = s.toasts[s.toasts.length - 1];
        t.expect(NUDGE.test(line), `Ch ${ch}: the nudge reads as written (${line})`);
        t.expect(!/\(game( price)?\)|research\//i.test(line), `Ch ${ch}: no meta tags in the live toast (CD-WF1-08)`);
        // Non-blocking: no modal opens, the scene stays in play and the clock keeps running.
        t.equal(s.modal, null, `Ch ${ch}: the nudge opens no modal`);
        t.equal(s.scene, 'game', `Ch ${ch}: play goes on`);
        if (ch === 1) {
          const el = await t.page.evaluate(() => {
            const n = [...document.querySelectorAll('#toasts .toast')].find((e) => /23:00/.test(e.textContent));
            return n ? { cls: n.className, focus: document.activeElement === n } : null;
          });
          t.expect(!!el, 'the nudge shows in the toast stack');
          t.expect(el && /\binfo\b/.test(el.cls) && !/\bwarn\b/.test(el.cls), `the nudge is a gentle info toast, not the 01:00 warning style (${el && el.cls})`);
          t.expect(el && !el.focus, 'the nudge takes no focus');
          // Wait on state, not time: the drop-in animation has finished on the nudge before the screenshot.
          await t.page.waitForFunction(() => {
            const n = [...document.querySelectorAll('#toasts .toast')].find((e) => /23:00/.test(e.textContent));
            return n && n.getAnimations().every((a) => a.playState === 'finished');
          });
          await t.shot('w4-b03-bedtime-nudge');
        }
        // Five more game minutes: the clock runs on and the nudge does not repeat.
        await t.game('step', 75);
        s = await t.state();
        t.equal(s.clock, '23:05', `Ch ${ch}: the clock keeps running after the nudge`);
        t.equal(nudges(s), before + 1, `Ch ${ch}: the nudge fires once, not every minute`);
      }

      // 3. The 01:00 warning is still its own, separate message.
      await chapter(t, 1, { time: 1499 });
      await clearToasts(t);
      const atLate = nudges(await t.state());
      await t.game('step', 15);
      s = await t.state();
      t.equal(s.clock, '01:00', 'the clock reaches 01:00');
      t.expect(/^It's 01:00\. Head home to bed before 02:00, or you'll collapse\.$/.test(s.toasts[s.toasts.length - 1]), 'the 01:00 warning is unchanged');
      t.equal(nudges(s), atLate, 'no 23:00 nudge is added at 01:00');
    },
  },
];
