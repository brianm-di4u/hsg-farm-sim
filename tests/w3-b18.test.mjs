// W3-B18 (wave 3, WF-3 character iconography under Owner Decision 94):
// W3-S1-01 the pixel-native chapter sheets (chars-ch1..3 shipped in W3-B18, chars-ch4..6 in W4-B27; a chapter
//   whose sheet is not shipped falls back to the Blender-px atlases),
// W3-S1-04 the retired 62% slices and CHAR_RIG.handSocket, W3-S1-02 the 48x64 / 96x128 portrait slots and atlas crop.
import { chapter, freeField } from './helpers.mjs';

// The chapters whose sheets ship (W3-B18: 1-3; W4-B27: 4-6, one chapter at a time) and the first one still waiting.
const SHIPPED = [[1, 'tradeCamp'], [2, 'stage'], [3, 'bathhouse'], [4, 'radio'], [5, 'town'], [6, 'market']];
const UNSHIPPED = null; // every chapter ships; w2-b15 and w4-b12 keep the fallback covered with a hidden sheet
const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });

export const tests = [
  {
    name: 'W3-S1-01 the people of every shipped chapter draw whole 42x63 cells from chars-ch<N> (4-pose stride, 5 steward tool poses); an unshipped chapter falls back cleanly',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const audit = async (ch, at) => {
        await chapter(t, ch, { at, time: 600 });
        await waitArt(t);
        return t.page.evaluate((ch) => {
          const sc = window.__vovScene, PA = sc.PA, roster = sc.CHARACTER_ICONIC_TRAITS;
          const ids = Object.keys(roster).filter((id) => roster[id].ch === ch);
          const frames = ['idle', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'walk4', 'walk5', 'use0', 'use1', 'use2', 'use3', 'use4'];
          const sig = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0, n = 0, bottom = -1; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 0) { n++; bottom = Math.floor(i / 4 / c.width); } h = (h * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13 + d[i + 3]) | 0; } return { h, n, bottom }; };
          const out = {};
          for (const id of ids) {
            const r = { sources: new Set(), sizes: new Set(), empty: [], bottoms: new Set(), walkDistinct: {}, useDistinct: {} };
            for (const face of ['down', 'up', 'left', 'right']) {
              const walk = new Set(), use = new Set();
              for (const f of frames) {
                const sp = PA.personSprite(id, { shirt: '#808080', pants: '#404040', hat: 'none', skin: 1 }, face, f, 32);
                if (!sp) { r.sources.add('none'); continue; }
                r.sources.add(sp.source); r.sizes.add(sp.c.width + 'x' + sp.c.height);
                const s = sig(sp.c);
                if (f.startsWith('use') && !id.startsWith('player')) continue;
                if (!s.n) r.empty.push(face + ':' + f);
                if (f.startsWith('walk')) walk.add(s.h);
                if (f.startsWith('use')) use.add(s.h);
                if (f === 'idle') r.bottoms.add(s.bottom);
              }
              r.walkDistinct[face] = walk.size; r.useDistinct[face] = use.size;
            }
            out[id] = { sources: [...r.sources], sizes: [...r.sizes], empty: r.empty, bottoms: [...r.bottoms], walk: r.walkDistinct, use: r.useDistinct };
          }
          return { out, chibi: [sc.R.ts, sc.R.ts * 1.5] };
        }, ch);
      };
      for (const [ch, at] of SHIPPED) {
        const { out, chibi } = await audit(ch, at);
        const ids = Object.keys(out);
        t.equal(ids.length, 4, `Ch ${ch} roster has its steward and three named people`);
        for (const id of ids) {
          const a = out[id];
          t.expect(a.sources.length === 1 && a.sources[0] === 'wave3-atlas' && a.sizes.join() === '42x63', `${id} draws whole 42x63 cells from chars-ch${ch} (${a.sources.join('/')} ${a.sizes.join('/')})`);
          t.equal(a.empty.length, 0, `${id} has a figure in every walk and idle cell${id.startsWith('player') ? ' and every tool cell' : ''} (${a.empty.join(', ')})`);
          t.expect(a.bottoms.every((b) => b === 59), `${id} stands on the shared baseline (feet at row 59: ${a.bottoms.join(',')})`);
          t.expect(Object.values(a.walk).every((n) => n === 4), `${id} walks a 4-pose stride in every direction (${JSON.stringify(a.walk)})`);
          if (id.startsWith('player')) t.expect(Object.values(a.use).every((n) => n === 5), `${id} has 5 distinct tool poses per direction (${JSON.stringify(a.use)})`);
        }
        t.expect(chibi[0] >= 30 && chibi[1] >= 45, `CD-WF6-03 chibi scale kept (${chibi.join('x')} CSS px)`);
      }
      await t.shot('w3-b18-ch3-native');
      // A chapter whose sheet is not shipped yet: the loader falls back to the Blender-px atlases with no gap.
      if (UNSHIPPED) {
        const [ch, at, id] = UNSHIPPED;
        await chapter(t, ch, { at, time: 600 });
        await waitArt(t);
        const r = await t.page.evaluate(([ch, id]) => {
          const PA = window.__vovScene.PA;
          const sp = PA.personSprite(id, { shirt: '#f6c933', pants: '#1f2f5c', hat: 'none', hair: '#8a3a2a', skin: 3 }, 'down', 'walk2', 32);
          return { src: sp && sp.source, inMan: !!ART_MANIFEST_PX['32']['chars-ch' + ch] };
        }, [ch, id]);
        t.equal(r.src, 'blender-px', `Ch ${ch} people fall back to the Blender-px atlases while chars-ch${ch} is unshipped`);
        t.equal(r.inMan, false, `chars-ch${ch} is not in the manifest`);
      }
    },
  },
  {
    name: 'W3-S1-04 no 62% slice: WALK_BOB, pxCrouch and SWING_BODY are gone; CHAR_RIG.handSocket covers every direction and tool frame',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      const src = await t.page.evaluate(() => [...document.scripts].map((s) => s.textContent).join('\n'));
      t.expect(!/WALK_BOB\s*=|function pxCrouch|SWING_BODY\s*=/.test(src), 'the built game has no WALK_BOB, pxCrouch or SWING_BODY');
      const rig = await t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovScene.CHAR_RIG.handSocket)));
      for (const face of ['down', 'up', 'left', 'right']) {
        t.expect(['use0', 'use1', 'use2', 'use3', 'use4'].every((k) => Number.isInteger(rig[face]?.strike?.[k]?.hx) && Number.isInteger(rig[face]?.strike?.[k]?.hy)), `handSocket.${face}.strike covers use0-4`);
        t.expect(['use3', 'use4'].every((k) => rig[face]?.pour?.[k]), `handSocket.${face}.pour covers use3-4`);
      }
      t.equal(rig.right.strike.use2.hx, -rig.left.strike.use2.hx, 'right mirrors left');
    },
  },
  {
    name: 'W3-S1-04 on a native sheet the hoe and the jug sit in the drawn fists (CHAR_RIG.handSocket)',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await waitArt(t);
      const [f] = await freeField(t);
      t.expect(!!f, 'found open field');
      const trace = async (n) => t.page.evaluate((n) => {
        const app = window.__vovApp, R = window.__vovScene.R, A = app.gm.anim, out = [];
        app.queue.push({ k: 'use' });
        for (let i = 0; i < n; i++) {
          window.__game.step(1); R.lastTool = null; window.__game.act('render');
          out.push({ st: A.st, frame: R.lastAct.frame, tool: R.lastAct.tool, nat: R.nat, t: R.lastTool && { ...R.lastTool } });
        }
        return out;
      }, n);
      const rig = await t.page.evaluate(() => JSON.parse(JSON.stringify(window.__vovScene.CHAR_RIG.handSocket)));
      // The hoe, facing left: every drawn tool frame on a use cell has its grip in the fists.
      await t.game('act', 'teleport', f.x + 1, f.y, 'left');
      await t.game('act', 'select', 0);
      const hoe = await trace(20);
      const held = hoe.filter((h) => h.tool && /^use/.test(h.frame));
      t.expect(held.length >= 3 && held.every((h) => h.nat), `the strike runs on the native sheet (${held.length} use frames)`);
      const off = held.filter((h) => !h.t || !h.t.sock || h.t.hx !== rig.left.strike[h.frame].hx || h.t.hy !== rig.left.strike[h.frame].hy);
      t.equal(off.length, 0, `the hoe's grip sits on handSocket.left.strike for each use frame (${held.map((h) => `${h.frame}:${h.t && h.t.hx},${h.t && h.t.hy}`).join(' ')})`);
      // The jug, facing down: the pour hold is in the fists too.
      await t.game('setState', { jug: 20 });
      await t.game('act', 'teleport', f.x, f.y - 1, 'down');
      await t.game('act', 'selectItem', 'jug');
      const jug = await trace(16);
      const pour = jug.filter((h) => h.tool === 'jug' && /^use[34]$/.test(h.frame));
      t.expect(pour.length > 0 && pour.every((h) => h.t && h.t.sock && h.t.hy === rig.down.pour[h.frame].hy), `the jug's grip sits on handSocket.down.pour (${pour.map((h) => `${h.frame}:${h.t && h.t.hy}`).join(' ')})`);
      await t.shot('w3-b18-jug');
    },
  },
  {
    name: 'W3-S1-02 portraits: exact 48x64 Journal and 96x128 Dialogue slots, the atlas bust drawn whole at 1x/2x, sprite crop only without it',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 1, { at: 'tradeCamp', time: 700 });
      await waitArt(t);
      // W4-B28 ships the portrait atlas: take it out of this page so the fallback and the synthetic atlas below are
      // what this test sees (tests/w4-b28 checks the shipped busts)
      await t.page.evaluate(() => { delete ART_MANIFEST_PX['32'].portraits; window.__vovScene.ART.imgs.delete('portraits'); });
      await t.game('act', 'talk', 'josiah');
      await t.waitFrames(2);
      const dlg = await t.page.evaluate(() => {
        const c = document.querySelector('.dialog .portrait'), cs = getComputedStyle(c);
        const bw = parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth), bh = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) ink++;
        return { w: c.width, h: c.height, cssW: c.getBoundingClientRect().width - bw, cssH: c.getBoundingClientRect().height - bh, ink, mobile: matchMedia('(max-width: 699px), (max-height: 500px)').matches };
      });
      // W4-B17 (W5-P-N05): on phones and in compact landscape the canvas is the 48x64 slot itself, not 96x128 shown at half
      t.equal(`${dlg.w}x${dlg.h}`, dlg.mobile ? '48x64' : '96x128', `the Dialogue portrait canvas is the ${dlg.mobile ? '1x' : '2x'} slot`);
      t.equal(`${Math.round(dlg.cssW)}x${Math.round(dlg.cssH)}`, `${dlg.w}x${dlg.h}`, 'its box shows it at exactly its own size (CD-WF5-04)');
      t.expect(dlg.ink > 400, `without the atlas the portrait falls back to the map sprite (${dlg.ink} px)`);
      // A synthetic portraits atlas: Josiah's cell (Ch 1 column 0, slot 1 -> row 0) gets a 2x3 marker at (10, 20).
      const before = await t.page.evaluate(() => {
        const sc = window.__vovScene, man = ART_MANIFEST_PX['32'];
        const had = !!sc.PA.portraitSprite('josiah');
        const syn = document.createElement('canvas'); syn.width = 288; syn.height = 256;
        const g = syn.getContext('2d'); g.fillStyle = '#20c060'; g.fillRect(10, 20, 2, 3); g.fillStyle = '#c02060'; g.fillRect(48 * 1 + 4, 64 * 3 + 4, 2, 2);
        man.portraits = { file: 'px/32/portraits.png', w: 288, h: 256, cell: [48, 64], grid: [6, 4] };
        sc.ART.imgs.set('portraits', syn);
        window.__vovApp.portraitArt = -1; // the frame loop repaints open portraits when the art set changes
        return had;
      });
      await t.waitFrames(3);
      const atlas = await t.page.evaluate(() => {
        const sc = window.__vovScene, man = ART_MANIFEST_PX['32'];
        const c = document.querySelector('.dialog .portrait');
        const px = (x, y) => [...c.getContext('2d').getImageData(x, y, 1, 1).data];
        const k = c.width / 48; // the bust's whole zoom: 2 in the 96x128 slot, 1 in the 48x64 one
        const res = { k, at: px(10 * k, 20 * k), at2: px(11 * k + k - 1, 22 * k + k - 1), out: px(12 * k, 20 * k), steward: sc.PA.portraitSprite('player2') ? 1 : 0, none: sc.PA.portraitSprite('nobody') };
        sc.ART.imgs.delete('portraits'); delete man.portraits; window.__vovApp.portraitArt = -1;
        return res;
      });
      atlas.before = before;
      t.equal(atlas.before, false, 'no bust without the atlas');
      t.equal(atlas.k, dlg.mobile ? 1 : 2, 'the bust zoom is the slot over 48x64');
      t.equal(atlas.at.slice(0, 3).join(), '32,192,96', `the bust is drawn at exactly ${atlas.k}x into the ${dlg.w}x${dlg.h} slot`);
      t.equal(atlas.at2.slice(0, 3).join(), '32,192,96', `the whole ${atlas.k}x${atlas.k} block keeps the art pixel (no smoothing)`);
      t.expect(atlas.out[0] !== 32 || atlas.out[1] !== 192, 'the next art pixel is not smeared');
      t.equal(atlas.steward, 1, 'the stewards have their bust in row 4');
      t.equal(atlas.none, null, 'no bust for someone off the roster');
      await t.game('act', 'closeAll');
      await t.game('scene', 'journal');
      await t.page.click('[data-act="jtab"][data-arg="people"]');
      await t.waitFrames(2);
      const pp = await t.page.evaluate(() => [...document.querySelectorAll('canvas.pp')].map((c) => { const r = c.getBoundingClientRect(); return `${c.width}x${c.height}/${Math.round(r.width)}x${Math.round(r.height)}`; }));
      t.expect(pp.length >= 3 && pp.every((s) => s === '48x64/48x64'), `Journal People portraits are 48x64 slots at 1x (${pp.join(', ')})`);
      await t.shot('w3-b18-journal-people');
    },
  },
];
