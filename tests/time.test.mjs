import { chapter, click, freeField } from './helpers.mjs';

export const tests = [
  {
    name: 'night, sleep and collapse',
    async run(t) {
      await chapter(t, 2, { at: 'town' });
      await t.game('setState', { time: 1150 });
      await t.shot('18-dusk');
      await t.game('setState', { time: 1320 });
      let s = await t.state();
      t.equal(s.clock, '22:00', 'clock reads 22:00');
      await t.shot('19-night');
      // Bed from the farmhouse door.
      await t.game('act', 'goto', 'farmDoor', 'up');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.modal, 'bed', 'bed prompt at the door');
      await click(t, 'sleep');
      s = await t.state();
      t.equal(s.modal, 'summary', 'morning summary after sleeping');
      t.equal(s.clock, '06:00', 'new day starts at 06:00');
      t.equal(s.day, 1, 'day advanced');
      t.equal(s.energy, 100, 'energy restored');
      await t.shot('20-summary');
      await t.checkLayout();
      await click(t, 'cardnext');
      // Collapse at 02:00.
      await t.game('setState', { time: 1558, money: 500 });
      await t.game('step', 40);
      s = await t.state();
      t.equal(s.day, 2, 'collapsing ends the day');
      t.expect(s.summary.passOut, 'summary marks the collapse');
      t.equal(s.money, 450, 'lost 10% of cash');
      t.equal(s.energy, 60, 'woke tired');
    },
  },
  {
    name: 'clock speed and modal pause',
    async run(t) {
      await chapter(t, 1);
      await t.game('step', 15 * 60);
      let s = await t.state();
      t.equal(s.clock, '07:00', 'one game hour = 900 ticks (15 s)');
      await t.game('scene', 'journal');
      await t.game('step', 300);
      s = await t.state();
      t.equal(s.clock, '07:00', 'clock stops while a panel is open');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'weather',
    async run(t) {
      await chapter(t, 1);
      // Deterministic: the same seed gives the same weather sequence.
      const seq = async () => { await t.seed(11); await t.game('scene', { era: 1 }); const w = []; for (let i = 0; i < 12; i++) { await t.game('act', 'sleepSkip'); w.push((await t.state()).weather); } return w.join(','); };
      const a = await seq(), b = await seq();
      t.equal(a, b, 'weather is deterministic for a seed');
      t.expect(/rain/.test(a), `rain occurs in 12 spring/summer days (${a})`);
      // Rain waters tilled soil.
      await t.game('setState', { soil: { '5,20': 1 }, weather: 'clear' });
      let s;
      for (let i = 0; i < 20; i++) { await t.game('setState', { soil: { '5,20': 1 } }); await t.game('act', 'sleepSkip'); s = await t.state(); if (s.weather === 'rain') break; }
      t.equal(s.weather, 'rain', 'found a rainy day');
      if (s.soil['5,20']) t.equal(s.soil['5,20'], 2, 'rain watered the soil');
      await t.game('act', 'goto', 'field');
      await t.shot('21-rain');
      await t.game('setState', { weather: 'snow', day: 22 });
      await t.shot('22-snow');
      await t.game('setState', { weather: 'fog', day: 3, time: 400 });
      await t.shot('23-fog');
    },
  },
  {
    name: 'energy',
    async run(t) {
      await chapter(t, 1, { at: 'field' });
      const [f] = await freeField(t);
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('setState', { energy: 1 });
      await t.game('act', 'select', 0);
      await t.game('act', 'use');
      let s = await t.state();
      t.expect(s.toasts.some((x) => /Too tired/.test(x)), 'tools refuse at low energy');
      t.equal(s.energy, 1, 'no energy spent');
      // Low energy slows walking.
      await t.game('setState', { energy: 10 });
      const x0 = s.player.x;
      await t.page.keyboard.down('ArrowRight'); await t.game('step', 20); await t.page.keyboard.up('ArrowRight');
      s = await t.state();
      const slow = s.player.x - x0;
      await t.game('setState', { energy: 100, player: { tx: 11, ty: 22 } });
      const s2 = await t.state();
      await t.page.keyboard.down('ArrowRight'); await t.game('step', 20); await t.page.keyboard.up('ArrowRight');
      const fast = (await t.state()).player.x - s2.player.x;
      t.expect(slow < fast * 0.8, `slower when tired (${slow.toFixed(2)} vs ${fast.toFixed(2)})`);
      // Food and soaks restore.
      await t.game('setState', { energy: 20, inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'hickory', n: 2 }] });
      await t.game('act', 'eat', 'hickory');
      s = await t.state();
      t.equal(s.energy, 30, 'hickory nuts +10 energy');
      await t.game('act', 'goto', 'soak', 'up');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.energy, 60, 'hot soak +30 energy');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.energy, 60, 'one soak a day');
      await t.game('setState', { energy: 12 });
      await t.game('act', 'goto', 'field');
      await t.shot('24-low-energy');
    },
  },
  {
    name: 'soakDay tracks totalDays and does not leak across chapters',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      // Advance to Ch 1 Day 2 (totalDays = 2) and soak at the hot pool.
      await t.game('act', 'sleepSkip');
      await t.game('act', 'sleepSkip');
      await t.game('setState', { energy: 40 });
      await t.game('act', 'goto', 'soak', 'up');
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.day, 2, 'Ch 1 day is 2');
      t.equal(s.totalDays, 2, 'totalDays is 2');
      t.equal(s.energy, 70, 'Ch 1 Day 2 soak restores +30 energy');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.energy, 70, 'second soak on same day still blocked');

      // Turn to Ch 2 and reach matching per-chapter day = 2 (totalDays = 4).
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await t.game('act', 'endWipe');
      await t.game('act', 'closeAll');
      await t.game('act', 'sleepSkip');
      await t.game('act', 'sleepSkip');
      await t.game('setState', { energy: 40 });
      await t.game('act', 'goto', 'soak', 'up');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.ch, 2, 'in Chapter 2');
      t.equal(s.day, 2, 'matching per-chapter day = 2');
      t.equal(s.totalDays, 4, 'totalDays = 4 differs from Ch 1 soak day');
      t.equal(s.energy, 70, 'soaking on Ch 2 Day 2 succeeds instead of being blocked by Ch 1 Day 2');
    },
  },
  {
    name: 'snow-day blocking tufts stay visible and walk-through ghost scatter is purged',
    viewports: ['desktop'],
    async run(t) {
      // 1. Snow-day blocking tuft inside FIELD renders visibly (frost-dusted dry tuft) while blocking canTill().
      await chapter(t, 2, { at: 'field', day: 22, weather: 'snow', time: 600 });
      await t.waitForStable();
      await t.page.evaluate(() => {
        const S = window.__vovApp.gm.S;
        delete S.objs['10,20'];
        delete S.soil['10,20'];
        delete S.crops['10,20'];
        S.objs['10,20'] = { t: 'tuft' };
      });
      await t.game('act', 'teleport', 10, 19, 'down');
      await t.game('act', 'render');
      await t.shot('22b-snow-tuft');
      // Hoeing the tuft still refuses cleanly.
      await t.game('act', 'select', 0);
      await t.game('act', 'use');
      let s = await t.state();
      t.expect(s.toasts.some((x) => /Clear the grass with the scythe first/.test(x)), 'snow-day tuft still blocks canTill()');
      // Inspect rendered pixels at (10,20) before and after scything: frost-dusted dry tuft must have clear dark contrast on white snow.
      const countDark = () => t.page.evaluate(() => {
        const R = window.__vovScene.R, u = R.u;
        const x0 = Math.round((10 - R.cam.x) * u), y0 = Math.round((20 - R.cam.y) * u);
        const d = R.ctx.getImageData(x0 + 2, y0 + 2, u - 4, u - 4).data;
        let dark = 0;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (lum < 155) dark++;
        }
        return dark;
      });
      const darkWithTuft = await countDark();
      t.expect(darkWithTuft >= 40, `snow-day blocking tuft renders visible contrast pixels on white snow (${darkWithTuft})`);
      await t.game('act', 'selectItem', 'scythe');
      await t.game('act', 'use');
      await t.game('act', 'render');
      const darkAfterScythe = await countDark();
      t.expect(darkAfterScythe < darkWithTuft - 30, `scything clears the snow-day tuft pixels (${darkWithTuft} -> ${darkAfterScythe})`);
      // Zero scatter props on snow days.
      const snowScatter = await t.page.evaluate(() => window.__vovScene.R.lastScatter || []);
      t.equal(snowScatter.length, 0, 'zero walk-through scatter props render on snow days');

      // 2. Clear Spring farm & Ch 4 lake shore: zero ghost stumps/rocks/logs/yard tools/rowboats/flowers/bushes in scatter().
      const banned = new Set(['deco-stump', 'deco-rocks', 'deco-logs', 'deco-barrow', 'deco-plow', 'deco-milkcans', 'deco-rowboat', 'deco-flowers', 'deco-bush']);
      for (const [ch, at, tx, ty] of [[1, 'farmDoor', 10, 18], [1, 'field', 14, 24], [1, 'farmGate', 18, 13], [4, 'lake', 28, 32]]) {
        await chapter(t, ch, { at, day: 2, weather: 'clear', time: 600 });
        await t.waitForStable();
        await t.game('act', 'teleport', tx, ty, 'down');
        await t.game('act', 'render');
        const sc = await t.page.evaluate(() => window.__vovScene.R.lastScatter || []);
        const badNames = sc.filter((e) => banned.has(e.name));
        const inField = sc.filter((e) => e.x >= 1 && e.x <= 21 && e.y >= 14 && e.y <= 32);
        const withShadow = sc.filter((e) => e.sh);
        t.equal(badNames.length, 0, `Ch ${ch} (${tx},${ty}): zero ghost scatter props (${badNames.map((e) => e.name).join(',')})`);
        t.equal(inField.length, 0, `Ch ${ch} (${tx},${ty}): zero scatter props inside FIELD + 1-tile apron`);
        t.equal(withShadow.length, 0, `Ch ${ch} (${tx},${ty}): zero cast shadows on non-blocking scatter`);
      }
    },
  },
];
