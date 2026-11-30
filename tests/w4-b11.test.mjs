// W4-B11 (wave 4, WF-3 character_iconography).
// W3-S1-05: the render-only townsfolk never wear the active chapter steward's shirt (folkShirtsFor drops its hue
// family) and are drawn less saturated than the steward, with the softer ~22% L outline (W2-S1-04 built the muting;
// these checks pin it on the live passers-by and on the composed sprites), and the pen's cow, goat and hen play the
// 2-frame idle/step strips packed from generated sheets (tools/pack-px.py `frames`): the step cell on the lifted step
// while walking, a weight shift while standing, the standing cell under reduced motion.
// W3-S3-07: from Chapter 5 slot 1 (the Garden tiller) shows the packed assets/px/32/icon-tiller.png in the hotbar and
// in the world swing; Chapters 1-4 keep the hoe.
// Every check waits on game state: scenes are seeded, and the render clock is pinned with the `clock` hook.
import { chapter } from './helpers.mjs';

const DATA = new URL('../src/js/sim/data.js', import.meta.url);
const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });

export const tests = [
  {
    name: 'W3-S1-05 townsfolk never wear the steward\'s shirt and are drawn less saturated, with softer outlines',
    viewports: ['desktop'],
    async run(t) {
      const D = await import(DATA.href);
      const sp = await import(new URL('../src/js/render/sprites.js', import.meta.url).href);
      const shirts = Object.fromEntries([2, 3, 4, 5, 6].map((ch) => [ch, D.CHAPTERS[ch].look.shirt]));
      for (const ch of [2, 3, 4, 5, 6]) {
        await chapter(t, ch, { at: 'town', time: 660 });
        await waitArt(t);
        await t.game('act', 'clock', 0);
        await t.game('act', 'render');
        const r = await t.page.evaluate(([ps, look]) => {
          const sc = window.__vovScene, R = sc.R, PA = sc.PA, S = window.__vovApp.gm.S, u = R.u;
          // the filter itself: a pool holding the steward's shirt and a near shade of it keeps neither
          const probe = sc.folkShirtsFor(S.ch, [ps, '#808080', ps]).length;
          const near = sc.folkShirtsFor(S.ch, [ps]).some((c) => sc.sameHueFamily(c, ps));
          const live = (R.folk?.list || []).map((w) => ({ id: w.id, shirt: w.look.shirt, muted: !!w.look.muted }));
          // mean HSL saturation of a composed sprite's opaque mid-tone pixels (skin, cloth), and the median lightness of
          // its silhouette edge (opaque pixels beside a transparent one: the outline ring, not the eyes or shoes inside)
          const stats = (sp) => {
            if (!sp) return null;
            const c = sp.c, W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data;
            const op = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] >= 200;
            let n = 0, sum = 0;
            const edge = [];
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
              if (!op(x, y)) continue;
              const i = (y * W + x) * 4, r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
              if (!op(x - 1, y) || !op(x + 1, y) || !op(x, y - 1) || !op(x, y + 1)) edge.push(l);
              if (l < 0.25 || l > 0.8) continue;
              sum += mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); n++;
            }
            edge.sort((a, b) => a - b);
            return { s: +(sum / Math.max(1, n)).toFixed(3), edgeL: +(edge[edge.length >> 1] || 0).toFixed(3) };
          };
          const player = stats(PA.personSprite('player' + S.ch, look, 'down', 'idle', u));
          const folk = (R.folk?.list || []).map((w) => ({ id: w.id, ...stats(PA.personSprite(w.id, w.look, 'down', 'idle', u)) }));
          return { probe, near, live, player, folk };
        }, [shirts[ch], D.CHAPTERS[ch].look]);
        t.log(`Ch ${ch}: steward ${shirts[ch]} mean S ${r.player && r.player.s}; edge L ${r.player && r.player.edgeL}; folk ${r.folk.map((f) => `${f.id} S${f.s} edge L${f.edgeL}`).join(', ')}`);
        t.equal(r.probe, 1, `Ch ${ch}: folkShirtsFor drops the steward's ${shirts[ch]} from a pool that holds it`);
        t.expect(!r.near, `Ch ${ch}: no muted townsfolk shirt stays in the steward's hue family`);
        t.expect(r.live.every((w) => w.muted), `Ch ${ch}: every passer-by is drawn muted`);
        const same = r.live.filter((w) => sp.sameHueFamily(w.shirt, shirts[ch]) || w.shirt.toLowerCase() === shirts[ch].toLowerCase());
        t.equal(same.length, 0, `Ch ${ch}: no live passer-by shares ${shirts[ch]}'s hue (${r.live.map((w) => w.shirt).join(' ')})`);
        const pS = sp.colorHsl(shirts[ch])[1];
        t.expect(r.live.length >= 2 && r.live.every((w) => sp.colorHsl(w.shirt)[1] <= Math.min(0.42, pS - 0.08) + 0.005), `Ch ${ch}: every passer-by's shirt is less saturated than the steward's (S ${pS.toFixed(2)}): ${r.live.map((w) => sp.colorHsl(w.shirt)[1].toFixed(2)).join(' ')}`);
        t.expect(r.player && r.folk.length >= 2 && r.folk.every((f) => f.s < r.player.s), `Ch ${ch}: each composed passer-by is less saturated overall than the steward (${r.folk.map((f) => f.s).join(' ')} < ${r.player && r.player.s})`);
        t.expect(r.folk.every((f) => f.edgeL >= 0.18 && f.edgeL > r.player.edgeL), `Ch ${ch}: passers-by keep the soft ~22% L outline, lighter than the steward's (${r.folk.map((f) => f.edgeL).join(' ')} vs ${r.player && r.player.edgeL})`);
      }
      await t.game('act', 'clock', null);
      await t.shot('w4-b11-ch6-town-folk');
    },
  },
  {
    name: 'W3-S1-05 cow, goat and hen alternate their idle/step strip frames when walking and standing, still under reduced motion',
    viewports: ['desktop'],
    async run(t) {
      const PEN3 = (S, walk) => [
        { kind: 'cow', x: 13.5, y: 9.6, petDay: -1, born: 0 },
        { kind: 'goat', x: 13.5, y: 10.2, petDay: -1, born: 0 },
        { kind: 'hen', x: 13.5, y: 10.8, petDay: -1, born: 0 },
      ].map((a) => (walk ? { ...a, tx: 17.5, ty: a.y } : { ...a, tx: a.x, ty: a.y }));
      await chapter(t, 2, { at: 'trough' });
      await waitArt(t);
      // 1. The packed strips: two whole cells each, the step cell drawn differently from the standing one.
      const cells = await t.page.evaluate(() => {
        const PA = window.__vovScene.PA, out = {};
        for (const k of ['cow', 'goat', 'hen']) {
          const a = PA.animalSprite(k, 'right', 32, 0), b = PA.animalSprite(k, 'right', 32, 1);
          const px = (sp) => Array.from(sp.c.getContext('2d').getImageData(0, 0, sp.c.width, sp.c.height).data);
          const pa = px(a), pb = px(b);
          let diff = 0;
          for (let i = 3; i < pa.length; i += 4) if ((pa[i] > 0) !== (pb[i] > 0)) diff++;
          out[k] = { cells: PA.animalCells(k), w: a.c.width, h: a.c.height, w1: b.c.width, frames: [a.frame, b.frame], diff };
        }
        return out;
      });
      t.log(`strips: ${JSON.stringify(cells)}`);
      for (const k of ['cow', 'goat', 'hen']) {
        const c = cells[k];
        t.equal(c.cells, 2, `animal-${k} ships 2 cells`);
        t.expect(c.w === c.w1 && c.frames.join() === '0,1', `animal-${k}: equal ${c.w}x${c.h} cells, frame 0 and 1`);
        t.expect(c.diff >= 6, `animal-${k}: the step cell's silhouette differs from the standing cell (${c.diff} px)`);
      }
      // 2. Frames over a pinned clock: walking and standing pens both show both cells; reduced motion shows only cell 0.
      const run = async (walk, reduced) => {
        await chapter(t, 2, { at: 'trough' });
        await waitArt(t);
        return t.page.evaluate(([src, walk, reduced]) => {
          const S = window.__vovApp.gm.S, R = window.__vovScene.R;
          S.animals = eval(src)(S, walk); S.penOut = {}; R.reduced = reduced;
          const out = [];
          for (let ms = 0; ms < 5200; ms += 40) {
            window.__game.act('clock', 10000 + ms); window.__game.act('render');
            out.push({ f: (R.animFrame || []).slice(), dy: (R.animDy || []).slice() });
          }
          window.__game.act('clock', null); R.reduced = false;
          return out;
        }, [PEN3.toString(), walk, reduced]);
      };
      for (const [walk, label] of [[true, 'walking'], [false, 'standing']]) {
        const seq = await run(walk, false);
        for (const [j, k] of ['cow', 'goat', 'hen'].entries()) {
          const f = seq.map((s) => s.f[j]);
          const flips = f.slice(1).filter((v, i) => v !== f[i]).length;
          t.expect(f.includes(0) && f.includes(1) && flips >= 2, `${label} ${k} alternates its frames (${flips} changes over 5.2 s; ${f.filter((v) => v === 1).length}/${f.length} on the step)`);
          if (walk) t.expect(seq.every((s) => (s.f[j] === 1) === (s.dy[j] === -1)), `walking ${k}: the step cell is drawn on the lifted step`);
        }
        if (!walk) {
          const together = seq.filter((s) => s.f.every((v) => v === 1)).length;
          t.expect(together < seq.length * 0.1, `the pen's weight shifts are staggered (${together}/${seq.length} frames all on the step)`);
        }
      }
      const still = await run(true, true);
      t.expect(still.every((s) => s.f.every((v) => v === 0)), 'reduced motion holds the standing cell');
      await t.game('act', 'clock', 10000 + 3 * 380);
      await t.shot('w4-b11-pen-strips');
      await t.game('act', 'clock', null);
      // 3. The shop shows the standing cell alone, at 1:1 (a background crop of the strip), not both frames.
      await chapter(t, 2, { at: 'trough' });
      await waitArt(t);
      await t.game('scene', 'shop');
      await t.waitFrames(1);
      const shop = await t.page.evaluate(() => [...document.querySelectorAll('.ic-animal')].map((e) => {
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        return { tag: e.tagName, w: r.width, h: r.height, bg: cs.backgroundImage.replace(/^.*\/assets\//, 'assets/').replace(/["')]+$/, ''), pos: cs.backgroundPosition };
      }));
      t.log(`shop livestock icon: ${JSON.stringify(shop)}`);
      t.expect(shop.length === 1 && shop[0].tag === 'SPAN' && shop[0].w === 56 && shop[0].h === 34 && shop[0].bg === 'assets/px/32/animal-cow.png' && /^0(px)? 0(px)?$/.test(shop[0].pos), `the Ch 2 shop shows the cow strip's 56x34 standing cell`);
      await t.shot('w4-b11-shop-cow');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W3-S3-07 slot 1 shows the packed icon-tiller from Chapter 5 (hotbar and swing) and the hoe before',
    viewports: ['desktop'],
    async run(t) {
      const slot = () => t.page.evaluate(() => {
        const b = document.querySelector('#hotbar .slot[data-arg="0"]'), im = b && b.querySelector('img:not(.pxnum)');
        return { icon: im?.dataset?.icon || '', src: im?.getAttribute('src') || '' };
      });
      for (const ch of [1, 4, 5, 6]) {
        await chapter(t, ch, { at: 'field', time: 600 });
        await waitArt(t);
        await t.game('act', 'select', 0);
        await t.waitFrames(1);
        const s = await slot();
        const want = ch >= 5 ? 'tiller' : 'hoe';
        t.equal(s.icon, want, `Ch ${ch}: slot 1 shows the ${want}`);
        t.equal(s.src, `assets/px/32/icon-${want}.png`, `Ch ${ch}: slot 1's icon is the packed icon-${want}.png (${s.src.slice(0, 40)})`);
        await t.game('act', 'teleport', 8, 19, 'down');
        await t.game('act', 'clock', 1000);
        await t.game('act', 'use');
        await t.game('act', 'clock', 1080);
        await t.game('act', 'render');
        const sw = await t.page.evaluate(() => {
          const sc = window.__vovScene, ic = sc.PA.iconSprite(sc.R.lastSwingIcon, 32);
          return { id: sc.R.lastSwingIcon, w: ic && (ic.naturalWidth || ic.width), h: ic && (ic.naturalHeight || ic.height), src: ic && ic.src ? ic.src.replace(/^.*\/assets\//, 'assets/') : null };
        });
        t.equal(sw.id, want, `Ch ${ch}: the world swing draws the ${want}`);
        t.expect(sw.src === `assets/px/32/icon-${want}.png` && Math.max(sw.w, sw.h) <= 32, `Ch ${ch}: the swing sprite is the packed ${sw.w}x${sw.h} icon-${want} (${sw.src})`);
        if (ch === 5) await t.shot('w4-b11-ch5-tiller-swing');
        await t.game('act', 'clock', null);
      }
    },
  },
];
