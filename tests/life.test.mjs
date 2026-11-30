import { chapter, click, freeField } from './helpers.mjs';

const npc = (s, id) => s.npcs.find((n) => n.id === id);

export const tests = [
  {
    name: 'npc schedules',
    async run(t) {
      await chapter(t, 2, { at: 'town' });
      let s = await t.state();
      t.expect(npc(s, 'corinna').hidden, 'at dawn people are indoors');
      await t.game('setState', { time: 595 });
      await t.game('step', 500);
      s = await t.state();
      const c = npc(s, 'corinna');
      t.equal(c.place, 'store', 'Corinna goes to the store at 10:00');
      t.expect(!c.hidden, 'she is out and about');
      const store = s.places.store;
      t.expect(Math.abs(c.tx - store.x) <= 1 && Math.abs(c.ty - store.y) <= 1, `she reached the store front (${c.tx},${c.ty} vs ${store.x},${store.y})`);
      await t.game('act', 'teleport', store.x + 1, store.y + 1, 'up');
      await t.shot('29-town-morning');
      await t.game('setState', { time: 1300 });
      await t.game('step', 600);
      s = await t.state();
      t.expect(s.npcs.every((n) => n.hidden), 'everyone is home by 23:00');
      await t.game('setState', { time: 1050 });
      await t.game('step', 300);
      await t.game('act', 'goto', 'town');
      await t.shot('30-town-evening');
    },
  },
  {
    name: 'dialogue, friendship and gifts',
    async run(t) {
      await chapter(t, 1, { at: 'tradeCamp' });
      await t.game('pause');
      await t.game('setState', { time: 700, inv: [{ id: 'hoe' }, { id: 'hickory', n: 2 }, { id: 'acorn', n: 2 }, { id: 'corn', n: 1 }] });
      await t.game('step', 400);
      await t.game('pause');
      let s = await t.state();
      const j = npc(s, 'josiah');
      t.equal(j.place, 'tradeCamp', 'Josiah is at the trade camp at noon');
      await t.game('act', 'teleport', j.tx, j.ty - 1, 'down');
      await t.page.keyboard.press('KeyE');
      await t.game('step', 1);
      s = await t.state();
      t.equal(s.modal, 'dialog', 'E talks to the person in front');
      t.equal(npc(s, 'josiah').pts, 3, 'first talk of the day +3');
      const txt = await t.page.textContent('#screen');
      t.expect(/Josiah Crane/.test(txt) && /Trapper/.test(txt), 'dialogue shows name and role');
      await t.shot('31-dialogue');
      await t.checkLayout();
      await click(t, 'close');
      await t.game('act', 'selectItem', 'hickory');
      await t.game('act', 'talk', 'josiah');
      s = await t.state();
      t.equal(npc(s, 'josiah').pts, 3, 'talking twice the same day adds nothing');
      await click(t, 'give', 'josiah');
      s = await t.state();
      t.equal(npc(s, 'josiah').pts, 15, 'a loved gift +12');
      t.expect(/lights up/.test(await t.page.textContent('#screen')), 'love reaction shown');
      await t.shot('32-gift');
      t.equal((await t.game('act', 'give', 'josiah', 'hickory')).already, true, 'one gift a day');
      await t.game('act', 'closeAll');
      await t.game('act', 'sleepSkip');
      await t.game('act', 'give', 'josiah', 'acorn');
      s = await t.state();
      t.equal(npc(s, 'josiah').pts, 11, 'a disliked gift −4');
      // Hearts unlock lines with facts.
      await t.game('setState', { npcs: { josiah: { pts: 45 } } });
      let seen = '';
      for (let d = 0; d < 6 && !/thermometers/.test(seen); d++) { await t.game('act', 'sleepSkip'); const r = await t.game('act', 'talk', 'josiah'); seen += r.lines.join(' '); await t.game('act', 'closeAll'); }
      t.expect(/thermometers/.test(seen), 'two-heart line appears');
      t.expect((await t.state()).almanacIds.includes('f-temp-1804'), 'its fact is added to the almanac');
    },
  },
  {
    name: 'quests and the journal',
    async run(t) {
      await chapter(t, 1, { at: 'tradeCamp' });
      await t.game('setState', { time: 700, inv: [{ id: 'hoe' }, { id: 'corn', n: 10 }, { id: 'squash', n: 4 }, { id: 'bream', n: 3 }, { id: 'catfish', n: 2 }] });
      await t.game('step', 400);
      let s = await t.state();
      const m = npc(s, 'margaux');
      const money = s.money;
      await t.game('act', 'teleport', m.tx, m.ty - 1, 'down');
      await t.game('act', 'interact');
      // W6-S3-06: talking takes nothing; the order goes over on its Hand over button.
      t.expect(!(await t.state()).quests.find((q) => q.id === 'c1-trade').done, 'talking alone hands nothing over');
      await click(t, 'handin', 'margaux|c1-trade');
      s = await t.state();
      t.expect(s.quests.find((q) => q.id === 'c1-trade').done, "The trader's order complete");
      t.equal(s.money, money + 120, 'reward paid');
      t.expect(!s.inv.some((i) => i.id === 'corn' || i.id === 'bream'), 'items handed over');
      t.expect(s.toasts.some((x) => /Goal complete: The trader's order/.test(x)), 'goal toast');
      await t.game('act', 'closeAll');
      // A visit quest pops a history card.
      await t.game('act', 'goto', 'springs');
      await t.game('step', 20);
      s = await t.state();
      t.expect(s.quests.find((q) => q.id === 'c1-springs').done, 'Read the springs done by walking there');
      await t.page.keyboard.press('KeyL');
      s = await t.state();
      if (s.modal === 'card') { await t.game('act', 'cardNext'); await t.page.keyboard.press('KeyL'); }
      s = await t.state();
      t.equal(s.modal, 'journal', 'L opens the journal');
      await t.shot('33-journal-goals');
      await click(t, 'jtab', 'quests');
      await t.shot('33b-journal-quests');
      await click(t, 'jtab', 'people');
      await t.shot('33c-journal-people');
      await click(t, 'jtab', 'almanac');
      const alm = await t.page.textContent('#screen');
      t.expect(/Source:/.test(alm), 'almanac lists sources');
      await t.shot('52-almanac');
      await t.checkLayout();
    },
  },
  {
    name: 'fishing',
    async run(t) {
      await chapter(t, 1, { at: 'creek' });
      await t.game('act', 'face', 'right');
      await t.game('act', 'selectItem', 'rod');
      // Cast until something bites (some casts come back empty).
      let s, bites = 0, empties = 0;
      for (let i = 0; i < 8 && !bites; i++) {
        await t.game('setState', { energy: 100 });
        await t.page.keyboard.press('Space'); await t.game('step', 1);
        s = await t.state();
        t.expect(s.fishing && s.fishing.phase === 'wait', 'line in the water');
        s = await t.stepUntil((st) => !st.fishing || st.fishing.phase === 'bite', { max: 400, chunk: 5 });
        if (s.fishing) bites++; else empties++;
      }
      t.expect(bites === 1, `a fish bites (after ${empties} empty casts)`);
      await t.shot('26-bite');
      await t.page.keyboard.press('Space'); await t.game('step', 1);
      s = await t.state();
      t.expect(!s.fishing && s.inv.some((i) => ['bream', 'catfish', 'drum', 'gar'].includes(i.id)), 'caught a creek fish');
      await t.shot('27-catch', { wait: false });
      // Too late.
      for (let i = 0; i < 10; i++) {
        await t.page.keyboard.press('Space'); await t.game('step', 1);
        s = await t.stepUntil((st) => !st.fishing || st.fishing.phase === 'bite', { max: 400, chunk: 5 });
        if (s.fishing) break;
      }
      await t.game('step', 40);
      s = await t.state();
      t.expect(!s.fishing && s.toasts.some((x) => /got away/.test(x)), 'too slow: it got away');
      // Too early.
      await t.page.keyboard.press('Space'); await t.game('step', 3);
      await t.page.keyboard.press('Space'); await t.game('step', 1);
      s = await t.state();
      t.expect(!s.fishing && s.toasts.some((x) => /Too early/.test(x)), 'too early');
      // Timing assist widens the window.
      await t.page.evaluate(() => { window.__vovApp.gm.S.assist = true; });
      await t.page.keyboard.press('Space'); await t.game('step', 1);
      s = await t.state();
      if (s.fishing) t.equal(s.fishing.win, 54, 'assist window 54 ticks (0.9 s)');
      // Lake fish from chapter 4.
      await chapter(t, 4, { at: 'lake' });
      await t.game('step', 20); // arriving at the shore completes a visit quest and shows its card
      t.equal((await t.state()).modal, 'card', 'the lake visit shows a history card');
      await t.game('act', 'closeAll');
      await t.game('act', 'face', 'down');
      await t.game('act', 'selectItem', 'rod');
      let caught = null;
      for (let i = 0; i < 12 && !caught; i++) {
        await t.game('setState', { energy: 100 });
        await t.page.keyboard.press('Space'); await t.game('step', 1);
        s = await t.stepUntil((st) => !st.fishing || st.fishing.phase === 'bite', { max: 400, chunk: 5 });
        if (s.fishing) { await t.page.keyboard.press('Space'); await t.game('step', 1); s = await t.state(); caught = s.inv.find((x) => ['bass', 'crappie', 'whitebass', 'bream', 'catfish'].includes(x.id)); }
      }
      t.expect(caught, 'caught a lake fish in chapter 4 (' + (caught && caught.id) + ')');
    },
  },
  {
    name: 'fishing ripples, dry-cast refund, and morning bridge catfish',
    async run(t) {
      // 1. Deterministic 2-4 ripple hotspots per water zone (Ch 1 creek; Ch 4 creek + lake) and period refresh.
      await chapter(t, 1, { at: 'creek', time: 480 });
      let s = await t.state();
      const creek1 = s.ripples.filter((r) => r.water === 'creek');
      t.expect(creek1.length >= 2 && creek1.length <= 4, `Ch 1 spawns 2-4 creek ripples (${creek1.length})`);
      const rip = creek1[0];
      // Stand on a walkable neighbor facing the ripple tile.
      const stand = await t.page.evaluate(({ rx, ry }) => {
        const gm = window.__vovApp.gm;
        const dirs = [[-1, 0, 'right'], [1, 0, 'left'], [0, -1, 'down'], [0, 1, 'up']];
        for (const [dx, dy, face] of dirs) {
          const sx = rx + dx, sy = ry + dy;
          if (!window.__game.act('blocked', sx, sy)) return { x: sx, y: sy, face };
        }
        return null;
      }, { rx: rip.x, ry: rip.y });
      t.expect(stand, `ripple (${rip.x},${rip.y}) has a walkable casting spot`);
      await t.game('act', 'teleport', stand.x, stand.y, stand.face);
      await t.game('act', 'selectItem', 'rod');
      t.equal(await t.game('act', 'describe'), 'Fish the ripples', 'prompt identifies ripple hotspot');
      await t.shot('26b-fishing-ripples');

      // 2. Ripple casts guarantee 0% empty rate and faster bites (45-120 ticks).
      for (let i = 0; i < 12; i++) {
        await t.game('setState', { energy: 100 });
        await t.page.keyboard.press('Space'); await t.game('step', 1);
        s = await t.state();
        t.expect(s.fishing && s.fishing.ripple === true, 'cast into ripple flags ripple=true');
        t.equal(s.fishing.empty, false, 'ripple cast guarantees 0% empty rate');
        t.expect(s.fishing.biteAt >= 45 && s.fishing.biteAt <= 120, `ripple biteAt ${s.fishing.biteAt} in 45..120`);
        s = await t.stepUntil((st) => !st.fishing || st.fishing.phase === 'bite', { max: 140, chunk: 5 });
        t.expect(s.fishing && s.fishing.phase === 'bite', 'ripple cast always bites cleanly');
        await t.page.keyboard.press('Space'); await t.game('step', 1);
      }

      // 3. Period shift at 12:00 refreshes ripples deterministically; Ch 4 spawns both creek and lake ripples.
      const morningKeys = creek1.map((r) => `${r.x},${r.y}`).sort().join('|');
      await t.game('setState', { time: 719 });
      await t.game('step', 20);
      s = await t.state();
      const afternoonKeys = s.ripples.filter((r) => r.water === 'creek').map((r) => `${r.x},${r.y}`).sort().join('|');
      t.expect(s.ripples.length >= 2 && s.ripples.length <= 4, 'afternoon period keeps 2-4 creek ripples');
      t.expect(afternoonKeys !== morningKeys, 'ripples refresh at noon period transition');

      await chapter(t, 4, { at: 'lake', time: 480 });
      s = await t.state();
      const ch4Creek = s.ripples.filter((r) => r.water === 'creek');
      const ch4Lake = s.ripples.filter((r) => r.water === 'lake');
      t.expect(ch4Creek.length >= 2 && ch4Creek.length <= 4, `Ch 4 spawns 2-4 creek ripples (${ch4Creek.length})`);
      t.expect(ch4Lake.length >= 2 && ch4Lake.length <= 4, `Ch 4 spawns 2-4 lake ripples (${ch4Lake.length})`);

      // 4. Calm open water: dry cast refunds 2 energy (net -2 instead of -4).
      await chapter(t, 1, { at: 'creek', time: 840 });
      const calmTile = await t.page.evaluate(() => {
        const S = window.__vovApp.gm.S;
        for (let y = 14; y <= 26; y++) {
          if (!S.ripples[`22,${y}`] && !window.__game.act('blocked', 21, y)) return { x: 22, y };
        }
        return { x: 22, y: 18 };
      });
      await t.game('act', 'teleport', calmTile.x - 1, calmTile.y, 'right');
      await t.game('act', 'selectItem', 'rod');
      await t.game('setState', { energy: 100 });
      await t.page.keyboard.press('Space'); await t.game('step', 1);
      s = await t.state();
      t.equal(s.energy, 96, 'casting spends 4 energy upfront');
      t.equal(s.fishing.ripple, false, 'calm tile cast has ripple=false');
      await t.page.evaluate(() => { window.__vovApp.gm.S.fishing.empty = true; window.__vovApp.gm.S.fishing.biteAt = 5; });
      await t.game('step', 10);
      s = await t.state();
      t.equal(s.fishing, null, 'dry cast finishes');
      t.equal(s.energy, 98, 'dry cast refunds 2 energy (net -2)');
      t.expect(s.toasts.some((x) => /Nothing is biting/.test(x) && /\+2 energy/.test(x)), 'dry cast toast notes 2-energy refund');

      // 5. Morning (< 11:00) and creek-bridge proximity (y=13 / y=27) boost Channel Catfish weight, and ripples boost rare species.
      await t.game('setState', { time: 840 });
      const wAfternoonMid = Object.fromEntries(await t.game('act', 'fishWeights', 'creek', { y: 20, ripple: false }));
      const wAfternoonBridge = Object.fromEntries(await t.game('act', 'fishWeights', 'creek', { y: 14, ripple: false }));
      const wRippleMid = Object.fromEntries(await t.game('act', 'fishWeights', 'creek', { y: 20, ripple: true }));
      await t.game('setState', { time: 480 });
      const wMorningMid = Object.fromEntries(await t.game('act', 'fishWeights', 'creek', { y: 20, ripple: false }));
      const wMorningBridge = Object.fromEntries(await t.game('act', 'fishWeights', 'creek', { y: 26, ripple: false }));
      t.expect(wMorningMid.catfish > wAfternoonMid.catfish, 'morning (< 11:00) boosts Channel Catfish weight');
      t.expect(wAfternoonBridge.catfish > wAfternoonMid.catfish, 'creek-bridge proximity (y=13/27) boosts Channel Catfish weight');
      t.expect(wMorningBridge.catfish > wMorningMid.catfish && wMorningBridge.catfish > wAfternoonBridge.catfish, 'morning + bridge stack for Channel Catfish');
      t.expect(wRippleMid.drum > wAfternoonMid.drum, 'ripple cast boosts rare species (p <= 2) weight');
    },
  },
  {
    name: 'livestock',
    async run(t) {
      await chapter(t, 2, { at: 'store', time: 600, money: 2000 });
      await t.game('act', 'face', 'up');
      await t.game('act', 'interact');
      await click(t, 'buy', 'animal|1');
      let s = await t.state();
      t.equal(s.animals, 1, 'bought a cow');
      t.equal(s.money, 1500, 'for $500 (game price)');
      await t.game('act', 'closeAll');
      await t.game('act', 'fill', [['hay', 3]]);
      await t.game('act', 'goto', 'trough', 'up');
      await t.game('act', 'selectItem', 'hay');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.trough, 3, 'hay in the trough');
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.penOut.milk, 1, 'the fed cow gave milk');
      t.equal(s.trough, 2, 'she ate one feed');
      await t.game('act', 'goto', 'trough', 'up');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'milk')?.n, 1, 'collected the milk');
      t.equal(s.quests.find((q) => q.id === 'c2-milk').progress[0], 1, 'A milk cow progress');
      await t.game('setState', { trough: 0 });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.expect(!s.penOut.milk, 'no feed, no milk');
      await t.game('step', 200);
      await t.game('act', 'teleport', 16, 13, 'up');
      await t.shot('28-animals');
    },
  },
  {
    name: 'reserve-aware wildcard and variety delivery prevents cross-NPC confiscation',
    viewports: ['desktop'],
    async run(t) {
      // 1. Ch 6: Marcus (c6-market: kind:crop x20) must not auto-confiscate Priya's 10 hops + 10 wheat (c6-brew).
      await chapter(t, 6, { at: 'market', time: 600 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hops', n: 10 }, { id: 'wheat', n: 10 }] });
      let d = await t.game('act', 'talk', 'marcus');
      let s = await t.state();
      t.expect(!s.quests.find((q) => q.id === 'c6-market').done, 'Marcus holds off when only Priya-reserved hops/wheat are carried');
      t.equal(s.inv.find((i) => i.id === 'hops')?.n, 10, 'Priya hops preserved');
      t.equal(s.inv.find((i) => i.id === 'wheat')?.n, 10, 'Priya wheat preserved');
      t.equal(d.confirmDeliver?.questId, 'c6-market', 'dialogue exposes confirmDeliver for c6-market');
      t.expect(await t.page.$('[data-act="deliver"][data-arg="marcus|c6-market"]'), 'Deliver anyway button shown in dialogue');
      await t.checkLayout();
      await t.game('act', 'closeAll');

      // Adding 20 unreserved crops (heirloom): Marcus's Hand over takes ONLY heirloom, leaving Priya's hops/wheat intact.
      // W6-S3-06: the talk itself takes nothing; the button names what it takes.
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hops', n: 10 }, { id: 'wheat', n: 10 }, { id: 'heirloom', n: 20 }] });
      await t.game('act', 'talk', 'marcus');
      t.equal((await t.state()).inv.find((i) => i.id === 'heirloom')?.n, 20, 'talking to Marcus takes nothing');
      t.expect(/^Hand over [^,]+ ×20$/.test((await t.page.textContent('[data-act="handin"][data-arg="marcus|c6-market"]')).trim()), 'the Hand over button names the 20 heirlooms only');
      await click(t, 'handin', 'marcus|c6-market');
      s = await t.state();
      t.expect(s.quests.find((q) => q.id === 'c6-market').done, 'Marcus takes the order when 20 unreserved crops are handed over');
      t.equal(s.inv.find((i) => i.id === 'hops')?.n, 10, 'hops untouched after unreserved wildcard delivery');
      t.equal(s.inv.find((i) => i.id === 'wheat')?.n, 10, 'wheat untouched after unreserved wildcard delivery');
      t.expect(!s.inv.some((i) => i.id === 'heirloom'), 'unreserved heirloom consumed first');
      await t.game('act', 'closeAll');

      // Explicit "Deliver anyway" button completes c6-market using reserved items when player chooses it.
      await chapter(t, 6, { at: 'market', time: 600 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hops', n: 10 }, { id: 'wheat', n: 10 }] });
      await t.game('act', 'talk', 'marcus');
      await click(t, 'deliver', 'marcus|c6-market');
      s = await t.state();
      t.expect(s.quests.find((q) => q.id === 'c6-market').done, 'clicking Deliver anyway completes c6-market');
      t.expect(!s.inv.some((i) => i.id === 'hops') && !s.inv.some((i) => i.id === 'wheat'), 'Deliver anyway consumes reserved crops');
      await t.game('act', 'closeAll');

      // 2. Ch 4: June (c4-report: 4 distinct crops) must not confiscate Sal's 8 peppers (c4-sal) or Ora's 6 sweet potatoes (c4-court).
      await chapter(t, 4, { at: 'radio', time: 600 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'pepper', n: 8 }, { id: 'sweetpotato', n: 6 }, { id: 'peanut', n: 2 }, { id: 'collards', n: 2 }] });
      d = await t.game('act', 'talk', 'june');
      s = await t.state();
      t.expect(!s.quests.find((q) => q.id === 'c4-report').done, 'June holds off when variety delivery would steal Sal peppers or Ora sweet potatoes');
      t.equal(s.inv.find((i) => i.id === 'pepper')?.n, 8, 'Sal 8 peppers preserved');
      t.equal(s.inv.find((i) => i.id === 'sweetpotato')?.n, 6, 'Ora 6 sweet potatoes preserved');
      t.expect(await t.page.$('[data-act="deliver"][data-arg="june|c4-report"]'), 'Deliver anyway button shown for June variety quest');
      await t.game('act', 'closeAll');

      // With 4 unreserved crops (peanut, collards, tomato, corn), June's Hand over takes them without touching Sal's 8 peppers or Ora's 6 sweet potatoes.
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'pepper', n: 8 }, { id: 'sweetpotato', n: 6 }, { id: 'peanut', n: 2 }, { id: 'collards', n: 2 }, { id: 'tomato', n: 1 }, { id: 'corn', n: 1 }] });
      await t.game('act', 'talk', 'june');
      t.expect(!(await t.state()).quests.find((q) => q.id === 'c4-report').done, 'talking to June takes nothing (W6-S3-06)');
      await t.page.click('[data-act="handin"][data-arg="june|c4-report"].full');
      s = await t.state();
      t.expect(s.quests.find((q) => q.id === 'c4-report').done, 'June takes 4 unreserved crops on Hand over');
      t.equal(s.inv.find((i) => i.id === 'pepper')?.n, 8, 'Sal 8 peppers still untouched');
      t.equal(s.inv.find((i) => i.id === 'sweetpotato')?.n, 6, 'Ora 6 sweet potatoes still untouched');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W2-P-N04 smart quest bubbles: unseen !, met ellipsis, time-gated c4-sal, and hearts-goal cues',
    viewports: ['desktop'],
    async run(t) {
      const bubbleFor = (id) => t.page.evaluate((nid) => {
        const L = window.__vovScene.R.lastLabels || { bubbles: [] };
        const rendered = L.bubbles.find((b) => b.id === nid) || null;
        const state = window.__vovScene.questBubbleState(window.__vovApp.gm.S, nid);
        return { rendered, state };
      }, id);

      // 1. Ch 1 Margaux: unmet shows peak-gold '!'; after meeting (still 0/10 corn), demotes to quiet '…'.
      await chapter(t, 1, { at: 'tradeCamp', time: 700 });
      await t.game('step', 400);
      await t.game('act', 'goto', 'tradeCamp', 'up');
      await t.waitFrames(2);
      let b = await bubbleFor('margaux');
      t.equal(b.state?.kind, 'new', 'unmet Margaux shows new quest state');
      t.equal(b.rendered?.text, '!', 'unmet Margaux renders peak-gold !');
      await t.game('act', 'talk', 'margaux');
      await t.game('act', 'closeAll');
      await t.waitFrames(2);
      b = await bubbleFor('margaux');
      t.equal(b.state?.kind, 'progress', 'met Margaux with incomplete order demotes to progress');
      t.equal(b.rendered?.text, '…', 'met Margaux renders quiet … instead of cry-wolf !');

      // 2. Ch 4 Sal (c4-sal, q.at=1200): carrying 8 peppers at 14:00 must NOT show '✓'; at 20:00 it shows '✓'.
      await chapter(t, 4, { at: 'street', time: 840 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'pepper', n: 8 }] });
      await t.game('step', 400);
      const salDay = (await t.state()).npcs.find((n) => n.id === 'sal');
      await t.game('act', 'teleport', salDay.tx, salDay.ty + 1, 'up');
      await t.waitFrames(2);
      b = await bubbleFor('sal');
      t.expect(b.state?.kind !== 'ready' && b.rendered?.text !== '✓', `daytime Sal before 20:00 never shows false ✓ (got ${b.rendered?.text})`);
      await t.game('act', 'talk', 'sal');
      await t.game('act', 'closeAll');
      await t.waitFrames(2);
      b = await bubbleFor('sal');
      t.equal(b.rendered?.text, '…', 'daytime Sal after talking shows quiet … reminder while waiting for 20:00');
      await t.shot('49b-ch4-sal-day-no-check');

      await t.game('setState', { time: 1200 });
      await t.game('step', 450);
      const salNight = (await t.state()).npcs.find((n) => n.id === 'sal');
      await t.game('act', 'teleport', salNight.tx, salNight.ty + 1, 'up');
      await t.waitFrames(2);
      b = await bubbleFor('sal');
      t.equal(b.state?.kind, 'ready', 'Sal at 20:00 with 8 peppers enters ready state');
      t.equal(b.rendered?.text, '✓', 'Sal at 20:00 with 8 peppers renders bright green ✓');
      await t.shot('49c-ch4-sal-night-ready');

      // 3. Ch 3 Hattie (c3-trust hearts goal): once c3-hot is done, shows ♥ until greeted AND gifted today.
      await chapter(t, 3, { at: 'bathhouse', time: 640 });
      await t.game('setState', { quests: { 'c3-hot': { done: true } }, inv: [{ id: 'hoe' }, { id: 'tea', n: 2 }] });
      await t.game('step', 450);
      await t.game('act', 'goto', 'bathhouse', 'up');
      await t.waitFrames(2);
      b = await bubbleFor('hattie');
      t.equal(b.state?.kind, 'heart', 'Hattie with open c3-trust shows heart-dot state');
      t.equal(b.rendered?.text, '♥', 'Hattie renders subtle ♥ cue');
      await t.shot('48c-ch3-hattie-heart-cue');
      await t.game('act', 'talk', 'hattie');
      await t.game('act', 'closeAll');
      await t.game('act', 'give', 'hattie', 'tea');
      await t.waitFrames(2);
      b = await bubbleFor('hattie');
      t.equal(b.state, null, 'Hattie heart cue clears once greeted and gifted today');

      // 4. Ch 6 c6-friends (wildcard hearts goal): shows ♥ after delivery quest, clears once goal done.
      await chapter(t, 6, { at: 'market', time: 640 });
      await t.game('setState', { quests: { 'c6-market': { done: true } } });
      await t.game('step', 450);
      await t.game('act', 'goto', 'market', 'up');
      await t.waitFrames(2);
      b = await bubbleFor('marcus');
      t.equal(b.state?.kind, 'heart', 'Ch 6 Marcus shows ♥ cue for open c6-friends goal');
      await t.game('setState', { quests: { 'c6-friends': { done: true } } });
      await t.waitFrames(2);
      b = await bubbleFor('marcus');
      t.equal(b.state, null, 'Ch 6 Marcus heart cue clears once c6-friends is complete');
    },
  },
  {
    name: 'W1-S1-03 all 18 NPCs have distinct voiced quest-thanks and gift reactions preserving lights up',
    viewports: ['desktop'],
    async run(t) {
      // 1) Test live voiced gift reactions across eras (Ch 1 Josiah, Ch 4 Sal, Ch 6 Priya) preserving 'lights up' on love.
      await chapter(t, 1, { at: 'tradeCamp', time: 700 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hickory', n: 1 }, { id: 'corn', n: 1 }, { id: 'wood', n: 1 }, { id: 'acorn', n: 1 }] });
      const jLove = await t.game('act', 'give', 'josiah', 'hickory');
      t.expect(/lights up/.test(jLove.text) && !/"I love this!"/.test(jLove.text), `Josiah love reaction is voiced and keeps 'lights up': ${jLove.text}`);
      await t.game('act', 'sleepSkip');
      const jLike = await t.game('act', 'give', 'josiah', 'corn');
      t.expect(!/"Thank you\."/.test(jLike.text), `Josiah like reaction is voiced: ${jLike.text}`);
      await t.game('act', 'sleepSkip');
      const jNeut = await t.game('act', 'give', 'josiah', 'wood');
      t.expect(!/"That's kind of you\."/.test(jNeut.text), `Josiah neutral reaction is voiced: ${jNeut.text}`);
      await t.game('act', 'sleepSkip');
      const jDis = await t.game('act', 'give', 'josiah', 'acorn');
      t.expect(!/"Oh\. Well\."/.test(jDis.text), `Josiah dislike reaction is voiced: ${jDis.text}`);

      // 2) Live voiced quest-thanks on Margaux's Ch 1 delivery and Priya's Ch 6 delivery.
      await chapter(t, 1, { at: 'tradeCamp', time: 700 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'corn', n: 10 }, { id: 'squash', n: 4 }, { id: 'bream', n: 5 }] });
      await t.game('act', 'talk', 'margaux');
      await click(t, 'handin', 'margaux|c1-trade'); // W6-S3-06: the order goes over on its button
      const mLine = (await t.page.$$eval('.dialog p.text', (ps) => ps.map((p) => p.textContent))).find((x) => /\(\+\$120\)/.test(x)) || '';
      t.expect(/Magnifique!/.test(mLine) && /\(\+\$120\)/.test(mLine) && !/Here, this is yours\./.test(mLine), `Margaux quest-thanks is voiced with reward: ${mLine}`);
      await t.game('act', 'closeAll');

      // 3) Check every one of the 18 NPCs across chapters 1..6 via live give() for love + dislike uniqueness.
      const seenLove = new Set();
      const seenDislike = new Set();
      const SAMPLE = [
        [1, 'josiah', 'hickory', 'acorn'],
        [1, 'margaux', 'novaculite', 'pineknot'],
        [1, 'ezra', 'tea', 'stone'],
        [2, 'corinna', 'cornmeal', 'charcoal'],
        [2, 'amos', 'staves', 'greens'],
        [2, 'lucius', 'coldwater', 'hay'],
        [3, 'duval', 'strawberry', 'acorn'],
        [3, 'hattie', 'tea', 'charcoal'],
        [3, 'walt', 'milk', 'greens'],
        [4, 'ora', 'goatmilk', 'hay'],
        [4, 'sal', 'pepper', 'greens'],
        [4, 'june', 'peanut', 'stone'],
        [5, 'lorraine', 'watermelon', 'hay'],
        [5, 'ambry', 'sweetcorn', 'charcoal'],
        [5, 'rusty', 'watermelon', 'quartz'],
        [6, 'priya', 'hops', 'hay'],
        [6, 'marcus', 'heirloom', 'stone'],
        [6, 'jo', 'blueberry', 'hay'],
      ];
      let curCh = 0;
      for (const [ch, id, loveId, disId] of SAMPLE) {
        if (ch !== curCh) { await chapter(t, ch); curCh = ch; }
        await t.game('setState', { inv: [{ id: 'hoe' }, { id: loveId, n: 1 }, { id: disId, n: 1 }] });
        const rl = await t.game('act', 'give', id, loveId);
        t.equal(rl.reaction, 'love', `${id} loves ${loveId}`);
        t.expect(/lights up/.test(rl.text) && !/"I love this!"/.test(rl.text), `${id} voiced love keeps 'lights up': ${rl.text}`);
        seenLove.add(rl.text);
        await t.game('act', 'sleepSkip');
        const rd = await t.game('act', 'give', id, disId);
        t.equal(rd.reaction, 'dislike', `${id} dislikes ${disId}`);
        t.expect(!/"Oh\. Well\."/.test(rd.text), `${id} voiced dislike: ${rd.text}`);
        seenDislike.add(rd.text);
      }
      t.equal(seenLove.size, 18, `all 18 NPCs have unique love reactions (${seenLove.size})`);
      t.equal(seenDislike.size, 18, `all 18 NPCs have unique dislike reactions (${seenDislike.size})`);

      // 4) Chapter 6 Priya voiced quest-thanks.
      await chapter(t, 6);
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hops', n: 10 }, { id: 'wheat', n: 10 }] });
      await t.game('act', 'talk', 'priya');
      await click(t, 'handin', 'priya|c6-brew'); // W6-S3-06: the order goes over on its button
      const pLine = (await t.page.$$eval('.dialog p.text', (ps) => ps.map((p) => p.textContent))).find((x) => /Vale Creek batch/.test(x)) || '';
      t.expect(/Vale Creek batch/.test(pLine) && !/Here, this is yours\./.test(pLine), `Priya quest-thanks is voiced: ${pLine}`);
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W1-S4-02 livestock 50% double-yield, 75% era estate settlement, and non-compounding 3-heart favors',
    viewports: ['desktop'],
    async run(t) {
      // 1. Petted double-yield raised from 0.25 to 0.50 over 200 seeded cow-nights. The run is seeded (seed 7), so it is
      //    deterministic; for any seed, Binomial(200, 0.5) falls outside 72..128 with p ~ 6e-5, and the old 0.25 rate
      //    (mean 50) reaches 72 with p ~ 2e-4.
      await chapter(t, 2, { at: 'trough', money: 3000 });
      await t.game('act', 'buy', 'animal', 4);
      const yieldStats = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, S = gm.S;
        let petDoubles = 0, unpetDoubles = 0;
        for (let i = 0; i < 50; i++) {
          S.trough = 20; S.penOut = {};
          for (const a of S.animals) a.petDay = S.day;
          window.__game.act('sleepSkip');
          petDoubles += (S.penOut.milk || 0) - 4;
        }
        for (let i = 0; i < 10; i++) {
          S.trough = 20; S.penOut = {};
          for (const a of S.animals) a.petDay = -1;
          window.__game.act('sleepSkip');
          unpetDoubles += (S.penOut.milk || 0) - 4;
        }
        return { petDoubles, unpetDoubles };
      });
      t.expect(yieldStats.petDoubles >= 72 && yieldStats.petDoubles <= 128,`petted double-yield matches 50% across 200 trials (${yieldStats.petDoubles}/200)`);
      t.equal(yieldStats.unpetDoubles, 0, 'unpetted animals never roll double-yield');

      // 2. 75% livestock estate settlement on era turn (2 Ch 2 cows @ $500 = $750) narrated on closing & intro cards.
      await chapter(t, 2, { at: 'farmDoor', money: 1500 });
      await t.game('act', 'buy', 'animal', 2); // spends $1,000 -> $500 left
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'axe' }, { id: 'pick' }, { id: 'scythe' }, { id: 'rod' }] });
      await t.game('act', 'completeGoals');
      await t.game('act', 'goto', 'farmDoor', 'up');
      await t.game('act', 'interact');
      await click(t, 'sleepturn');
      await click(t, 'cardnext'); // morning summary -> closing card
      const closeTxt = await t.page.textContent('#screen');
      t.expect(/\$750/.test(closeTxt) && /75%/.test(closeTxt), `closing card previews $750 75% estate settlement (${closeTxt.slice(-160)})`);
      await click(t, 'cardnext'); // starts wipe -> Ch 3
      await t.game('act', 'endWipe');
      let s = await t.state();
      t.equal(s.ch, 3, 'advanced to Chapter 3');
      t.equal(s.lastEstate?.payout, 750, 'lastEstate records $750 payout for 2 Ch 2 cows');
      t.equal(s.money, 500 + 150 + 750, 'Ch 3 money includes $150 family gift + $750 75% livestock estate');
      const introTxt = await t.page.textContent('#screen');
      t.expect(/Estate settlement: 2 milk cows retired to a neighbor for \$750/.test(introTxt), 'Ch 3 intro transition card narrates $750 livestock estate settlement');
      await t.game('act', 'closeAll');

      // 3. Modest, non-compounding 3-heart NPC favors: 10% shop discount, 10% soak discount, and once/chapter parcel.
      // 3a. Shop discount (Ch 3 Duval @ 3 hearts -> 10% off store, non-compounding).
      await chapter(t, 3, { at: 'store', time: 600, money: 1000 });
      t.equal((await t.state()).shopDiscount, 0, '0% shop discount before 3 hearts');
      await t.game('setState', { npcs: { duval: { pts: 60 } } });
      s = await t.state();
      t.equal(s.shopDiscount, 0.1, 'Duval at 3 hearts activates 10% shop discount');
      const dDuval = await t.game('act', 'talk', 'duval');
      t.equal(dDuval.favor?.type, 'shop', 'Duval mentions 3-heart shop favor once on talk');
      await t.game('act', 'closeAll');
      await t.game('act', 'goto', 'store', 'up');
      await t.game('act', 'interact');
      const shopTxt = await t.page.textContent('#screen');
      t.expect(/−10% friend favor/.test(shopTxt), 'shop modal displays -10% friend favor badge');
      await t.shot('07d-shop-favor');
      await t.checkLayout();
      await click(t, 'buy', 'hardware|1'); // base $40 -> $36
      s = await t.state();
      t.equal(s.money, 964, '10% shop favor discounts $40 hardware to $36');
      await t.game('act', 'closeAll');

      // 3b. Soak discount (Ch 3 Hattie @ 3 hearts -> $5 to $4; Ch 6 Priya -> $35 to $31).
      await t.game('setState', { npcs: { hattie: { pts: 60 } }, energy: 50, money: 100 });
      const mBeforeSoak = (await t.state()).money; // note: reaching 3 hearts with Hattie also completes c3-trust (+$80)
      t.equal((await t.state()).soakDiscount, 0.1, 'Hattie at 3 hearts activates 10% soak discount');
      await t.game('act', 'goto', 'soak', 'up');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.money, mBeforeSoak - 4, 'Ch 3 Hattie 10% soak favor discounts $5 soak to $4');
      t.equal(s.energy, 80, 'discounted soak still restores +30 energy');

      await chapter(t, 6, { at: 'soak', money: 100 });
      await t.game('setState', { npcs: { priya: { pts: 60 } }, energy: 50 });
      await t.game('act', 'goto', 'soak', 'up');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.money, 69, 'Ch 6 Priya 10% soak favor discounts $35 soak to $31');

      // 3c. Once/chapter gift parcel (Ch 1 Josiah @ 3 hearts): respects full pack (canFit), delivers once, never repeats.
      await chapter(t, 1, { at: 'tradeCamp', time: 700 });
      const fillers = ['radish', 'beans', 'squash', 'wheat', 'potato', 'cabbage', 'tomato', 'strawberry', 'sweetpotato', 'pepper', 'peanut', 'collards', 'sweetcorn', 'okra', 'watermelon', 'heirloom', 'hops', 'blueberry'];
      const fullInv = [{ id: 'hoe' }, { id: 'jug' }, { id: 'axe' }, { id: 'pick' }, { id: 'scythe' }, { id: 'rod' }, ...fillers.map((id) => ({ id, n: 1 }))];
      await t.game('setState', { npcs: { josiah: { pts: 60 } }, inv: fullInv });
      const dFull = await t.game('act', 'talk', 'josiah');
      t.expect(!dFull.favor && dFull.reminders.some((r) => /gift parcel/i.test(r)), 'full pack holds Josiah 3-heart parcel cleanly without item loss');
      await t.game('act', 'closeAll');

      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'jug' }] });
      const dOk = await t.game('act', 'talk', 'josiah');
      t.equal(dOk.favor?.type, 'parcel', 'Josiah delivers 3-heart parcel once pack has room');
      s = await t.state();
      t.equal(s.inv.find((i) => i.id === 'hickory')?.n, 2, 'Josiah parcel granted 2 hickory nuts');
      t.equal(s.inv.find((i) => i.id === 'wood')?.n, 8, 'Josiah parcel granted 8 wood');
      await t.game('act', 'closeAll');

      const dRepeat = await t.game('act', 'talk', 'josiah');
      t.expect(!dRepeat.favor, 'Josiah 3-heart parcel does not repeat a second time');
      t.equal((await t.state()).inv.find((i) => i.id === 'wood')?.n, 8, 'wood count unchanged on repeat talk');
      await t.game('act', 'closeAll');

      // 3d. Journal -> People displays 3-heart favor status cleanly.
      await t.game('scene', 'journal');
      await click(t, 'jtab', 'people');
      const peopleTxt = await t.page.textContent('#screen');
      t.expect(/3♥ favor received:.*Firewood/i.test(peopleTxt) && /3♥ favor:.*10% off at the Trade camp/i.test(peopleTxt), 'Journal -> People shows 3-heart favor states');
      await t.checkLayout();
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W1-S4-03 soft-failure recovery: wilted crops give hay, 01:00 warning, named carrier and unfed-pen alert',
    viewports: ['desktop'],
    async run(t) {
      const tools = [{ id: 'hoe' }, { id: 'jug' }, { id: 'axe' }, { id: 'pick' }, { id: 'scythe' }, { id: 'rod' }];
      // 1. Scything a wilted crop keeps the tilled soil and bundles 1 hay.
      await chapter(t, 1);
      const [f] = await freeField(t, 3, 17);
      const fk = f.x + ',' + f.y;
      await t.game('setState', { inv: tools, crops: [{ x: f.x, y: f.y, id: 'radish', age: 1, dead: true }] });
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('act', 'selectItem', 'scythe');
      t.equal(await t.game('act', 'describe'), 'Clear wilted crop', 'scythe prompt on a wilted crop');
      await t.game('act', 'use');
      let s = await t.state();
      t.expect(!s.crops.some((c) => c.x === f.x && c.y === f.y), 'wilted crop cleared');
      t.equal(s.soil[fk], 1, 'tilled soil stays after clearing');
      t.equal(s.inv.find((i) => i.id === 'hay')?.n, 1, 'clearing a wilted crop yields 1 hay');
      // Full pack: the crop still clears, nothing the player holds is lost, and the toast says why no hay came.
      const fillers = ['radish', 'beans', 'squash', 'wheat', 'potato', 'cabbage', 'tomato', 'strawberry', 'sweetpotato', 'pepper', 'peanut', 'collards', 'sweetcorn', 'okra', 'watermelon', 'heirloom', 'hops', 'blueberry'];
      const full = [...tools, ...fillers.map((id) => ({ id, n: 1 }))];
      await t.game('setState', { inv: full, crops: [{ x: f.x, y: f.y, id: 'radish', age: 1, dead: true }] });
      await t.game('act', 'selectItem', 'scythe');
      await t.game('act', 'use');
      s = await t.state();
      t.expect(!s.crops.some((c) => c.x === f.x && c.y === f.y), 'full pack: wilted crop still clears');
      t.equal(s.inv.length, 24, 'full pack: every held stack kept');
      t.expect(!s.inv.some((i) => i.id === 'hay'), 'full pack: no hay forced into the pack');
      t.expect(s.toasts.some((x) => /mulch/.test(x)), 'full pack: toast explains the stalks stay as mulch');

      // 2. 01:00 urgent warning, then a 02:00 collapse names the closest-friend neighbor and the soak recovery.
      await chapter(t, 1);
      await t.game('setState', { time: 1499 });
      await t.game('step', 20);
      s = await t.state();
      t.equal(s.clock, '01:00', 'clock reached 01:00');
      t.expect(s.toasts.some((x) => /01:00/.test(x) && /bed/.test(x)), '01:00 urgent bedtime toast');
      await t.game('setState', { npcs: { ezra: { pts: 30 } }, time: 1558, money: 500 });
      await t.game('step', 40);
      s = await t.state();
      t.expect(s.summary.passOut, 'collapse recorded');
      t.equal(s.summary.carrier, 'Ezra', 'closest-friend neighbor carried the player home');
      t.equal(s.energy, 60, 'still wakes at 60% energy (no new groggy rule)');
      await t.game('scene', 'summary');
      let txt = await t.page.textContent('#screen');
      t.expect(/Ezra, your neighbor, found you and carried you home/.test(txt), 'summary names Ezra as the carrier');
      t.expect(/hot soak at the springs restores \+30 energy/.test(txt), 'summary points to the +30 hot soak');
      await t.shot('20c-collapse-carrier');
      await t.checkLayout();
      await t.game('act', 'closeAll');

      // 3. Unfed livestock are called out on the morning summary; fed ones are not.
      await chapter(t, 2, { at: 'trough', money: 3000 });
      await t.game('act', 'buy', 'animal', 2);
      await t.game('setState', { trough: 0 });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.summary.unfed, 2, 'two cows went unfed');
      await t.game('scene', 'summary');
      txt = await t.page.textContent('#screen');
      t.expect(/2 milk cows went unfed overnight/.test(txt) && /trough/.test(txt), 'summary alerts the unfed pen');
      await t.shot('20d-unfed-pen');
      await t.checkLayout();
      await t.game('act', 'closeAll');
      await t.game('setState', { trough: 2 });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.summary.unfed, 0, 'fed cows raise no alert');
    },
  },
];
