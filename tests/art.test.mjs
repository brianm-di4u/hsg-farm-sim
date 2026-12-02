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
  {
    name: 'W2-S1-01 3-class building taxonomy, open/closed storefronts, and Ch 5 crimson/hydrant restraint',
    viewports: ['desktop'],
    async run(t) {
      // 1. Ch 5 daytime: Class A FARM SUPPLY open brass-cream; Bathhouse Row heritage bronze/slate (zero #d9503f crimson);
      // Drive-In/Motor Hotel preserve Kodachrome marquee; residences unlabeled; street-hydrant desaturated <= 45% S.
      await chapter(t, 5, { at: 'town', time: 660 });
      await waitArt(t);
      await t.waitFrames(3);
      await t.shot('50b-ch5-taxonomy-day');
      const ch5Day = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, R = window.__vovScene.R, bc = window.__vovScene.buildingClass;
        const blds = R.lastLabels?.buildings || [];
        const classes = Object.fromEntries(gm.world.buildings.map((b) => [b.id, bc(gm.S.ch, b)]));
        const store = blds.find((b) => b.id === 'store');
        const rowBaths = blds.filter((b) => ['bath1', 'bath2', 'bath3', 'bath4'].includes(b.id));
        const kodachrome = blds.filter((b) => ['drivein', 'motel'].includes(b.id));
        // Measure max HSL saturation on the rendered Ch 5 street-hydrant body at (46.0, 15.0) (below y=13.95 yellow stripe).
        const u = R.u;
        const hx = Math.round((46.0 - R.cam.x) * u), hy = Math.round((15.0 - R.cam.y) * u);
        const d = R.ctx.getImageData(hx - 10, hy - 30, 20, 28).data;
        let maxHydrantRedSat = 0;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i] / 255, g = d[i + 1] / 255, bl = d[i + 2] / 255;
          if (r <= g + 0.04 || r <= bl + 0.04) continue; // red-ish hydrant pixels
          const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), l = (mx + mn) / 2;
          const s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
          if (s > maxHydrantRedSat) maxHydrantRedSat = s;
        }
        return { classes, store, rowBaths, kodachrome, maxHydrantRedSat: +maxHydrantRedSat.toFixed(3) };
      });
      t.equal(ch5Day.classes.store, 'A', 'Ch 5 store is Class A');
      t.equal(ch5Day.classes.bath1, 'B', 'Ch 5 Bathhouse Row is Class B');
      t.equal(ch5Day.classes.rustyHome, 'C', 'Ch 5 residence is Class C');
      t.equal(ch5Day.store?.variant, 'active-open', 'open Ch 5 store uses active-open brass-cream fascia');
      t.expect(ch5Day.rowBaths.length >= 2 && ch5Day.rowBaths.every((b) => b.variant === 'heritage' && b.bg !== '#d9503f'), `Ch 5 Bathhouse Row uses calm heritage plaques, never #d9503f (${JSON.stringify(ch5Day.rowBaths.map((b) => [b.id, b.variant, b.bg]))})`);
      t.expect(ch5Day.kodachrome.length >= 1 && ch5Day.kodachrome.every((b) => b.variant === 'kodachrome-marquee'), 'Ch 5 Drive-In/Motor Hotel preserve Kodachrome marquee');
      t.expect(ch5Day.maxHydrantRedSat <= 0.45, `Ch 5 street-hydrant red pixels desaturated <= 45% S (measured ${ch5Day.maxHydrantRedSat})`);

      // 2. Ch 4 night (21:30): closed FEED & SEED dims to muted slate CLOSED with night sign OFF,
      // while 1931 CLUB Deco neon (#ff4a6a), COURT, and RADIO stay lit.
      await chapter(t, 4, { at: 'town', time: 1290 });
      await waitArt(t);
      await t.waitFrames(3);
      await t.shot('53b-ch4-night-taxonomy');
      const ch4Night = await t.page.evaluate(() => {
        const R = window.__vovScene.R;
        const blds = R.lastLabels?.buildings || [];
        const ns = R.lastNightSigns || [];
        return {
          storeLabel: blds.find((b) => b.id === 'store'),
          storeNight: ns.find((b) => b.id === 'store'),
          clubNight: ns.find((b) => b.id === 'club'),
          courtNight: ns.find((b) => b.id === 'court'),
          radioNight: ns.find((b) => b.id === 'radio'),
          bathNight: ns.find((b) => b.id === 'bath1'),
        };
      });
      t.equal(ch4Night.storeLabel?.variant, 'active-closed', 'after-hours Ch 4 store switches to active-closed slate sign');
      t.equal(ch4Night.storeNight?.lit, false, 'after-hours Ch 4 store night floodlight is dimmed off');
      t.equal(ch4Night.clubNight?.neon, '#ff4a6a', 'Ch 4 CLUB retains #ff4a6a Deco neon at 21:30');
      t.equal(ch4Night.courtNight?.neon, '#4fd8ff', 'Ch 4 TOURIST COURT retains #4fd8ff neon');
      t.equal(ch4Night.radioNight?.neon, '#ffb040', 'Ch 4 RADIO retains #ffb040 neon');
      t.expect(ch4Night.bathNight && ch4Night.bathNight.ga < 0.25, `passive Bathhouse Row night glow stays subdued (${ch4Night.bathNight?.ga})`);

      // 3. Ch 2 mill is Class A (active mill), Ch 3 mill is Class B (retired heritage).
      await chapter(t, 2, { at: 'mill', time: 660 });
      const ch2Mill = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm;
        return window.__vovScene.buildingClass(2, gm.world.buildings.find((b) => b.id === 'mill'));
      });
      await chapter(t, 3, { at: 'town', time: 660 });
      const ch3Mill = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm;
        return window.__vovScene.buildingClass(3, gm.world.buildings.find((b) => b.id === 'mill'));
      });
      t.equal(ch2Mill, 'A', 'Ch 2 active mill is Class A');
      t.equal(ch3Mill, 'B', 'Ch 3 retired mill is Class B heritage');
    },
  },
  {
    name: 'W2-S1-04 muted non-cloning townsfolk, Ada rear-view contrast anchor, and calmer creek waterFx',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1. Ch 2-6 townsfolk never clone the active chapter player's shirt hue, compress saturation <= 42% S,
      //    and use softer ~22% L outlines than L1 focal actors.
      await chapter(t, 6, { at: 'town', time: 660 });
      await waitArt(t);
      await t.game('act', 'teleport', 37, 20, 'down');
      await t.game('act', 'clock', 0);
      await t.waitFrames(2);
      await t.shot('51b-ch6-muted-townsfolk');
      const folkAudit = await t.page.evaluate(() => {
        const sc = window.__vovScene;
        const gm = window.__vovApp.gm;
        const R = sc.R;
        const playerShirts = { 2: '#8e3b2b', 3: '#2b4c9b', 4: '#c8452b', 5: '#3fbfb5', 6: '#f2a541' };
        const clones = [];
        const overSat = [];
        for (const ch of [2, 3, 4, 5, 6]) {
          const ps = playerShirts[ch];
          const shirts = sc.folkShirtsFor(ch);
          for (const sh of shirts) {
            if (sc.sameHueFamily(sh, ps)) clones.push(`ch${ch}:${sh}~${ps}`);
            const [, s, l] = sc.colorHsl(sh);
            if (s > 0.425 || l < 0.235 || l > 0.785) overSat.push(`ch${ch}:${sh}(S=${s.toFixed(2)},L=${l.toFixed(2)})`);
          }
        }
        const liveFolk = (R.folk?.list || []).map((w) => ({
          id: w.id,
          shirt: w.look.shirt,
          muted: !!w.look.muted,
          sat: +sc.colorHsl(w.look.shirt)[1].toFixed(3),
          clonesSam: sc.sameHueFamily(w.look.shirt, '#f2a541'),
        }));
        const outlineSample = ['#4c8fa8', '#b5654a', '#3c9a4a', '#5a4a3a'].map((c) => ({
          c,
          focalL: +sc.colorHsl(sc.outlineOf(c, false))[2].toFixed(3),
          mutedL: +sc.colorHsl(sc.outlineOf(c, true))[2].toFixed(3),
        }));
        // Check rendered player6 sprite vs rendered folk sprite outline pixels on canvas.
        const playerC = R.playerSprite?.c;
        const maxSatOf = (canvas) => {
          if (!canvas) return 0;
          const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
          let mxS = 0;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 200) continue;
            const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
            const s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
            if (l > 0.25 && l < 0.80 && s > mxS) mxS = s;
          }
          return +mxS.toFixed(3);
        };
        return {
          clones,
          overSat,
          liveFolk,
          outlineSample,
          samMaxSat: maxSatOf(playerC),
        };
      });
      await t.game('act', 'clock', null);
      t.equal(folkAudit.clones.length, 0, `zero Ch 2-6 townsfolk shirts clone active player hue (${folkAudit.clones.join(', ')})`);
      t.equal(folkAudit.overSat.length, 0, `all Ch 2-6 townsfolk shirts stay within L3 <=42% S and 24-78% L (${folkAudit.overSat.join(', ')})`);
      t.expect(folkAudit.liveFolk.length >= 2 && folkAudit.liveFolk.every((w) => w.muted && !w.clonesSam && w.sat <= 0.425), `live Ch 6 townsfolk are muted and never clone Sam's #f2a541 (${JSON.stringify(folkAudit.liveFolk)})`);
      t.expect(folkAudit.outlineSample.every((o) => o.mutedL >= 0.20 && o.mutedL <= 0.26 && o.mutedL > o.focalL + 0.04), `muted townsfolk outlines soften to ~22% L vs darker L1 focal outlines (${JSON.stringify(folkAudit.outlineSample)})`);
      t.expect(folkAudit.samMaxSat >= 0.70, `Sam Vale retains vivid L1 marigold focal saturation (${folkAudit.samMaxSat})`);

      // 2. Ada Vale rear-view contrast anchor against dark north-ridge forest (25-ridge.png / OQ-WF6-01).
      await chapter(t, 1, { at: 'ridge', time: 660 });
      await waitArt(t);
      await t.game('act', 'face', 'up');
      await t.waitFrames(2);
      await t.shot('25b-ada-ridge-rear');
      const adaRear = await t.page.evaluate(() => {
        const sc = window.__vovScene;
        const c = sc.R.playerSprite?.c;
        if (!c) return { ok: false, lightBackPx: 0 };
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let lightBackPx = 0;
        const x0 = Math.floor(c.width * 0.22), x1 = Math.ceil(c.width * 0.78);
        const y0 = Math.floor(c.height * 0.48), y1 = Math.ceil(c.height * 0.80);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const i = (y * c.width + x) * 4;
          if (d[i + 3] < 200) continue;
          const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
          const l = (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
          if (l >= 0.68) lightBackPx++;
        }
        return { ok: true, lightBackPx, w: c.width, h: c.height };
      });
      t.expect(adaRear.ok && adaRear.lightBackPx >= 55, `Ada rear-view sprite renders >=68% L cream yoke collar + tied apron sash (${adaRear.lightBackPx} cream back pixels)`);

      // 3. Calmer creek waterFx sparkle alpha <= 0.35 so WF-1's concentric cyan fishing ripples read instantly.
      await chapter(t, 1, { at: 'creek', time: 540 });
      await waitArt(t);
      const rip = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm;
        const entries = Object.entries(gm.S.ripples || {}).filter(([, w]) => w === 'creek');
        if (!entries.length) return null;
        const [x, y] = entries[0][0].split(',').map(Number);
        return { x, y };
      });
      t.expect(!!rip, 'Ch 1 creek spawns at least one fishing ripple hotspot');
      await t.game('act', 'teleport', rip.x - 1, rip.y, 'right');
      await t.game('act', 'clock', 1000);
      await t.waitFrames(2);
      await t.shot('26b-creek-calm-ripples');
      const waterAudit = await t.page.evaluate(({ rx, ry }) => {
        const sc = window.__vovScene;
        const R = sc.R, u = R.u;
        const sx = Math.round((rx - R.cam.x) * u), sy = Math.round((ry - R.cam.y) * u);
        const rd = R.ctx.getImageData(sx, sy, u, u).data;
        let ripplePeak = 0, rippleBrightPx = 0;
        for (let i = 0; i < rd.length; i += 4) {
          const lum = (rd[i] + rd[i + 1] + rd[i + 2]) / 3;
          if (lum > ripplePeak) ripplePeak = lum;
          if (rd[i + 2] >= 210 && rd[i + 1] >= 195) rippleBrightPx++;
        }
        // Sample nearby non-ripple creek water tiles across several sparkle phases to verify ambient glints stay calm.
        let calmPeak = 0;
        const gm = window.__vovApp.gm;
        for (const ms of [0, 400, 800, 1200]) {
          window.__game.act('clock', ms);
          for (let dy = -3; dy <= 3; dy++) {
            const ty = ry + dy;
            if (ty < 2 || ty >= 42 || gm.S.ripples[`${rx},${ty}`]) continue;
            const cy = Math.round((ty - R.cam.y) * u);
            if (cy < 0 || cy + u > R.canvas.height) continue;
            const cd = R.ctx.getImageData(sx, cy, u, u).data;
            for (let i = 0; i < cd.length; i += 4) {
              const lum = (cd[i] + cd[i + 1] + cd[i + 2]) / 3;
              if (lum > calmPeak) calmPeak = lum;
            }
          }
        }
        window.__game.act('clock', 1000);
        return {
          sparkleMaxAlpha: sc.WATER_SPARKLE_MAX_ALPHA,
          lastWaterFx: R.lastWaterFx,
          ripplePeak: Math.round(ripplePeak),
          rippleBrightPx,
          calmPeak: Math.round(calmPeak),
        };
      }, { rx: rip.x, ry: rip.y });
      await t.game('act', 'clock', null);
      t.expect(waterAudit.sparkleMaxAlpha <= 0.35, `WATER_SPARKLE_MAX_ALPHA <= 0.35 (got ${waterAudit.sparkleMaxAlpha})`);
      t.expect(waterAudit.lastWaterFx && waterAudit.lastWaterFx.sparkleMaxAlpha <= 0.35 && waterAudit.lastWaterFx.ripplesDrawn >= 1, `waterFx records calm sparkle alpha <= 0.35 with active ripples (${JSON.stringify(waterAudit.lastWaterFx)})`);
      t.expect(waterAudit.rippleBrightPx >= 12 && waterAudit.ripplePeak > waterAudit.calmPeak + 35, `concentric turquoise fishing ripple (${waterAudit.ripplePeak}, ${waterAudit.rippleBrightPx} px) clearly out-contrasts calm creek sparkles (${waterAudit.calmPeak})`);
    },
  },
  {
    name: 'W2-S1-06 5-layer contrast ledger, 5-semantic dual-encoding cues, and protected era spikes',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 4, { at: 'town', time: 1200 });
      await waitArt(t);
      const audit = await t.page.evaluate(() => {
        const sc = window.__vovScene;
        const cl = sc.CONTRAST_LAYERS;
        const sa = sc.SEMANTIC_ACCENTS;
        const ps = sc.PROTECTED_SPIKES;
        const layerKeys = cl ? Object.keys(cl) : [];
        const semKeys = sa ? Object.keys(sa) : [];
        const allDualEncoded = semKeys.length === 5 && semKeys.every((k) => Array.isArray(sa[k].shapes) && sa[k].shapes.length >= 2 && typeof sa[k].col === 'string');
        const folk = sc.folkShirtsFor ? sc.folkShirtsFor(6) : [];
        const folkCapOk = folk.length > 0 && folk.every((c) => c && typeof c === 'string');
        const frames = [];
        for (let ch = 1; ch <= 6; ch++) {
          window.__game.scene({ era: ch, at: 'town', time: 600 });
          const f = getComputedStyle(document.documentElement).getPropertyValue('--px-frame').trim();
          frames.push(f);
        }
        return {
          layerKeys,
          semKeys,
          allDualEncoded,
          l4SparkleCap: cl?.L4?.waterSparkleMaxAlpha ?? null,
          actualSparkleMax: sc.WATER_SPARKLE_MAX_ALPHA,
          l3SatMax: cl?.L3?.satMax ?? null,
          l3HydrantMax: cl?.L3?.hydrantMaxS ?? null,
          l5NightCap: cl?.L5?.nightMaxAlpha ?? null,
          protectedClub: ps?.decoNeon1931?.club ?? null,
          protectedVistas: ps?.vistas?.length ?? 0,
          protectedFrames: ps?.eraFrames?.length ?? 0,
          hcHandoff: ps?.hcHandoff ?? '',
          folkCapOk,
          uniqueFrames: new Set(frames.filter((f) => f.includes('data:image/svg+xml'))).size,
        };
      });
      t.equal(audit.layerKeys.join(','), 'L1,L2,L3,L4,L5', 'exports all 5 contrast layers L1..L5');
      t.equal(audit.semKeys.join(','), 'opportunity,ready,thermal,warning,commerce', 'exports all 5 semantic accent tokens');
      t.equal(audit.allDualEncoded, true, 'every semantic accent pairs hue with >=2 non-color shapes/glyphs (hsar-web #6)');
      t.expect(audit.l4SparkleCap <= 0.35 && audit.actualSparkleMax <= audit.l4SparkleCap, `L4 water sparkle alpha (${audit.actualSparkleMax}) obeys L4 ceiling (${audit.l4SparkleCap})`);
      t.equal(audit.l3SatMax, 0.42, 'L3 backdrop/townsfolk saturation ceiling locked at 42%');
      t.equal(audit.l3HydrantMax, 0.45, 'L3 Ch 5 street hydrant saturation ceiling locked at 45%');
      t.equal(audit.l5NightCap, 0.75, 'L5 night darkness ceiling locked at 75%');
      t.equal(audit.protectedClub, '#FF4A6A', '1931 Deco CLUB neon protected (CD-WF2-04)');
      t.equal(audit.protectedVistas, 6, 'all 6 vista-1..6 panoramas protected (CD-WF6-04)');
      t.equal(audit.protectedFrames, 6, 'all 6 era-material 9-slice HUD borders protected (CD-WF6-04)');
      t.equal(audit.uniqueFrames, 6, 'all 6 distinct era 9-slice --px-frame SVGs active across Ch 1..6');
      t.expect(/WF-5/i.test(audit.hcHandoff), 'Pixel body.hc enforcement cleanly handed off to WF-5');
      t.equal(audit.folkCapOk, true, 'runtime townsfolk palette obeys L3 ceiling helper');
    },
  },
  {
    name: 'W2-S2-01 pre-pen thematic constraints and two-tone silhouette gate',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 6, { at: 'town', time: 600 });
      await waitArt(t);
      const gate = await t.page.evaluate(() => {
        const sc = window.__vovScene;
        const sg = sc.SILHOUETTE_GATE;
        const gm = window.__vovApp.gm;
        const briefKeys = sg?.thematicBriefs ? Object.keys(sg.thematicBriefs) : [];
        const checks = sg?.monochromeChecks || [];
        const fixedAt = (x, y) => (gm.world.fixed || []).find((o) => o.x === x && o.y === y) || null;
        const fundObj = fixedAt(36, 12);
        const coldTile = gm.world.special['8,3'] || null;
        const signs = [fixedAt(21, 14), fixedAt(38, 12), fixedAt(36, 26)].map((o) => o?.t || null);
        return {
          briefKeys,
          checks,
          fundType: fundObj?.t || null,
          coldTile,
          signs,
          chibiMin: sg?.thematicBriefs?.calibratedProps?.chibiMinCss || null,
        };
      });
      t.equal(gate.briefKeys.join(','), 'settlerHut1807,mauricePodium,coldSpringBasin,calibratedProps,gardenTiller', 'exports all 5 WF-3/WF-1 thematic handoff briefs');
      t.equal(gate.checks.length, 6, 'exports all 6 mandatory monochrome/grayscale silhouette checks');
      t.equal(gate.fundType, 'fund', 'Ch 6 Maurice Restoration Kiosk sits at locked coordinate (36,12)');
      t.equal(gate.coldTile, 'cold', 'Cold Spring basin sits at locked coordinate (8,3)');
      t.equal(gate.signs.join(','), 'sign,sign,sign', 'all 3 crossroads wayfinding signposts sit at (21,14), (38,12), (36,26)');

      // Verify Ch 1 placed rental hut <=2-tile width gate and monochrome/grayscale silhouette separation on ripe & wilted crops.
      await chapter(t, 1, { at: 'field', time: 600 });
      await waitArt(t);
      await t.game('setState', {
        soil: { '8,18': 2, '10,18': 1 },
        crops: [
          { x: 8, y: 18, id: 'radish', age: 99 },
          { x: 10, y: 18, id: 'radish', age: 2, wilted: true },
        ],
      });
      await t.game('act', 'teleport', 9, 17, 'down');
      await t.waitFrames(2);
      const mono = await t.page.evaluate(() => {
        const sc = window.__vovScene;
        const R = sc.R, u = R.u;
        const hutSize = sc.propSize ? sc.propSize('hut') : null;
        const sampleGray = (tx, ty) => {
          const sx = Math.round((tx - R.cam.x) * u), sy = Math.round((ty - R.cam.y) * u);
          const d = R.ctx.getImageData(sx, sy, u, u).data;
          let minL = 255, maxL = 0, bright = 0, dark = 0;
          for (let i = 0; i < d.length; i += 4) {
            const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            if (g < minL) minL = g;
            if (g > maxL) maxL = g;
            if (g >= 150) bright++;
            if (g <= 55) dark++;
          }
          return { minL: Math.round(minL), maxL: Math.round(maxL), span: Math.round(maxL - minL), bright, dark };
        };
        return { hutTilesW: hutSize ? hutSize.tilesW : null, ripe: sampleGray(8, 18), wilted: sampleGray(10, 18) };
      });
      t.expect(mono.hutTilesW !== null && mono.hutTilesW <= 2.0, `placed rental hut obeys <=2-tile width gate (${mono.hutTilesW} tiles)`);
      t.expect(mono.ripe.span >= 140 && mono.ripe.bright >= 12 && mono.ripe.dark >= 10, `ripe crop ring+star badge separates cleanly in grayscale (span=${mono.ripe.span}, bright=${mono.ripe.bright}, dark=${mono.ripe.dark})`);
      t.expect(mono.wilted.span >= 120 && mono.wilted.bright >= 10 && mono.wilted.dark >= 10, `wilted crop slumped stalk+x separates cleanly in grayscale (span=${mono.wilted.span}, bright=${mono.wilted.bright}, dark=${mono.wilted.dark})`);
    },
  },
  {
    name: 'W2-S2-02 narrow 4-pillar mood board, single-dialect pixel fonts, and pixel wipe banner',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 1, { at: 'farmDoor', time: 600 });
      await waitArt(t);
      const fence = await t.page.evaluate(() => {
        const sf = window.__vovScene.STYLE_FENCE;
        const perEra = [];
        for (let ch = 1; ch <= 6; ch++) {
          window.__game.scene({ era: ch, at: 'town', time: 600 });
          window.__game.scene('journal');
          const h2 = document.querySelector('.panel h2');
          const p = document.querySelector('.panel p');
          const b = document.querySelector('#h-quest b');
          const strong = document.querySelector('.panel b, .panel strong');
          const csH2 = h2 ? getComputedStyle(h2) : null;
          const csP = p ? getComputedStyle(p) : null;
          const csB = b ? getComputedStyle(b) : null;
          const csStrong = strong ? getComputedStyle(strong) : null;
          perEra.push({
            ch,
            h2Font: csH2?.fontFamily || '',
            h2Weight: csH2?.fontWeight || '',
            pFont: csP?.fontFamily || '',
            pWeight: csP?.fontWeight || '',
            hqBFont: csB?.fontFamily || '',
            hqBWeight: csB?.fontWeight || '',
            strongFont: csStrong?.fontFamily || '',
            strongWeight: csStrong?.fontWeight || '',
          });
          window.__game.act('closeAll');
        }
        return {
          pillars: sf?.moodPillars?.length ?? 0,
          retained: sf?.retainedPixelFonts || [],
          retired: sf?.retiredDisplayFonts || [],
          banned: sf?.bannedInPixelMode || [],
          perEra,
        };
      });
      t.equal(fence.pillars, 4, 'STYLE_FENCE locks all 4 Narrow Mood Board pillars');
      t.equal(fence.retained.join(','), 'Vapors Pixel,DotGothic16,Pixelify Sans,Silkscreen,Jersey 10', 'retains exact 5 crisp bundled pixel fonts (CD-WF0-03)');
      t.equal(fence.retired.join(','), 'Jacquard 12,Jacquarda Bastarda 9,Micro 5', 'records all 3 retired illegible pixel display faces');
      t.expect(fence.banned.includes('non-pixel-wipe-banner') && fence.banned.includes('blackletter-micro5-headings'), 'bans smooth wipe banner and blackletter/Micro 5 headings in Pixel mode');

      for (const e of fence.perEra) {
        t.expect(!/Jacquard|Micro 5/i.test(e.h2Font), `Ch ${e.ch} modal h2 excludes blackletter & Micro 5 (${e.h2Font})`);
        t.expect(/Pixelify Sans|Silkscreen|Jersey 10/i.test(e.h2Font), `Ch ${e.ch} modal h2 uses a crisp retained pixel display face (${e.h2Font})`);
        t.equal(e.pWeight, '400', `Ch ${e.ch} body text stays 400 with zero Vapors Pixel faux-bold (${e.pFont})`);
        t.expect(/Silkscreen/i.test(e.hqBFont) && e.hqBWeight === '700', `Ch ${e.ch} #h-quest b uses bundled Silkscreen 700 (${e.hqBFont} ${e.hqBWeight})`);
        if (e.strongFont) {
          t.expect(/Pixelify Sans/i.test(e.strongFont) && e.strongWeight === '700', `Ch ${e.ch} bold emphasis uses bundled Pixelify Sans 700 (${e.strongFont} ${e.strongWeight})`);
        }
      }

      // Trigger era wipe (Ch 1 -> Ch 2) at deterministic 900ms and verify stepped pixel banner (no Georgia) + intact vista panoramas.
      await chapter(t, 1, { at: 'farmDoor', time: 600 });
      await waitArt(t);
      await t.game('act', 'completeGoals');
      await t.game('act', 'sleep', true);
      await t.game('act', 'cardNext');
      await t.game('act', 'cardNext');
      await t.game('act', 'animAt', 900);
      await t.shot('35b-wipe-pixel', { wait: false });
      const wipeInfo = await t.page.evaluate(() => ({
        banner: window.__vovScene.R.lastWipeBanner || null,
        wipeVisible: !document.getElementById('wipe').hidden,
      }));
      t.equal(wipeInfo.wipeVisible, true, 'era wipe canvas renders visibly at 900ms');
      t.expect(wipeInfo.banner && wipeInfo.banner.mode === 'pixel', `era wipe runs in Pixel mode (${JSON.stringify(wipeInfo.banner)})`);
      t.expect(/Silkscreen/i.test(wipeInfo.banner.font) && !/Georgia/i.test(wipeInfo.banner.font), `Pixel wipe year banner uses Silkscreen, never Georgia (${wipeInfo.banner.font})`);
      t.expect(/Vapors Pixel/i.test(wipeInfo.banner.subFont), `Pixel wipe subtitle uses Vapors Pixel (${wipeInfo.banner.subFont})`);
      t.expect(/1807/.test(wipeInfo.banner.yearText) && /1871/.test(wipeInfo.banner.yearText), `Pixel wipe displays 1807 -> 1871 (${wipeInfo.banner.yearText})`);
      await t.game('act', 'endWipe');
    },
  },
  {
    name: 'W3-S2-12 zero-warning readbacks, synced theme-color meta, offline audio hooks, and CD-WF0-04 About copy',
    viewports: ['desktop'],
    async run(t) {
      const warnings = [];
      const onConsole = (m) => { if (m.type() === 'warning') warnings.push(m.text()); };
      t.page.on('console', onConsole);
      try {
        // 1. Initial theme-color meta exists and is synced on boot (CD-WF0-02: theme-color only, no PWA manifest or app icons).
        const headCheck = await t.page.evaluate(() => ({
          themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') || '',
          manifest: !!document.querySelector('link[rel="manifest"]'),
          appleIcon: !!document.querySelector('link[rel="apple-touch-icon"]'),
        }));
        t.equal(headCheck.themeColor, '#F2EFE8', 'title screen syncs <meta name="theme-color"> to Ch 3 theme #F2EFE8');
        t.equal(headCheck.manifest, false, 'CD-WF0-02: no PWA manifest link shipped');
        t.equal(headCheck.appleIcon, false, 'CD-WF0-02: no apple-touch-icon shipped');

        // 2. Syncs theme-color across chapters 1..6 and triggers chunk + fog readbacks with zero console warnings.
        const wantColors = { 1: '#1F3324', 2: '#EFE8DA', 3: '#F2EFE8', 4: '#1F1C2E', 5: '#FFF6E0', 6: '#183F63' };
        for (const ch of [1, 2, 3, 4, 5, 6]) {
          await chapter(t, ch, { at: 'town', time: 400, weather: ch === 1 ? 'fog' : 'clear' });
          await waitArt(t);
          await t.waitFrames(2);
          const got = await t.page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute('content') || '');
          t.equal(got, wantColors[ch], `Ch ${ch} theme-color synced to ${wantColors[ch]}`);
        }
        // Trigger extra chunk bakes across farm, town, and springs so getImageData runs >5 times on chunk/lowres/fog canvases.
        await chapter(t, 4, { at: 'farmDoor', time: 400, weather: 'fog' });
        await waitArt(t);
        for (const place of ['field', 'bridge', 'town', 'springs', 'lake']) {
          await t.game('act', 'goto', place);
          await t.waitFrames(2);
        }
        const readbackWarns = warnings.filter((w) => /willReadFrequently|getImageData/i.test(w));
        t.equal(readbackWarns.length, 0, `zero Canvas2D willReadFrequently warnings (${readbackWarns.join(' | ')})`);
        t.equal(warnings.length, 0, `zero console warnings during chunk + fog readbacks (${warnings.join(' | ')})`);

        // 3. Offline audio QA hooks (DIS-04): audioList() and audioRender() return valid results.
        const audioInfo = await t.page.evaluate(async () => {
          const list = window.__game.audioList();
          const res = await window.__game.audioRender('click');
          return { sfxCount: list?.sfx?.length || 0, hasClick: !!list?.sfx?.includes('click'), peak: res?.peak ?? 0 };
        });
        t.expect(audioInfo.sfxCount >= 10 && audioInfo.hasClick, `audioList() exposes sfx cue catalog (${audioInfo.sfxCount} cues)`);
        t.expect(audioInfo.peak > 0 && audioInfo.peak < 0.95, `audioRender('click') renders non-silent, non-clipping PCM (peak=${audioInfo.peak})`);

        // 4. CD-WF0-04 About credit line names AI image tools & Blender renders, drops stale 'Painted art', never says 'finished by hand'.
        await t.game('scene', 'title');
        await t.page.click('[data-act="open"][data-arg="about"]');
        await t.page.waitForTimeout(30);
        const aboutTxt = await t.page.textContent('#screen');
        await t.shot('03c-about-cd-wf0-04');
        // W4-B28: Blender renders are credited exactly while the townsfolk still compose from the Blender-px atlases
        const folkShips = await t.page.evaluate(() => !!ART_MANIFEST_PX['32']['chars-folk']);
        t.expect(/AI image tools/i.test(aboutTxt) && /Blender renders/i.test(aboutTxt) === !folkShips, `About screen credits AI image tools${folkShips ? ' only (every character now comes from the generated sheets)' : ' and Blender renders'} (CD-WF0-04)`);
        t.expect(!/Painted art/i.test(aboutTxt), 'About screen drops stale "Painted art" wording');
        t.expect(!/finished by hand/i.test(aboutTxt), 'About screen omits "finished by hand" (CD-WF0-04)');
        await t.game('act', 'closeAll');
      } finally {
        t.page.off('console', onConsole);
      }
    },
  },
  {
    name: 'W1-S1-02 6-Era Cross-Discipline Cohesion Matrix across WF-3 hut, WF-5 pixel display/wipe, and WF-4 era audio',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { at: 'farmDoor', time: 600 });
      await waitArt(t);
      const check = await t.page.evaluate(() => {
        const ec = window.__vovScene.ERA_COHESION;
        const sg = window.__vovScene.SILHOUETTE_GATE;
        const ps = window.__vovScene.PROTECTED_SPIKES;
        const cs = getComputedStyle(document.documentElement);
        const audio = window.__game.audioList();
        const eras = (ec?.eras || []).map((e) => ({
          ...e,
          cssDisp: cs.getPropertyValue(e.wf5DisplayVar).trim(),
          inAudioAmbience: !!(audio?.ambience || []).includes(e.wf4Ambience),
        }));
        return {
          inv: ec?.invariants || null,
          eras,
          hutBrief: sg?.thematicBriefs?.settlerHut1807 || null,
          vistas: ps?.vistas || [],
          eraFrames: ps?.eraFrames || [],
          musicCount: audio?.music?.length ?? -1,
          ambienceCount: audio?.ambience?.length ?? 0,
        };
      });
      t.expect(check.inv && check.inv.noNewFontDownloads && check.inv.preserveVistasAndEraFrames && check.inv.pixelWipeBanner && check.inv.noMusicTracks && check.inv.dis04AudioGate, 'ERA_COHESION locks all cross-discipline closed-door invariants');
      t.equal(check.eras.length, 6, 'ERA_COHESION defines all 6 eras (1807-2026)');
      t.expect(check.hutBrief && check.hutBrief.asset === check.inv.settlerHut1807Asset && check.hutBrief.maxPlacedTiles === 2 && /notched-log/i.test(check.hutBrief.rule), 'WF-3 1807 settler hut handoff aligns with SILHOUETTE_GATE');
      t.equal(check.musicCount, 0, 'WF-4 audioList().music stays empty (CD-WF6-02)');
      t.equal(check.ambienceCount, 6, 'WF-4 audioList().ambience exposes all 6 era ambient scenes');
      for (const e of check.eras) {
        t.expect(e.cssDisp.includes(e.wf5DisplayFont), `Ch ${e.ch} ${e.wf5DisplayVar} resolves to ${e.wf5DisplayFont} (${e.cssDisp})`);
        t.expect(!/Jacquard|Micro 5/i.test(e.cssDisp), `Ch ${e.ch} ${e.wf5DisplayVar} excludes retired blackletter/Micro 5 (${e.cssDisp})`);
        t.equal(check.vistas[e.ch - 1], e.vista, `Ch ${e.ch} vista ${e.vista} preserved (CD-WF6-04)`);
        t.equal(check.eraFrames[e.ch - 1], e.wf5Frame, `Ch ${e.ch} 9-slice era frame ${e.wf5Frame} preserved (CD-WF6-04)`);
        t.equal(e.inAudioAmbience, true, `Ch ${e.ch} ambient scene ${e.wf4Ambience} exists in audioList().ambience`);
      }
      // Verify DIS-04 limiter + soft-clipper & non-clipping offline render on Ch 1 era ambience.
      const ambRes = await t.page.evaluate(() => window.__game.audioRender('ch1-farm-day', 2, false, { volume: 1 }));
      t.expect(ambRes && ambRes.built.limiter && ambRes.built.softClip && ambRes.peak > 0 && ambRes.peak < 0.95 && ambRes.clipped === 0, `Ch 1 era ambience renders cleanly under DIS-04 limiter (peak=${ambRes?.peak}, clipped=${ambRes?.clipped})`);
    },
  },
  {
    name: 'W3-S4-02 single T=32 tier and no Simple-only bundled fonts',
    url: 'index.html?tile=16',
    async run(t) {
      await chapter(t, 2, { at: 'town', time: 660 });
      await waitArt(t);
      const r = await t.page.evaluate(() => ({
        tiers: Object.keys(typeof ART_MANIFEST_PX !== 'undefined' ? ART_MANIFEST_PX : {}),
        inlineTiers: Object.keys(typeof ART_PX_INLINE !== 'undefined' ? ART_PX_INLINE : {}),
        u: window.__vovScene.R.u,
        families: [...new Set([...document.fonts].map((f) => f.family.replace(/["']/g, '')))],
      }));
      t.equal(r.tiers.join(','), '32', `only the T=32 tier ships in the inlined manifest (${r.tiers.join(',')})`);
      t.equal(r.inlineTiers.join(','), '32', `only the T=32 tier ships in the inlined terrain data (${r.inlineTiers.join(',')})`);
      t.equal(r.u, 32, `?tile=16 is ignored: the world still draws 32 art px per tile (${r.u})`);
      const dropped = ['IM Fell English', 'Playfair Display', 'Josefin Sans', 'Righteous', 'Outfit', 'Alegreya', 'Nunito Sans'];
      const still = r.families.filter((f) => dropped.includes(f));
      t.equal(still.length, 0, `Owner Decision 95: no Simple-only face is bundled (${still.join(', ')})`);
      for (const f of ['Vapors Pixel', 'DotGothic16', 'Pixelify Sans', 'Silkscreen', 'Jersey 10']) t.expect(r.families.includes(f), `active pixel font ${f} still bundled`);
    },
  },
  {
    name: 'W3-S4-02 Simple mode signs and UI use system font stacks',
    url: 'index.html?art=0',
    async run(t) {
      await chapter(t, 3, { at: 'town', time: 660 });
      const r = await t.page.evaluate(() => {
        const cs = getComputedStyle(document.documentElement);
        return ['--font-body-serif', '--font-body-sans', '--disp-frontier', '--disp-victorian', '--disp-deco', '--disp-mid', '--disp-modern'].map((v) => cs.getPropertyValue(v));
      });
      for (const v of r) t.expect(!/IM Fell|Playfair|Josefin|Righteous|Outfit|Alegreya|Nunito/i.test(v), `Simple stack is system fonts only (${v.trim()})`);
    },
  },
  {
    name: 'W3-P-N02 pixel icons fit a 32 px box and render whole at 1:1 in hotbar, Pack and Shop',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const man = await t.page.evaluate(() => Object.entries(ART_MANIFEST_PX['32']).filter(([n]) => n.startsWith('icon-')).map(([n, e]) => [n, e.w, e.h]));
      const big = man.filter(([, w, h]) => Math.max(w, h) > 32);
      t.expect(man.length >= 70, `${man.length} packed icon-* sprites`);
      t.equal(big.length, 0, `every icon-* fits 32x32 (${big.map((b) => b.join(':')).join(', ')})`);
      const off = man.filter(([, w, h]) => Math.max(w, h) !== 32);
      t.equal(off.length, 0, `every icon-* has a 32 px long side, so contain never rescales it (${off.map((b) => b.join(':')).join(', ')})`);
      const coin = man.find(([n]) => n === 'icon-coin'), acorn = man.find(([n]) => n === 'icon-acorn');
      t.expect(coin && Math.max(coin[1], coin[2]) >= 28 && acorn && Math.max(acorn[1], acorn[2]) >= 28, `survey-shrunk coin/forage icons now pack at UI size (coin ${coin?.[1]}x${coin?.[2]}, acorn ${acorn?.[1]}x${acorn?.[2]})`);
      await chapter(t, 2, { at: 'town', time: 660 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'jug' }, { id: 'rod' }, { id: 'hotwater', n: 2 }, { id: 'goatmilk', n: 1 }, { id: 'gar', n: 1 }, { id: 'catfish', n: 1 }, { id: 'acorn', n: 3 }] });
      await waitArt(t);
      const audit = async () => t.page.evaluate(() => {
        const out = [];
        for (const im of document.querySelectorAll('.slot img:not(.pxnum):not(.ic-crop), .li img:not(.ic-crop), .row img.big')) {
          if (!im.complete || !im.naturalWidth) continue;
          const r = im.getBoundingClientRect(), cs = getComputedStyle(im);
          if (!r.width || !r.height) continue; // not displayed (e.g. the hotbar behind a modal)
          const k = Math.min(r.width / im.naturalWidth, r.height / im.naturalHeight);
          out.push({ icon: im.dataset.icon || im.getAttribute('src'), fit: cs.objectFit, bw: r.width, bh: r.height, nw: im.naturalWidth, nh: im.naturalHeight, k });
        }
        return out;
      });
      const check = (rows, where) => {
        t.expect(rows.length > 0, `${where}: ${rows.length} icon images audited`);
        const bad = rows.filter((r) => r.fit !== 'contain' || Math.abs(r.k - 1) > 0.001 || r.nw > r.bw || r.nh > r.bh);
        t.equal(bad.length, 0, `${where}: every icon uses object-fit: contain in a box it fits at exactly 1:1 (${bad.slice(0, 4).map((b) => `${b.icon} ${b.fit} ${b.nw}x${b.nh} in ${b.bw}x${b.bh}`).join('; ')})`);
      };
      check(await audit(), 'hotbar');
      await t.game('scene', 'inventory');
      await t.waitFrames(1);
      check(await audit(), 'Pack');
      await t.shot('79-icons-pack');
      await t.game('act', 'closeAll');
      await t.game('scene', 'shop');
      await t.waitFrames(1);
      check(await audit(), 'Shop');
      const seeds = await t.page.evaluate(() => [...document.querySelectorAll('.ic-seed')].map((sp) => {
        const [pk, cr] = [sp.querySelector('img:not(.ic-crop)'), sp.querySelector('.ic-crop')].map((im) => im && im.getBoundingClientRect());
        return pk && cr ? { pk: [pk.width, pk.height], cr: [cr.width, cr.height] } : null;
      }).filter(Boolean));
      t.expect(seeds.length > 0 && seeds.every((s) => s.pk[0] === 32 && s.pk[1] === 32 && s.cr[0] === 16 && s.cr[1] === 16), `Shop seed packets show the packet at 32 px with a 16 px (exact 2:1) crop badge (${JSON.stringify(seeds.slice(0, 2))})`);
      await t.shot('79b-icons-shop');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W3-S4-04 integer-grid variety: rock/tuft/bush strips, frost tufts, asymmetric bushes and remapped houses',
    viewports: ['desktop'],
    async run(t) {
      const man = await t.page.evaluate(() => ART_MANIFEST_PX['32']);
      for (const [n, cells] of [['rock-v', 3], ['tuft-v', 2], ['tuft-v-snow', 2], ['bush-v', 2]]) {
        const e = man[n];
        t.expect(e && e.cells === cells && e.w === e.cell[0] * cells && e.h === e.cell[1], `${n} strip packs ${cells} whole-pixel cells (${e ? `${e.w}x${e.h}, cell ${e.cell}` : 'missing'})`);
      }
      for (const k of ['house6', 'house2', 'ranchhouse']) for (const v of ['b', 'c']) {
        const e = man[`bld-${k}-${v}`], p = man[`bld-${k}`];
        t.expect(e && man[`bld-${k}-${v}-snow`] && e.w === p.w && e.h === p.h, `bld-${k}-${v} palette remap (+ snow) keeps the ${p.w}x${p.h} kit footprint`);
      }
      // Tour each chapter's map, rendering every view, and collect the art drawn for buildings and corner bushes.
      const tour = async (ch, opts = {}) => {
        await chapter(t, ch, { at: 'town', time: 660, ...opts });
        await waitArt(t);
        return t.page.evaluate(() => {
          const R = window.__vovScene.R, b = new Map(), bushes = new Map();
          for (let y = 4; y < 44; y += 6) for (let x = 4; x < 60; x += 8) {
            window.__game.act('teleport', x, y); window.__game.act('render');
            for (const e of R.lastVariety.buildings) b.set(e.id, e.art);
            for (const e of R.lastVariety.bushes) bushes.set(e.id + '@' + e.x, e);
          }
          return { buildings: [...b.entries()], bushes: [...bushes.values()], fallback: [...R.fallback] };
        });
      };
      const houses = { 2: ['h1', 'h2', 'h3'], 5: ['rustyHome', 'h4', 'h5'], 6: ['joHome', 'priyaHome', 'marcusHome', 'h4', 'h5'] };
      for (const ch of [2, 5, 6]) {
        const r = await tour(ch);
        const arts = r.buildings.filter(([id]) => houses[ch].includes(id)).map(([, a]) => a);
        t.expect(arts.length >= 3 && new Set(arts).size >= 3, `Ch ${ch} repeated houses use 3 palette variants (${arts.join(', ')})`);
        t.expect(!r.fallback.includes('rock') && !r.fallback.includes('tuft'), `Ch ${ch} rocks and tufts draw from their pixel strips (${r.fallback.join(', ')})`);
        if (ch >= 3) {
          const per = new Map();
          for (const e of r.bushes) per.set(e.id, [...(per.get(e.id) || []), e]);
          const shapes = new Set([...per.values()].map((l) => l.map((e) => (e.x % 1).toFixed(2)).sort().join('|') + '#' + l.length));
          t.expect(per.size === 0 || shapes.size >= 2, `Ch ${ch} corner bushes are planted asymmetrically (${shapes.size} layouts over ${per.size} buildings)`);
          const pairs = [...per.values()].filter((l) => l.length === 2);
          t.expect(pairs.every((l) => l[0].cell !== l[1].cell), `Ch ${ch} paired corner bushes use different variants`);
        }
      }
      await t.shot('80-variety-ch6-town');
      const snow = await tour(1, { at: 'farmDoor', day: 23, weather: 'snow' });
      t.expect(!snow.fallback.includes('tuft'), `snow-day tufts stay visible from the frost strip (${snow.fallback.join(', ')})`);
    },
  },
  {
    name: 'W3-S3-12 dedicated prop-* world sprites and seam-free modular bridge, dock and rail kits',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 6, { at: 'town', time: 660 });
      await waitArt(t);
      const props = await t.page.evaluate(() => {
        const sc = window.__vovScene, man = ART_MANIFEST_PX['32'], out = {};
        for (const k of ['hut', 'stand', 'chest', 'sprinkler', 'drip', 'fence', 'fund']) {
          const ps = sc.propSize(k, 32), e = man['prop-' + k];
          out[k] = { ps, e: e ? [e.w, e.h] : null };
        }
        return out;
      });
      for (const [k, { ps, e }] of Object.entries(props)) {
        t.expect(e && ps && ps.w === e[0] && ps.h === e[1], `placed ${k} draws its own prop-${k} sprite (${ps ? ps.w + 'x' + ps.h : 'none'} vs ${e ? e.join('x') : 'missing'})`);
      }
      t.expect(props.hut.ps && props.hut.ps.w <= 64 && props.hut.ps.tilesW <= 2, `prop-hut fits 2 tiles (${props.hut.ps?.w}px)`);
      for (const k of ['stand', 'fund']) t.expect(props[k].ps && props[k].ps.w >= 40 && props[k].ps.w <= 64 && props[k].ps.h >= 40 && props[k].ps.h <= 58, `prop-${k} is chest-scale (${props[k].ps?.w}x${props[k].ps?.h})`);
      // Span kits drawn tile by tile into a scratch canvas from the real chapter grids.
      const kit = (ch, kind, tiles) => t.page.evaluate(async ([ch, kind, tiles]) => {
        window.__game.scene({ era: ch, at: 'town', time: 660 });
        const g = window.__vovApp.gm.world.g, xs = tiles.map((p) => p[0]), ys = tiles.map((p) => p[1]);
        const x0 = Math.min(...xs), y0 = Math.min(...ys), w = (Math.max(...xs) - x0 + 1) * 32, h = (Math.max(...ys) - y0 + 1) * 32;
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.translate(-x0 * 32, -y0 * 32);
        for (const [x, y] of tiles) window.__vovScene.drawSpanKit(ctx, kind, x, y, 32, ch, g);
        const d = ctx.getImageData(0, 0, w, h).data;
        const px = (x, y) => { const i = ((y - y0 * 32) * w + (x - x0 * 32)) * 4; return `${d[i]},${d[i + 1]},${d[i + 2]}`; };
        const col = (x, ya, yb) => { const o = []; for (let y = ya; y < yb; y++) o.push(px(x, y)); return o; };
        return { seam: [col(31 * 32 - 1, y0 * 32 + 2, y0 * 32 + 26), col(31 * 32, y0 * 32 + 2, y0 * 32 + 26), col(31 * 32 - 8, y0 * 32 + 2, y0 * 32 + 26)],
          rows: tiles.map(([x, y]) => { const s = new Set(); for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) s.add(px(x * 32 + i, y * 32 + j)); return [x, y, [...s]]; }) };
      }, [ch, kind, tiles]);
      const dock = await kit(6, 'dock', [[30, 34], [31, 34], [30, 35], [31, 35]]);
      const same = (a, b) => a.filter((v, i) => v === b[i]).length / a.length;
      t.expect(same(dock.seam[0], dock.seam[2]) >= 0.95 && same(dock.seam[1], dock.seam[2]) >= 0.95, `the 2-tile dock has no stringer where its tiles meet (${same(dock.seam[0], dock.seam[2]).toFixed(2)}, ${same(dock.seam[1], dock.seam[2]).toFixed(2)})`);
      const has = (r, hex) => r[2].includes(hex);
      // Ch 3 track runs x 30..57 (W3-S3-03 moved its west end off the creek-side mill lot, which began at x 24).
      const rail = await kit(3, 'rail', [[30, 32], [40, 32], [57, 32]]);
      const stop = '142,59,43';
      t.expect(has(rail.rows[0], stop) && has(rail.rows[2], stop) && !has(rail.rows[1], stop), 'rails end in buffer stops at both ends and run plain between');
      const br = await kit(3, 'bridge', [[22, 13], [23, 13]]);
      const stone = '94,90,82';
      t.expect(has(br.rows[0], stone) && has(br.rows[1], stone), 'each shore end of the creek bridge has a stone abutment');
      const brLog = await kit(1, 'bridge', [[22, 27], [23, 27]]), brCon = await kit(5, 'bridge', [[22, 27], [23, 27]]);
      t.expect(!has(brLog.rows[0], '180,176,166') && has(brCon.rows[0], '180,176,166'), 'bridge kits change material by era (1807 log, 1955 concrete)');
      await chapter(t, 6, { at: 'lake', time: 660 });
      await t.waitForStable();
      await t.shot('81-ch6-dock-kit');
      await chapter(t, 3, { at: 'town', time: 660 });
      await t.game('act', 'teleport', 26, 31);
      await t.waitForStable();
      await t.shot('81b-ch3-rail-kit');
    },
  },
];
