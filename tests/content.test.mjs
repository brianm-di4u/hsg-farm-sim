import { chapter } from './helpers.mjs';
import * as D from '../src/js/sim/data.js';

export const tests = [
  {
    name: 'facts on screen are sourced',
    viewports: ['desktop'],
    async run(t) {
      const r = await t.page.evaluate(() => {
        const ids = new Set(FACTS.facts.map((f) => f.id));
        const missing = FACTS.facts.filter((f) => !f.source || !f.sourceUrl || !f.text).map((f) => f.id);
        return { n: ids.size, missing };
      });
      t.expect(r.n >= 80, `${r.n} facts inlined`);
      t.equal(r.missing.length, 0, 'every fact has text, source and URL');
      // Every closing card shows a source line per fact.
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch);
        await t.game('act', 'closingCard');
        const txt = await t.page.textContent('#screen');
        const facts = (txt.match(/Source:/g) || []).length;
        t.expect(facts >= 4, `chapter ${ch} closing card: ${facts} sourced facts`);
        t.expect(!/undefined/.test(txt), `chapter ${ch} card has no undefined text`);
        await t.game('act', 'closeAll');
      }
    },
  },
  {
    name: 'legends are labelled; heritage site is read-only',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { at: 'tradeCamp' });
      await t.game('setState', { npcs: { margaux: { pts: 30 } } });
      let found = false;
      for (let d = 0; d < 10 && !found; d++) {
        const r = await t.game('act', 'talk', 'margaux');
        const txt = await t.page.textContent('#screen');
        if (/Spanish explorer|neutral ground/.test(txt)) { found = true; t.expect(/Legend/.test(txt), 'legend line carries the Legend tag'); await t.shot('61-legend'); }
        await t.game('act', 'closeAll');
        await t.game('act', 'sleepSkip');
      }
      t.expect(found, 'a legend line came up');
      // The quarry sign: facts, and nothing to dig.
      await t.game('act', 'goto', 'quarry', 'right');
      await t.game('act', 'interact');
      const txt = await t.page.textContent('#screen');
      t.expect(/leave it as you found it/i.test(txt) && /Caddo Nation/.test(txt), 'quarry sign: consultation and leave-no-trace note');
      await t.shot('62-quarry-sign');
      await t.game('act', 'closeAll');
      await t.game('act', 'teleport', 41, 4, 'up');
      await t.game('act', 'selectItem', 'pick');
      const before = (await t.state()).inv.length;
      await t.game('act', 'use');
      const s = await t.state();
      t.equal(s.inv.length, before, 'the pick does nothing at the quarry pits');
    },
  },
  {
    name: 'W2-S5-02 chronologically gated Bathhouse Row & historic town plaques',
    viewports: ['desktop'],
    async run(t) {
      const YEAR = { 1: 1807, 2: 1871, 3: 1886, 4: 1931, 5: 1955, 6: 2026 };
      const byId = await t.page.evaluate(() => Object.fromEntries(FACTS.facts.map((f) => [f.id, f])));
      // Every named Class B building across Ch 2-6 (including Ch 3 retired mill) opens a sourced plaque modal,
      // surfaces 'Read plaque: <Name>', logs facts to S.almanac, and obeys fact.year <= CHAPTERS[ch].year.
      for (const ch of [2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 600 });
        const s0 = await t.state();
        const classB = s0.buildings.filter((b) => b.label && b.id !== 'store' && b.id !== 'tradeCamp' && !(ch === 2 && b.id === 'mill'));
        t.expect(classB.length >= 5, `Ch ${ch}: found ${classB.length} named historic buildings`);
        for (const b of classB) {
          const beforeAlm = new Set((await t.state()).almanacIds);
          await t.game('act', 'teleport', b.front.x, b.front.y, 'up');
          const desc = await t.game('act', 'describe');
          t.expect(/^Read plaque: /.test(desc), `Ch ${ch} ${b.id}: describeTarget surfaces "${desc}"`);
          await t.game('act', 'interact');
          const s = await t.state();
          t.equal(s.modal, 'sign', `Ch ${ch} ${b.id}: interacting opens plaque modal (not bare one-word toast)`);
          const txt = await t.page.textContent('#screen');
          t.expect(/Historic Plaque/.test(txt) && /Source:/.test(txt), `Ch ${ch} ${b.id}: plaque displays audited source`);
          const added = s.almanacIds.filter((id) => !beforeAlm.has(id));
          for (const fid of added) {
            t.expect(byId[fid] && byId[fid].year <= YEAR[ch], `Ch ${ch} ${b.id}: ${fid} (year ${byId[fid]?.year}) <= ${YEAR[ch]}`);
          }
          if (ch <= 5) {
            t.expect(!s.almanacIds.includes('f-register-1974'), `Ch ${ch} ${b.id}: f-register-1974 gated out of Ch 1-5 plaques`);
            t.expect(!s.almanacIds.includes('f-cold-ozone'), `Ch ${ch} ${b.id}: f-cold-ozone gated out of Ch 1-5 plaques`);
          }
          if (ch === 3 && b.id === 'mill') {
            t.expect(/Old Gulpha Creek Mill/.test(txt), 'Ch 3 retired mill opens Old Gulpha Creek Mill plaque');
          }
          if (ch === 6 && b.id === 'brewery') {
            t.expect(/Superior Bathhouse Brewery/.test(txt) && !/\b2012\b/.test(txt), 'Ch 6 brewery plaque cites Superior Brewery without 2012 (CD-WF0-06)');
          }
          if (ch === 6 && b.id === 'center') {
            t.expect(s.almanacIds.includes('f-register-1974'), 'Ch 6 Cultural Center logs f-register-1974');
            await t.shot('62b-ch6-row-plaque');
          }
          await t.checkLayout();
          await t.game('act', 'closeAll');
        }
      }
      // Hot springs sign gates f-cold-ozone to Ch 6.
      await chapter(t, 2, { at: 'springs', time: 600 });
      await t.game('act', 'teleport', 51, 13, 'up');
      await t.game('act', 'interact');
      t.expect(!(await t.state()).almanacIds.includes('f-cold-ozone'), 'Ch 2 hot springs sign omits modern f-cold-ozone');
      await t.game('act', 'closeAll');
      await chapter(t, 6, { at: 'springs', time: 600 });
      await t.game('act', 'teleport', 51, 13, 'up');
      await t.game('act', 'interact');
      t.expect((await t.state()).almanacIds.includes('f-cold-ozone'), 'Ch 6 hot springs sign includes f-cold-ozone');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W2-S5-03 five valley nooks, redistributed forage, ripples & era-grouped Almanac teasers',
    viewports: ['desktop'],
    async run(t) {
      // 1a) NW Cold Spring (8..9,3): Ch 1 gives zero-stamina crisp-sip toast without anachronistic 1871 facts.
      await chapter(t, 1, { at: 'coldspring', time: 600 });
      await t.game('act', 'teleport', 8, 4, 'up');
      await t.game('act', 'selectItem', 'hoe');
      await t.game('setState', { energy: 40 });
      const eCh1 = (await t.state()).energy;
      t.expect(/Sip from the cold spring/i.test(await t.game('act', 'describe')), 'Ch 1 cold spring prompt shows atmospheric sip');
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.energy, eCh1, 'Ch 1 cold spring sip grants zero stamina (preserves PRD §9 energy floor)');
      t.equal(s.modal, null, 'Ch 1 cold spring does not open anachronistic 1871 plaque');
      t.expect(s.toasts.some((m) => /crisp, cold sip/i.test(m)), 'Ch 1 cold spring emits crisp-sip toast');
      t.expect(!s.almanacIds.includes('f-bottling-1871') && !s.almanacIds.includes('f-cold-ozone'), 'Ch 1 cold spring logs no 1871/2026 facts');

      // 1b) Ch 2 NW Cold Spring: crisp-sip toast (zero stamina) + Cold Spring Hollow plaque (1871 facts, NO f-cold-ozone), and emptyjug still fills!
      await chapter(t, 2, { at: 'coldspring', time: 600 });
      await t.game('act', 'teleport', 8, 4, 'up');
      await t.game('act', 'selectItem', 'hoe');
      await t.game('setState', { energy: 40 });
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.energy, 40, 'Ch 2 cold spring sip grants zero stamina (CD-WF2-07)');
      t.equal(s.modal, 'sign', 'Ch 2 cold spring opens Cold Spring Hollow modal');
      t.expect(s.almanacIds.includes('f-cold-spring') && s.almanacIds.includes('f-bottling-1871'), 'Ch 2 cold spring logs f-cold-spring & f-bottling-1871');
      t.expect(!s.almanacIds.includes('f-cold-ozone'), 'Ch 2 cold spring gates modern f-cold-ozone out');
      await t.shot('62c-nook-coldspring');
      await t.game('act', 'closeAll');
      await t.game('act', 'fill', [['emptyjug', 1]]);
      await t.game('act', 'selectItem', 'emptyjug');
      await t.game('act', 'interact');
      t.expect((await t.state()).inv.some((i) => i.id === 'coldwater'), 'holding emptyjug at Cold Spring still fills coldwater');

      // 1c) Ch 6 NW Cold Spring: includes modern f-cold-ozone.
      await chapter(t, 6, { at: 'coldspring', time: 600 });
      await t.game('act', 'teleport', 8, 4, 'up');
      await t.game('act', 'selectItem', 'hoe');
      await t.game('act', 'interact');
      s = await t.state();
      t.expect(s.almanacIds.includes('f-cold-ozone') && s.almanacIds.includes('f-bottling-1871'), 'Ch 6 cold spring logs f-cold-ozone');
      await t.game('act', 'closeAll');

      // 2) Ch 3 Spring Training Ballfield marker at (44, 33).
      await chapter(t, 3, { at: 'ballfield', time: 600 });
      t.equal(await t.game('act', 'blocked', 44, 34), false, 'Ch 3 tile south of ballfield marker (44,34) is walkable');
      await t.game('act', 'teleport', 44, 34, 'up');
      t.expect(/Spring Training Ballfield/i.test(await t.game('act', 'describe')), 'Ch 3 ballfield marker shows Read marker prompt');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.modal, 'sign', 'Ch 3 ballfield marker opens nook modal');
      t.expect(s.almanacIds.includes('f-white-stockings'), 'Ch 3 ballfield marker logs f-white-stockings');
      await t.game('act', 'closeAll');

      // 3) Ch 4-6 Lake Hamilton Overlook / Dock post at dry (32, 33) (asserting dry walkable approach & chronology gate).
      for (const ch of [4, 5, 6]) {
        await chapter(t, ch, { at: 'lake', time: 600 });
        t.equal(await t.game('act', 'blocked', 32, 32), false, `Ch ${ch} Lake Overlook approach (32,32) is dry & walkable`);
        await t.game('act', 'teleport', 32, 32, 'down');
        t.expect(/Lake Hamilton Overlook/i.test(await t.game('act', 'describe')), `Ch ${ch} Lake Overlook prompt shown`);
        await t.game('act', 'interact');
        s = await t.state();
        t.equal(s.modal, 'sign', `Ch ${ch} Lake Overlook opens nook modal`);
        t.expect(s.almanacIds.includes('f-carpenter-dam') && s.almanacIds.includes('f-7200'), `Ch ${ch} Lake Overlook logs Carpenter Dam & 7200 acres`);
        if (ch <= 5) t.expect(!s.almanacIds.includes('f-garvan-210'), `Ch ${ch} Lake Overlook omits 2002 f-garvan-210`);
        else t.expect(s.almanacIds.includes('f-garvan-210'), 'Ch 6 Lake Overlook includes f-garvan-210');
        await t.game('act', 'closeAll');
      }

      // 4) East Upper Thermal Vent (56, 11) & 5) Autumn Maple-Leaf Oak clearing (16, 3).
      await chapter(t, 1, { at: 'springs', time: 600 });
      await t.game('act', 'teleport', 55, 11, 'right');
      await t.game('act', 'selectItem', 'hoe');
      t.expect(/Inspect upper thermal vent/i.test(await t.game('act', 'describe')), 'East Upper Vent (56,11) shows inspect prompt');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.modal, 'sign', 'East Upper Vent opens nook modal');
      // W2-B19-hotfix: the "USGS says" count (f-47-springs) is kept off the 1807 vent; tests/w2-b19 checks it from Ch 4.
      t.expect(s.almanacIds.includes('f-143') && s.almanacIds.includes('f-tufa') && !s.almanacIds.includes('f-47-springs'), 'Ch 1 East Upper Vent logs f-143 & f-tufa, not the USGS f-47-springs');
      await t.game('act', 'closeAll');

      t.equal(await t.game('act', 'blocked', 16, 4), false, 'Maple-Leaf Oak clearing approach (16,4) is open');
      await t.game('act', 'teleport', 16, 4, 'up');
      t.expect(/Maple-Leaf Oak Clearing/i.test(await t.game('act', 'describe')), 'Maple-Leaf Oak marker shows prompt');
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.modal, 'sign', 'Maple-Leaf Oak marker opens nook modal');
      t.expect(s.almanacIds.includes('f-maple-leaf-oak'), 'Maple-Leaf Oak marker logs f-maple-leaf-oak');
      await t.game('act', 'closeAll');

      // 6) Redistributed creek/west-woods forage (keeping total strictly 4..7/day) & water-ripple hotspots.
      let edgeHits = 0;
      for (const d of [1, 2, 3, 4]) {
        await chapter(t, 1, { day: d, at: 'creek', time: 600 });
        s = await t.state();
        t.expect(s.forage.length >= 4 && s.forage.length <= 7, `Day ${d} forage total ${s.forage.length} stays within 4..7`);
        for (const f of s.forage) {
          const [fx, fy] = f.k.split(',').map(Number);
          const inField = fx >= 2 && fx <= 20 && fy >= 15 && fy <= 31;
          t.equal(inField, false, `Day ${d} forage (${fx},${fy}) stays outside farm FIELD`);
          if (fy >= 7) edgeHits++;
        }
        t.expect(s.ripples.length >= 2, `Day ${d} spawns >=2 deterministic water-ripple hotspots (${s.ripples.length})`);
      }
      t.expect(edgeHits >= 4, `redistributed creek/west-woods forage spawns present across days (${edgeHits})`);

      // 7) Era-grouped Journal -> Almanac with location-tagged '?' teasers covering all 84 facts.
      await chapter(t, 1, { at: 'springs', time: 600 });
      await t.game('act', 'teleport', 55, 11, 'right');
      await t.game('act', 'selectItem', 'hoe');
      await t.game('act', 'interact');
      await t.game('act', 'closeAll');
      await t.game('scene', 'journal');
      await t.page.click('[data-act="jtab"][data-arg="almanac"]');
      await t.page.waitForSelector('.alm-group');
      const alm = await t.page.evaluate(() => {
        const groups = [...document.querySelectorAll('.alm-group')];
        const facts = document.querySelectorAll('.alm-group .fact').length;
        const teasers = [...document.querySelectorAll('.alm-group .alm-teaser')];
        return {
          totalFactsInData: FACTS.facts.length,
          groupCount: groups.length,
          openCh1: groups[0]?.hasAttribute('open'),
          facts,
          teaserCount: teasers.length,
          sampleTeaser: teasers[0]?.textContent || '',
          allTeasersTagged: teasers.every((el) => el.textContent.includes('?') && el.textContent.includes('Undiscovered ·') && !el.textContent.includes('Valley landmark')),
        };
      });
      t.equal(alm.groupCount, 6, 'Almanac renders all 6 era chapter groups');
      t.equal(alm.openCh1, true, 'Current chapter group opens by default');
      t.expect(alm.facts >= 2, `Discovered facts rendered with sources (${alm.facts})`);
      t.equal(alm.facts + alm.teaserCount, alm.totalFactsInData, `Facts (${alm.facts}) + teasers (${alm.teaserCount}) cover all ${alm.totalFactsInData} facts`);
      t.equal(alm.allTeasersTagged, true, `Every teaser is location-tagged with '?': ${alm.sampleTeaser}`);
      await t.shot('62d-almanac-grouped');
      await t.checkLayout();
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W1-S1-04 clean fact sources, CD-WF0-04 About credit, and live toast/fund copy without meta tags',
    viewports: ['desktop'],
    async run(t) {
      // 1) Zero leaked repo paths in FACTS.facts source strings or on quarry sign & Ch 2 closing card.
      const leaked = await t.page.evaluate(() => FACTS.facts.filter((f) => /research\/|history-timeline\.md|via\s+research/i.test(f.source)).map((f) => `${f.id}:${f.source}`));
      t.equal(leaked.length, 0, `FACTS.facts sources omit repo paths (${leaked.join(', ')})`);
      await chapter(t, 1, { at: 'quarry' });
      await t.game('act', 'goto', 'quarry', 'right');
      await t.game('act', 'interact');
      const quarryTxt = await t.page.textContent('#screen');
      t.expect(/Source:\s*NPS: Archeology/.test(quarryTxt) && !/history-timeline\.md|research\//i.test(quarryTxt), 'quarry sign displays clean NPS source without leaked repo path');
      await t.game('act', 'closeAll');
      await chapter(t, 2);
      await t.game('act', 'closingCard');
      const ch2Close = await t.page.textContent('#screen');
      t.expect(/Encyclopedia of Arkansas: Hot Springs \(city\)/.test(ch2Close) && !/history-timeline\.md|research\//i.test(ch2Close), 'Ch 2 closing card displays clean source without leaked repo path');
      await t.game('act', 'closeAll');

      // 2) Live toasts and Ch 6 Restoration Fund screen strip (game price) / (game) parentheticals.
      await chapter(t, 3, { at: 'soak', money: 0 });
      await t.game('act', 'goto', 'soak', 'up');
      await t.game('act', 'interact');
      let s = await t.state();
      const soakToast = s.toasts.find((x) => /A soak costs \$5\./.test(x));
      t.expect(!!soakToast && !/\(game price\)|\(game\)/i.test(soakToast), `soak toast omits (game price): ${soakToast}`);

      await chapter(t, 1, { at: 'farmDoor' });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hut', n: 1 }] });
      await t.game('act', 'teleport', 18, 9, 'down');
      await t.game('act', 'selectItem', 'hut');
      await t.game('act', 'use');
      s = await t.state();
      const hutToast = s.toasts.find((x) => /Ezra moves into the new hut\. Rent: \$8 a day\./.test(x));
      t.expect(!!hutToast && !/\(game price\)|\(game\)/i.test(hutToast), `hut placement toast omits (game price): ${hutToast}`);

      await chapter(t, 6, { at: 'town' });
      await t.game('scene', 'fund');
      const fundTxt = await t.page.textContent('#screen');
      t.expect(/Raised from you so far:/.test(fundTxt) && !/\(game\)|\(game price\)/i.test(fundTxt), 'Restoration Fund panel omits (game) parenthetical');
      await t.shot('62e-fund-clean');
      await t.checkLayout();
      await t.game('act', 'closeAll');

      // 3) Required fictional-content disclosures stay intact on Title, Help, Shop, Intro, and About obeys CD-WF0-04.
      await t.game('scene', 'title');
      const titleTxt = await t.page.textContent('#screen');
      t.expect(/Characters and prices are game content/i.test(titleTxt), 'Title retains fictional-content disclosure (CD-WF6-05)');
      await t.game('scene', 'help');
      const helpTxt = await t.page.textContent('#screen');
      t.expect(/game content/i.test(helpTxt), 'Help retains fictional-content disclosure (CD-WF6-05)');
      await t.game('scene', 'about');
      const aboutTxt = await t.page.textContent('#screen');
      // W4-B28: Blender renders are credited exactly while the townsfolk still compose from the Blender-px atlases
      const folkShips = await t.page.evaluate(() => !!ART_MANIFEST_PX['32']['chars-folk']);
      t.expect(/AI image tools/i.test(aboutTxt) && /Blender renders/i.test(aboutTxt) === !folkShips && !/Painted art/i.test(aboutTxt) && !/finished by hand/i.test(aboutTxt), `About obeys CD-WF0-04 plain credit (AI image tools${folkShips ? '; no Blender renders now every character comes from the generated sheets' : ' and Blender renders'})`);
      await chapter(t, 1, { at: 'tradeCamp', time: 600 });
      await t.game('scene', 'card');
      const introTxt = await t.page.textContent('#screen');
      t.expect(/fictional game content/i.test(introTxt), 'Intro card retains fictional-content disclosure (CD-WF6-05)');
      await t.game('scene', 'shop');
      const shopTxt = await t.page.textContent('#screen');
      t.expect(/Prices are game prices/i.test(shopTxt), 'Shop retains game-price disclosure (CD-WF6-05)');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W1-S4-02 every NPC Loved gift is chapter-obtainable (CD-WF6-06 / W6-P-N04)',
    viewports: ['desktop'],
    async run(t) {
      // Build exact obtainable item set for each chapter ch=1..6 from crops, fish, forage, gatherables, shops, springs, livestock, and recipes (including r.alt).
      const obtainableIn = (ch) => {
        const s = new Set(['wood', 'stone', 'novaculite', 'quartz', 'hay', 'hotwater', 'coldwater']);
        for (const [id, c] of Object.entries(D.CROPS)) if (c.ch.includes(ch)) s.add(id);
        for (const [id, f] of Object.entries(D.FISH)) if (f.ch.includes(ch)) { s.add(id); s.add('kind:fish'); }
        for (const list of Object.values(D.FORAGE)) for (const id of list) s.add(id);
        for (const [id] of D.SHOPS[ch].stock) if (D.ITEMS[id]) s.add(id);
        const a = D.CHAPTERS[ch].animal;
        if (a) s.add(D.ANIMALS[a].product);
        let changed = true;
        while (changed) {
          changed = false;
          for (const r of Object.values(D.RECIPES)) {
            if (!r.ch.includes(ch) || s.has(r.out[0])) continue;
            const variants = [r.in, ...(r.alt || [])];
            if (variants.some((ing) => Object.keys(ing).every((k) => s.has(k)))) {
              s.add(r.out[0]);
              changed = true;
            }
          }
        }
        return s;
      };
      const problems = [];
      for (const [id, p] of Object.entries(D.PEOPLE)) {
        const avail = obtainableIn(p.ch);
        for (const loveId of p.gifts.love) {
          if (!avail.has(loveId)) problems.push(`ch${p.ch} ${id}: unobtainable love "${loveId}"`);
        }
      }
      t.equal(problems.length, 0, `all 18 NPCs have chapter-obtainable Loved gifts (${problems.join('; ')})`);
      t.expect(D.PEOPLE.walt.gifts.love.includes('cabbage') && !D.PEOPLE.walt.gifts.love.includes('picnic'), 'Walt (Ch 3) loves cabbage instead of unobtainable picnic');
      t.expect(D.PEOPLE.jo.gifts.love.includes('tea') && !D.PEOPLE.jo.gifts.love.includes('picnic'), 'Jo (Ch 6) loves tea instead of unobtainable picnic');
      // Verify live Journal -> People UI in Ch 3 & Ch 6 displays obtainable loves (never picnic).
      await chapter(t, 3, { at: 'town', time: 600 });
      // W6-S3-10 (W4-B20): Loves are listed once the neighbour has been greeted.
      await t.game('act', 'talk', 'walt');
      await t.game('act', 'closeAll');
      await t.game('scene', 'journal');
      await t.page.click('[data-act="jtab"][data-arg="people"]');
      const ch3People = await t.page.textContent('#screen');
      t.expect(/Walt Brennan[\s\S]*Loves:[^\n]*cabbage/i.test(ch3People) && !/picnic/i.test(ch3People), 'Ch 3 Journal -> People lists Walt loving cabbage, never picnic');
      await t.game('act', 'closeAll');
      await chapter(t, 6, { at: 'town', time: 600 });
      await t.game('act', 'talk', 'jo');
      await t.game('act', 'closeAll');
      await t.game('scene', 'journal');
      await t.page.click('[data-act="jtab"][data-arg="people"]');
      const ch6People = await t.page.textContent('#screen');
      t.expect(/Jo Tanaka[\s\S]*Loves:[^\n]*tea/i.test(ch6People) && !/picnic/i.test(ch6People), 'Ch 6 Journal -> People lists Jo loving tea, never picnic');
      await t.game('act', 'closeAll');
    },
  },
];
