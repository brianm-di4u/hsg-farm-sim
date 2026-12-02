// W4-B29 (wave 4, Owner Decisions 165 and 166; STANDARDS rulings 10, 11 and 14).
// W4-OD165-01: each chapter's goal targets are recorded in the save when the chapter starts (S.goalTargets, an additive
//   field older builds ignore). A save without them is mid-chapter on the pre-wave-3 sums, and that chapter keeps them:
//   $3,000 for Ch 2 and Ch 4, $2,000 for the Ch 6 fund (with the fund's old $500 / $1,000 / $2,000 steps, lines and
//   gifts). New chapters and new games use today's $4,000 / $12,000 / $22,000. Nothing a save holds is lowered.
//   The two fixtures are real saves written by a scratch build of pipeline/wave-2 (b6ca85f, the last build before
//   W3-B16 raised the sums), made outside .worktrees: Ch 6 with $1,500 given at the fund box (3 x $500) and a night
//   slept; Ch 4 with $2,376 earned from tomatoes shipped overnight.
// W4-OD166-01: a Chapter Select replay starts with the purse a story arrival brings to that chapter (data.js
//   REPLAY_PURSE, the steady player's mean money on arrival in `node tools/balance.mjs 6`), not the chapter's starter
//   money, and still never touches the story save. Story pacing does not move (97.8 days, Chapter 6 19.0).
// Every check is deterministic: a fixed run seed, a paused clock, nothing random or ambient counted, no fixed waits of
// its own (click() is the shared helper).
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as D from '../src/js/sim/data.js';
import * as sim from '../src/js/sim/sim.js';
import * as save from '../src/js/sim/save.js';
import { chapter, click } from './helpers.mjs';

const fixture = (ch) => fs.readFileSync(new URL(`./fixtures/w4-b29-prewave3-ch${ch}.json`, import.meta.url), 'utf8');
const goal = (s, id) => s.quests.find((q) => q.id === id);
const live = (t) => t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovApp.gm.S)));
const text = (t) => t.page.textContent('#screen');
const sum = (o) => Object.values(o || {}).reduce((a, n) => a + (typeof n === 'number' ? n : 0), 0);
const invOf = (S) => S.inv.filter(Boolean).map((it) => `${it.id}x${it.n ?? 1}`).sort().join(',');

// Everything the fixture holds that a player owns or has earned, compared field by field after loading.
function keeps(t, before, after, where) {
  t.equal(after.money, before.money, `${where}: money kept (${before.money})`);
  t.equal(invOf(after), invOf(before), `${where}: the pack kept`);
  t.equal(JSON.stringify(after.chest), JSON.stringify(before.chest), `${where}: the chest kept`);
  t.equal(after.chapterEarned, before.chapterEarned, `${where}: this chapter's earnings kept (${before.chapterEarned})`);
  t.equal(after.cstats.donated, before.cstats.donated, `${where}: the fund given kept (${before.cstats.donated})`);
  t.equal(JSON.stringify(after.stats), JSON.stringify(before.stats), `${where}: lifetime stats kept`);
  t.equal(JSON.stringify(after.chaptersReached), JSON.stringify(before.chaptersReached), `${where}: reached chapters kept`);
  t.equal(after.almanac.length, before.almanac.length, `${where}: the Almanac kept`);
  t.equal(sum(Object.fromEntries(Object.entries(after.npcs).map(([k, n]) => [k, n.pts]))), sum(Object.fromEntries(Object.entries(before.npcs).map(([k, n]) => [k, n.pts]))), `${where}: friendship kept`);
  for (const [id, st] of Object.entries(before.quests)) t.equal(!!after.quests[id].done, !!st.done, `${where}: ${id} done flag kept`);
}

