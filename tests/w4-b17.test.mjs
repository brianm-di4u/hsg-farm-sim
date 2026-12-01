// W4-B17 (wave 4, WF-5 ui_ecosystem), items W5-P-N05 and W5-S2-05.
// W5-P-N05: every portrait slot is a whole multiple of the 48x64 bust and its canvas has the slot's own size, at
//   390x844, 844x390 and desktop: Journal People 48x64, Dialogue 96x128 on desktop and 48x64 on phones and in compact
//   landscape (CD-WF5-04). Without a bust (before the portrait atlas has decoded, or for anyone off the roster) the slot
//   shows the map sprite zoomed by a whole number only (CD-WF3-04): the whole figure at 1x in a 48x64 slot, head and
//   shoulders at 3x in a 96x128 one. For a Chapter 1 person (a native chars-ch1 cell, the same whatever the look) every
//   opaque cell pixel must land on the canvas as an exact k x k block. W4-B28 ships the portrait atlas, so this test
//   takes it out of the page (hideBusts) to keep pinning that fallback; tests/w4-b28 checks the busts in the same slots.
// W5-S2-05: Help names the ripe badge as it is drawn (a gold ring with a star); the About credit stays true for the art
//   that ships now (AI image tools for the people drawn from the generated chapter sheets, Blender renders exactly while
//   any character, a chapter's named people or the passing townsfolk, still draws from the Blender-px atlases;
//   W4-B27 widened the check from the Ch 4 roster when the Chapter 4-6 sheets shipped).
// Nothing here is random, and every wait is on state, never on time (rulings 9 and 13).
import { chapter } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
// The shipped portrait atlas (W4-B28) taken out of this page, so the slots draw the map-sprite fallback pinned here.
const hideBusts = (t) => t.page.evaluate(() => { delete ART_MANIFEST_PX['32'].portraits; window.__vovScene.ART.imgs.delete('portraits'); window.__vovApp.portraitArt = -1; });

// A portrait canvas: its backing size, its CSS content box, whether main.css's small-screen queries match, the largest
// whole zoom k (2..4) at which every k x k block is one colour (1 if none), and, for a native-cell person, the zoom
// (1..4) and offset at which the canvas is an exact copy of the cell's opaque pixels (null if there is none).
const PORTRAIT_PROBE = `(c) => {
  const cs = getComputedStyle(c), r = c.getBoundingClientRect();
  const bw = parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth), bh = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
  const pl = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), pt = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data;
  let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) ink++;
  const same = (p, o) => d[p] === d[o] && d[p + 1] === d[o + 1] && d[p + 2] === d[o + 2] && d[p + 3] === d[o + 3];
  const uniform = (k) => {
    for (let by = 0; by + k <= H; by += k) for (let bx = 0; bx + k <= W; bx += k) {
      const o = (by * W + bx) * 4;
      for (let y = by; y < by + k; y++) for (let x = bx; x < bx + k; x++) if (!same((y * W + x) * 4, o)) return false;
    }
    return true;
  };
  let k = 1; for (const z of [2, 3, 4]) if (uniform(z)) k = z;
  let match = null;
  const sp = window.__vovScene.PA.personSprite(c.dataset.pid, { shirt: '#808080', pants: '#404040', hat: 'none', skin: 1 }, 'down', 'idle', 32);
  if (sp && sp.source === 'wave3-atlas') {
    const sw = sp.c.width, sh = sp.c.height, s = sp.c.getContext('2d').getImageData(0, 0, sw, sh).data;
    // canvas pixel (x, y) shows cell pixel (ox + (x - dx) / z, oy + y / z); only opaque cell pixels are compared
    const fits = (z, ox, oy, dx) => {
      let n = 0;
      for (let y = 0; y < H; y++) for (let x = dx; x < W; x++) {
        const sx = ox + Math.floor((x - dx) / z), sy = oy + Math.floor(y / z);
        if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue;
        const q = (sy * sw + sx) * 4; if (s[q + 3] !== 255) continue;
        const p = (y * W + x) * 4;
        if (d[p] !== s[q] || d[p + 1] !== s[q + 1] || d[p + 2] !== s[q + 2] || d[p + 3] !== 255) return 0;
        n++;
      }
      return n;
    };
    search: for (const z of [1, 2, 3, 4]) for (let oy = -4; oy <= 8; oy++) for (let ox = -8; ox <= 16; ox++) for (const dx of [0, 1, 2, 3]) {
      const n = fits(z, ox, oy, dx);
      if (n > 300) { match = { z, ox, oy, dx, n }; break search; }
    }
  }
  return { w: W, h: H, cssW: r.width - bw - pl, cssH: r.height - bh - pt, ink, k, match,
    small: matchMedia('(max-width: 699px), (max-height: 500px)').matches };
}`;
const probe = (t, sel) => t.page.$eval(sel, new Function(`return ${PORTRAIT_PROBE}`)());
const probeAll = (t, sel) => t.page.$$eval(sel, (cs, src) => cs.map((c) => new Function(`return ${src}`)()(c)), PORTRAIT_PROBE);

