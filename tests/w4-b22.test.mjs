// W4-B22 (wave 4, WF-6 gameplay_systems).
// W6-S6-15: the soak is once a day by S.totalDays (4da7617, wave 2, pinned in time.test.mjs). A save written by the
//   shipped build kept S.day there and never cleared it at an era turn; on load it now means exactly one thing: a soak
//   taken today still blocks a second one today, and a leak from an earlier chapter's day of the same number (or any
//   older day) blocks nothing. Saves written since wave 2 load as they are.
// W6-S3-06: see below. W6-S4-11: the pen's hay mound and waiting-product bubble (W2-S1-03, 5e557dc) are checked by
//   level and state; a scratch now lifts the pixel gift heart over each animal (none under reduced motion).
// Every check is deterministic: a fixed run seed, a paused game, saves built from the live state. Nothing waits on time. Only
// the pen's own hearts are counted (tagged `pet`, ruling 9).
import * as D from '../src/js/sim/data.js';
import { chapter, click } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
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

// W6-S3-06: talking to a neighbour never takes goods; a delivery goes over only on a Hand over button that names what it
// takes: the whole order, the part carried now ("for now", kept on the request), or one crop of the player's choosing
// for June's variety request. Rewards are paid once, on the last piece, unchanged.
const handSel = (npc, q, pick) => `[data-act="handin"][data-arg="${npc}|${q}${pick ? '|' + pick : ''}"]`;
const qOf = (s, id) => s.quests.find((q) => q.id === id);
const packN = (s, id) => s.inv.filter((i) => i.id === id).reduce((a, i) => a + i.n, 0);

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
  {
    name: 'W6-S3-06 every delivery request: a talk takes nothing, Hand over names what it takes and pays the reward once',
    viewports: ['desktop'],
    async run(t) {
      // Goods that finish each order outright, no other open order needing them (fish for kind:fish, heirlooms for
      // produce, four different crops for June).
      const fill = (q) => q.type === 'variety' ? ['peanut', 'collards', 'tomato', 'corn'].map((id) => ({ id, n: 1 }))
        : Object.entries(q.items).map(([it, n]) => ({ id: it === 'kind:fish' ? 'bream' : it === 'kind:produce' ? 'heirloom' : it, n }));
      const reqs = D.QUESTS.filter((q) => q.type === 'deliver' || q.type === 'variety');
      t.equal(reqs.length, 16, 'the six chapters have 16 delivery requests');
      for (const q of reqs) {
        await chapter(t, q.ch, { at: 'farmDoor', time: 1260, money: 1000 });
        await t.game('setState', { inv: [{ id: 'hoe' }, ...fill(q)] });
        const before = await t.state();
        await t.game('act', 'talk', q.giver);
        let s = await t.state();
        t.equal(JSON.stringify(s.inv), JSON.stringify(before.inv), `${q.id}: talking to ${q.giver} takes nothing`);
        t.expect(!qOf(s, q.id).done && s.money === before.money, `${q.id}: not done, nothing paid by the talk`);
        const btn = q.type === 'variety' ? handSel(q.giver, q.id) + '.full' : handSel(q.giver, q.id);
        const label = (await t.page.textContent(btn)).trim();
        const want = fill(q).map((g) => new RegExp(`×${g.n}\\b`));
        t.expect(/^Hand over /.test(label) && want.every((re) => re.test(label)) && !/for now/.test(label), `${q.id}: the button names the whole order ("${label}")`);
        await t.page.click(btn);
        s = await t.state();
        t.expect(qOf(s, q.id).done, `${q.id}: done on Hand over`);
        t.equal(s.money - before.money, q.reward.money, `${q.id}: the reward is $${q.reward.money}, paid once`);
        t.equal(fill(q).reduce((a, g) => a + packN(s, g.id), 0), 0, `${q.id}: exactly the named goods were taken`);
        t.equal(await t.page.$(handSel(q.giver, q.id)), null, `${q.id}: no Hand over left once it is done`);
        await t.game('act', 'closeAll');
      }
    },
  },
  {
    name: 'W6-S3-06 a part for now: Ora keeps 4 goat milk on the order, the tracker counts it, a reload keeps it, the rest finishes it',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 4, { at: 'farmDoor', time: 600, money: 1000 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'goatmilk', n: 4 }] });
      await t.game('act', 'talk', 'ora');
      t.equal((await t.page.textContent(handSel('ora', 'c4-court'))).trim(), 'Hand over Goat milk ×4 for now', 'the part button says what it takes, for now');
      await t.shot('w4b22-handin-part');
      await t.checkLayout();
      await click(t, 'handin', 'ora|c4-court');
      let s = await t.state();
      t.equal(packN(s, 'goatmilk'), 0, 'the 4 goat milk went over');
      t.expect(!qOf(s, 'c4-court').done && s.money === 1000, 'the order is still open and nothing is paid yet');
      t.equal(JSON.stringify(qOf(s, 'c4-court').progress.slice(0, 2)), '[4,12]', 'the tracker counts the 4 handed over');
      const txt = await t.page.textContent('.dialog');
      t.expect(/Still wanted: Goat milk ×2, Sweet potato ×6\./.test(txt), 'Ora says what is still wanted');
      t.equal(await t.page.$(handSel('ora', 'c4-court')), null, 'with nothing more to give, no Hand over is left');
      await t.game('act', 'closeAll');
      // Saved and loaded, the part stays on the order.
      t.equal(await t.game('act', 'save'), true, 'saved');
      const raw = await t.game('act', 'rawSave');
      t.equal(JSON.parse(raw).state.quests['c4-court'].got.goatmilk, 4, 'the save holds the 4');
      t.equal(await t.game('act', 'loadRaw', raw), true, 'reloaded');
      // The rest: 2 goat milk (of 5 carried) and 6 sweet potatoes finish it; 3 goat milk stay in the pack.
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'goatmilk', n: 5 }, { id: 'sweetpotato', n: 6 }] });
      await t.game('act', 'talk', 'ora');
      t.equal((await t.page.textContent(handSel('ora', 'c4-court'))).trim(), 'Hand over Goat milk ×2, Sweet potato ×6', 'the button asks only for the rest');
      await click(t, 'handin', 'ora|c4-court');
      s = await t.state();
      t.expect(qOf(s, 'c4-court').done, 'the order is done');
      t.equal(s.money, 1000 + 520, 'the reward, $520, is paid once');
      t.equal(`${packN(s, 'goatmilk')}/${packN(s, 'sweetpotato')}`, '3/0', 'only the 2 goat milk still wanted were taken');
      await t.game('act', 'closeAll');
      // Keep delivery-quest items holds back only what an order still wants after a part went over.
      await chapter(t, 3, { at: 'farmDoor', time: 600 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'tomato', n: 6 }] });
      await t.game('act', 'talk', 'duval');
      await click(t, 'handin', 'duval|c3-hotel');
      await t.game('act', 'closeAll');
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'tomato', n: 10 }] });
      await t.game('act', 'goto', 'bin', 'up');
      await t.game('act', 'interact');
      await click(t, 'shipall');
      s = await t.state();
      t.equal(packN(s, 'tomato'), 4, 'Keep holds back the 4 tomatoes the hotel still wants, and ships 6');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W6-S3-06 June\'s variety request: the player picks each crop; Sal\'s peppers go only when chosen',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 4, { at: 'farmDoor', time: 600, money: 1000 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'pepper', n: 8 }, { id: 'sweetpotato', n: 6 }, { id: 'peanut', n: 2 }, { id: 'collards', n: 2 }] });
      await t.game('act', 'talk', 'june');
      let s = await t.state();
      t.equal(packN(s, 'pepper') + packN(s, 'sweetpotato') + packN(s, 'peanut') + packN(s, 'collards'), 18, 'talking to June takes nothing');
      t.expect(/needs these/.test(await t.page.textContent(handSel('june', 'c4-report', 'pepper'))), 'the pepper button says another order needs them');
      t.equal(await t.page.$(handSel('june', 'c4-report') + '.full'), null, 'no one-press Hand over while only reserved crops would finish it');
      await t.shot('w4b22-handin-variety');
      await t.checkLayout();
      await click(t, 'handin', 'june|c4-report|peanut');
      s = await t.state();
      t.equal(`${packN(s, 'peanut')}/${packN(s, 'pepper')}/${packN(s, 'sweetpotato')}/${packN(s, 'collards')}`, '1/8/6/2', 'only the chosen peanut went over');
      t.equal(await t.page.$(handSel('june', 'c4-report', 'peanut')), null, 'a crop already given is not offered again');
      t.expect(/1 of 4 different crops handed over/.test(await t.page.textContent('.dialog')), 'June counts it');
      await click(t, 'handin', 'june|c4-report|collards');
      await click(t, 'handin', 'june|c4-report|pepper');
      s = await t.state();
      t.expect(!qOf(s, 'c4-report').done && s.money === 1000, '3 of 4: still open, nothing paid');
      t.equal(packN(s, 'pepper'), 7, 'one pepper, chosen by the player');
      await click(t, 'handin', 'june|c4-report|sweetpotato');
      s = await t.state();
      t.expect(qOf(s, 'c4-report').done, 'the fourth crop finishes the report');
      t.equal(s.money, 1000 + 300, 'the $300 reward is paid once');
      t.equal(`${packN(s, 'peanut')}/${packN(s, 'pepper')}/${packN(s, 'sweetpotato')}/${packN(s, 'collards')}`, '1/7/5/1', 'one of each chosen crop, nothing else');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W6-S3-06 lifetime shipped counts every sale and shipment; the Journal\'s Family ledger shows the totals from Chapter 1; older saves default sensibly',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 1, { at: 'farmDoor', time: 600, money: 100 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'corn', n: 6 }, { id: 'radish', n: 4 }], stats: { shipped: 0, earned: 0, caught: 0, harvested: 0 } });
      await t.game('act', 'sell', 'corn', 2);
      let s = await t.state();
      t.equal(s.stats.shipped, 2, 'a shop sale counts (2)');
      await t.game('act', 'undoSale');
      t.equal((await t.state()).stats.shipped, 0, 'and its Undo takes it back');
      await t.game('act', 'sell', 'corn', 1);
      await t.game('act', 'ship', 'radish', 4);
      t.equal((await t.state()).stats.shipped, 1, 'the bin counts on payment, not when filled');
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.stats.shipped, 5, 'the overnight bin counts (1 sold + 4 shipped)');
      // The Journal's Goals tab: the family's lifetime totals, in Chapter 1 already, above the (empty) Chronicle.
      await t.game('setState', { stats: { harvested: 1234, caught: 7, earned: 5678 }, totalDays: 41 });
      await t.game('scene', 'journal');
      const txt = await t.page.textContent('#screen');
      t.expect(/Family ledger · 41 days farmed · 1,234 harvested · 5 shipped · 7 fish caught · \$5,678 earned/.test(txt), `the Family ledger shows the totals (${(txt.match(/Family ledger[^]{0,90}/) || [''])[0]})`);
      t.expect(!/Vale Family Chronicle/.test(txt), 'Chapter 1 still has no Chronicle block (w4-b05)');
      await t.shot('w4b22-family-ledger');
      await t.checkLayout();
      await t.game('act', 'closeAll');
      // An older save: lifetime shipped was never counted (0) though this chapter shipped 9; it reads 9. A save whose
      // total is higher keeps it; a save without stats gets zeros.
      const base = await liveState(t);
      const load = async (o) => t.equal(await t.game('act', 'loadRaw', JSON.stringify({ v: 1, state: { ...base, ...o } })), true, 'the save loads');
      await load({ stats: { shipped: 0, earned: 900, caught: 1, harvested: 20 }, cstats: { ...base.cstats, shipped: { corn: 5, radish: 4 } } });
      s = await t.state();
      t.equal(`${s.stats.shipped}/${s.stats.earned}/${s.stats.harvested}`, '9/900/20', 'an old save\'s shipped total reads at least this chapter\'s 9; the rest unchanged');
      await load({ stats: { shipped: 300, earned: 900, caught: 1, harvested: 20 }, cstats: { ...base.cstats, shipped: { corn: 5 } } });
      t.equal((await t.state()).stats.shipped, 300, 'a higher lifetime total is kept');
      const noStats = { ...base }; delete noStats.stats;
      t.equal(await t.game('act', 'loadRaw', JSON.stringify({ v: 1, state: { ...noStats, cstats: { ...base.cstats, shipped: {} } } })), true, 'a save without stats loads');
      t.equal(JSON.stringify((await t.state()).stats), '{"shipped":0,"earned":0,"caught":0,"harvested":0}', 'with zeros');
    },
  },
  {
    name: 'W6-S4-11 pen cues: hay fill by level, a waiting milk/egg bubble, a heart puff per animal on a scratch (none under reduced motion)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 2, { at: 'trough', time: 600, money: 3000 });
      await waitArt(t);
      await t.game('act', 'buy', 'animal', 2);
      await t.game('setState', { inv: [{ id: 'hoe' }], trough: 0, penOut: {} });
      // The trough as drawn at a pinned clock: the gold hay pixels in its basin and the cream bubble above it.
      const trough = (ms, reduced = false) => t.page.evaluate(([ms, reduced]) => {
        const sc = window.__vovScene, R = sc.R;
        R.reduced = reduced; window.__game.act('clock', ms);
        const u = R.u, tx = Math.round((16.5 - R.cam.x) * u), ty = Math.round((12.9 - R.cam.y) * u);
        const hay = R.ctx.getImageData(tx - 20, ty - 26, 40, 14).data, bub = R.ctx.getImageData(tx - 14, ty - 60, 28, 34).data;
        let gold = 0, cream = 0, top = -1;
        for (let i = 0; i < hay.length; i += 4) if (hay[i] > 210 && hay[i + 1] > 180 && hay[i + 2] < 130) gold++;
        for (let i = 0; i < bub.length; i += 4) if (bub[i] > 240 && bub[i + 1] > 235 && bub[i + 2] > 200) { cream++; if (top < 0) top = Math.floor(i / 4 / 28); }
        R.reduced = false;
        return { state: R.lastTroughState, gold, cream, top };
      }, [ms, reduced]);
      // 1. Hay fill by level: none when empty, more as the trough fills (1, 10, 20 of 20).
      const lv = {};
      for (const n of [0, 1, 10, 20]) { await t.game('setState', { trough: n }); lv[n] = await trough(1000); }
      t.expect(lv[0].gold <= 2, `an empty trough shows no hay (${lv[0].gold} px of the scenery's own)`);
      t.expect(lv[1].gold > lv[0].gold + 20, `1 hay shows a mound (${lv[0].gold} -> ${lv[1].gold} px)`);
      t.expect(lv[10].gold > lv[1].gold && lv[20].gold > lv[10].gold, `the mound grows with the level: ${lv[1].gold} < ${lv[10].gold} < ${lv[20].gold} px`);
      t.equal(lv[20].state.trough, 20, 'drawn from S.trough');
      // 2. The waiting-product bubble: the product's own icon over the trough while S.penOut holds it, none after.
      t.equal(lv[20].cream, 0, 'no bubble while nothing waits');
      await t.game('setState', { penOut: { milk: 2 } });
      const a = await trough(0), b = await trough(565);
      t.expect(a.cream > 40 && a.state.penOut?.id === 'milk', `waiting milk shows its bubble (${a.cream} px)`);
      t.expect(a.top !== b.top, `the bubble bobs (${a.top} -> ${b.top})`);
      const ra = await trough(0, true), rb = await trough(565, true);
      t.expect(ra.cream > 40 && ra.top === rb.top, `reduced motion: the bubble shows and holds still (${ra.top} / ${rb.top})`);
      await t.game('setState', { penOut: { milk: 0, egg: 3 } });
      t.equal((await trough(0)).state.penOut?.id, 'egg', 'eggs waiting show the egg icon');
      await t.shot('w4b22-pen-hay-bubble');
      // Collecting takes it: the bubble goes.
      await t.game('act', 'clock', null);
      await t.game('act', 'goto', 'trough', 'up');
      await t.game('act', 'interact');
      const got = await trough(0);
      t.equal(got.state.penOut, null, 'collected: nothing waits, so no bubble is drawn');
      // 3. A scratch (nothing to collect, no feed in hand) lifts one heart over each animal; reduced motion none.
      await t.game('act', 'clock', null);
      const scratch = (reduced) => t.page.evaluate((reduced) => {
        const sc = window.__vovScene; sc.clearFx(); sc.R.reduced = reduced;
        window.__game.act('interact');
        const hearts = sc.R.particles.filter((p) => p.pet).map((p) => ({ tier: p.tier, heart: !!p.heart, x: p.x }));
        sc.R.reduced = false;
        return { hearts, others: sc.R.particles.filter((p) => p.heart && !p.pet).length, petDay: window.__vovApp.gm.S.animals.map((a) => a.petDay), day: window.__vovApp.gm.S.day };
      }, reduced);
      const p1 = await scratch(false);
      t.equal(p1.hearts.length, 2, `a scratch lifts a heart over each of the 2 animals (${JSON.stringify(p1.hearts)})`);
      t.expect(p1.hearts.every((h) => h.heart && h.tier === 2), 'the pixel heart, on the action tier');
      t.expect(p1.petDay.every((d) => d === p1.day), 'and the animals count as petted today');
      const p0 = await scratch(true);
      t.equal(p0.hearts.length, 0, 'reduced motion: no heart puff');
      await t.game('setState', { penOut: { milk: 1 } });
      const pc = await scratch(false);
      t.equal(pc.hearts.length, 0, 'collecting is a pickup, not a scratch: no hearts');
      await t.game('act', 'closeAll');
      await scratch(false);
      await t.game('step', 10);
      await t.shot('w4b22-pen-hearts', { wait: false });
    },
  },
];
