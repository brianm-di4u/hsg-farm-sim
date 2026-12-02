// W4-B06 (wave 4, WF-2 agency_funnels).
// W2-P-N05: the #prompt key comes from the target's typed action (ui.describeTargetAction -> { action: 'use' | 'talk',
// text }), never from guessing at English words, and the Watering Jug held at a spring or the creek offers
// "Refill watering jug" on the Use key that refills it.
// W2-S4-04: each chapter's intro card ends on a one-line spatial invitation (its house, the farm path east to the farm
// gate's Farm Bridgehead, and a landmark from that sign's era notice), facts kept in view (CD-WF6-05), and Begin on
// the chapter's first day lands with an arrival toast naming the steward and the house in view.
// Every check here is deterministic: a fixed run seed, a paused clock, and the player placed by the test.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as D from '../src/js/sim/data.js';
import { chapter } from './helpers.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const prompt = (t) => t.page.evaluate(() => { const p = document.getElementById('prompt'); return p.hidden ? '' : p.textContent; });
const settings = (t, f) => t.page.evaluate(f);

// W2-S4-04 helpers. The landmark each chapter's invitation shares with the Farm Bridgehead's era notice.
const LANDMARK = [null, 'trade camp', 'valley street', 'central avenue', 'lake hamilton', 'lake shore', "farmers' market"];
const cardText = (t) => t.page.evaluate(() => {
  const s = document.getElementById('screen'), inv = s.querySelector('.card-invite');
  const btn = s.querySelector('[data-act="cardnext"]');
  return { text: s.textContent, invite: inv ? inv.textContent : null, facts: s.querySelectorAll('.fact').length,
    inviteLast: !!inv && !!btn && inv.nextElementSibling === btn.closest('.row') };
});
// Press Begin and, in the same page call, hold the arrival toast's 2.8 s dismiss timer so the checks and the
// screenshot see it on a slow shared machine (no fixed wait). Returns whether the toast is in the stack.
const beginAndHold = (t) => t.page.evaluate(() => {
  document.querySelector('#screen [data-act="cardnext"]').click();
  const n = [...document.querySelectorAll('#toasts .toast')].find((e) => /^Day 1 · /.test(e.dataset.text || ''));
  if (n) clearTimeout(n._t);
  return !!n;
});
// The farmhouse's on-screen box below the HUD, in CSS px.
const houseInView = (t) => t.page.evaluate(() => {
  const R = window.__vovScene.R, gm = window.__vovApp.gm, b = gm.world.buildings.find((x) => x.id === 'farmhouse');
  const top = Math.max((b.y - R.cam.y) * R.ts, document.getElementById('hud').getBoundingClientRect().bottom), bot = Math.min((b.y + b.h - R.cam.y) * R.ts, R.cssH);
  const l = Math.max((b.x - R.cam.x) * R.ts, 0), r = Math.min((b.x + b.w - R.cam.x) * R.ts, R.cssW);
  return { w: Math.round(r - l), h: Math.round(bot - top), ts: R.ts };
});

