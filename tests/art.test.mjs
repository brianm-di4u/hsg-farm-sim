// Painted art: every asset in assets/manifest.json loads, the painted layer is what gets drawn, the vector art
// still works with ?art=0, and a tour of eras, seasons, weather and night for the visual review.
import { chapter } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });

export const tests = [
  {
    name: 'painted art loads with no failures',
    async run(t) {
      await chapter(t, 3, { at: 'town', time: 660 });
      await t.waitForStable();
      // The rest of the set streams in after the chapter's own art; wait for all of it.
      await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded >= s.artTotal; }, null, { timeout: 20000 });
      const s = await t.state();
      t.equal(s.artFailed.length, 0, `no asset failed to load (${s.artFailed.join(', ')})`);
      t.expect(s.artLoaded >= 100, `${s.artLoaded} of ${s.artTotal} painted assets loaded`);
      t.expect(s.painted.terrain && s.painted.people && s.painted.buildings > 5, `painted terrain, people and ${s.painted.buildings} buildings in use`);
      await t.shot('70-art-town');
    },
  },
  {
    name: 'vector fallback with ?art=0',
    url: 'index.html?art=0',
    async run(t) {
      await chapter(t, 4, { at: 'town', time: 660 });
      const s = await t.state();
      t.equal(s.artLoaded, 0, 'no painted art requested');
      t.expect(!s.painted.terrain && !s.painted.people, 'vector terrain and people');
      await t.shot('71-vector-fallback');
    },
  },
  {
    name: 'era and weather tour',
    async run(t) {
      const tour = [
        ['72-springs-1807', 1, { at: 'springs', time: 420, day: 3 }],
        ['73-springs-1931', 4, { at: 'springs', time: 900, day: 10 }],
        ['74-new-lake-1931', 4, { at: 'lake', time: 600, day: 3 }],
        ['75-lake-1955-evening', 5, { at: 'lake', time: 1110, day: 10 }],
        ['76-town-1871-rain', 2, { at: 'town', time: 700, weather: 'rain' }],
        ['77-town-1886-snow', 3, { at: 'town', time: 640, day: 24, weather: 'snow' }],
        ['78-town-1955-night', 5, { at: 'town', time: 1290 }],
        ['79-town-2026-night', 6, { at: 'town', time: 1290 }],
        ['80-farm-1807-fall', 1, { at: 'field', time: 800, day: 17 }],
        ['81-ridge-1886', 3, { at: 'quarry', time: 960, day: 10 }],
        ['82-town-1931-dusk', 4, { at: 'street', time: 1150 }],
        ['83-farm-2026-golden', 6, { at: 'stand', time: 1060, day: 10 }],
        ['84-yard-1871', 2, { at: 'bin', time: 640 }],
        ['85-yard-1955', 5, { at: 'bin', time: 900 }],
        ['86-lot-1931', 4, { at: 'bridge', time: 900 }],
        ['87-lot-1955-night', 5, { at: 'bridge', time: 1290 }],
      ];
      for (const [name, ch, o] of tour) {
        await chapter(t, ch, o);
        await waitArt(t);
        await t.waitFrames(3);
        await t.shot(name);
      }
      // Nothing the painted set covers may fall back to vector placeholders during the tour.
      const s = await t.state();
      const painted = ['tree', 'rock', 'outcrop', 'crystal', 'tuft', 'bin', 'trough', 'sign', 'hut'];
      t.equal(s.vectorFallback.filter((k) => painted.includes(k)).join(), '', 'no placeholder art for painted objects');
      await t.checkLayout();
    },
  },
  {
    name: 'W2-S1-02 unified collision-free world labels, quest bubbles, and cornice signboards',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const checkNoOverlaps = async (label) => {
        const res = await t.page.evaluate(() => {
          const L = window.__vovScene.R.lastLabels || { buildings: [], bubbles: [], tags: [] };
          const all = [
            ...L.buildings.map((r) => ({ ...r, grp: 'building' })),
            ...L.bubbles.map((r) => ({ ...r, grp: 'bubble' })),
            ...L.tags.map((r) => ({ ...r, grp: 'tag' })),
          ];
          const hits = [];
          for (let i = 0; i < all.length; i++) {
            for (let j = i + 1; j < all.length; j++) {
              const a = all[i], b = all[j];
              if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
                hits.push(`${a.grp}:${a.id} vs ${b.grp}:${b.id}`);
              }
            }
          }
          const badSignY = L.buildings.filter((b) => b.signY < 0.44 || b.signY > 0.50).map((b) => `${b.id}:${b.signY}`);
          const tagGapBad = [];
          for (const tag of L.tags) {
            const bub = L.bubbles.find((b) => b.id === tag.id);
            if (bub && tag.y + tag.h > bub.y - 2) {
              tagGapBad.push(`${tag.id}:tagBot=${tag.y + tag.h},bubTop=${bub.y}`);
            }
          }
          return {
            counts: { buildings: L.buildings.length, bubbles: L.bubbles.length, tags: L.tags.length },
            hits,
            badSignY,
            tagGapBad,
          };
        });
        t.equal(res.hits.length, 0, `${label}: zero label/bubble/sign overlaps (${res.hits.join(', ')})`);
        t.equal(res.badSignY.length, 0, `${label}: all cornice signY in 0.44..0.50 (${res.badSignY.join(', ')})`);
        t.equal(res.tagGapBad.length, 0, `${label}: NPC tags sit cleanly above quest bubbles (${res.tagGapBad.join(', ')})`);
        return res;
      };

      // 1. Ch 1 tradeCamp: Josiah + Margaux clustered beside TRADE tent, then dialogue hides world NPC tags.
      await chapter(t, 1, { at: 'tradeCamp', time: 700 });
      await waitArt(t);
      await t.game('step', 400);
      await t.game('act', 'goto', 'tradeCamp', 'up');
      await t.waitFrames(2);
      const ch1 = await checkNoOverlaps('Ch 1 tradeCamp');
      t.expect(ch1.counts.buildings >= 1 && ch1.counts.tags >= 2, `Ch 1 tradeCamp shows TRADE + both nearby NPC tags (${JSON.stringify(ch1.counts)})`);
      await t.game('act', 'talk', 'josiah');
      await t.waitFrames(2);
      const dlgTags = await t.page.evaluate(() => (window.__vovScene.R.lastLabels?.tags || []).length);
      t.equal(dlgTags, 0, 'opening dialogue modal hides background world NPC name tags');
      await t.shot('31b-dialogue-clean-tags');
      await t.game('act', 'closeAll');

      // 2. Ch 3 town: Hattie standing near BATHS with bubble + tag.
      await chapter(t, 3, { at: 'bathhouse', time: 640 });
      await waitArt(t);
      await t.game('step', 450);
      await t.game('act', 'goto', 'bathhouse', 'up');
      await t.waitFrames(2);
      const ch3 = await checkNoOverlaps('Ch 3 bathhouse');
      t.expect(ch3.counts.buildings >= 1 && ch3.counts.bubbles >= 1 && ch3.counts.tags >= 1, `Ch 3 bathhouse shows sign + bubble + tag (${JSON.stringify(ch3.counts)})`);
      await t.shot('48b-ch3-labels-clean');

      // 3. Ch 6 town: Priya near BREWERY with bubble + tag.
      await chapter(t, 6, { at: 'brewery', time: 640 });
      await waitArt(t);
      await t.game('step', 450);
      await t.game('act', 'goto', 'brewery', 'up');
      await t.waitFrames(2);
      const ch6 = await checkNoOverlaps('Ch 6 brewery');
      t.expect(ch6.counts.buildings >= 1 && ch6.counts.bubbles >= 1 && ch6.counts.tags >= 1, `Ch 6 brewery shows sign + bubble + tag (${JSON.stringify(ch6.counts)})`);
    },
  },
];
