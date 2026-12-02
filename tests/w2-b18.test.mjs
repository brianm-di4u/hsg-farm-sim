// W2-B18 (WF-3 env_storytelling_scale): W3-S3-01 the 1807 notched-log cabins (5-tile town bld-hut, separate small
// prop-hut) and the 1886 red-brick farmhouse.
import { chapter } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
// Pixel data of shipped T=32 sprites, read in the page.
const SPRITES = async (names) => {
  const load = (n) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = `assets/px/32/${n}.png`; });
  const out = {};
  for (const n of names) {
    const im = await load(n);
    if (!im) { out[n] = null; continue; }
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    out[n] = { w: c.width, h: c.height, d: Array.from(g.getImageData(0, 0, c.width, c.height).data) };
  }
  return out;
};

export const tests = [
  {
    name: 'W3-S3-01 1807 notched-log cabins (5-tile town bld-hut, own small prop-hut) and an 1886 red-brick farmhouse',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { at: 'farmDoor', time: 660 });
      await waitArt(t);
      const art = await t.page.evaluate(async (fn) => {
        const SP = await (0, eval)(fn)(['bld-hut', 'bld-hut-snow', 'prop-hut', 'bld-farm-brick', 'bld-farm-brick-snow', 'bld-cabin']);
        const px = (s, x, y) => s.d.slice((y * s.w + x) * 4, (y * s.w + x) * 4 + 4);
        // Share of opaque pixels in a band of rows [y0, y1) (fractions of the height) that pass a colour test.
        const share = (s, y0, y1, test) => {
          let n = 0, k = 0;
          for (let y = Math.floor(s.h * y0); y < Math.floor(s.h * y1); y++) for (let x = 0; x < s.w; x++) { const p = px(s, x, y); if (!p[3]) continue; n++; if (test(p)) k++; }
          return n ? +(k / n).toFixed(3) : 0;
        };
        const brick = ([r, g, b]) => r - b > 50 && r - g > 30 && r > 110; // red-orange brick and its mortar-shaded courses
        const logWood = ([r, g, b]) => r >= g && g >= b && r - b > 25 && r < 235; // warm brown timber
        const cool = ([r, g, b]) => b > r + 12; // cool grey/blue: slate, stone, glass
        const sat = ([r, g, b]) => { const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2; return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };
        // A pure-red curtain or rug (the old Southwestern doorway): strongly saturated red with little green.
        const redCloth = (s) => share(s, 0.3, 1, (p) => p[0] > 150 && p[1] < 80 && p[2] < 80 && sat(p) > 0.55);
        const B = window.__vovScene.PA.BUILDING_META['bld-farm-brick'];
        const fb = SP['bld-farm-brick'], fbs = SP['bld-farm-brick-snow'];
        const winSnowSame = B.windows.map(([fx, fy]) => { const x = Math.floor(fx * fb.w), y = Math.floor(fy * fb.h); return px(fb, x, y).join() === px(fbs, x, y).join(); });
        const winAlpha = B.windows.map(([fx, fy]) => px(fb, Math.floor(fx * fb.w), Math.floor(fy * fb.h))[3]);
        return {
          size: Object.fromEntries(Object.entries(SP).map(([n, s]) => [n, s && [s.w, s.h]])),
          hutWood: share(SP['bld-hut'], 0.45, 0.95, logWood), hutCool: share(SP['bld-hut'], 0.45, 0.95, cool), hutCloth: redCloth(SP['bld-hut']),
          propHutWood: share(SP['prop-hut'], 0.4, 0.95, logWood), propHutCloth: redCloth(SP['prop-hut']),
          brickWalls: share(fb, 0.38, 0.95, brick), brickWood: share(fb, 0.38, 0.95, (p) => logWood(p) && !brick(p)),
          brickRoofSnow: share(fbs, 0.05, 0.3, ([r, g, b]) => r > 200 && g > 210 && b > 225), brickWallSnow: (() => { let n = 0, k = 0; for (let y = Math.floor(fb.h * 0.38); y < fb.h; y++) for (let x = 0; x < fb.w; x++) { const p = px(fb, x, y); if (!p[3]) continue; n++; if (p.join() !== px(fbs, x, y).join()) k++; } return +(k / n).toFixed(3); })(),
          winSnowSame, winAlpha,
        };
      }, SPRITES.toString());
      // Town cabin: 5 tiles wide, a log cabin (not the stone-and-thatch yurt with a red doorway curtain).
      t.expect(art.size['bld-hut'][0] >= 150 && art.size['bld-hut'][0] <= 170, `bld-hut spans 5 tiles (${art.size['bld-hut']})`);
      t.expect(art.size['bld-hut'][1] <= 110, `bld-hut is a low ~160x105 cabin (${art.size['bld-hut']})`);
      t.expect(art.hutWood >= 0.45, `bld-hut walls are warm log timber (${art.hutWood} of the lower half)`);
      t.expect(art.hutCool <= 0.25, `bld-hut has no grey fieldstone wall base (${art.hutCool} cool pixels in the lower half)`);
      t.expect(art.hutCloth <= 0.01, `bld-hut has no red doorway curtain (${art.hutCloth})`);
      // Placed rental hut: its own small sprite, under 2 tiles and squarer than the town cabin (never the cabin shrunk).
      const [pw, ph] = art.size['prop-hut'], [bw, bh] = art.size['bld-hut'];
      t.expect(pw <= 62 && ph <= 54, `prop-hut fits 62x54 art px (${pw}x${ph})`);
      t.expect(ph / pw - bh / bw > 0.15, `prop-hut is its own squarer hut art, not bld-hut scaled down (${(ph / pw).toFixed(2)} vs ${(bh / bw).toFixed(2)})`);
      t.expect(art.propHutWood >= 0.45 && art.propHutCloth <= 0.01, `prop-hut is a notched-log hut (${art.propHutWood} timber, ${art.propHutCloth} red cloth)`);
      // 1886 farmhouse: unmistakably red brick, no wooden log or siding walls.
      t.expect(art.brickWalls >= 0.4, `bld-farm-brick walls are red brick (${art.brickWalls} of the walls)`);
      t.expect(art.brickWood <= 0.12, `bld-farm-brick has no log or plank walls (${art.brickWood})`);
      t.expect(art.size['bld-farm-brick'][0] === 194, `bld-farm-brick spans the 6-tile farmhouse (${art.size['bld-farm-brick']})`);
      // Snow lies on the roof only (px-manifest snow_zone 0.35): the upper-floor windows stay clear.
      t.expect(art.brickRoofSnow >= 0.4, `snow-day brick farmhouse has a snowy roof (${art.brickRoofSnow})`);
      t.expect(art.brickWallSnow <= 0.01, `snow stays off the brick walls (${art.brickWallSnow} of wall pixels changed)`);
      t.expect(art.winSnowSame.every(Boolean), `every window anchor looks the same on the snow variant (${art.winSnowSame})`);
      t.expect(art.winAlpha.length === 8 && art.winAlpha.every((a) => a === 255), `8 BUILDING_META window anchors sit on the brick facade (${art.winAlpha})`);

      // In the world: Ch 1 huts draw the 5-tile cabin, the placed hut its own sprite.
      const ch1 = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, PA = window.__vovScene.PA, u = window.__vovScene.R.u;
        return ['ezraHome', 'hut2'].map((id) => { const b = gm.world.buildings.find((x) => x.id === id); const a = PA.buildingArt(1, b); const sp = PA.buildingSprite(1, b, u); return { id, w: b.w, art: a.name, spW: sp && sp.w }; });
      });
      // W6-S4-06 (W4-B23): ezraHome wears bld-hut-b, the same cabin's pack-time weathered remap, so the pair is not one copy.
      t.expect(ch1.every((h) => h.w === 5 && h.art === (h.id === 'ezraHome' ? 'bld-hut-b' : 'bld-hut') && h.spW >= 150), `Ch 1 ezraHome and hut2 draw the 5-tile log cabin (${JSON.stringify(ch1)})`);
      t.equal(await t.page.evaluate(() => window.__vovScene.PA.PROP_IMG.hut), 'prop-hut', 'a placed hut draws prop-hut, never bld-hut');
      await t.game('act', 'teleport', 46, 13, 'up');
      await t.waitFrames(3);
      await t.shot('w2-b18-ch1-log-cabins');
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'hut', n: 1 }] });
      await t.game('act', 'teleport', 18, 9, 'down');
      await t.game('act', 'selectItem', 'hut');
      await t.game('act', 'use');
      t.equal((await t.game('act', 'objAt', 18, 10))?.t, 'hut', 'rental hut placed');
      await t.game('act', 'closeAll');
      await t.game('act', 'teleport', 16, 13, 'up');
      await t.waitFrames(3);
      await t.shot('w2-b18-placed-log-hut');

      // Ch 3 brick farmhouse, and its snow-day variant.
      await chapter(t, 3, { at: 'farmDoor', time: 660, setup: { houseStyle: 'brick' } });
      await waitArt(t);
      const fh = await t.page.evaluate(() => { const gm = window.__vovApp.gm; const b = gm.world.buildings.find((x) => x.id === 'farmhouse'); return { type: b.type, art: window.__vovScene.PA.buildingArt(3, b).name }; });
      t.equal(fh.art, 'bld-farm-brick', 'Ch 3 brick upgrade draws bld-farm-brick');
      await t.game('act', 'closeAll');
      await t.game('act', 'teleport', 9, 13, 'left');
      await t.waitFrames(3);
      await t.shot('w2-b18-ch3-brick-farmhouse');
      await chapter(t, 3, { at: 'farmDoor', time: 660, weather: 'snow', setup: { houseStyle: 'brick' } });
      await waitArt(t);
      await t.game('act', 'closeAll');
      await t.game('act', 'teleport', 9, 13, 'left');
      await t.waitFrames(3);
      await t.shot('w2-b18-ch3-brick-farmhouse-snow');
    },
  },
  {
    name: 'W3-S3-02 human-scale props: oil lamp posts apart from door lanterns, squat hydrant, stand and kiosk sprites, full-size cars, reed keep-out, no clipping passers-by',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 3, { at: 'town', time: 660, day: 2, weather: 'clear' });
      await waitArt(t);
      const art = await t.page.evaluate(async (fn) => {
        const cars = ['street-car55a', 'street-car55b', 'street-car26a', 'street-sedan31', 'street-coupe31'];
        const SP = await (0, eval)(fn)(['street-hydrant', 'prop-stand', 'prop-fund', 'lamp-post-oil', 'lamp-lantern', 'deco-modelA', ...cars]);
        let sat = 0;
        const hy = SP['street-hydrant'];
        for (let i = 0; i < hy.d.length; i += 4) {
          if (!hy.d[i + 3]) continue;
          const r = hy.d[i] / 255, g = hy.d[i + 1] / 255, b = hy.d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
          sat = Math.max(sat, mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)));
        }
        const PA = window.__vovScene.PA, u = window.__vovScene.R.u;
        const post = PA.lampSprite('lantern', u), door = PA.lampSprite('door', u);
        return {
          size: Object.fromEntries(Object.entries(SP).map(([n, s]) => [n, s && [s.w, s.h]])), cars, hydrantSat: +sat.toFixed(3),
          lampArt: { door: PA.lampArt('door'), lantern: PA.lampArt('lantern') }, postH: post && post.c.height, doorH: door && door.c.height,
          propImg: { stand: PA.PROP_IMG.stand, fund: PA.PROP_IMG.fund },
          townDeco: Object.fromEntries([4, 5, 6].map((ch) => [ch, PA.TOWN_DECO[ch].filter(([n]) => cars.includes(n))])),
        };
      }, SPRITES.toString());
      const person = 48; // a 1.5-tile chibi figure, in art px
      t.expect(art.size['street-hydrant'][0] <= 16 && art.size['street-hydrant'][1] <= 24, `street-hydrant repacked squat, knee-high (${art.size['street-hydrant']})`);
      t.expect(art.hydrantSat <= 0.45, `street-hydrant keeps its <= 45% S cap (${art.hydrantSat})`);
      t.equal(art.lampArt.door, 'lamp-lantern', 'door lanterns draw the small bracket lantern');
      t.equal(art.lampArt.lantern, 'lamp-post-oil', 'Ch 3 street posts draw their own oil lamp post');
      t.expect(art.size['lamp-post-oil'][1] >= 56 && art.size['lamp-post-oil'][1] > person, `oil lamp post clears a person's head (${art.size['lamp-post-oil']} vs a ${person} px figure)`);
      t.expect(art.postH === art.size['lamp-post-oil'][1] && art.doorH === art.size['lamp-lantern'][1], `posts and door lanterns are drawn at their packed size (post ${art.postH}, door ${art.doorH})`);
      t.equal(art.size['prop-stand'], [56, 50], 'placed stand has its own 56x50 sprite');
      t.expect(art.size['prop-fund'][0] === 44 && art.size['prop-fund'][1] <= 50, `Maurice fund kiosk is a grounded 44 px sprite (${art.size['prop-fund']})`);
      t.equal(art.propImg, { stand: 'prop-stand', fund: 'prop-fund' }, 'stand and fund draw their prop-* sprites');
      for (const c of art.cars) t.expect(art.size[c][0] === 82 && art.size[c][1] >= 36 && art.size[c][1] <= 48, `${c} is a full-size ~82x42 car like the Model A (${art.size[c]} vs ${art.size['deco-modelA']})`);
      t.expect(Object.values(art.townDeco).flat().every(([, , , w]) => w >= 2.5), `TOWN_DECO cars are laid out 2.5+ tiles wide (${JSON.stringify(art.townDeco)})`);

      // One door lantern per door: the farmhouse no longer spawns a second lamp (cc0285f), and none in Ch 2-3 doubles.
      for (const ch of [2, 3]) {
        await chapter(t, ch, { at: 'farmDoor', time: 660 });
        const dup = await t.page.evaluate(() => { const L = window.__vovApp.gm.world.lamps.filter((l) => l.door); const keys = L.map((l) => `${Math.round(l.x * 4)},${Math.round(l.y * 4)}`); return { farm: L.filter((l) => l.bId === 'farmhouse').length, dupes: keys.length - new Set(keys).size }; });
        t.expect(dup.farm === 1 && dup.dupes === 0, `Ch ${ch}: one farmhouse door lantern and no stacked door lamps (${JSON.stringify(dup)})`);
      }
      // Yard centerpieces block x=9..11, y=9..10 and keep the y=12..13 lane open (CD-WF1-08).
      for (const ch of [2, 4, 5, 6]) {
        await chapter(t, ch, { at: 'farmDoor', time: 660 });
        const yard = await t.page.evaluate(() => { const b = (x, y) => window.__game.act('blocked', x, y); return { solid: [9, 10, 11].every((x) => b(x, 9) && b(x, 10)), lane: [9, 10, 11].every((x) => !b(x, 12) && !b(x, 13)) }; });
        t.expect(yard.solid && yard.lane, `Ch ${ch}: yard centerpiece is solid inside x=9..11, y=9..10 and the y=12..13 lane is open (${JSON.stringify(yard)})`);
      }
      // Shore reeds keep 2 rows and a tile clear of the parked car by the creek.
      for (const ch of [4, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 600, day: 2, weather: 'clear' });
        await waitArt(t);
        await t.game('act', 'teleport', 26, 21, 'up');
        await t.game('act', 'render');
        const spear = await t.page.evaluate((ch) => {
          const PA = window.__vovScene.PA, R = window.__vovScene.R;
          const cars = PA.TOWN_DECO[ch].filter(([n]) => /^street-(car|sedan|coupe)/.test(n));
          return (R.lastScatter || []).filter((e) => cars.some(([, dx, dy, dw]) => e.x >= Math.floor(dx - dw / 2) - 1 && e.x <= Math.floor(dx + dw / 2) + 1 && e.y >= Math.floor(dy - 0.05) - 2 && e.y <= Math.floor(dy - 0.05) + 1));
        }, ch);
        t.equal(spear.length, 0, `Ch ${ch}: no shore reeds inside a parked car's keep-out (${JSON.stringify(spear)})`);
        if (ch === 5) { await t.waitFrames(3); await t.shot('w2-b18-ch5-car-by-creek'); }
      }
      // Passers-by never overlap one another (or the props, world.test) across a walking cycle.
      for (const ch of [2, 3, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 600 });
        await t.waitForStable();
        await t.game('act', 'teleport', 37, 25, 'down');
        const hits = await t.page.evaluate(() => {
          const R = window.__vovScene.R, P = window.__vovScene.FOLK_PEER, out = [];
          for (let ms = 0; ms <= 30000; ms += 250) {
            window.__game.act('clock', ms);
            const f = R.lastFolk || [];
            for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (Math.abs(f[i].x - f[j].x) < P.rx && Math.abs(f[i].y - f[j].y) < P.ry) out.push({ ms, a: f[i].id, b: f[j].id });
          }
          window.__game.act('clock', null);
          return out;
        });
        t.equal(hits.length, 0, `Ch ${ch}: zero passers-by overlapping each other (${JSON.stringify(hits.slice(0, 3))})`);
      }
      // Captures: the 1886 boulevard posts, the Ch 5 hydrant corner, the Ch 6 kiosk and a placed stand.
      await chapter(t, 3, { at: 'town', time: 660 });
      await waitArt(t);
      await t.game('act', 'teleport', 33, 16, 'up');
      await t.waitFrames(3);
      await t.shot('w2-b18-ch3-oil-lamp-posts');
      await chapter(t, 5, { at: 'town', time: 660 });
      await waitArt(t);
      await t.game('act', 'teleport', 45, 17, 'up');
      await t.waitFrames(3);
      await t.shot('w2-b18-ch5-hydrant');
      await t.game('act', 'teleport', 47, 29, 'up');
      await t.waitFrames(3);
      await t.shot('w2-b18-ch5-east-car');
      await chapter(t, 6, { at: 'town', time: 660 });
      await waitArt(t);
      await t.game('act', 'teleport', 35, 15, 'up');
      await t.waitFrames(3);
      await t.shot('w2-b18-ch6-fund-kiosk');
      await chapter(t, 5, { at: 'farmDoor', time: 660 });
      await t.game('setState', { inv: [{ id: 'hoe' }, { id: 'stand', n: 1 }] });
      await t.game('act', 'teleport', 19, 15, 'up');
      await t.game('act', 'selectItem', 'stand');
      await t.game('act', 'use');
      t.equal((await t.game('act', 'objAt', 19, 14))?.t, 'stand', 'roadside stand placed');
      await t.game('act', 'closeAll');
      await t.game('act', 'teleport', 17, 16, 'up');
      await t.waitFrames(3);
      await t.shot('w2-b18-placed-stand');
    },
  },
  {
    name: 'W3-S3-03 physical world: mill wheel over Gulpha Creek with a flume, rails clear of the creek-side porch, creek runs into the lake, 1931 drowned stumps, Cold Spring basin, back-of-Row troughs',
    viewports: ['desktop'],
    async run(t) {
      // Mill (Ch 2-3): mirrored so the wheel hangs on the creek side, and a flume from mid-creek reaches its chute.
      for (const ch of [2, 3]) {
        await chapter(t, ch, { at: 'farmDoor', time: 660, day: 2, weather: 'clear' });
        await waitArt(t);
        await t.game('act', 'teleport', 26, 34, 'up');
        await t.game('act', 'render');
        const mill = await t.page.evaluate(() => {
          const gm = window.__vovApp.gm, sc = window.__vovScene, b = gm.world.buildings.find((x) => x.id === 'mill');
          const a = sc.PA.buildingArt(gm.S.ch, b), m = sc.R.lastMillrace, g = gm.world.g, at = (x, y) => g[y * 60 + x];
          return { flip: a.flip, bx: b.x, m, creekAtStart: m && at(Math.floor(m.x0), 31), creekWest: [22, 23].map((x) => at(x, 31)) };
        });
        t.equal(mill.flip, true, `Ch ${ch}: bld-mill is mirrored so its waterwheel faces the creek`);
        t.expect(mill.m && mill.m.flip && mill.m.x0 < 23 && mill.m.x1 > mill.m.x0 && mill.m.x1 <= mill.bx + 0.5, `Ch ${ch}: the flume runs from mid-creek to the wheel on the mill's west wall (${JSON.stringify(mill.m)})`);
        t.equal(mill.creekAtStart, 4, `Ch ${ch}: the flume starts over Gulpha Creek water`);
        if (ch === 2) { await t.waitFrames(3); await t.shot('w2-b18-ch2-mill-flume'); }
      }
      // Rails (Ch 3-5) end at a buffer stop east of the creek-side lot; the creek joins the lake with no sand bar.
      const tracks = await t.page.evaluate(() => {
        const sc = window.__vovScene, out = {};
        for (const ch of [3, 4, 5, 6]) {
          window.__game.scene({ era: ch, at: 'farmDoor', time: 660 });
          const gm = window.__vovApp.gm, g = gm.world.g, at = (x, y) => g[y * 60 + x];
          const rail = []; for (let x = 0; x < 60; x++) if (at(x, 32) === 12) rail.push(x);
          const home = gm.world.buildings.find((b) => b.x === 24 && b.y === 29);
          const c = document.createElement('canvas'); c.width = c.height = 32;
          const k = c.getContext('2d'); if (rail.length) { k.translate(-rail[0] * 32, -32 * 32); sc.drawSpanKit(k, 'rail', rail[0], 32, 32, ch, g); }
          const d = k.getImageData(0, 0, 32, 32).data; let stop = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i] === 0x8e && d[i + 1] === 0x3b && d[i + 2] === 0x2b) stop++;
          out[ch] = { first: rail[0] ?? null, home: home && home.id, front: home && at(home.front.x, home.front.y), stop, mouth: [at(22, 33), at(23, 33)], lake: gm.world.places.lake, lakeG: at(gm.world.places.lake.x, gm.world.places.lake.y) };
        }
        return out;
      });
      t.equal(tracks[3].first, 30, 'Ch 3 rails start at x 30, east of the mill spur (x 29)');
      t.equal([tracks[4].first, tracks[5].first], [29, 29], 'Ch 4-5 rails start at x 29, clear of the house at x 24..28');
      for (const ch of [3, 4, 5]) {
        t.expect(tracks[ch].stop > 20, `Ch ${ch}: a buffer stop closes the west end of the track (${tracks[ch].stop} px)`);
        t.expect(tracks[ch].front !== 12, `Ch ${ch}: ${tracks[ch].home}'s front step is not on the rails`);
      }
      for (const ch of [4, 5, 6]) t.equal(tracks[ch].mouth, [4, 4], `Ch ${ch}: Gulpha Creek runs on into the lake at y 33 (no sand bar, no fake bridge)`);
      for (const ch of [4, 5]) t.equal(tracks[ch].lakeG, 11, `Ch ${ch}: places.lake (${JSON.stringify(tracks[ch].lake)}) stays on dry sand`);
      // 1931 lake still filling: drowned stumps and a sawmill offcut in the shallows, never walk-through scatter.
      await chapter(t, 4, { at: 'lake', time: 660, day: 2, weather: 'clear' });
      await waitArt(t);
      await t.game('act', 'teleport', 33, 32, 'down');
      await t.game('act', 'render');
      const shore = await t.page.evaluate(() => { const R = window.__vovScene.R, g = window.__vovApp.gm.world.g; return { debris: R.lastShoreDebris || [], wet: (R.lastShoreDebris || []).every((e) => g[e.y * 60 + e.x] === 4), scatter: (R.lastScatter || []).filter((e) => /stump|logs/.test(e.name)).length }; });
      t.expect(shore.debris.filter((e) => e.name === 'deco-stump').length >= 4 && shore.debris.some((e) => e.name === 'deco-logs'), `Ch 4 shows drowned stumps and sawmill debris (${JSON.stringify(shore.debris)})`);
      t.expect(shore.wet, 'every stump and log stands in shallow lake water (G.WATER)');
      t.equal(shore.scatter, 0, 'stumps and logs are not walk-through scatter (CD-WF2-05)');
      await t.waitFrames(3);
      await t.shot('w2-b18-ch4-drowned-stumps');
      await chapter(t, 5, { at: 'lake', time: 660, day: 2, weather: 'clear' });
      await t.game('act', 'render');
      t.equal(await t.page.evaluate(() => (window.__vovScene.R.lastShoreDebris || []).length), 0, 'Ch 5 (1955): the lake is full, no drowned stumps');
      // Cold Spring: a walled stone basin from Ch 2 on; Ch 1 keeps the open spring.
      for (const ch of [1, 2, 6]) {
        await chapter(t, ch, { at: 'coldspring', time: 660 });
        await waitArt(t);
        await t.game('act', 'render');
        const cs = await t.page.evaluate(() => window.__vovScene.R.lastColdSpring || null);
        if (ch === 1) t.equal(cs, null, 'Ch 1 (1807): the Cold Spring is still open water');
        else t.equal(cs && cs.name, 'prop-coldspring', `Ch ${ch}: the Cold Spring is a stone basin`);
        if (ch === 2) { await t.game('act', 'teleport', 6, 4, 'right'); await t.waitFrames(3); await t.shot('w2-b18-ch2-cold-spring'); }
      }
      // Back of Bathhouse Row, 1886: the hot-water trough line shows behind Row A in Ch 3 only.
      const troughLine = async (ch) => {
        await chapter(t, ch, { at: 'trail', time: 660 });
        await waitArt(t);
        await t.game('act', 'teleport', 37, 9, 'down');
        await t.waitFrames(3);
        return t.page.evaluate(() => {
          const R = window.__vovScene.R, BR = window.__vovScene.BACK_ROW, u = R.u;
          const y = Math.round((BR.y - R.cam.y) * u) + 1, want = [0x8e, 0xc5, 0xcc];
          let n = 0, k = 0;
          for (let wx = 27; wx < 36; wx += 0.25) { const x = Math.round((wx - R.cam.x) * u); if (x < 0 || x >= R.canvas.width) continue; const d = R.ctx.getImageData(x, y, 1, 1).data; n++; if (Math.abs(d[0] - want[0]) + Math.abs(d[1] - want[1]) + Math.abs(d[2] - want[2]) < 30) k++; }
          return { n, k };
        });
      };
      const ch3 = await troughLine(3);
      t.expect(ch3.n > 10 && ch3.k / ch3.n >= 0.6, `Ch 3: the back-of-Row trough line runs behind the bathhouses (${ch3.k}/${ch3.n} samples)`);
      await t.shot('w2-b18-ch3-back-of-row');
      const ch4 = await troughLine(4);
      t.expect(ch4.k / Math.max(1, ch4.n) < 0.2, `Ch 4 (1931): the 1880s troughs are gone (${ch4.k}/${ch4.n})`);
    },
  },
];
