import { chapter } from './helpers.mjs';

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
];
