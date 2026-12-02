// W4-B02 (wave 4, WF-1 mechanics_tone_unity).
// W1-S1-17: First harvest says ship or sell; Chapters 1-5 close with a generational handoff note.
// W1-S5-02: the Opening 60-Second Mood-Sync Ramp, played from the title (WF-1 coordination contract).
// W1-S5-06: the WF-1 -> WF-4 era-audio contract holds in the running game (own UI material and a live bed per era).
// W1-S1-18: the hot-spring soak speaks in each era's own setting (SOAK_LINE), fee and +30 energy unchanged.
// Every check here is deterministic: a fixed run seed, a paused clock, no ambient or random state counted.
import { chapter, click } from './helpers.mjs';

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
  {
    name: 'W1-S5-02 opening ramp: title, era-face intro card, first three farm inputs, then the pull east to the creek',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 0-10 s Title: a fresh profile starts on the title with New game offered.
      await t.seed(7);
      let s = await t.state();
      t.equal(s.scene, 'title', 'the ramp starts on the title');
      t.expect(await t.page.$('[data-act="newgame"]'), 'New game is offered');

      // 10-25 s Intro: the Chapter 1 card, in the era's bundled pixel display face, facts in view (CD-WF6-05).
      // The title's New game runs newGame(); the test build skips its intro card unless asked, so ask for it.
      await t.game('newGame', { seed: 7, skipIntro: false });
      t.equal((await t.state()).modal, 'card', 'New game opens on the chapter intro card');
      const card = await t.page.evaluate(() => {
        const h2 = document.querySelector('#screen h2');
        return { title: h2 ? h2.textContent : '', font: h2 ? getComputedStyle(h2).fontFamily : '', text: document.getElementById('screen').textContent };
      });
      t.equal(card.title, 'Steam Valley', 'the intro card names Chapter 1');
      t.expect(/Pixelify Sans/i.test(card.font) && !/Jacquard|Micro 5/i.test(card.font), `the heading is the frontier pixel face, not blackletter (${card.font})`);
      t.expect(/Source:/.test(card.text), 'the intro facts and their sources stay in view');
      await t.shot('w4b02-ramp-intro');
      await click(t, 'cardnext');
      await t.game('pause');

      // 25-45 s First three farm inputs: Ada on the (4,14) gate facing cleared (4,15) with the Hoe, a farm verb on
      // the prompt, and the first real press tills (no "Till inside your field" scold).
      s = await t.state();
      t.equal(s.modal, null, 'Begin closes the card onto the farm');
      t.equal(`${s.player.x},${s.player.y},${s.player.face}`, '4.5,14.9,down', 'Day-1 arrival on the garden gate, facing the field');
      t.equal(`${s.target.x},${s.target.y}`, '4,15', 'the first target is the cleared field tile (4,15)');
      t.equal(s.selItem, 'hoe', 'the Hoe is in hand');
      t.equal(await t.game('act', 'describe'), 'Till soil', 'the prompt names the farm verb');
      await t.page.keyboard.press('Space');
      await t.game('step', 2);
      s = await t.state();
      t.expect(s.soil['4,15'] >= 1, 'the first press tills (4,15)');
      t.expect(!s.toasts.some((m) => /Till inside your field/.test(m)), 'no scold on the first press');
      const scatter = await t.page.evaluate(() => (window.__vovScene.R.lastScatter || []).filter((d) => d.x >= 1 && d.x <= 21 && d.y >= 14 && d.y <= 32).length);
      t.equal(scatter, 0, 'no walk-through scatter drawn in or round the field (CD-WF2-05)');
      // Plant the pre-tilled starter bed (3..5,17) and water it: the third seed unfurls the goals.
      for (const x of [3, 4, 5]) {
        await t.game('act', 'teleport', x, 16, 'down');
        await t.game('act', 'selectItem', 'seed:radish');
        await t.game('act', 'use');
      }
      await t.game('act', 'selectItem', 'jug');
      await t.game('act', 'use');
      s = await t.state();
      t.equal(s.crops.filter((c) => c.y === 17 && c.x >= 3 && c.x <= 5).length, 3, 'three seeds in the starter bed');
      t.equal(s.soil['5,17'], 2, 'and the last one watered');
      t.equal(s.spotlight, false, 'the Break ground spotlight unfurls into the chapter goals');

      // 45-60 s East creek pull: the y=13 path runs open from the gate east to Gulpha Creek, where the Farm Bridgehead
      // sign gives the era notice.
      const open = await t.page.evaluate(() => { const out = []; for (let x = 4; x <= 21; x++) if (window.__game.act('blocked', x, 13)) out.push(x); return out; });
      t.equal(open.join(','), '', 'nothing blocks the path east along y=13 from the gate to the creek');
      await t.game('act', 'teleport', 21, 13, 'down');
      await t.game('act', 'interact');
      const sign = (await t.state()).modal === 'sign' ? await t.page.textContent('#screen') : '';
      t.expect(/Farm Bridgehead/.test(sign) && /Era notice:/.test(sign), 'the Farm Bridgehead at the creek gives its Era notice');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W1-S5-06 era-audio contract: each era runs its own UI material and a live 2-source bed, the bird is live, no music',
    viewports: ['desktop'],
    async run(t) {
      const list = await t.game('audioList');
      t.equal(list.music.length, 0, 'no music tracks (CD-WF6-02)');
      const rows = await t.page.evaluate(() => window.__vovScene.ERA_COHESION.eras.map((e) => ({ ch: e.ch, amb: e.wf4Ambience, click: e.wf4UiClick })));
      t.equal(rows.length, 6, 'the contract names six eras');
      t.equal(new Set(rows.map((r) => r.click)).size, 6, 'six UI click materials, wood tap (1807) to glass (2026)');
      for (const r of rows) t.expect(list.ambience.includes(r.amb), `Ch ${r.ch}: ${r.amb} is a real ambience scene`);
      const beds = [];
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch, { time: 420, weather: 'clear' });
        await t.page.mouse.click(5, 300);
        await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.audioContextState === 'running' && s.amb.bed && s.amb.sources === 2; }, null, { timeout: 5000 });
        await t.page.waitForFunction(() => window.__game.getState().amb.spots.includes('bird'), null, { timeout: 3000 });
        const s = await t.state();
        t.equal(s.audioEra, ch, `Ch ${ch}: the UI speaks in its own era material`);
        t.expect(s.audioLimiter && s.audioSoftClip, `Ch ${ch}: the limiter and soft clip sit on the master (DIS-04)`);
        beds.push(s.amb.bed);
      }
      t.log(`live beds by chapter: ${beds.join(', ')}`);
      t.expect(beds.every((b) => list.ambience.includes(b)), 'every era runs a listed ambience bed');
      // A hidden tab suspends the audio (DIS-04).
      await t.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
      await t.page.waitForFunction(() => window.__game.getState().audioContextState === 'suspended', null, { timeout: 4000 });
      t.expect((await t.state()).audioSuspended, 'a hidden tab suspends the audio');
      await t.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    },
  },
];