export const tests = [
  {
    name: 'W2-P-N05 the prompt key follows the typed action: Refill on Use at a spring or the creek, talk targets on E',
    viewports: ['desktop'],
    async run(t) {
      // The old guess (main.js: /^Talk|bed|Shop|Ship|Read|Feed|fund|Open|Soak|Grind/ on the text) is gone from the
      // source and from the shipped page.
      for (const f of ['src/js/main.js', 'index.html']) {
        const src = fs.readFileSync(path.join(repo, f), 'utf8');
        t.expect(!/Talk\|bed\|Shop/.test(src), `${f}: no prompt-key regex over the prompt's words`);
      }
      await chapter(t, 1);
      // 1. A hot spring with the Hoe in hand: reading about the springs is a talk action (E).
      await t.game('act', 'teleport', 52, 11, 'up');
      await t.game('act', 'selectItem', 'hoe');
      t.equal(await prompt(t), 'E: Read about the springs', 'a hot spring without the jug reads on E');
      // 2. The same spring with the Watering Jug: Refill on Space, and Space refills it.
      await t.game('setState', { jug: 0 });
      await t.game('act', 'selectItem', 'jug');
      t.equal(await prompt(t), 'Space: Refill watering jug', 'the jug at a hot spring offers Refill on Space');
      await t.page.keyboard.press('Space');
      await t.game('step', 2);
      let s = await t.state();
      t.equal(s.jug, 12, 'Space at the spring refills the Chapter 1 jug (12)');
      t.equal(s.modal, null, 'and opens no springs panel');
      // 3. The creek with the jug: Refill on Space too.
      await t.game('setState', { jug: 3 });
      await t.game('act', 'teleport', 21, 18, 'right');
      const g = await t.page.evaluate(() => { const gm = window.__vovApp.gm, s = gm.S, p = s.player; return gm.world.g[(Math.floor(p.y - 0.1)) * 60 + Math.floor(p.x) + 1]; });
      t.expect(g === 4 || g === 5, `the tile east of (21,18) is creek water (ground ${g})`);
      t.equal(await prompt(t), 'Space: Refill watering jug', 'the jug at the creek offers Refill on Space');
      await t.page.keyboard.press('Space');
      await t.game('step', 2);
      t.equal((await t.state()).jug, 12, 'Space at the creek refills the jug');
      // 4. Talk targets whose words the old guess misread or might misread keep E: the bed, the shipping bin.
      await t.game('act', 'teleport', 4, 12, 'up');
      t.equal(await prompt(t), 'E: Go to bed', 'the farmhouse door is a talk action');
      await t.game('act', 'teleport', 8, 13, 'up');
      t.equal(await prompt(t), 'E: Ship items', 'the shipping bin is a talk action');
      // 5. A Use target keeps Space: the Day-1 field tile with the Hoe.
      await t.game('act', 'teleport', 4, 14, 'down');
      await t.game('act', 'selectItem', 'hoe');
      t.equal(await prompt(t), 'Space: Till soil', 'tilling is a use action');
      // 6. The key shown is the action's current binding: rebind Use to U and Talk to K, and the prompt follows.
      await settings(t, () => { const k = window.__vovApp.settings.keys; window.__w4b06Keys = { use: k.use, talk: k.talk }; k.use = ['KeyU']; k.talk = ['KeyK']; });
      await t.game('act', 'render');
      t.equal(await prompt(t), 'U: Till soil', 'a rebound Use key shows on a use prompt');
      await t.game('act', 'teleport', 52, 11, 'up');
      t.equal(await prompt(t), 'K: Read about the springs', 'a rebound Talk key shows on a talk prompt');
      await settings(t, () => { Object.assign(window.__vovApp.settings.keys, window.__w4b06Keys); delete window.__w4b06Keys; });
      // 7. Chapter 2's trough ("Feed and collect") is a talk action.
      await chapter(t, 2);
      await t.game('act', 'teleport', 16, 13, 'up');
      t.equal(await prompt(t), 'E: Feed and collect', 'the trough is a talk action');
    },
  },
  {
    name: 'W2-P-N05 on a touch phone the prompt names pad A for use and B for talk',
    viewports: ['mobile'],
    async run(t) {
      await chapter(t, 1);
      const s = await t.state();
      t.expect(s.touch, 'the phone run uses the touch pad');
      await t.game('act', 'teleport', 52, 11, 'up');
      await t.game('act', 'selectItem', 'hoe');
      t.equal(await prompt(t), 'B: Read about the springs', 'a spring read is on B');
      await t.game('act', 'selectItem', 'jug');
      t.equal(await prompt(t), 'A: Refill watering jug', 'the jug refill is on A');
    },
  },
  {
    name: 'W2-S4-04 the Chapter 1 intro card ends on its spatial invitation, facts in view, and Begin lands with the Day-1 arrival toast',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await t.seed(7);
      await t.game('newGame', { seed: 7, skipIntro: false, paused: true });
      let s = await t.state();
      t.equal(s.modal, 'card', 'a new game opens on the Chapter 1 intro card');
      const C = D.CHAPTERS[1];
      const card = await cardText(t);
      t.equal(card.invite, C.invite, 'the card carries the Chapter 1 invitation as its own line');
      t.expect(card.inviteLast, 'the invitation is the last line before Begin');
      t.equal(card.facts, C.introFacts.length, `all ${C.introFacts.length} intro facts stay in view (CD-WF6-05)`);
      t.expect(/Calfait Creek/.test(card.text) && /fictional game content/.test(card.text), 'the intro text and the fictional-content note stay (CD-WF6-05)');
      await t.checkLayout();
      await t.shot('w4b06-intro-invite');
      // Begin: the arrival toast names Ada and the log cabin, is shown and read out.
      const shown = await beginAndHold(t);
      s = await t.state();
      const line = D.arrivalLine(1);
      t.equal(line, 'Day 1 · Ada Vale steps out of the log cabin. The farm path runs east over the Gulpha Creek bridge to the trade camp.', 'the Chapter 1 arrival line');
      t.equal(s.modal, null, 'Begin closes the card onto the farm');
      t.equal(s.toasts[s.toasts.length - 1], line, 'Begin lands with the arrival toast');
      t.equal(s.toasts.filter((m) => m === line).length, 1, 'exactly once');
      t.equal(s.srText, line, 'the arrival is read out in the live region');
      t.expect(shown, 'the arrival toast is on screen');
      t.expect(!/\(game( price)?\)|research\//i.test(line), 'no meta tags in the live toast (CD-WF1-08)');
      // The house it names is in view on arrival, below the HUD, and the arrival spot is unchanged.
      const vis = await houseInView(t);
      t.expect(vis.w >= vis.ts && vis.h >= vis.ts, `the log cabin is in view on arrival (${vis.w}x${vis.h} px visible, tile ${vis.ts} px)`);
      t.equal(`${s.player.x},${s.player.y},${s.player.face}`, '4.5,14.9,down', 'Day-1 arrival spot unchanged');
      await t.shot('w4b06-arrival-toast');
    },
  },
  {
    name: 'W2-S4-04 every chapter: the invitation names its house, the Farm Bridgehead and a landmark from the sign\'s era notice; Begin names the steward',
    viewports: ['desktop'],
    async run(t) {
      for (let ch = 1; ch <= 6; ch++) {
        const C = D.CHAPTERS[ch], line = D.arrivalLine(ch);
        // The words: one sentence, the house, the farm gate's sign, the landmark its notice names, and no dates.
        t.expect(!/\n/.test(C.invite) && C.invite.split(/\. /).length === 1, `Ch ${ch}: the invitation is one line`);
        t.expect(C.invite.includes(C.home), `Ch ${ch}: the invitation names the ${C.home}`);
        t.expect(/farm gate/.test(C.invite) && /Farm Bridgehead/.test(C.invite), `Ch ${ch}: the invitation points to the farm gate's Farm Bridgehead`);
        t.expect(C.invite.toLowerCase().includes(LANDMARK[ch]) && D.ERA_NOTICE[ch].toLowerCase().includes(LANDMARK[ch]), `Ch ${ch}: the invitation and the era notice both name the ${LANDMARK[ch]}`);
        t.expect(!/\b(1[5-9]\d\d|20\d\d)\b/.test(C.invite + line), `Ch ${ch}: no dates in the invitation or the arrival line`);
        t.expect(line.includes(C.who) && line.includes(C.home), `Ch ${ch}: the arrival names ${C.who} and the ${C.home}`);
        // In play: the chapter's intro card (Chapter Select starts a new game in that era) and its Begin.
        await t.seed(7);
        await t.game('newGame', { seed: 7, era: ch, skipIntro: false, paused: true });
        const card = await cardText(t);
        t.equal(card.invite, C.invite, `Ch ${ch}: the intro card ends on its invitation`);
        t.equal(card.facts, C.introFacts.length, `Ch ${ch}: its ${C.introFacts.length} facts stay in view`);
        await beginAndHold(t);
        let s = await t.state();
        t.equal(s.toasts[s.toasts.length - 1], line, `Ch ${ch}: Begin lands with "${line}"`);
        const vis = await houseInView(t);
        t.expect(vis.w >= vis.ts && vis.h >= vis.ts, `Ch ${ch}: the ${C.home} is in view on arrival (${vis.w}x${vis.h} px)`);
        // The sign the invitation points to: the Farm Bridgehead at the farm gate gives this same era notice.
        await t.game('act', 'teleport', 21, 13, 'down');
        await t.game('act', 'interact');
        s = await t.state();
        const sign = s.modal === 'sign' ? await t.page.textContent('#screen') : '';
        t.expect(/Farm Bridgehead/.test(sign) && sign.includes(D.ERA_NOTICE[ch]), `Ch ${ch}: the farm gate's Farm Bridgehead gives the era notice the invitation names`);
        await t.game('act', 'closeAll');
      }
    },
  },
  {
    name: 'W2-S4-04 an era turn\'s intro card invites too and Begin greets the next steward; the card shown after Day 1 greets no one',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.game('act', 'completeGoals');
      await t.game('act', 'turnEra');
      await t.game('act', 'endWipe');
      let s = await t.state();
      t.equal(`${s.ch},${s.modal}`, '2,card', 'the era turns to the Chapter 2 intro card');
      t.equal((await cardText(t)).invite, D.CHAPTERS[2].invite, 'the turn\'s intro card ends on the Chapter 2 invitation');
      await beginAndHold(t);
      s = await t.state();
      t.equal(s.toasts[s.toasts.length - 1], D.arrivalLine(2), 'Begin greets Caleb at the plank farmhouse');
      // The same card opened on day 4 of a chapter is not an arrival: Begin adds no arrival toast.
      await chapter(t, 3, { day: 3 });
      await t.game('scene', 'card');
      t.equal((await cardText(t)).invite, D.CHAPTERS[3].invite, 'the card still shows its invitation');
      await t.page.evaluate(() => { window.__vovApp.toastLog.length = 0; }); // count only what this Begin adds
      await t.game('act', 'cardNext');
      s = await t.state();
      t.equal(s.modal, null, 'Begin closes it');
      t.equal(s.toasts.filter((m) => /^Day 1 · /.test(m)).length, 0, 'no arrival toast after Day 1');
    },
  },
];
