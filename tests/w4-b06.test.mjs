// W4-B06 (wave 4, WF-2 agency_funnels).
// W2-P-N05: the #prompt key comes from the target's typed action (ui.describeTargetAction -> { action: 'use' | 'talk',
// text }), never from guessing at English words, and the Watering Jug held at a spring or the creek offers
// "Refill watering jug" on the Use key that refills it.
// Every check here is deterministic: a fixed run seed, a paused clock, and the player placed by the test.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chapter } from './helpers.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const prompt = (t) => t.page.evaluate(() => { const p = document.getElementById('prompt'); return p.hidden ? '' : p.textContent; });
const settings = (t, f) => t.page.evaluate(f);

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
];
