// W4-B07 (wave 4, WF-2 spatial_blockout).
// W2-S5-09: on a 390x844 phone the opening frame ends short of Gulpha Creek (x 22), so the frame itself keeps an
// unobstructed centre band (no blocking signpost at (9,12)) showing the cabin door, the (4,14) garden gate, the staked
// 3x2 starter plot, the farm path east along y 13 and the Cold Spring footpath west of the cabin (x 1), and the Day-1
// arrival toast names the bridge over Gulpha Creek and the town (Chapter 1: the trade camp) east along that path. The
// Farm Bridgehead sign (21,14 since W3-B17) and Journal -> Map back it up.
// (W2-P-N06, the creek-mouth bridge on sand and the rails through the porch, was solved by W2-B18 and W3-S3-03; its
// checks live in w2-b18.test.mjs.)
// Every check here is deterministic: a fixed run seed, a paused clock, the player where a new chapter puts them.
import * as D from '../src/js/sim/data.js';

const EAST = [null, 'the trade camp', 'town', 'town', 'town', 'town', 'town'];

// Press Begin and, in the same page call, hold the arrival toast's 2.8 s dismiss timer (no fixed wait). The toasts
// an earlier chapter's Begin left held are cleared first, so the one read is this Begin's.
const beginAndHold = (t) => t.page.evaluate(() => {
  for (const e of document.querySelectorAll('#toasts .toast')) { clearTimeout(e._t); e.remove(); }
  document.querySelector('#screen [data-act="cardnext"]').click();
  const n = [...document.querySelectorAll('#toasts .toast')].find((e) => /^Day 1 · /.test(e.dataset.text || ''));
  if (n) clearTimeout(n._t);
  return n ? n.dataset.text : null;
});

// What the opening frame shows, in CSS px against the clear band between the HUD and the touch controls.
const frame = (t) => t.page.evaluate(() => {
  const sc = window.__vovScene, R = sc.R, gm = window.__vovApp.gm, S = gm.S, g = gm.world.g, G = 60;
  const sf = sc.safeFrame(), cr = sf.clearRect;
  const inBand = (x, y) => { const p = sc.tileToScreen(x, y); return p.x >= 0 && p.x <= sf.cssW && p.y >= cr.top && p.y <= cr.bottom; };
  // the last tile column wholly on screen
  const xR = Math.floor(R.cam.x + sf.cssW / R.ts) - 1;
  const road = []; for (let x = 1; x <= xR; x++) road.push(g[13 * G + x]);
  const door = gm.world.buildings.find((b) => b.id === 'farmhouse').door;
  const plot = []; for (let y = 17; y <= 18; y++) for (let x = 3; x <= 5; x++) plot.push(S.soil[x + ',' + y] || 0);
  return {
    mobile: sf.mobile, landscape: sf.landscape, cssW: sf.cssW, cssH: sf.cssH, band: cr, xR, road,
    door: { x: door.x, y: door.y, seen: inBand(door.x + 0.5, door.y + 1) },
    gate: { g: g[14 * G + 4], seen: inBand(4.5, 14.5) },
    plot, plotSeen: inBand(3, 17) && inBand(6, 19),
    roadSeen: inBand(1, 13.5) && inBand(xR + 1, 13.5),
    footpath: [g[12 * G + 1], g[13 * G + 1]], footpathSeen: inBand(1.5, 12.5) && inBand(1.5, 13.5),
    yard: { obj: window.__game.act('objAt', 9, 12), stateObj: !!S.objs['9,12'], blocked: window.__game.act('blocked', 9, 12), g: g[12 * G + 9], seen: inBand(9.5, 12.5) },
    bridge: [g[13 * G + 22], g[13 * G + 23]], sign: window.__game.act('objAt', 21, 14),
  };
});

