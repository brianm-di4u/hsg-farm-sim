// W2-B16 (WF-2 agency_funnels): W2-S1-12 Day-1 opening funnel (selected-item nameplate above #hotbar and the
// amber-x invalid hoe bracket, on top of W1-S2-04's (4,14) gate arrival, starter bed and farm verbs) and
// W2-S4-02 spatial accordion (Day-1 Break ground spotlight, First-harvest shipping-bin glint; the Bridgehead
// Era Notice and 5/5 door beacon are W2-S5-01 / W1-S3-06 work, checked here so they stay in place).
import { chapter, click } from './helpers.mjs';

const rect = (t, sel) => t.page.evaluate((s) => {
  const e = document.querySelector(s);
  if (!e || e.hidden) return null;
  const r = e.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const cs = getComputedStyle(e);
  if (cs.display === 'none' || cs.visibility === 'hidden') return null;
  return { l: r.left, r: r.right, t: r.top, b: r.bottom };
}, sel);
const overlap = (a, b) => !!(a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b);
const target = (t) => t.page.evaluate(() => (window.__vovScene.R.lastTargetTiles || []).map((x) => ({ ...x })));

export const tests = [
  {
    name: 'W2-S1-12 Day-1 funnel: gate arrival, selected-item nameplate above #hotbar, amber-x invalid hoe bracket',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1. Day 1 of Chapter 1 (a real new game, past its intro card): Ada on the (4,14) garden gate facing
      // cleared tillable (4,15), Hoe in hand.
      await t.seed(7);
      await t.game('newGame', { seed: 7, paused: true });
      await t.game('act', 'closeAll');
      await t.waitFrames(2);
      let s = await t.state();
      t.equal(s.player.x, 4.5, 'Day-1 arrival x = 4.5');
      t.equal(s.player.y, 14.9, 'Day-1 arrival y = 14.9 on the (4,14) gate');
      t.equal(s.player.face, 'down', 'Day-1 arrival faces down');
      t.equal(`${s.target.x},${s.target.y}`, '4,15', 'Day-1 target is the cleared field tile (4,15)');
      t.equal(s.selItem, 'hoe', 'the Hoe is selected on Day 1');
      t.equal(await t.game('act', 'describe'), 'Till soil', 'first prompt reads Till soil');
      let tiles = await target(t);
      t.expect(tiles.length === 1 && tiles[0].misfire === false, 'field target (4,15) carries no amber x');

      // 2. Nameplate: names the selected item, sits above the hotbar and clear of the prompt (and of the touch pad).
      const plate = async () => t.page.evaluate(() => {
        const n = document.getElementById('hot-name');
        const sel = document.querySelector('#hotbar .slot.sel');
        return { text: n ? n.textContent : null, inHotbar: !!(n && n.closest('#hotbar')), aria: n ? n.getAttribute('aria-hidden') : null, selLabel: sel ? sel.getAttribute('aria-label') : '' };
      });
      let p = await plate();
      t.equal(p.text, 'Hoe', `nameplate names the selected Hoe (${p.text})`);
      t.expect(p.inHotbar && p.aria === 'true', 'nameplate lives in #hotbar and stays out of the accessibility tree (slot label says it)');
      t.expect(p.selLabel.includes(p.text), `nameplate matches the selected slot label (${p.selLabel})`);
      const hot = await rect(t, '#hotbar'), name = await rect(t, '#hot-name'), prompt = await rect(t, '#prompt');
      t.expect(name && hot && name.b <= hot.t, `nameplate sits above #hotbar (${name && Math.round(name.b)} <= ${hot && Math.round(hot.t)})`);
      t.expect(prompt && !overlap(name, prompt) && prompt.b <= name.t, `#prompt sits above the nameplate with no overlap (${prompt && Math.round(prompt.b)} <= ${name && Math.round(name.t)})`);
      t.expect(!overlap(prompt, hot), '#prompt clear of #hotbar');
      if (s.touch) {
        const pad = await rect(t, '#pad'), abtns = await rect(t, '.abtns');
        t.expect(!overlap(name, pad) && !overlap(name, abtns), 'nameplate clear of the touch pad and A/B buttons');
        t.expect(!overlap(prompt, pad) && !overlap(prompt, abtns), '#prompt clear of the touch pad and A/B buttons');
      }
      await t.checkLayout();
      await t.shot('w2-b16-day1-nameplate');

      // Selecting another slot renames the plate; an empty slot shows none.
      await t.page.click('#hotbar [data-arg="1"]');
      await t.game('step', 1);
      p = await plate();
      t.expect(p.text && p.text !== 'Hoe' && p.selLabel.includes(p.text), `slot 2 renames the nameplate (${p.text})`);
      const empty = (await t.state()).invSlots.slice(0, 8).findIndex((x) => !x);
      if (empty >= 0) {
        await t.game('act', 'select', empty);
        await t.game('step', 1);
        t.equal((await plate()).text, null, 'an empty selected slot shows no nameplate');
      }
      // Hidden with the hotbar while a modal is open.
      await t.game('scene', 'inventory');
      t.equal(await rect(t, '#hot-name'), null, 'nameplate hidden while a modal is open');
      await t.game('act', 'closeAll');

      // 3. Amber x: hoe aimed at bare grass outside the field (where a press only answers "Till inside your field").
      await t.game('act', 'selectItem', 'hoe');
      const spot = await t.page.evaluate(() => {
        for (let x = 8; x <= 20; x++) {
          // stand on the y=13 path, face down onto row 14 (north of FIELD.y0 = 15), east of the Ch 1 campfire
          if (window.__game.act('hoeMisfire', x, 14) && !window.__game.act('blocked', x, 13)) return { x, y: 14 };
        }
        return null;
      });
      t.expect(spot, `found bare non-field grass on row 14 (${JSON.stringify(spot)})`);
      if (spot) {
        await t.game('act', 'teleport', spot.x, 13, 'down');
        await t.waitFrames(2);
        tiles = await target(t);
        const mx = await t.page.evaluate(() => window.__vovScene.R.lastMisfireX);
        t.expect(tiles.length === 1 && tiles[0].misfire === true, `non-field hoe target (${spot.x},14) is flagged misfire`);
        t.equal(mx && mx.join(','), `${spot.x},14`, 'amber x drawn on the invalid target tile');
        await t.shot('w2-b16-amber-x');
        await t.game('act', 'use');
        s = await t.state();
        t.expect(s.toasts.some((m) => /Till inside your field/i.test(m)), 'pressing there answers Till inside your field (the x tells the truth)');
        // Other tools on the same tile: no amber x.
        await t.game('act', 'selectItem', 'scythe');
        await t.waitFrames(2);
        tiles = await target(t);
        t.expect(tiles.length === 1 && !tiles[0].misfire, 'no amber x with a non-hoe tool');
      }
      // Field tiles, the cabin and NPCs never carry the x.
      await t.game('act', 'selectItem', 'hoe');
      await t.game('act', 'teleport', 4, 13, 'up');
      await t.waitFrames(2);
      tiles = await target(t);
      t.expect(tiles.length === 1 && !tiles[0].misfire, 'facing the cabin door with the hoe shows no amber x');

      // 4. Overnight wake-up stays on the cabin path at (4.5, 13.9) facing down (tests/input.test.mjs depends on it).
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.expect(s.player.x === 4.5 && s.player.y === 13.9 && s.player.face === 'down', `wake-up at (4.5,13.9,down) (${s.player.x},${s.player.y},${s.player.face})`);
    },
  },
  {
    name: 'W2-S1-12 Ch 5 Garden Tiller: off-field aim shows the amber x, field aim keeps the 3-tile preview',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 5);
      await t.game('act', 'selectItem', 'hoe');
      await t.game('act', 'teleport', 4, 16, 'down');
      await t.waitFrames(2);
      let tiles = await target(t);
      t.expect(tiles.length >= 1 && tiles.every((x) => !x.misfire), `Ch 5 field aim: tiller preview without amber x (${tiles.length} tiles)`);
      const spot = await t.page.evaluate(() => {
        for (let x = 6; x <= 20; x++) if (window.__game.act('hoeMisfire', x, 14) && !window.__game.act('blocked', x, 13)) return x;
        return null;
      });
      if (spot != null) {
        await t.game('act', 'teleport', spot, 13, 'down');
        await t.waitFrames(2);
        tiles = await target(t);
        t.expect(tiles.length === 1 && tiles[0].misfire === true, `Ch 5 off-field aim (${spot},14) shows the amber x`);
      } else {
        t.expect(true, 'Ch 5 row 14 has no bare non-field grass (street era): nothing to flag');
      }
    },
  },
  {
    name: 'W2-S4-02 accordion: Day-1 Break ground spotlight unfurls after 3 seeds, First-harvest bin glint, Era Notice and 5/5 door beacon stay',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const hq = () => t.page.evaluate(() => {
        const e = document.getElementById('h-quest');
        return { cls: e.className, text: e.textContent, label: e.getAttribute('aria-label') || '', b: !!e.querySelector('b'), q: e.querySelectorAll('.q').length };
      });
      // 1. Day 1 of Chapter 1: the tracker spotlights Break ground alone.
      await chapter(t, 1);
      let s = await t.state();
      t.equal(s.spotlight, true, 'Ch 1 Day 1 opens with the Break ground spotlight');
      let h = await hq();
      t.expect(/\bspotlight\b/.test(h.cls), '#h-quest carries .spotlight on Day 1');
      t.expect(/Start here/.test(h.text) && /Break ground/.test(h.text) && /\(0\/9\)/.test(h.text), `spotlight reads Start here · Break ground (0/9) (${h.text.trim()})`);
      t.expect(h.q === 1 && !/First harvest|Razor stone/.test(h.text), 'only the one goal shows during the spotlight');
      t.expect(h.b, '#h-quest keeps its <b> count line');
      t.expect(/Plant 3 seeds to open the other goals/.test(h.label), 'aria-label explains when the other goals open');
      await t.checkLayout();
      await t.shot('w2-b16-spotlight');

      // Plant into the pre-tilled starter bed (3..5,17): two seeds keep the spotlight, the third unfurls the goals.
      for (const [i, x] of [3, 4, 5].entries()) {
        await t.game('act', 'teleport', x, 16, 'down');
        await t.game('act', 'selectItem', 'seed:radish');
        await t.game('act', 'use');
        s = await t.state();
        t.expect(s.crops.some((c) => c.x === x && c.y === 17), `seed ${i + 1} planted at (${x},17)`);
        if (i < 2) t.equal(s.spotlight, true, `spotlight holds after ${i + 1} seed${i ? 's' : ''}`);
      }
      t.equal(s.spotlight, false, 'the third seed ends the spotlight');
      t.expect(s.toasts.some((m) => /Good start/.test(m)), 'a one-line toast says the other goals are open');
      h = await hq();
      t.expect(!/\bspotlight\b/.test(h.cls) && /First harvest/.test(h.text) && /0\/5/.test(h.text), `tracker unfurls to the chapter goals (${h.text.trim()})`);
      await t.shot('w2-b16-unfurled');

      // 2. Day 2 with nothing planted, and other chapters: no spotlight.
      await chapter(t, 1, { day: 1 });
      t.equal((await t.state()).spotlight, false, 'no spotlight from Day 2 on');
      t.expect(!/\bspotlight\b/.test((await hq()).cls), '#h-quest has no .spotlight on Day 2');
      await chapter(t, 2);
      t.equal((await t.state()).spotlight, false, 'no spotlight in Chapter 2');

      // 3. Shipping-bin glint while First harvest is open and crops sit in the pack.
      await chapter(t, 1, { at: 'bin', time: 600 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'radish', n: 3 }] });
      await t.waitFrames(2);
      s = await t.state();
      t.equal(s.binGlint, true, 'crops in the pack during First harvest: the bin glints');
      t.equal(await t.page.evaluate(() => window.__vovScene.R.lastBinGlint && `${window.__vovScene.R.lastBinGlint.x},${window.__vovScene.R.lastBinGlint.y}`), '8,12', 'glint drawn over the bin at (8,12)');
      await t.shot('w2-b16-bin-glint');
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'wood', n: 3 }] });
      await t.waitFrames(2);
      t.equal((await t.state()).binGlint, false, 'no crops in the pack: no glint');
      t.equal(await t.page.evaluate(() => window.__vovScene.R.lastBinGlint), null, 'no glint drawn without crops');
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'radish', n: 3 }], quests: { 'c1-ship': { done: true } } });
      t.equal((await t.state()).binGlint, false, 'First harvest done: no glint');
      await chapter(t, 2, { at: 'bin', time: 600 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'corn', n: 3 }] });
      t.equal((await t.state()).binGlint, false, 'no glint outside Chapter 1');

      // 4. Era Notice on the Farm Bridgehead (21,14 since W3-B17) in every chapter (W2-S5-01), and the 5/5 door beacon (W1-S3-06).
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch, { time: 600 });
        await t.game('act', 'teleport', 21, 13, 'down');
        await t.game('act', 'interact');
        const txt = (await t.state()).modal === 'sign' ? await t.page.textContent('#screen') : '';
        t.expect(/Farm Bridgehead/.test(txt) && /Era notice:/.test(txt), `Ch ${ch}: Farm Bridgehead shows its Era notice`);
        await t.game('act', 'closeAll');
      }
      await chapter(t, 3, { at: 'farmDoor', time: 600 });
      t.equal((await t.state()).doorBeacon, false, 'no door beacon before 5/5');
      await t.game('act', 'completeGoals');
      t.equal((await t.state()).doorBeacon, true, '5/5 goals light the farmhouse door beacon');
    },
  },
];
