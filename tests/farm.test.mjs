import { chapter, freeField } from './helpers.mjs';

// Stand above tile (x, y) facing down, so the target is (x, y).
const standAbove = (t, x, y) => t.game('act', 'teleport', x, y - 1, 'down');

export const tests = [
  {
    name: 'tilling rules',
    async run(t) {
      await chapter(t, 1);
      const [f] = await freeField(t);
      await standAbove(t, f.x, f.y);
      await t.game('act', 'select', 0);
      let s = await t.state();
      t.equal(s.selItem, 'hoe', 'hoe selected');
      const e0 = s.energy;
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.soil[f.x + ',' + f.y], 1, 'field tile tilled');
      t.equal(s.energy, e0 - 2, 'hoe costs 2 energy');
      await t.game('act', 'teleport', 6, 12, 'down'); // facing the path at y = 13
      await t.game('act', 'use');
      s = await t.state();
      t.expect(!s.soil['6,13'], 'path is not tillable');
      await t.game('act', 'teleport', 21, 18, 'right'); // facing the creek
      await t.game('act', 'use');
      s = await t.state();
      t.expect(!s.soil['22,18'], 'water is not tillable');
      await standAbove(t, f.x, f.y);
      await t.shot('12-tilled');
    },
  },
  {
    name: 'plant and water',
    async run(t) {
      await chapter(t, 1);
      const fs = await freeField(t, 3, 16, 3);
      for (const f of fs) { await standAbove(t, f.x, f.y); await t.game('act', 'select', 0); await t.game('act', 'use'); }
      const f = fs[0];
      await standAbove(t, f.x, f.y);
      await t.game('act', 'selectItem', 'seed:radish');
      await t.game('act', 'use');
      let s = await t.state();
      t.equal(s.crops.length, 1, 'one crop planted');
      t.equal(s.crops[0].id, 'radish', 'radish planted');
      await t.game('act', 'select', 1);
      const jug = s.jug;
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.soil[f.x + ',' + f.y], 2, 'watered');
      t.equal(s.jug, jug - 1, 'jug used one water');
      // Corn in fall fails (season rule).
      await t.game('setState', { day: 15 });
      await standAbove(t, fs[1].x, fs[1].y);
      await t.game('act', 'selectItem', 'seed:corn');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.crops.length, 1, 'corn refused in fall');
      t.expect(s.toasts.some((x) => /won't grow in Fall/.test(x)), 'toast explains the season');
      await t.game('setState', { day: 0 });
      // Refill the jug at the creek.
      await t.game('setState', { jug: 0 });
      await t.game('act', 'teleport', 21, 18, 'right');
      await t.game('act', 'select', 1);
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.jug, 12, 'jug refilled at the creek');
      await standAbove(t, f.x, f.y);
      await t.shot('13-planted-watered');
    },
  },
  {
    name: 'growth and harvest',
    async run(t) {
      await chapter(t, 1);
      const fs = await freeField(t, 3, 17, 6);
      const crops = fs.map((f, i) => ({ x: f.x, y: f.y, id: i < 3 ? 'radish' : 'beans', age: 0, watered: true }));
      await t.game('setState', { crops });
      for (let d = 0; d < 4; d++) {
        const st = await t.state();
        const soil = {}; for (const c of st.crops) soil[c.x + ',' + c.y] = 2;
        await t.game('setState', { soil });
        if (d === 1) { await standAbove(t, fs[0].x, fs[0].y); await t.shot('14-growing'); }
        await t.game('act', 'sleepSkip');
      }
      let s = await t.state();
      const rad = s.crops.filter((c) => c.id === 'radish');
      const beans = s.crops.filter((c) => c.id === 'beans');
      t.expect(rad.every((c) => c.ripe), 'radishes ripe after 3 watered days');
      t.expect(beans.every((c) => c.ripe), 'beans ripe after 4 watered days');
      await standAbove(t, fs[0].x, fs[0].y);
      await t.shot('15-ripe');
      await t.game('act', 'select', 7);
      await t.game('act', 'use');
      s = await t.state();
      t.expect(s.inv.some((i) => i.id === 'radish'), 'radish harvested into the pack');
      t.expect(!s.crops.some((c) => c.x === fs[0].x && c.y === fs[0].y), 'radish removed (no regrow)');
      await standAbove(t, fs[3].x, fs[3].y);
      await t.game('act', 'use');
      s = await t.state();
      const b = s.crops.find((c) => c.x === fs[3].x && c.y === fs[3].y);
      t.expect(b && !b.ripe && b.age === 2, 'beans regrow (age set back to 2)');
      await t.shot('16-harvested');
      // Unwatered crops don't grow.
      const age = s.crops.find((c) => c.id === 'radish').age;
      await t.game('setState', { soil: Object.fromEntries(s.crops.map((c) => [c.x + ',' + c.y, 1])), weather: 'clear' });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      if (s.weather !== 'rain') t.expect(s.crops.find((c) => c.id === 'radish').age === age, 'dry crops did not grow');
    },
  },
  {
    name: 'seasons and wilting',
    async run(t) {
      await chapter(t, 1);
      const fs = await freeField(t, 3, 18, 3);
      await t.game('setState', { day: 6, crops: [{ ...fs[0], id: 'radish', age: 1 }, { ...fs[1], id: 'corn', age: 2 }, { ...fs[2], id: 'beans', age: 1 }] });
      await t.game('act', 'sleepSkip');
      let s = await t.state();
      t.equal(s.season, 'su', 'summer after 7 spring days');
      t.expect(s.crops.find((c) => c.id === 'radish').dead, 'radish (spring/fall) wilted in summer');
      t.expect(!s.crops.find((c) => c.id === 'corn').dead, 'corn (spring/summer) survives');
      t.equal(s.summary.wilted, 1, 'summary counts the wilted crop');
      await standAbove(t, fs[0].x, fs[0].y);
      await t.shot('17-wilted');
      await t.game('act', 'selectItem', 'scythe');
      await t.game('act', 'use');
      s = await t.state();
      t.expect(!s.crops.some((c) => c.dead), 'scythe clears the dead crop');
      await t.game('setState', { day: 27 });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.year, 1808, 'the year advances after 28 days');
      t.equal(s.date, 'Spring 1, 1808', 'date wraps to spring');
    },
  },
  {
    name: 'seasonal crop windows, winter cabbage, and wilt warnings',
    async run(t) {
      // 1. Shop & plant wilt warnings on Spring Day 5 (day=4, 2 growth nights left before Summer).
      await chapter(t, 1, { at: 'tradeCamp', time: 540, day: 4 });
      await t.game('act', 'face', 'up');
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.modal, 'shop', 'trade camp shop opens on Spring Day 5');
      const shopText = await t.page.textContent('#screen');
      t.expect(/Wilt risk/.test(shopText) && /Won't ripen before Summer/.test(shopText), 'shop warns about radish wilting before Summer');
      await t.shot('07c-shop-wilt-warn');
      await t.checkLayout();
      await t.game('act', 'closeAll');
      // Planting radish on Spring Day 5 warns; planting corn (sp/su) does not.
      const fs = await freeField(t, 3, 18, 2);
      for (const f of fs) { await standAbove(t, f.x, f.y); await t.game('act', 'select', 0); await t.game('act', 'use'); }
      await standAbove(t, fs[0].x, fs[0].y);
      await t.game('act', 'selectItem', 'seed:corn');
      await t.game('act', 'use');
      s = await t.state();
      t.expect(!s.toasts.some((x) => /will wilt before ripening/.test(x)), 'corn (sp/su) planted on Spring Day 5 gives no wilt warning');
      await standAbove(t, fs[1].x, fs[1].y);
      await t.game('act', 'selectItem', 'seed:radish');
      await t.game('act', 'use');
      s = await t.state();
      t.expect(s.toasts.some((x) => /will wilt before ripening/.test(x)), 'radish planted on Spring Day 5 emits wilt warning');

      // 2. Ch 2 Winter cabbage grows cleanly in Winter.
      await chapter(t, 2, { day: 21 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'seed:cabbage', n: 2 }] });
      const [wf] = await freeField(t, 4, 18, 1);
      await standAbove(t, wf.x, wf.y);
      await t.game('act', 'select', 0);
      await t.game('act', 'use');
      await t.game('act', 'selectItem', 'seed:cabbage');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.season, 'wi', 'chapter 2 day 21 is Winter');
      t.expect(s.crops.some((c) => c.id === 'cabbage' && !c.dead), 'cabbage plants cleanly in Chapter 2 Winter');

      // 3. Ch 5 watermelon (5 days, su/fa) ripens in 5 days and survives into Fall.
      await chapter(t, 5, { day: 12 });
      const [mf] = await freeField(t, 4, 18, 1);
      await t.game('setState', { crops: [{ ...mf, id: 'watermelon', age: 4, watered: true }] });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.expect(s.crops.find((c) => c.id === 'watermelon')?.ripe, 'watermelon ripens in 5 watered days');
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.season, 'fa', 'advanced into Fall');
      t.expect(!s.crops.find((c) => c.id === 'watermelon')?.dead, 'watermelon survives transition into Fall');

      // 4. Ch 6 blueberry (5 days, sp/su) planted Summer Day 1 ripens before Fall wilt.
      await chapter(t, 6, { day: 7 });
      const [bf] = await freeField(t, 4, 18, 1);
      await t.game('setState', { crops: [{ ...bf, id: 'blueberry', age: 0, watered: true }] });
      for (let d = 0; d < 5; d++) {
        await t.game('setState', { soil: { [bf.x + ',' + bf.y]: 2 } });
        await t.game('act', 'sleepSkip');
      }
      s = await t.state();
      t.equal(s.season, 'su', 'still Summer on Day 6 of Summer');
      t.expect(s.crops.find((c) => c.id === 'blueberry')?.ripe, 'Summer Day 1 blueberry ripens cleanly before Fall wilt');
    },
  },
  {
    name: 'Ch 1 field stakes, (4,14) garden gate, and higher-contrast Ch 2-6 mown rows',
    viewports: ['desktop'],
    async run(t) {
      // 1. Ch 1 (4,14) garden-gate path, non-blocking rustic wooden corner stakes, and cleared-earth headland.
      await chapter(t, 1, { at: 'farmDoor', time: 600 });
      await t.waitForStable();
      await t.game('act', 'teleport', 5, 16, 'down');
      await t.shot('12b-ch1-field-stakes');
      const ch1 = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, R = window.__vovScene.R, u = R.u;
        const gateGround = gm.world.g[14 * 60 + 4];
        const cornerBlocked = window.__game.act('blocked', 2, 15);
        // Sample pixels right at the NW corner stake (2.14, 15.14) and gate-flank stake (3.92, 15.1).
        const countWood = (tx, ty) => {
          const sx = Math.round((tx - R.cam.x) * u), sy = Math.round((ty - R.cam.y) * u);
          const d = R.ctx.getImageData(sx - 6, sy - 12, 12, 14).data;
          let wood = 0;
          for (let i = 0; i < d.length; i += 4) {
            // Warm brown wood/outline pixels: r clearly exceeds b (distinguished from green meadow).
            if (d[i] > d[i + 2] + 35 && d[i] >= d[i + 1] + 15) wood++;
          }
          return wood;
        };
        return {
          gateGround,
          cornerBlocked,
          nwStakeWood: countWood(2.14, 15.14),
          gateStakeWood: countWood(3.92, 15.1),
        };
      });
      t.equal(ch1.gateGround, 2, 'Ch 1 (4,14) is G.PATH garden-gate threshold');
      t.equal(ch1.cornerBlocked, false, 'Ch 1 corner stake at (2,15) is non-blocking');
      t.expect(ch1.nwStakeWood >= 8, `Ch 1 NW corner stake renders visible wood pixels (${ch1.nwStakeWood})`);
      t.expect(ch1.gateStakeWood >= 8, `Ch 1 garden-gate stake renders visible wood pixels (${ch1.gateStakeWood})`);

      // 2. Ch 2 mown field rows have visible alternating row contrast (0.13 alpha stripes, 0.24 headland).
      await chapter(t, 2, { at: 'field', time: 600 });
      await t.waitForStable();
      await t.shot('41b-ch2-field-rows');
      const ch2 = await t.page.evaluate(() => {
        const R = window.__vovScene.R, u = R.u;
        const rowLuma = (ty) => {
          const x0 = Math.round((7 - R.cam.x) * u), y0 = Math.round((ty + 0.2 - R.cam.y) * u);
          const w = Math.round(6 * u), h = Math.max(4, Math.round(0.6 * u));
          const d = R.ctx.getImageData(x0, y0, w, h).data;
          let sum = 0, n = 0;
          for (let i = 0; i < d.length; i += 4) { sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++; }
          return sum / Math.max(1, n);
        };
        const odd = (rowLuma(19) + rowLuma(21) + rowLuma(23)) / 3;
        const even = (rowLuma(20) + rowLuma(22) + rowLuma(24)) / 3;
        return { odd: +odd.toFixed(2), even: +even.toFixed(2), diff: +(odd - even).toFixed(2) };
      });
      t.expect(ch2.diff >= 12, `Ch 2 mown rows show clear alternating contrast (${ch2.odd} vs ${ch2.even}, diff ${ch2.diff})`);
    },
  },
  {
    name: 'W2-S1-03 farm dual-communication: ripe ring badge, wilted silhouette, dynamic trough, and Ch 5-6 3-tile tiller preview',
    viewports: ['desktop'],
    async run(t) {
      // 1. High-contrast 9x9 dark-outlined gold ring+star ripeBadge, exempt from seeThrough dithering when targeted.
      await chapter(t, 1, { at: 'field', time: 600 });
      const [f] = await freeField(t, 6, 19, 1);
      await t.game('setState', { crops: [{ x: f.x, y: f.y, id: 'radish', age: 3, watered: true }] });
      await standAbove(t, f.x, f.y);
      await t.waitFrames(2);
      await t.shot('15b-ripe-ring-badge');
      const ripeCheck = await t.page.evaluate(({ fx, fy }) => {
        const R = window.__vovScene.R, u = R.u;
        const bx = Math.round((fx + 0.72 - R.cam.x) * u), by = Math.round((fy + 0.04 - R.cam.y) * u);
        const d = R.ctx.getImageData(bx - 6, by - 7, 13, 15).data;
        let gold = 0, bright = 0, dark = 0;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (r > 220 && g > 175 && b < 100) gold++;
          if (r > 240 && g > 235 && b > 180) bright++;
          if (r < 40 && g < 35 && b < 30) dark++;
        }
        // Check scatter() emitted 0 dark-outlined props inside FIELD +/- 1 apron.
        const fieldScatter = (R.lastScatter || []).filter((e) => e.x >= 1 && e.x <= 21 && e.y >= 14 && e.y <= 32).length;
        return { gold, bright, dark, fieldScatter };
      }, { fx: f.x, fy: f.y });
      t.expect(ripeCheck.gold >= 10 && ripeCheck.bright >= 6 && ripeCheck.dark >= 10, `ripe crop renders dark-outlined gold ring + star badge (${JSON.stringify(ripeCheck)})`);
      t.equal(ripeCheck.fieldScatter, 0, 'zero scatter() props inside FIELD +/- 1 apron');

      // 2. Grayscale-readable slumped wilted crop silhouette + crisp 'x' cue on dark wet soil.
      await t.game('setState', { crops: [{ x: f.x, y: f.y, id: 'radish', age: 1, dead: true, watered: true }], soil: { [f.x + ',' + f.y]: 2 } });
      await standAbove(t, f.x, f.y);
      await t.waitFrames(2);
      await t.shot('17b-wilted-silhouette');
      const wiltCheck = await t.page.evaluate(({ fx, fy }) => {
        const R = window.__vovScene.R, u = R.u;
        const sx = Math.round((fx - R.cam.x) * u), sy = Math.round((fy - R.cam.y) * u);
        const d = R.ctx.getImageData(sx, sy - 8, u, u + 8).data;
        let paleStraw = 0, coralX = 0;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum >= 175 && r >= g && g >= b) paleStraw++;
          if (r > 210 && g > 80 && g < 150 && b < 100) coralX++;
        }
        return { paleStraw, coralX };
      }, { fx: f.x, fy: f.y });
      t.expect(wiltCheck.paleStraw >= 20, `wilted crop has high-luminance grayscale-readable pale straw silhouette (${wiltCheck.paleStraw} px)`);
      t.expect(wiltCheck.coralX >= 6, `wilted crop renders crisp 'x' marker (${wiltCheck.coralX} px)`);

      // 3. Dynamic trough hay-fill & waiting S.penOut product icon at TROUGH (16, 12).
      await chapter(t, 2, { at: 'trough', time: 600 });
      await t.game('setState', { trough: 0, penOut: {} });
      await t.waitFrames(2);
      const troughEmpty = await t.page.evaluate(() => {
        const R = window.__vovScene.R, u = R.u;
        const tx = Math.round((16.5 - R.cam.x) * u), ty = Math.round((12.9 - R.cam.y) * u);
        const hayD = R.ctx.getImageData(tx - 20, ty - 26, 40, 14).data;
        const badgeD = R.ctx.getImageData(tx - 14, ty - 52, 28, 22).data;
        const countGold = (arr) => { let n = 0; for (let i = 0; i < arr.length; i += 4) if (arr[i] > 210 && arr[i + 1] > 180 && arr[i + 2] < 130) n++; return n; };
        const countCream = (arr) => { let n = 0; for (let i = 0; i < arr.length; i += 4) if (arr[i] > 240 && arr[i + 1] > 235 && arr[i + 2] > 200) n++; return n; };
        return { state: R.lastTroughState, hayPx: countGold(hayD), badgePx: countCream(badgeD) };
      });
      await t.game('setState', { trough: 15, penOut: { milk: 2 } });
      await t.waitFrames(2);
      await t.shot('28b-trough-hay-milk');
      const troughFull = await t.page.evaluate(() => {
        const R = window.__vovScene.R, u = R.u;
        const tx = Math.round((16.5 - R.cam.x) * u), ty = Math.round((12.9 - R.cam.y) * u);
        const hayD = R.ctx.getImageData(tx - 20, ty - 26, 40, 14).data;
        const badgeD = R.ctx.getImageData(tx - 14, ty - 52, 28, 22).data;
        const countGold = (arr) => { let n = 0; for (let i = 0; i < arr.length; i += 4) if (arr[i] > 210 && arr[i + 1] > 180 && arr[i + 2] < 130) n++; return n; };
        const countCream = (arr) => { let n = 0; for (let i = 0; i < arr.length; i += 4) if (arr[i] > 240 && arr[i + 1] > 235 && arr[i + 2] > 200) n++; return n; };
        return { state: R.lastTroughState, hayPx: countGold(hayD), badgePx: countCream(badgeD) };
      });
      t.expect(troughFull.hayPx >= troughEmpty.hayPx + 20, `trough hay-fill visibly adds golden hay pixels (${troughEmpty.hayPx} -> ${troughFull.hayPx})`);
      t.expect(troughFull.badgePx >= troughEmpty.badgePx + 40 && troughFull.state?.penOut?.id === 'milk', `waiting penOut milk renders floating product badge (${troughEmpty.badgePx} -> ${troughFull.badgePx})`);

      // 4. Ch 5-6 Garden Tiller renders 3-tile target corner brackets over FIELD (vs 1-tile in Ch 1-4).
      await chapter(t, 4, { at: 'field', time: 600 });
      await t.game('act', 'select', 0);
      await t.waitFrames(2);
      const ch4Targets = await t.page.evaluate(() => window.__vovScene.R.lastTargetTiles || []);
      t.equal(ch4Targets.length, 1, 'Ch 4 hoe previews 1 target tile');

      await chapter(t, 5, { at: 'field', time: 600 });
      await t.game('act', 'teleport', 8, 19, 'down');
      await t.game('act', 'select', 0);
      await t.waitFrames(2);
      await t.shot('50c-ch5-tiller-3tile');
      const ch5Targets = await t.page.evaluate(() => window.__vovScene.R.lastTargetTiles || []);
      t.equal(ch5Targets.length, 3, 'Ch 5 Garden Tiller previews 3 target tiles over FIELD');
      t.equal(ch5Targets.map((p) => `${p.x},${p.y}`).join('|'), '8,20|8,21|8,22', 'Ch 5 tiller preview matches 3-tile lineTiles() footprint');
    },
  },
  {
    name: 'W1-P-N02 Ch 5-6 Garden Tiller energy scales to tillable count with and without whetstone',
    viewports: ['desktop'],
    async run(t) {
      for (const ch of [5, 6]) {
        // Without Whetstone: 1 tile -> 2E (same as hand hoe), 2 tiles -> 3E, 3 tiles -> 3E.
        await chapter(t, ch, { at: 'field', time: 600 });
        await t.game('setState', { energy: 100, flags: { whet: false }, soil: {}, crops: [] });
        await t.game('act', 'select', 0);

        // 1-tile fill at south field border y=31 (standing at y=30 facing down: only (6,31) is inside FIELD).
        await t.game('act', 'teleport', 6, 30, 'down');
        await t.game('act', 'use');
        let s = await t.state();
        t.equal(s.soil['6,31'], 1, `Ch ${ch} no-whet 1-tile fill tilled (6,31)`);
        t.equal(s.energy, 98, `Ch ${ch} no-whet 1-tile fill costs 2 energy (never 4E)`);

        // 2-tile fill at y=30..31 (standing at y=29 facing down).
        await t.game('act', 'teleport', 7, 29, 'down');
        await t.game('act', 'use');
        s = await t.state();
        t.equal(s.soil['7,30'], 1, `Ch ${ch} no-whet 2-tile fill tilled (7,30)`);
        t.equal(s.soil['7,31'], 1, `Ch ${ch} no-whet 2-tile fill tilled (7,31)`);
        t.equal(s.energy, 95, `Ch ${ch} no-whet 2-tile fill costs 3 energy`);

        // 3-tile sweep at y=20..22 (standing at y=19 facing down).
        await t.game('act', 'teleport', 8, 19, 'down');
        await t.game('act', 'use');
        s = await t.state();
        t.expect(s.soil['8,20'] === 1 && s.soil['8,21'] === 1 && s.soil['8,22'] === 1, `Ch ${ch} no-whet 3-tile sweep tilled 3 tiles`);
        t.equal(s.energy, 92, `Ch ${ch} no-whet 3-tile sweep costs 3 energy (50% savings vs 6E hand hoe)`);

        // With Whetstone: 1 tile -> 1E (same as sharpened hand hoe), 2 tiles -> 2E, 3 tiles -> 2E.
        await t.game('setState', { energy: 100, flags: { whet: true } });

        // 1-tile fill when 2 of 3 tiles are already tilled: stand at (8,18) facing down -> only (8,19) is untilled.
        await t.game('act', 'teleport', 8, 18, 'down');
        await t.game('act', 'use');
        s = await t.state();
        t.equal(s.soil['8,19'], 1, `Ch ${ch} whet 1-tile touch-up tilled (8,19)`);
        t.equal(s.energy, 99, `Ch ${ch} whet 1-tile touch-up costs 1 energy (never 3E)`);

        // 2-tile fill at (9,30..31).
        await t.game('act', 'teleport', 9, 29, 'down');
        await t.game('act', 'use');
        s = await t.state();
        t.expect(s.soil['9,30'] === 1 && s.soil['9,31'] === 1, `Ch ${ch} whet 2-tile fill tilled 2 tiles`);
        t.equal(s.energy, 97, `Ch ${ch} whet 2-tile fill costs 2 energy`);

        // 3-tile sweep at (10,20..22).
        await t.game('act', 'teleport', 10, 19, 'down');
        await t.game('act', 'use');
        s = await t.state();
        t.expect(s.soil['10,20'] === 1 && s.soil['10,21'] === 1 && s.soil['10,22'] === 1, `Ch ${ch} whet 3-tile sweep tilled 3 tiles`);
        t.equal(s.energy, 95, `Ch ${ch} whet 3-tile sweep costs 2 energy (saves 1E / 33% over 3 sharpened hand-hoe swings)`);
      }
    },
  },
  {
    name: 'W1-S5-03 Ch 5-6 Garden Tiller identity, dedicated icon, multi-tile dirt FX, and Pre-Art tool archetypes',
    async run(t) {
      // 1. Chapters 1-4 keep 'Hoe' name and icon-hoe in slot 1 & Pack detail.
      await chapter(t, 4, { at: 'field', time: 600 });
      await t.game('act', 'select', 0);
      await t.waitFrames(1);
      const ch4Slot = await t.page.evaluate(() => {
        const b = document.querySelector('#hotbar .slot[data-arg="0"]');
        const img = b && b.querySelector('img:not(.pxnum)');
        return { label: b?.getAttribute('aria-label') || '', icon: img?.dataset?.icon || '', src: img?.getAttribute('src') || '' };
      });
      t.expect(/Slot 1: Hoe\b/.test(ch4Slot.label), `Ch 4 slot 1 aria-label reads Hoe (${ch4Slot.label})`);
      t.equal(ch4Slot.icon, 'hoe', 'Ch 4 slot 1 uses hoe icon');

      // 2. Chapters 5-6 upgrade slot 1 to 'Garden tiller' with dedicated tiller icon in hotbar, Pack, and world swing.
      await chapter(t, 5, { at: 'field', time: 600 });
      await t.game('setState', { energy: 100, soil: {}, crops: [] });
      await t.game('act', 'select', 0);
      await t.waitFrames(1);
      const ch5Slot = await t.page.evaluate(() => {
        const b = document.querySelector('#hotbar .slot[data-arg="0"]');
        const img = b && b.querySelector('img:not(.pxnum)');
        return {
          label: b?.getAttribute('aria-label') || '',
          icon: img?.dataset?.icon || '',
          src: img?.getAttribute('src') || '',
          complete: !!img?.complete,
          natW: img?.naturalWidth || 0,
        };
      });
      t.expect(/Slot 1: Garden tiller\b/.test(ch5Slot.label), `Ch 5 slot 1 aria-label reads Garden tiller (${ch5Slot.label})`);
      t.equal(ch5Slot.icon, 'tiller', 'Ch 5 slot 1 uses dedicated tiller icon (not hoe)');
      t.expect(ch5Slot.src !== ch4Slot.src && ch5Slot.complete && ch5Slot.natW > 0, `Ch 5 tiller icon loads distinct image (${ch5Slot.natW}px)`);

      // Open Pack and verify slot 1 + detail panel show 'Garden tiller' and dedicated tiller icon.
      await t.game('scene', 'inventory');
      await t.waitFrames(1);
      const packInfo = await t.page.evaluate(() => {
        const b = document.querySelector('.grid .slot[data-arg="0"]');
        const img = b && b.querySelector('img:not(.pxnum)');
        const det = document.querySelector('.detail');
        const detImg = det && det.querySelector('img.big');
        return {
          slotLabel: b?.getAttribute('aria-label') || '',
          slotIcon: img?.dataset?.icon || '',
          detTitle: det?.querySelector('b')?.textContent || '',
          detText: det?.textContent || '',
          detIcon: detImg?.dataset?.icon || '',
        };
      });
      t.expect(/Slot 1: Garden tiller\b/.test(packInfo.slotLabel), `Pack slot 1 label reads Garden tiller (${packInfo.slotLabel})`);
      t.equal(packInfo.slotIcon, 'tiller', 'Pack slot 1 renders tiller icon');
      t.equal(packInfo.detTitle, 'Garden tiller', 'Pack itemDetail heading reads Garden tiller');
      t.expect(/3 tiles in a row/i.test(packInfo.detText), 'Pack itemDetail explains 3-tile tiller reach');
      t.equal(packInfo.detIcon, 'tiller', 'Pack itemDetail renders big tiller icon');
      await t.shot('50d-ch5-tiller-pack');
      await t.checkLayout();
      await t.game('act', 'closeAll');

      // 3. Multi-tile dirt FX queues across all 3 tilled tiles (with staggered delays) + swing uses 'tiller' icon.
      await t.game('act', 'teleport', 8, 19, 'down');
      await t.game('act', 'clock', 1000);
      await t.game('act', 'use');
      await t.game('act', 'clock', 1080);
      await t.game('act', 'render');
      const fxCheck = await t.page.evaluate(() => {
        const R = window.__vovScene.R;
        return {
          batch: R.lastFxBatch || [],
          queue: (R.fxQueue || []).filter((q) => q.kind === 'dirt').map((q) => ({ x: q.x, y: q.y, at: q.at })),
          swingIcon: R.lastSwingIcon || null,
          archetypes: window.__vovScene.TOOL_ARCHETYPES || null,
        };
      });
      t.equal(fxCheck.batch.length, 3, `Ch 5 3-tile sweep queues dirt FX on all 3 tilled tiles (${fxCheck.batch.length})`);
      t.equal(fxCheck.batch.map((e) => `${e.x},${e.y}`).join('|'), '8,20|8,21|8,22', 'multi-tile dirt FX targets exact tilled line');
      t.expect(fxCheck.batch.every((e) => e.kind === 'dirt'), 'all queued tiller FX entries are dirt bursts');
      t.equal(fxCheck.swingIcon, 'tiller', 'Ch 5 tool swing resolves iconId to tiller');
      // Advance clock past all staggered impact frames so all 3 soil tiles reveal and spawn clod particles.
      await t.game('act', 'clock', 1320);
      await t.game('act', 'render');
      await t.shot('50e-ch5-tiller-fx');
      await t.game('act', 'clock', null);

      // 4. Verify Ch 6 also shows 'Garden tiller' + Pre-Art TOOL_ARCHETYPES contract (<=300ms, no behind-head jug/rod, rodTip anchor).
      await chapter(t, 6, { at: 'field', time: 600 });
      await t.game('act', 'select', 0);
      await t.waitFrames(1);
      const ch6Label = await t.page.evaluate(() => document.querySelector('#hotbar .slot[data-arg="0"]')?.getAttribute('aria-label') || '');
      t.expect(/Slot 1: Garden tiller\b/.test(ch6Label), `Ch 6 slot 1 aria-label reads Garden tiller (${ch6Label})`);
      const arch = fxCheck.archetypes;
      t.expect(!!arch && arch.hoe?.maxMs <= 300 && arch.tiller?.profile === 'horizontal_sweep_push' && arch.jug?.behindHead === false && arch.rod?.lineAnchor === 'rodTip' && arch.scythe?.profile === 'horizontal_sweep_push', 'Pre-Art TOOL_ARCHETYPES contract exports <=300ms per-tool motion profiles for WF-4');
    },
  },
];