export const tests = [
  {
    name: 'W2-S5-09 390x844 opening frame: an open centre band from the cabin door to the east path, and the arrival toast names the bridge and the town east of it',
    viewports: ['mobile'],
    async run(t) {
      for (let ch = 1; ch <= 6; ch++) {
        const line = D.arrivalLine(ch);
        // The words: the bridge over Gulpha Creek and what lies past it, after the steward and the house.
        t.expect(line.includes('east over the Gulpha Creek bridge to ' + EAST[ch] + '.'), `Ch ${ch}: the arrival names the bridge and ${EAST[ch]} east along the path ("${line}")`);
        t.expect(line.includes(D.CHAPTERS[ch].who) && line.includes(D.CHAPTERS[ch].home), `Ch ${ch}: the arrival still names ${D.CHAPTERS[ch].who} and the ${D.CHAPTERS[ch].home}`);
        t.expect(!/\b(1[5-9]\d\d|20\d\d)\b/.test(line) && !/\(game( price)?\)|research\//i.test(line), `Ch ${ch}: no dates or meta tags in the arrival line`);
        // In play: a new game in the chapter on the phone, Begin, and the opening frame.
        await t.seed(7);
        await t.game('newGame', { seed: 7, era: ch, skipIntro: false, paused: true });
        const shown = await beginAndHold(t);
        t.equal(shown, line, `Ch ${ch}: Begin shows the arrival toast`);
        await t.game('act', 'render');
        await t.waitFrames(2);
        const f = await frame(t);
        t.expect(f.mobile && !f.landscape && f.cssW === 390 && f.cssH === 844, `Ch ${ch}: a 390x844 portrait phone (${f.cssW}x${f.cssH})`);
        t.expect(f.xR < 22, `Ch ${ch}: the opening frame ends short of Gulpha Creek (last column x ${f.xR}), which is why the toast names the bridge`);
        t.expect(f.door.seen, `Ch ${ch}: the cabin door (${f.door.x},${f.door.y}) is inside the clear band y ${f.band.top}..${f.band.bottom}`);
        t.expect(f.gate.g === 2 && f.gate.seen, `Ch ${ch}: the (4,14) garden gate is path and in the band`);
        t.expect(f.roadSeen && f.road.every((v) => v === 2), `Ch ${ch}: the farm path runs east along y 13 from x 1 to the frame's edge (x ${f.xR}), all of it in the band`);
        t.expect(f.footpathSeen && f.footpath.every((v) => v === 2), `Ch ${ch}: the Cold Spring footpath west of the cabin (x 1) is in the band`);
        t.expect(f.yard.seen && f.yard.obj === null && !f.yard.stateObj && !f.yard.blocked && f.yard.g === 0, `Ch ${ch}: no signpost or other blocker at (9,12) beside the bin (${JSON.stringify(f.yard)})`);
        if (ch === 1) t.expect(f.plotSeen && f.plot.every((v) => v === 1), `Ch 1: the staked 3x2 starter plot (3..5, 17..18) is tilled and in the band (${f.plot.join('')})`);
        // What the toast names is there: the bridge on the farm path, the Farm Bridgehead sign beside the gate.
        t.equal(f.bridge, [8, 8], `Ch ${ch}: the farm path crosses Gulpha Creek on a bridge at (22..23, 13)`);
        t.equal(f.sign && f.sign.k, 'bridgehead', `Ch ${ch}: the Farm Bridgehead sign stands at (21,14)`);
        if (ch === 1) {
          await t.checkLayout();
          await t.shot('w4b07-390x844-ch1-arrival');
          // On demand: the Journal's Map tab on Day 1.
          await t.page.evaluate(() => { for (const n of document.querySelectorAll('#toasts .toast')) n.remove(); });
          await t.game('scene', 'journal');
          const tabs = await t.page.$$eval('[data-act="jtab"]', (els) => els.map((e) => e.dataset.arg));
          t.expect(tabs.includes('map'), `Day 1: the Journal offers the Map tab (${tabs.join(',')})`);
          await t.page.click('[data-act="jtab"][data-arg="map"]');
          await t.waitFrames(2);
          t.expect(await t.page.evaluate(() => !!document.querySelector('#screen canvas.vmap')), 'Day 1: Journal -> Map draws the valley map');
          await t.game('act', 'closeAll');
        }
      }
    },
  },
];
