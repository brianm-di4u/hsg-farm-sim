// W3-B18 (wave 3, WF-3 character iconography under Owner Decision 94):
// W3-S1-04 the retired 62% slices and CHAR_RIG.handSocket, W3-S1-02 the 48x64 / 96x128 portrait slots and atlas crop.
import { chapter } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });

export const tests = [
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
    name: 'W3-S1-02 portraits: exact 48x64 Journal and 96x128 Dialogue slots, the atlas bust drawn whole at 1x/2x, sprite crop only without it',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 1, { at: 'tradeCamp', time: 700 });
      await waitArt(t);
      await t.game('act', 'talk', 'josiah');
      await t.waitFrames(2);
      const dlg = await t.page.evaluate(() => {
        const c = document.querySelector('.dialog .portrait'), cs = getComputedStyle(c);
        const bw = parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth), bh = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) ink++;
        return { w: c.width, h: c.height, cssW: c.getBoundingClientRect().width - bw, cssH: c.getBoundingClientRect().height - bh, ink, mobile: matchMedia('(max-width: 699px), (max-height: 500px)').matches };
      });
      t.equal(`${dlg.w}x${dlg.h}`, '96x128', 'the Dialogue portrait canvas is the 2x slot');
      t.equal(`${Math.round(dlg.cssW)}x${Math.round(dlg.cssH)}`, dlg.mobile ? '48x64' : '96x128', 'its box shows it at a whole scale (CD-WF5-04)');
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
        const res = { at: px(20, 40), at2: px(23, 45), out: px(24, 40), steward: sc.PA.portraitSprite('player2') ? 1 : 0, none: sc.PA.portraitSprite('nobody') };
        sc.ART.imgs.delete('portraits'); delete man.portraits; window.__vovApp.portraitArt = -1;
        return res;
      });
      atlas.before = before;
      t.equal(atlas.before, false, 'no bust without the atlas');
      t.equal(atlas.at.slice(0, 3).join(), '32,192,96', 'the bust is drawn at exactly 2x into the 96x128 slot');
      t.equal(atlas.at2.slice(0, 3).join(), '32,192,96', 'the whole 2x2 block keeps the art pixel (no smoothing)');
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