export const tests = [
  {
    name: 'W4-OD165-01 the save records goal targets at chapter start; an old save gets the pre-wave-3 sums for its chapter only (Node)',
    viewports: ['desktop'],
    async run(t) {
      // Recorded at chapter start, for every chapter, with today's sums.
      for (let ch = 1; ch <= 6; ch++) {
        const gm = sim.newGame({ seed: 5, era: ch });
        t.equal(gm.S.goalTargets.ch, ch, `Ch ${ch}: a new chapter records its own targets`);
        for (const q of D.QUESTS.filter((x) => x.ch === ch && typeof x.n === 'number')) t.equal(gm.S.goalTargets.n[q.id], q.n, `Ch ${ch}: ${q.id} recorded at ${q.n}`);
      }
      // A new-build save loads with the targets it recorded (the legacy fill never touches it).
      for (const ch of [2, 4, 6]) {
        const gm = sim.newGame({ seed: 5, era: ch });
        const s = save.parse(save.serialize(gm.S));
        const q = sim.goalsFor(ch).find((x) => x.type === 'earn' || x.type === 'donate');
        t.equal(sim.goalN(s, q), q.n, `Ch ${ch}: a new save reloads on ${q.id} $${q.n.toLocaleString('en-US')}`);
      }
      // The two real pre-wave-3 saves: their chapter keeps the old sum; nothing else moves.
      const s6 = save.parse(fixture(6)), s4 = save.parse(fixture(4));
      t.equal(JSON.stringify(s6.goalTargets.n), JSON.stringify(sim.chapterTargets(6, true).n), 'the old Ch 6 save gets the Ch 6 pre-wave-3 targets');
      t.equal(sim.goalN(s6, sim.QUEST['c6-fund']), 2000, 'the old Ch 6 save keeps the $2,000 fund');
      t.equal(sim.goalN(s4, sim.QUEST['c4-earn']), 3000, 'the old Ch 4 save keeps the $3,000 earn goal');
      t.equal(sim.goalN(s6, sim.QUEST['c6-friends']), 3, 'targets the retune never touched stay as they are');
      t.equal(D.LEGACY_GOAL_N['c2-earn'], 3000, 'Ch 2 keeps $3,000 in a save from before the field');
      // A save another build turned into a later chapter (its recorded targets name an older chapter) is treated as old.
      const turned = JSON.parse(fixture(4)); turned.state.goalTargets = sim.chapterTargets(3); turned.state.v = 1;
      t.equal(sim.goalN(save.parse(JSON.stringify(turned)), sim.QUEST['c4-earn']), 3000, 'targets recorded for another chapter do not carry over');
      // An era turn records the new chapter's current targets.
      const gm = sim.attach(save.parse(fixture(4)));
      for (const q of sim.goalsFor(4)) gm.S.quests[q.id].done = true;
      sim.turnEra(gm);
      t.equal(gm.S.ch, 5, 'the old Ch 4 save turns to Ch 5');
      t.equal(gm.S.goalTargets.ch, 5, 'and Ch 5 records its own targets at its start');
      for (const q of sim.goalsFor(5)) gm.S.quests[q.id].done = true;
      sim.turnEra(gm);
      t.equal(sim.goalN(gm.S, sim.QUEST['c6-fund']), 22000, 'a chapter started after the load uses today\'s $22,000 fund');
    },
  },
  {
    name: 'W4-OD165-01 a Ch 6 save from the pre-wave-3 build keeps its $2,000 fund: Journal, fund box, steps, gifts and reactions',
    viewports: ['desktop'],
    async run(t) {
      await t.seed(7);
      const raw = fixture(6);
      const before = JSON.parse(raw).state;
      t.equal(before.goalTargets, undefined, 'the fixture is a save from before the field');
      t.equal(await t.game('act', 'loadRaw', raw), true, 'the pre-wave-3 Ch 6 save loads');
      await t.game('pause');
      let s = await t.state();
      t.equal(s.ch, 6, 'in Chapter 6');
      t.equal(JSON.stringify(goal(s, 'c6-fund').progress), JSON.stringify([1500, 2000]), 'the fund goal reads $1,500 of $2,000 (not of $22,000)');
      keeps(t, before, await live(t), 'loaded');
      // The Journal states the save's own target.
      await t.game('scene', 'journal');
      let j = await text(t);
      t.expect(j.includes('Donate $2,000 at the fund box on the Row.') && !j.includes('$22,000'), 'the Journal says "Donate $2,000" for this save');
      t.expect(j.includes('(1,500/2,000)'), 'and shows 1,500/2,000');
      await t.game('act', 'closeAll');
      // The fund box: the old goal, its three steps and its gifts.
      await t.game('act', 'goto', 'fund', 'up');
      await t.game('act', 'interact');
      t.equal((await t.state()).modal, 'fund', 'the fund box opens');
      const f = await text(t);
      t.expect(/of the \$2,000 goal/.test(f) && !/\$22,000|\$11,000/.test(f), 'the fund box names the $2,000 goal and no raised step');
      t.expect(/\$500/.test(f) && /\$1,000/.test(f) && /\$2,000/.test(f), 'the steps are $500, $1,000 and $2,000');
      const gifts = await t.page.$$eval('[data-act="donate"]', (b) => b.map((x) => +x.dataset.arg));
      t.equal(JSON.stringify(gifts), JSON.stringify([250, 500, 1000]), 'the gifts are the old $250 / $500 / $1,000');
      await t.shot('w4-b29-old-save-fund');
      await click(t, 'donate', '500');
      s = await t.state();
      t.expect(goal(s, 'c6-fund').done, 'one more $500 meets the $2,000 goal');
      t.equal(s.fundStage, 2000, 'the fund reaches its $2,000 step');
      t.equal(s.money, before.money - 500, 'the gift took exactly $500');
      t.expect(s.toasts.some((x) => /Restoration fund \$2,000/.test(x)), 'the $2,000 milestone toast fires');
      await t.game('act', 'closeAll');
      const r = await t.game('act', 'talk', 'priya');
      t.equal(r.fundStage, 2000, 'Priya reacts to the $2,000 step');
      t.expect(r.lines.some((x) => x.includes('full $2,000 restoration goal')), `with the $2,000 line (${r.lines.join(' / ')})`);
      await t.game('act', 'closeAll');
      // Saved and loaded again, the chapter still holds its own target.
      await t.game('act', 'save');
      const again = JSON.parse(await t.game('act', 'rawSave')).state;
      t.equal(JSON.stringify(again.goalTargets), JSON.stringify(sim.chapterTargets(6, true)), 'the save now records the Ch 6 targets it kept');
      await t.game('act', 'reloadSave');
      s = await t.state();
      t.equal(goal(s, 'c6-fund').progress[1], 2000, 'and reloads on $2,000');
    },
  },
  {
    name: 'W4-OD165-01 a Ch 4 pre-wave-3 save keeps $3,000; the chapters it reaches next use today\'s sums',
    viewports: ['desktop'],
    async run(t) {
      await t.seed(7);
      const raw = fixture(4), before = JSON.parse(raw).state;
      t.equal(await t.game('act', 'loadRaw', raw), true, 'the pre-wave-3 Ch 4 save loads');
      await t.game('pause');
      let s = await t.state();
      t.equal(JSON.stringify(goal(s, 'c4-earn').progress), JSON.stringify([2376, 3000]), 'Depression-proof reads $2,376 of $3,000 (not of $12,000)');
      keeps(t, before, await live(t), 'loaded');
      await t.game('scene', 'journal');
      const j = await text(t);
      t.expect(j.includes('Earn $3,000 from sales this chapter.') && !j.includes('$12,000'), 'the Journal says "Earn $3,000" for this save');
      await t.game('act', 'closeAll');
      // A night's shipping past $3,000 finishes it, as it would have in the build that wrote the save.
      await t.game('act', 'fill', [['tomato', 20]]);
      t.equal(await t.game('act', 'ship', 'tomato', 20), true, '20 tomatoes in the bin');
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.expect(s.quests.find((q) => q.id === 'c4-earn').done, `Depression-proof completes past $3,000 (earned $${(await live(t)).chapterEarned})`);
      // The next chapters start on today's sums.
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await t.game('act', 'closeAll');
      s = await t.state();
      t.equal(s.ch, 5, 'turned to Ch 5');
      t.equal((await live(t)).goalTargets.ch, 5, 'Ch 5 recorded its targets at its start');
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await t.game('act', 'closeAll');
      s = await t.state();
      t.equal(s.ch, 6, 'turned to Ch 6');
      t.equal(goal(s, 'c6-fund').progress[1], 22000, 'the Ch 6 fund it reaches is today\'s $22,000');
    },
  },
  {
    name: 'W4-OD165-01 a new game uses today\'s $4,000 / $12,000 / $22,000 and keeps them through a save and reload',
    viewports: ['desktop'],
    async run(t) {
      for (const [ch, id, n] of [[2, 'c2-earn', 4000], [4, 'c4-earn', 12000], [6, 'c6-fund', 22000]]) {
        await chapter(t, ch, { at: 'farmDoor' });
        let s = await t.state();
        t.equal(goal(s, id).progress[1], n, `Ch ${ch}: ${id} asks for $${n.toLocaleString('en-US')}`);
        await t.game('act', 'save');
        t.equal(JSON.parse(await t.game('act', 'rawSave')).state.goalTargets.n[id], n, `Ch ${ch}: the save records $${n.toLocaleString('en-US')}`);
        await t.game('act', 'reloadSave');
        s = await t.state();
        t.equal(goal(s, id).progress[1], n, `Ch ${ch}: and reloads on it`);
      }
      await t.game('scene', 'journal');
      t.expect((await text(t)).includes('Donate $22,000 at the fund box on the Row.'), 'the Journal says "Donate $22,000" in a new game');
      await t.game('act', 'closeAll');
      await t.game('act', 'goto', 'fund', 'up');
      await t.game('act', 'interact');
      const gifts = await t.page.$$eval('[data-act="donate"]', (b) => b.map((x) => +x.dataset.arg));
      t.equal(JSON.stringify(gifts), JSON.stringify([500, 1000, 5000]), 'and the fund box gives $500 / $1,000 / $5,000');
    },
  },
  {
    name: 'W4-OD166-01 replay purses are the story arrivals tools/balance.mjs measures, and replays pace like the story (Node)',
    viewports: ['desktop'],
    async run(t) {
      const r = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/balance.mjs', import.meta.url)), '6'], { encoding: 'utf8' });
      const out = r.stdout || '';
      t.equal(r.status, 0, `node tools/balance.mjs 6 exits 0 (${(r.stderr || '').trim().split('\n').slice(-3).join(' / ')})`);
      t.expect(/all six chapters: 97\.8 days/.test(out), 'story pacing is unchanged: all six chapters 97.8 days');
      t.expect(/ch6: income\/day \$[\d.,]+ · days to finish goals 19 ok/.test(out), 'and Chapter 6 19.0 days');
      const line = out.split('\n').find((l) => l.includes('story arrival purse (mean)')) || '';
      for (let ch = 2; ch <= 6; ch++) {
        const m = line.match(new RegExp(`ch${ch} \\$([\\d,.]+)`));
        const arrive = m ? +m[1].replace(/,/g, '') : NaN;
        t.expect(Math.abs(sim.replayPurse(ch) - arrive) <= arrive * 0.1, `Ch ${ch}: replay purse $${sim.replayPurse(ch)} is within 10% of the story arrival $${arrive}`);
      }
      t.equal(sim.replayPurse(1), D.CHAPTERS[1].startMoney, 'Ch 1 (no arrival) replays with its starting money');
      for (let ch = 1; ch <= 6; ch++) {
        const m = out.match(new RegExp(`ch${ch} replay days: .*-> replay purse ([\\d.]+) `));
        const days = m ? +m[1] : NaN;
        t.expect(days >= 12 && days <= 28, `Ch ${ch}: a replay from its purse takes ${days} days (12-28)`);
      }
      t.expect(/Power-Budget Gate: PASS/.test(out), 'the balance gate passes');
    },
  },
  {
    name: 'W4-OD166-01 Chapter Select starts each replay with a story arrival\'s purse and never touches the story save',
    viewports: ['desktop'],
    async run(t) {
      await t.seed(9);
      await chapter(t, 3, { at: 'farmDoor', money: 777, setup: { chaptersReached: [1, 2, 3, 4, 5, 6] } });
      await t.game('act', 'save');
      // Quitting the story to the title saves it once more; the story save is read after that.
      await t.game('scene', 'title');
      const storyBefore = await t.page.evaluate(() => localStorage.getItem('vov-farm-save'));
      t.expect(!!storyBefore && JSON.parse(storyBefore).state.money === 777, 'a story save on Chapter 3 with $777');
      for (const ch of [1, 2, 3, 4, 5, 6]) {
        await t.game('scene', 'title');
        await click(t, 'open', 'chapters');
        await click(t, 'chapter', String(ch));
        await t.game('pause');
        const s = await t.state();
        t.equal(s.ch, ch, `Chapter Select starts Chapter ${ch}`);
        t.equal(s.saveMode, 'replay', `Ch ${ch}: in the replay slot`);
        t.equal(s.money, D.REPLAY_PURSE[ch], `Ch ${ch}: the replay starts with $${D.REPLAY_PURSE[ch].toLocaleString('en-US')}`);
        if (ch > 1) t.expect(s.money > D.CHAPTERS[ch].startMoney, `Ch ${ch}: more than the $${D.CHAPTERS[ch].startMoney} starter money`);
        t.equal(JSON.parse(await t.page.evaluate(() => localStorage.getItem('vov-farm-replay'))).state.money, D.REPLAY_PURSE[ch], `Ch ${ch}: the replay slot holds that purse`);
        t.equal(await t.page.evaluate(() => localStorage.getItem('vov-farm-save')), storyBefore, `Ch ${ch}: the story save is byte-for-byte untouched`);
      }
      await t.shot('w4-b29-ch6-replay-purse');
      // Playing and quitting the replay still saves only the replay (W4-B16's wording stays).
      await t.game('act', 'sleepSkip');
      await t.game('scene', 'pause');
      t.equal(await t.page.textContent('#screen [data-act="title"]'), 'Save replay & return to title', 'Pause still offers "Save replay & return to title"');
      await click(t, 'title');
      t.equal(await t.page.evaluate(() => localStorage.getItem('vov-farm-save')), storyBefore, 'the story save is untouched after a replay night and quit');
      await click(t, 'continue');
      const s = await t.state();
      t.equal(s.ch, 3, 'Continue resumes the story on Chapter 3');
      t.equal(s.money, 777, 'with its own $777');
    },
  },
];
