// Each chapter's special goal mechanics, played through the same actions a player uses.
import { chapter, click } from './helpers.mjs';

const goal = (s, id) => s.quests.find((q) => q.id === id);

export const tests = [
  {
    name: 'chapter 1: rental hut pays rent',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'wood', n: 50 }, { id: 'stone', n: 20 }] });
      await t.game('act', 'craft', 'hut');
      await t.game('act', 'teleport', 18, 9, 'down');
      await t.game('act', 'selectItem', 'hut');
      await t.game('act', 'use');
      let s = await t.state();
      t.expect(goal(s, 'c1-hut').done, 'A hut for the ailing done');
      const m = s.money;
      await t.game('act', 'closeAll');
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.summary.rent, 8, 'Ezra pays $8 rent');
      t.equal(s.money, m + 8, 'rent credited');
      await t.game('act', 'teleport', 18, 11, 'up');
      await t.shot('63-hut');
    },
  },
  {
    name: 'chapter 2: the mill and cold water',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 2, { at: 'mill', time: 600 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'corn', n: 10 }, { id: 'emptyjug', n: 6 }] });
      await t.game('act', 'face', 'up');
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'cornmeal')?.n, 10, 'the mill ground 10 cornmeal');
      await t.shot('64-mill');
      await t.game('act', 'goto', 'coldspring', 'up');
      await t.game('act', 'selectItem', 'emptyjug');
      for (let i = 0; i < 6; i++) await t.game('act', 'use');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'coldwater')?.n, 6, 'filled six cold jugs');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'chapter 3: brick farmhouse',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 3, { at: 'store', time: 600, money: 1000 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'stone', n: 20 }] });
      await t.game('act', 'face', 'up');
      await t.game('act', 'interact');
      await click(t, 'buy', 'brickhouse|1');
      let s = await t.state();
      t.equal(s.houseStyle, 'brick', 'brick house bought');
      t.equal(s.buildings.find((b) => b.id === 'farmhouse').type, 'farm-brick', 'the farmhouse is redrawn in brick');
      t.expect(goal(s, 'c3-brick').done, 'Brick by brick done');
      await t.game('act', 'closeAll');
      await t.game('act', 'closeAll');
      await t.game('act', 'goto', 'farmDoor', 'down');
      await t.shot('65-brick-house');
    },
  },
  {
    name: 'chapter 5: roadside stand',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 5);
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'wood', n: 30 }, { id: 'hardware', n: 2 }] });
      await t.game('act', 'craft', 'stand');
      await t.game('act', 'teleport', 19, 15, 'up');
      await t.game('act', 'selectItem', 'stand');
      await t.game('act', 'use');
      let s = await t.state();
      t.expect(goal(s, 'c5-stand').done, 'Roadside stand done');
      await t.game('act', 'closeAll');
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.summary.rent, 40, 'the stand earns $40 overnight');
      await t.game('act', 'teleport', 19, 16, 'up');
      await t.shot('66-stand');
    },
  },
  {
    name: 'chapter 6: tub, fund and friends',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 6, { time: 700, money: 23000 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'wood', n: 30 }, { id: 'hardware', n: 4 }] });
      await t.game('act', 'craft', 'tub');
      await t.game('step', 500);
      let s = await t.state();
      const jo = s.npcs.find((n) => n.id === 'jo');
      await t.game('act', 'teleport', jo.tx, jo.ty - 1, 'down');
      await t.game('act', 'interact');
      await click(t, 'handin', 'jo|c6-tub'); // W6-S3-06: the tub goes over on its Hand over button
      s = await t.state();
      t.expect(goal(s, 'c6-tub').done, 'Running of the Tubs done');
      await t.game('act', 'closeAll');
      await t.game('act', 'closeAll');
      await t.game('act', 'goto', 'fund', 'up');
      await t.game('act', 'interact');
      t.equal((await t.state()).modal, 'fund', 'fund box opens');
      await t.shot('67-fund');
      // W3-B16: the fund goal is $22,000 (was $2,000), given as 4 x $5,000 + 2 x $1,000.
      for (let i = 0; i < 4; i++) await click(t, 'donate', '5000');
      for (let i = 0; i < 2; i++) await click(t, 'donate', '1000');
      s = await t.state();
      t.expect(goal(s, 'c6-fund').done, 'Restoration fund done');
      t.equal(s.money, 1000 + 400, 'paid $22,000 and got the tub reward');
      await t.game('act', 'closeAll');
      await t.game('setState', { npcs: { priya: { pts: 60 }, marcus: { pts: 60 } } });
      s = await t.state();
      t.expect(goal(s, 'c6-friends').done, 'Good neighbors done at 3 hearts with two people');
    },
  },
  {
    name: 'chest and chapter select',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'chest' }, { id: 'stone', n: 12 }] });
      await t.game('act', 'teleport', 12, 13, 'up');
      await t.game('act', 'selectItem', 'chest');
      await t.game('act', 'use');
      await t.game('act', 'interact');
      t.equal((await t.state()).modal, 'chest', 'chest opens');
      await click(t, 'pslot', 2);
      let s = await t.state();
      t.expect(!s.inv.some((i) => i.id === 'stone'), 'stone moved into the chest');
      await t.shot('68-chest');
      await click(t, 'cslot', 0);
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'stone')?.n, 12, 'and back out');
      await t.game('act', 'closeAll');
      // Reaching chapter 3 unlocks it in chapter select.
      await t.game('scene', { era: 3 });
      await t.game('act', 'save');
      await t.game('scene', 'title');
      await click(t, 'open', 'chapters');
      t.expect(!(await t.page.$('[data-act="chapter"][data-arg="3"][disabled]')), 'chapter 3 selectable');
      t.expect(await t.page.$('[data-act="chapter"][data-arg="5"][disabled]'), 'chapter 5 locked');
      await t.shot('69-chapters');
      await click(t, 'chapter', '3');
      s = await t.state();
      t.equal(s.ch, 3, 'chapter select starts chapter 3');
    },
  },
  {
    name: 'chapter pacing: midpoint dialogue, homestretch pin, multi-item HUD, fund reactions, clickable #h-quest, and door beacon',
    async run(t) {
      // 1. Multi-item delivery per-item counts in questProgress() and #h-quest HUD (Ch 6 Thermal Brew).
      await chapter(t, 6, { at: 'fund', time: 700, money: 25000 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hops', n: 4 }, { id: 'wheat', n: 6 }] });
      let s = await t.state();
      const brew = goal(s, 'c6-brew');
      t.equal(brew.progress[0], 10, 'c6-brew total have is 10');
      t.equal(brew.progress[1], 20, 'c6-brew total need is 20');
      t.equal(brew.progress[2], [
        { id: 'hops', name: 'Hops', have: 4, need: 10 },
        { id: 'wheat', name: 'Wheat', have: 6, need: 10 },
      ], 'c6-brew questProgress exposes per-item counts');
      const hqBrew = await t.page.textContent('#h-quest');
      t.expect(/Thermal brew\s*\(Hops 4\/10 · Wheat 6\/10\)/.test(hqBrew), `HUD shows per-item counts for Thermal brew (${hqBrew.trim()})`);
      t.expect(!/Thermal brew\s*\(10\/20\)/.test(hqBrew), 'HUD no longer collapses Thermal brew to opaque (10/20)');

      // 2. Clickable #h-quest opens Journal -> Goals even after leaving Journal on Almanac.
      await t.game('scene', 'journal');
      await click(t, 'jtab', 'almanac');
      await t.game('act', 'closeAll');
      const hqMeta = await t.page.evaluate(() => {
        const el = document.getElementById('h-quest');
        const r = el.getBoundingClientRect();
        return { tag: el.tagName, w: Math.round(r.width), h: Math.round(r.height) };
      });
      t.equal(hqMeta.tag, 'BUTTON', '#h-quest is a semantic button');
      if (t.viewport === 'mobile') t.expect(hqMeta.h >= 44, `mobile #h-quest touch target >= 44px (${hqMeta.w}x${hqMeta.h})`);
      await t.page.click('#h-quest');
      await t.waitFrames(2);
      s = await t.state();
      t.equal(s.modal, 'journal', 'clicking #h-quest opens Journal');
      t.expect(await t.page.$('[data-act="jtab"][data-arg="goals"].on'), '#h-quest opens Journal on the Goals tab');
      const jGoalsTxt = await t.page.textContent('#screen');
      t.expect(/Hops 4\/10/.test(jGoalsTxt) && /Wheat 6\/10/.test(jGoalsTxt), 'Journal Goals displays per-item counts');
      await t.checkLayout();
      await t.game('act', 'closeAll');

      // 3. Ch 6 Restoration Fund progress reactions ($5,000 / $11,000 / $22,000; W3-B16, were $500 / $1,000 / $2,000)
      // in modal, toasts, and neighbor dialogue.
      await t.game('act', 'goto', 'fund', 'up');
      await t.game('act', 'interact');
      t.equal((await t.state()).modal, 'fund', 'fund modal opens');
      await click(t, 'donate', '5000');
      s = await t.state();
      t.equal(s.fundStage, 5000, 'fund stage reaches $5,000');
      t.expect(s.toasts.some((x) => /Restoration fund \$5,000/i.test(x)), '$5,000 fund reaction toast fires');
      t.expect(/Latest update \(\$5,000\)/.test(await t.page.textContent('#screen')), 'fund modal shows $5,000 reaction');
      await t.game('act', 'closeAll');
      const r500 = await t.game('act', 'talk', 'priya');
      t.equal(r500.fundStage, 5000, 'Priya reacts to $5,000 fund milestone');
      t.expect(/\$5,000/.test(r500.lines[0]), `Priya $5,000 line shown (${r500.lines[0]})`);
      await t.game('act', 'closeAll');

      await t.game('act', 'goto', 'fund', 'up');
      await t.game('act', 'interact');
      await click(t, 'donate', '5000');
      await click(t, 'donate', '1000');
      s = await t.state();
      t.equal(s.fundStage, 11000, 'fund stage reaches $11,000');
      t.expect(s.toasts.some((x) => /Restoration fund \$11,000/i.test(x)), '$11,000 fund reaction toast fires');
      await t.game('act', 'closeAll');
      const r1000 = await t.game('act', 'talk', 'priya');
      t.equal(r1000.fundStage, 11000, 'Priya reacts to $11,000 fund milestone');
      await t.game('act', 'closeAll');

      await t.game('act', 'goto', 'fund', 'up');
      await t.game('act', 'interact');
      await click(t, 'donate', '5000');
      await click(t, 'donate', '5000');
      await click(t, 'donate', '1000');
      s = await t.state();
      t.equal(s.fundStage, 22000, 'fund stage reaches $22,000');
      t.expect(goal(s, 'c6-fund').done, 'Restoration fund goal completes at $22,000');
      t.expect(s.toasts.some((x) => /Restoration fund \$22,000/i.test(x)), '$22,000 fund reaction toast fires');
      await t.shot('67b-fund-milestones');
      await t.checkLayout();
      await t.game('act', 'closeAll');
      const r2000 = await t.game('act', 'talk', 'marcus');
      t.equal(r2000.fundStage, 22000, 'Marcus reacts to $22,000 fund milestone');
      await t.game('act', 'closeAll');

      // 4. 3/5-goal midpoint milestone unlocks reactive neighbor dialogue across all 3 chapter NPCs.
      await chapter(t, 1, { at: 'farmDoor', time: 600 });
      await t.game('setState', {
        quests: { 'c1-plant': { done: true }, 'c1-whet': { done: true } },
        cstats: { shippedKind: { crop: 49 } },
        inv: [{ id: 'hoe' }, { id: 'corn', n: 11 }, { id: 'squash', n: 2 }, { id: 'bream', n: 3 }, { id: 'wood', n: 50 }, { id: 'stone', n: 20 }],
      });
      s = await t.state();
      t.equal(s.midpoint, false, 'not yet at midpoint with 2/5 goals');
      const preMid = await t.game('act', 'talk', 'josiah');
      t.expect(!preMid.midpoint, 'Josiah does not trigger midpoint dialogue at 2/5 goals');
      await t.game('act', 'closeAll');

      // Complete 3rd goal (c1-ship) via real sale so completeQuest() fires midpoint milestone.
      await t.game('act', 'sell', 'corn', 1);
      s = await t.state();
      t.equal(s.goalsDoneCount, 3, '3/5 goals complete');
      t.equal(s.midpoint, true, 'chapter midpoint unlocked at 3/5 goals');
      t.expect(s.toasts.some((x) => /midpoint/i.test(x)), 'midpoint milestone toast fires at 3/5 goals');
      for (const id of ['josiah', 'margaux', 'ezra']) {
        const d = await t.game('act', 'talk', id);
        t.equal(d.midpoint, true, `${id} delivers reactive midpoint dialogue at 3/5 goals`);
        await t.game('act', 'closeAll');
      }

      // 5. 4/5-goal homestretch pin ('1 goal left to turn the era') with per-item breakdown on final goal.
      await t.game('act', 'craft', 'hut');
      await t.game('act', 'teleport', 18, 9, 'down');
      await t.game('act', 'selectItem', 'hut');
      await t.game('act', 'use');
      await t.game('act', 'closeAll');
      s = await t.state();
      t.equal(s.goalsDoneCount, 4, '4/5 goals complete');
      const hs = await t.page.evaluate(() => {
        const el = document.getElementById('h-quest');
        return { text: el.textContent, cls: el.className };
      });
      t.expect(/\bhomestretch\b/.test(hs.cls), '#h-quest carries .homestretch at 4/5 goals');
      t.expect(/1 goal left to turn the era/i.test(hs.text), `HUD shows homestretch pin (${hs.text.trim()})`);
      t.expect(/Corn 10\/10/.test(hs.text) && /Squash 2\/4/.test(hs.text) && /Fish 3\/5/.test(hs.text), 'homestretch pin shows multi-item counts for final delivery goal');
      await t.checkLayout();
      await t.shot('67c-homestretch-hud');

      // 6. Subtle golden farmhouse-door beacon renders ONLY when goalsDone(S) && !S.finished.
      const countDoorGold = () => t.page.evaluate(() => {
        const gm = window.__vovApp.gm;
        const R = window.__vovScene.R;
        const fh = gm.world.buildings.find((b) => b.id === 'farmhouse');
        const bx = Math.round((fh.x + fh.w / 2 - R.cam.x) * R.u);
        const by = Math.round((fh.door.y - 0.18 - R.cam.y) * R.u);
        const rad = Math.max(8, Math.round(R.u * 0.4));
        const x0 = Math.max(0, bx - rad), y0 = Math.max(0, by - rad);
        const w = Math.min(R.canvas.width - x0, rad * 2), h = Math.min(R.canvas.height - y0, rad * 2);
        const d = R.ctx.getImageData(x0, y0, w, h).data;
        let gold = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] >= 230 && d[i + 1] >= 185 && d[i + 2] <= 220 && (d[i] - d[i + 2]) >= 40) gold++;
        }
        return gold;
      });
      await t.game('act', 'goto', 'farmDoor', 'down');
      await t.game('act', 'clock', 1000);
      await t.game('act', 'render');
      s = await t.state();
      t.equal(s.doorBeacon, false, 'doorBeacon is false at 4/5 goals');
      const goldBefore = await countDoorGold();

      await t.game('act', 'completeGoals');
      await t.game('act', 'render');
      s = await t.state();
      t.equal(s.doorBeacon, true, 'doorBeacon is true when goalsDone && !finished');
      t.expect(await t.page.$('#h-quest.goals-ready'), '#h-quest carries .goals-ready at 5/5 goals');
      const goldWithBeacon = await countDoorGold();
      t.expect(goldWithBeacon > goldBefore + 10, `golden farmhouse-door beacon draws visible golden pixels (${goldBefore} -> ${goldWithBeacon})`);
      await t.shot('67d-door-beacon');

      // After finishing Ch 6 (Free Play), beacon turns off and HUD shows Free play.
      await chapter(t, 6, { at: 'farmDoor', time: 600 });
      await t.game('act', 'completeGoals');
      await t.game('setState', { finished: true });
      await t.game('act', 'clock', 1000);
      await t.game('act', 'render');
      s = await t.state();
      t.equal(s.doorBeacon, false, 'doorBeacon is off in Ch 6 Free Play (S.finished)');
      const freeTxt = await t.page.textContent('#h-quest');
      t.expect(/Free play/i.test(freeTxt) && !/Sleep to turn/i.test(freeTxt), `Ch 6 Free Play HUD shows Free play (${freeTxt.trim()})`);
      await t.game('act', 'clock', null);
    },
  },
  {
    name: 'spring water bottling: 2 energy, 6/day per-spring cap, and wild-good pricing',
    viewports: ['desktop'],
    async run(t) {
      // 1. Hot spring draw costs 2 energy and caps at 6/day; 7th draw refuses with 0 energy/item loss.
      await chapter(t, 1, { at: 'springs', time: 540, money: 100 });
      await t.game('setState', { energy: 100, inv: [{ id: 'hoe' }, { id: 'emptyjug', n: 10 }] });
      await t.game('act', 'face', 'up');
      await t.game('act', 'selectItem', 'emptyjug');
      await t.game('act', 'use');
      let s = await t.state();
      t.equal(s.energy, 98, 'first fillJug costs 2 energy');
      t.equal(s.inv.find((i) => i.id === 'hotwater')?.n, 1, 'filled 1 hotwater jug');
      t.equal(s.springDraws.hot, 1, 'hot spring draw count is 1');
      for (let i = 0; i < 5; i++) await t.game('act', 'use');
      s = await t.state();
      t.equal(s.energy, 88, 'six fillJugs cost 12 energy total');
      t.equal(s.inv.find((i) => i.id === 'hotwater')?.n, 6, '6 hotwater jugs filled up to daily cap');
      t.equal(s.springDraws.hot, 6, 'hot spring reached 6/day cap');

      // 7th draw at hot spring on the same day is refused cleanly.
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'hotwater')?.n, 6, '7th hot spring draw refused');
      t.equal(s.inv.find((i) => i.id === 'emptyjug')?.n, 4, '7th refused draw keeps emptyjug');
      t.equal(s.energy, 88, '7th refused draw spends 0 energy');
      t.expect(s.toasts.some((x) => /6 jugs a day/i.test(x)), 'cap toast explains 6 jugs/day limit');

      // 2. Cold spring has its own independent 6/day basin cap, and low energy (< 2E) refuses cleanly.
      await t.game('act', 'goto', 'coldspring', 'up');
      await t.game('setState', { energy: 1 });
      await t.game('act', 'selectItem', 'emptyjug');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.energy, 1, 'low energy (< 2E) refuses fillJug without spending energy');
      t.equal(s.springDraws.cold, 0, 'low energy refusal does not increment cold draw count');
      await t.game('setState', { energy: 100 });
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'coldwater')?.n, 1, 'cold spring basin draws independently of hot spring cap');
      t.equal(s.springDraws.cold, 1, 'cold spring draw count is 1');
      t.equal(s.energy, 98, 'cold fillJug costs 2 energy');

      // 3. Sleeping resets both basin draw caps the next morning.
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.springDraws.hot, 0, 'hot spring cap resets on new day');
      t.equal(s.springDraws.cold, 0, 'cold spring cap resets on new day');
      await t.game('act', 'goto', 'springs', 'up');
      await t.game('act', 'selectItem', 'emptyjug');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'hotwater')?.n, 7, 'hot spring draws succeed again on next day');

      // 4. Wild-good pricing: hotwater $10 base (Ch 1 -> $10, Ch 6 -> $20) and coldwater $14 base (Ch 2 -> $14, Ch 6 -> $25).
      await t.game('setState', { money: 100, inv: [{ id: 'hoe' }, { id: 'hotwater', n: 1 }] });
      await t.game('act', 'sell', 'hotwater', 1);
      s = await t.state();
      t.equal(s.money, 110, 'Ch 1 hotwater sells for $10 base');

      await chapter(t, 2, { money: 100 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'coldwater', n: 1 }] });
      await t.game('act', 'sell', 'coldwater', 1);
      s = await t.state();
      t.equal(s.money, 114, 'Ch 2 coldwater sells for $14 base');

      await chapter(t, 6, { money: 100 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hotwater', n: 1 }, { id: 'coldwater', n: 1 }] });
      await t.game('act', 'sell', 'hotwater', 1);
      s = await t.state();
      t.equal(s.money, 120, 'Ch 6 hotwater scales by sqrt(4) to $20');
      await t.game('act', 'sell', 'coldwater', 1);
      s = await t.state();
      t.equal(s.money, 145, 'Ch 6 coldwater scales by sqrt(3.2) to $25');
    },
  },
  {
    name: 'chapter starts, NPC residence homes, Day-1 spawn & farm verbs, and bin quest-item guard',
    viewports: ['desktop'],
    async run(t) {
      // 1. Ch 1 Day-1 arrival on (4,14) garden gate facing cleared tillable (4,15) above 3x2 starter plot + farm verbs.
      await t.seed(7);
      await t.game('newGame', { seed: 7, paused: true });
      let s = await t.state();
      t.equal(s.player.tx, 4, 'Ada spawns at x=4');
      t.equal(s.player.ty, 14, 'Ada spawns on (4,14) garden gate');
      t.equal(s.player.face, 'down', 'Ada faces south into FIELD');
      t.equal(s.target.x + ',' + s.target.y, '4,15', 'Frame-1 target is (4,15) inside FIELD');
      for (let y = 17; y <= 18; y++) for (let x = 3; x <= 5; x++) {
        t.equal(s.soil[`${x},${y}`], 1, `compact 3x2 starter plot (${x},${y}) is pre-tilled`);
      }
      t.equal(await t.game('act', 'describe'), 'Till soil', 'describeTarget surfaces Till soil verb on Frame 1');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.soil['4,15'], 1, 'Frame-1 Space/use immediately tills (4,15)');
      t.expect(!s.toasts.some((x) => /Till inside your field/i.test(x)), 'no Day-1 spawn refusal toast');
      await t.game('act', 'selectItem', 'seed:radish');
      t.equal(await t.game('act', 'describe'), 'Plant washita radish', 'describeTarget surfaces Plant verb');
      await t.game('act', 'use');
      await t.game('act', 'selectItem', 'jug');
      t.equal(await t.game('act', 'describe'), 'Water soil', 'describeTarget surfaces Water verb');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.soil['4,15'], 2, 'Frame-1 plot watered cleanly');

      // 2. Ch 4 and Ch 5 starter kits are Spring-plantable on Day 1.
      await chapter(t, 4);
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'seed:peanut')?.n, 6, 'Ch 4 kit includes 6 peanut seeds');
      t.equal(s.inv.find((i) => i.id === 'seed:collards')?.n, 6, 'Ch 4 kit includes 6 collard seeds');
      t.expect(!s.inv.some((i) => i.id === 'seed:sweetpotato' || i.id === 'seed:pepper'), 'Ch 4 kit drops Summer/Fall-only seeds');
      await t.game('act', 'teleport', 6, 15, 'down');
      await t.game('act', 'select', 0); await t.game('act', 'use');
      await t.game('act', 'selectItem', 'seed:peanut'); await t.game('act', 'use');
      await t.game('act', 'teleport', 7, 15, 'down');
      await t.game('act', 'select', 0); await t.game('act', 'use');
      await t.game('act', 'selectItem', 'seed:collards'); await t.game('act', 'use');
      s = await t.state();
      t.expect(s.crops.some((c) => c.id === 'peanut') && s.crops.some((c) => c.id === 'collards'), 'both Ch 4 starter crops plant on Spring Day 1');

      await chapter(t, 5);
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'seed:sweetcorn')?.n, 8, 'Ch 5 kit includes 8 sweet corn seeds');
      t.equal(s.inv.find((i) => i.id === 'seed:peanut')?.n, 6, 'Ch 5 kit includes 6 peanut seeds');
      t.expect(!s.inv.some((i) => i.id === 'seed:okra'), 'Ch 5 kit drops Summer-only okra');

      // 3. NPC residence homes: Sal stays visible at club 19:00-00:59 (e.g. 22:30 and 00:30), then goes to salHome at 01:00+.
      await chapter(t, 4, { at: 'town', time: 1140 });
      await t.game('step', 700);
      await t.game('setState', { time: 1350 }); // 22:30
      await t.game('step', 30);
      s = await t.state();
      let sal = s.npcs.find((n) => n.id === 'sal');
      t.equal(sal.place, 'club', 'Sal is at the club at 22:30');
      t.equal(sal.hidden, false, 'Sal remains visible at club at 22:30 (not hidden as home)');
      await t.game('setState', { time: 1470 }); // 00:30
      await t.game('step', 30);
      s = await t.state();
      sal = s.npcs.find((n) => n.id === 'sal');
      t.equal(sal.place, 'club', 'Sal is still at the club at 00:30');
      t.equal(sal.hidden, false, 'Sal remains visible at club at 00:30');
      const june = s.npcs.find((n) => n.id === 'june');
      t.equal(june.place, 'juneHome', 'June sleeps at juneHome (not radio workplace)');

      await chapter(t, 6, { at: 'town', time: 360 });
      s = await t.state();
      t.equal(s.npcs.find((n) => n.id === 'priya').place, 'priyaHome', 'Priya starts at priyaHome');
      t.equal(s.npcs.find((n) => n.id === 'marcus').place, 'marcusHome', 'Marcus starts at marcusHome');

      // 4. Shipping bin Quest badge and Keep delivery-quest items toggle protect c1-trade corn while shipping surplus & non-quest crops.
      await chapter(t, 1);
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'radish', n: 4 }, { id: 'corn', n: 12 }] });
      await t.game('act', 'goto', 'bin', 'up');
      await t.game('act', 'interact');
      const binHtml = await t.page.innerHTML('#screen');
      t.expect(/Corn ×12\s*<span class="tag">Quest<\/span>/.test(binHtml), 'bin tags delivery-quest Corn with Quest badge');
      t.expect(!/Washita radish ×4\s*<span class="tag">Quest<\/span>/.test(binHtml), 'bin does not tag non-delivery Radish as Quest');
      // Owner Decision 155 (STANDARDS ruling 7): the toggle starts on, so nothing is clicked.
      t.equal(await t.page.getAttribute('[data-act="keepquest"]', 'aria-pressed'), 'true', 'Keep delivery-quest items toggle is on by default');
      await click(t, 'shipall');
      s = await t.state();
      t.expect(!s.inv.some((i) => i.id === 'radish'), 'non-quest radishes ship when Keep toggle is on');
      t.equal(s.inv.find((i) => i.id === 'corn')?.n, 10, 'exact 10 corn needed for c1-trade stay in pack');
      t.equal(s.bin.find((b) => b.id === 'corn')?.n, 2, 'only the 2 surplus corn ship');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W1-S4-02 preserves.alt, repriced picnic, Ch 5 stand 3-stack +25% stocking, and Ch 3-4 Brass-Spout Jug',
    viewports: ['desktop'],
    async run(t) {
      // 1. r.alt crafting & preserves expanded to Ch 3, 4, 6 (tomato in Ch 3/4, blueberry in Ch 6) + UI shows alternatives.
      await chapter(t, 3, { at: 'farmDoor', time: 600 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'tomato', n: 4 }] });
      t.equal(await t.game('act', 'canCraft', 'preserves'), true, 'Ch 3 canCraft preserves via tomato r.alt');
      await t.game('scene', 'inventory');
      await click(t, 'invtab', 'craft');
      const craftTxt = await t.page.textContent('#screen');
      t.expect(/Preserves/.test(craftTxt) && /3 strawberry/.test(craftTxt) && /4 tomato/.test(craftTxt) && /3 blueberries/.test(craftTxt), 'Crafting UI shows preserves r.alt variants');
      await click(t, 'craft', 'preserves');
      let s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'preserves')?.n, 1, 'Ch 3 crafted preserves from 4 tomatoes');
      t.expect(!s.inv.some((i) => i.id === 'tomato'), 'tomatoes consumed by r.alt craft');
      await t.game('act', 'closeAll');

      await chapter(t, 4);
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'tomato', n: 4 }] });
      t.equal(await t.game('act', 'craft', 'preserves'), true, 'Ch 4 crafts preserves via tomato r.alt');
      t.equal((await t.state()).inv.find((i) => i.id === 'preserves')?.n, 1, 'Ch 4 preserves added');

      await chapter(t, 6);
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'blueberry', n: 3 }] });
      t.equal(await t.game('act', 'craft', 'preserves'), true, 'Ch 6 crafts preserves via blueberry r.alt');
      t.equal((await t.state()).inv.find((i) => i.id === 'preserves')?.n, 1, 'Ch 6 preserves added');

      // 2. Picnic lunch repriced to $280 / +85 energy (positive artisan margin over $219 raw).
      await chapter(t, 5, { money: 100 });
      await t.game('setState', { energy: 10, inv: [{ id: 'hoe' }, { id: 'egg', n: 2 }, { id: 'sweetcorn', n: 2 }, { id: 'watermelon', n: 2 }] });
      t.equal(await t.game('act', 'craft', 'picnic'), true, 'Ch 5 crafts first picnic');
      t.equal(await t.game('act', 'craft', 'picnic'), true, 'Ch 5 crafts second picnic');
      await t.game('act', 'eat', 'picnic');
      s = await t.state();
      t.equal(s.energy, 95, 'eating picnic restores +85 energy (10 -> 95)');
      await t.game('act', 'sell', 'picnic', 1);
      s = await t.state();
      t.equal(s.money, 380, 'selling picnic pays $280 (100 -> 380)');

      // 3. Ch 5 Roadside Stand: stock up to 3 produce/artisan stacks for +25% overnight markup atop $40 base floor.
      await chapter(t, 5, { money: 500 });
      await t.game('setState', {
        inv: [
          { id: 'hoe' }, { id: 'stand', n: 1 },
          { id: 'watermelon', n: 2 }, { id: 'picnic', n: 1 }, { id: 'egg', n: 3 }, { id: 'sweetcorn', n: 2 },
        ],
      });
      await t.game('act', 'teleport', 19, 15, 'up');
      await t.game('act', 'selectItem', 'stand');
      await t.game('act', 'use');
      await t.game('act', 'closeAll');
      t.equal(await t.game('act', 'describe'), 'Stock roadside stand', 'stand prompt advertises stocking');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.modal, 'stand', 'interacting with placed stand opens stand modal');
      await click(t, 'standadd', 2); // watermelon x2 -> 2 * round(115 * 1.25) = 2 * 144 = 288
      await click(t, 'standadd', 3); // picnic x1 -> round(280 * 1.25) = 350
      await click(t, 'standadd', 4); // egg x3 -> 3 * round(30 * 1.25) = 3 * 38 = 114
      s = await t.state();
      t.equal(s.standStock.length, 3, '3 produce/artisan stacks stocked on stand');
      await t.shot('66b-stand-modal');
      await t.checkLayout();
      // 4th distinct stack is refused cleanly.
      t.equal(await t.game('act', 'stockStand', 'sweetcorn'), false, '4th stack refused when stand holds 3 stacks');
      await t.game('act', 'closeAll');
      const preMoney = (await t.state()).money;
      await t.game('act', 'sleepSkip');
      s = await t.state();
      const expectedSales = 2 * Math.round(115 * 1.25) + Math.round(280 * 1.25) + 3 * Math.round(30 * 1.25);
      t.equal(s.summary.rent, 40, 'stand preserves $40 base cash-box floor');
      t.equal(s.summary.standSales, expectedSales, `stand pays +25% markup ($${expectedSales}) overnight`);
      t.equal(s.money, preMoney + 40 + expectedSales, 'money receives $40 base + +25% stand sales');
      t.equal(s.standStock.length, 0, 'stand stock clears after overnight sale');

      // 4. Ch 3-4 Brass-Spout Watering Jug ($350 upgrade, 2 tiles ahead for 2E, persists across eras, distinct from Ch 5 3-tile tiller).
      await chapter(t, 2, { at: 'store', time: 600 });
      t.expect(!(await t.game('act', 'shopList')).some((e) => e.id === 'brassjug'), 'Ch 2 shop does not sell brassjug');
      await chapter(t, 3, { at: 'store', time: 600, money: 1000 });
      t.expect((await t.game('act', 'shopList')).some((e) => e.id === 'brassjug' && e.price === 350), 'Ch 3 shop offers Brass-spout watering jug for $350');
      await t.game('act', 'face', 'up');
      await t.game('act', 'interact');
      await click(t, 'buy', 'brassjug|1');
      s = await t.state();
      t.equal(s.flags.brassJug, true, 'buying brassjug sets S.flags.brassJug');
      t.equal(s.money, 650, 'brassjug costs $350');
      t.expect(!(await t.game('act', 'shopList')).some((e) => e.id === 'brassjug'), 'brassjug disappears from shop once owned');
      await t.game('act', 'closeAll');
      // Water 2 dry tilled tiles ahead in one pour for 2 energy and 2 water.
      await t.game('setState', { energy: 100, jug: 20, soil: { '6,18': 1, '6,19': 1, '6,20': 1 } });
      await t.game('act', 'teleport', 6, 17, 'down');
      await t.game('act', 'select', 1);
      t.equal(await t.game('act', 'describe'), 'Water 2 tiles', 'Brass-spout jug prompt shows Water 2 tiles');
      await t.game('act', 'render');
      const previewCount = await t.page.evaluate(() => (window.__vovScene.R.lastTargetTiles || []).length);
      t.equal(previewCount, 2, 'Brass-spout jug previews 2 tiles ahead');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.soil['6,18'], 2, 'tile 1 watered');
      t.equal(s.soil['6,19'], 2, 'tile 2 watered');
      t.equal(s.soil['6,20'], 1, 'tile 3 untouched (distinct from 3-tile tiller)');
      t.equal(s.energy, 98, 'watering 2 tiles spends 2 energy');
      t.equal(s.jug, 18, 'watering 2 tiles uses 2 jug water');
      // Single dry tile ahead spends only 1 energy & 1 water.
      await t.game('act', 'teleport', 6, 19, 'down');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.soil['6,20'], 2, 'single remaining dry tile watered');
      t.equal(s.energy, 97, 'watering 1 tile spends 1 energy');
      t.equal(s.jug, 17, 'watering 1 tile uses 1 jug water');
    },
  },
];