export const tests = [
  {
    name: 'W5-P-N05 portraits: 48x64 / 96x128 slots whose canvas has the slot size at 390x844, 844x390 and desktop, the sprite at a whole zoom',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const sizes = t.vp.width >= 700 ? [[t.vp.width, t.vp.height, 'desktop']] : [[390, 844, 'portrait'], [844, 390, 'landscape']];
      for (const [width, height, label] of sizes) {
        await t.page.setViewportSize({ width, height });
        // Ch 4 (Ora), then Ch 1 (Josiah: a native chars-ch1 cell)
        for (const [ch, at, who] of [[4, 'farmDoor', 'ora'], [1, 'tradeCamp', 'josiah']]) {
          await chapter(t, ch, { at, time: 700 });
          await waitArt(t);
          await hideBusts(t);
          await t.game('act', 'talk', who);
          await t.page.waitForSelector('.dialog .portrait');
          const p = await probe(t, '.dialog .portrait');
          const want = p.small ? '48x64' : '96x128';
          t.equal(`${p.w}x${p.h}`, want, `${label} Ch ${ch} ${who}: the Dialogue canvas is the ${p.small ? '1x' : '2x'} slot`);
          t.equal(`${Math.round(p.cssW * 100) / 100}x${Math.round(p.cssH * 100) / 100}`, want, `${label} Ch ${ch}: its CSS box is exactly the canvas size (no rescale, CD-WF5-04)`);
          t.expect(p.ink > 300, `${label} Ch ${ch}: the slot shows the person (${p.ink} opaque px)`);
          if (!p.small) t.equal(p.k, 3, `${label} Ch ${ch}: head and shoulders at a whole 3x zoom (${p.k}x blocks, CD-WF3-04)`);
          if (ch === 1) {
            t.equal(p.match && p.match.z, p.small ? 1 : 3, `${label} Ch 1: every opaque pixel of Josiah's cell lands as an exact ${p.small ? '1x1' : '3x3'} block (${JSON.stringify(p.match)})`);
            await t.shot(`w4-b17-dialogue-${label}`);
          }
          await t.game('act', 'closeAll');
        }
        // Journal People in Ch 1: three native-cell people
        await t.game('scene', 'journal');
        await t.page.click('[data-act="jtab"][data-arg="people"]');
        await t.page.waitForSelector('canvas.pp');
        const pp = await probeAll(t, 'canvas.pp');
        t.expect(pp.length >= 3, `${label}: Journal People lists portraits (${pp.length})`);
        t.expect(pp.every((p) => `${p.w}x${p.h}` === '48x64' && p.cssW === 48 && p.cssH === 64), `${label}: every Journal portrait is a 48x64 canvas in a 48x64 box (${[...new Set(pp.map((p) => `${p.w}x${p.h}/${p.cssW}x${p.cssH}`))].join(', ')})`);
        t.expect(pp.every((p) => p.match && p.match.z === 1), `${label}: every Journal sprite is the whole cell at exactly 1x (${pp.map((p) => JSON.stringify(p.match)).join(' ')})`);
        await t.shot(`w4-b17-journal-people-${label}`);
        await t.game('act', 'closeAll');
      }
      // Turning a phone across the small-screen line while a Dialogue is open resizes its canvas with the slot.
      if (t.vp.width < 700) {
        await t.page.setViewportSize({ width: 390, height: 844 });
        await chapter(t, 1, { at: 'tradeCamp', time: 700 });
        await waitArt(t);
        await hideBusts(t);
        await t.game('act', 'talk', 'josiah');
        await t.page.waitForSelector('.dialog .portrait');
        await t.page.setViewportSize({ width: 1024, height: 768 });
        await t.page.waitForFunction(() => document.querySelector('.dialog .portrait').width === 96);
        const p = await probe(t, '.dialog .portrait');
        t.equal(`${p.w}x${p.h}/${p.cssW}x${p.cssH}`, '96x128/96x128', 'a viewport widened past 699 px repaints the open portrait into the 96x128 slot');
        t.equal(p.match && p.match.z, 3, 'and redraws it at an exact 3x zoom');
        await t.game('act', 'closeAll');
        await t.page.setViewportSize({ width: t.vp.width, height: t.vp.height });
      }
    },
  },
  {
    name: 'W5-S2-05 Help names the ring-and-star ripe badge; the About credit matches the character art that ships',
    async run(t) {
      await chapter(t, 4, { time: 700 });
      await waitArt(t);
      // Which characters draw from the generated sheets and which from the Blender-px atlases: the Ch 4 people as
      // drawn here, every chapter whose sheet is not in the manifest, and a Ch 4 passer-by (the muted townsfolk).
      const sources = await t.page.evaluate(() => {
        const sc = window.__vovScene, roster = sc.CHARACTER_ICONIC_TRAITS, look = { shirt: '#808080', pants: '#404040', hat: 'none', skin: 1 };
        const out = {}, man = ART_MANIFEST_PX['32'];
        for (const id of Object.keys(roster)) { const sp = sc.PA.personSprite(id, look, 'down', 'idle', 32); if (sp) out[id] = { ch: roster[id].ch, src: sp.source, shipped: !!man[roster[id].sheet] }; }
        const folk = sc.PA.personSprite('folk4-0', { ...look, muted: true, era: 4 }, 'down', 'idle', 32); // a Ch 4 passer-by's look carries its era (W4-B28)
        out['folk4-0'] = { ch: 4, src: folk && folk.source, shipped: !!man['chars-folk'] };
        return out;
      });
      const blenderIds = Object.entries(sources).filter(([, s]) => (s.ch === 4 && s.src === 'blender-px') || !s.shipped).map(([id]) => id);
      const ch4Blender = blenderIds.length > 0;
      await t.game('scene', 'help');
      const help = await t.page.textContent('#screen');
      t.expect(/Ripe crops wear a gold ring with a star\./.test(help), 'Help describes the ripe badge as drawn: a gold ring with a star');
      t.expect(!/wear a ring badge/.test(help), 'the old "ring badge" line is gone');
      await t.shot('w4-b17-help');
      await t.game('act', 'closeAll');
      await t.game('scene', 'about');
      const about = await t.page.textContent('#screen');
      t.expect(/made for this game with AI image tools/.test(about), 'About credits AI image tools (CD-WF0-04, decision 4)');
      t.equal(/Blender renders/.test(about), ch4Blender, `About names Blender renders exactly while characters still draw from the Blender-px atlases (${blenderIds.join(', ') || 'none'})`);
      t.expect(!/finished by hand|Painted art/i.test(about), 'no "finished by hand" and no retired painted-art credit');
      t.expect(!/research\/|\.md\)|\(game\)/.test(about.replace(/SAMPLES\.md/g, '')), 'no repo paths or (game) tags in About');
      await t.shot('w4-b17-about');
    },
  },
];
