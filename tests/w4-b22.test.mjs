// W4-B22 (wave 4, WF-6 gameplay_systems).
// W6-S6-15: the soak is once a day by S.totalDays (4da7617, wave 2, pinned in time.test.mjs). A save written by the
//   shipped build kept S.day there and never cleared it at an era turn; on load it now means exactly one thing: a soak
//   taken today still blocks a second one today, and a leak from an earlier chapter's day of the same number (or any
//   older day) blocks nothing. Saves written since wave 2 load as they are.
// Every check is deterministic: a fixed run seed, a paused game, saves built from the live state. Nothing waits on time.
import { chapter } from './helpers.mjs';

const liveState = (t) => t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovApp.gm.S)));
// Soak once at the pool from 40 energy; returns the energy after (70 = it worked, 40 = refused).
async function trySoak(t) {
  await t.game('setState', { energy: 40 });
  await t.game('act', 'goto', 'soak', 'up');
  await t.game('act', 'interact');
  const s = await t.state();
  await t.game('act', 'closeAll');
  return s.energy;
}

export const tests = [
  {
    name: 'W6-S6-15 cross-era soak: day N of Chapter 1, then day N of Chapter 2, both soak once',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { money: 500 });
      await t.game('act', 'sleepSkip');
      t.equal(await trySoak(t), 70, 'Ch 1 day 1 soak works');
      t.equal(await trySoak(t), 40, 'a second soak the same day is refused');
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await t.game('act', 'endWipe');
      await t.game('act', 'closeAll');
      await t.game('act', 'sleepSkip');
      const s = await t.state();
      t.equal(`${s.ch}/${s.day}`, '2/1', 'Chapter 2, day 1: the same day number');
      t.equal(await trySoak(t), 70, 'Ch 2 day 1 soak works (no leak from Ch 1 day 1)');
      t.equal(await trySoak(t), 40, 'and only once');
    },
  },
  {
    name: 'W6-S6-15 saves from the shipped build: today\'s soak still blocks, a leaked or older one never does',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 2, { money: 500, time: 600 });
      const base = await liveState(t);
      // The shipped build's state: no ripples (wave 1 added them), no soakClock, soakDay by the chapter's day.
      const old = (o) => { const s = { ...base, ...o, quests: base.quests, npcs: base.npcs }; delete s.ripples; delete s.ripplePeriod; delete s.soakClock; return JSON.stringify({ v: 1, state: s }); };
      const load = async (raw) => t.equal(await t.game('act', 'loadRaw', raw), true, 'the save loads');

      // 1. Chapter 2 day 3 at 10:00, soakDay 3: a soak taken today. No second soak today; tomorrow is free.
      await load(old({ day: 3, totalDays: 20, time: 600, soakDay: 3 }));
      t.equal(await trySoak(t), 40, 'a soak the old build took today still blocks a second one after load');
      await t.game('act', 'sleepSkip');
      t.equal(await trySoak(t), 70, 'the next morning the soak works');

      // 2. The same numbers, written at 06:00 (the old build's own save at wake-up or an era turn): the day had not
      //    begun, so soakDay 3 is Chapter 1's day 3 leaking. It must not block.
      await load(old({ day: 3, totalDays: 20, time: 360, soakDay: 3 }));
      t.equal(await trySoak(t), 70, 'a leaked soak from an earlier chapter blocks nothing');
      t.equal(await trySoak(t), 40, 'and the new soak counts: once a day');

      // 3. An older day's soak (any chapter) blocks nothing, at any hour; nor does a save that never soaked.
      await load(old({ day: 5, totalDays: 22, time: 700, soakDay: 2 }));
      t.equal(await trySoak(t), 70, 'an older day\'s soak blocks nothing');
      await load(old({ day: 5, totalDays: 22, time: 700, soakDay: -1 }));
      t.equal(await trySoak(t), 70, 'a save that never soaked soaks');
      const conv = await liveState(t);
      t.equal(conv.soakClock, 'total', 'a converted save is marked, so a later load reads it as it is');

      // 4. Chapter 1 (day === totalDays): the old and new meanings agree.
      await load(old({ ch: 2, day: 4, totalDays: 4, time: 600, soakDay: 4 }));
      t.equal(await trySoak(t), 40, 'day === totalDays: today\'s soak blocks');

      // 5. Saves written since wave 2 (ripples, totalDays meaning) load as they are, marked or not.
      const cur = (o) => JSON.stringify({ v: 1, state: { ...base, ...o } });
      await load(cur({ day: 3, totalDays: 20, time: 600, soakDay: 20 }));
      t.equal(await trySoak(t), 40, 'a marked save that soaked today (soakDay = totalDays) blocks');
      const unmarked = JSON.parse(cur({ day: 3, totalDays: 20, time: 360, soakDay: 20 }));
      delete unmarked.state.soakClock;
      await load(JSON.stringify(unmarked));
      t.equal(await trySoak(t), 40, 'a wave 2-4 save without the mark keeps its totalDays soak');
      await load(cur({ day: 3, totalDays: 20, time: 600, soakDay: 3 }));
      t.equal(await trySoak(t), 70, 'a marked save\'s soakDay 3 is total day 3, long past: it soaks');

      // 6. Saved and loaded again, nothing moves.
      t.equal(await t.game('act', 'save'), true, 'saved');
      const raw = JSON.parse(await t.game('act', 'rawSave'));
      t.equal(`${raw.state.soakClock}/${raw.state.soakDay}`, `total/${raw.state.totalDays}`, 'the save holds the mark and today\'s soak');
      await load(JSON.stringify(raw));
      t.equal(await trySoak(t), 40, 'reloaded: still soaked today');
    },
  },
];
