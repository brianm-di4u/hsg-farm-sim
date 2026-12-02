// W4-B23 (wave 4, WF-6 visual_world_clarity).
// W6-S5-12: on a portrait phone (under 700 px) the HUD's top row is one even band: the date/clock panel, the purse/
//   energy panel and the three buttons are all 44 px tall at 100% text, and the goals button below them is 44 px too.
//   The goals tracker (#h-quest) was already a <button> opening Journal Goals (W1-S3-06 72ecdec); it now shows a
//   chevron at its right end, and is reached by Tab and opened with Enter.
// W6-S4-06: oaks and pines draw one cell of a pack-time variant strip per tile (the approved crown, then palette remaps
//   of it: other greens or autumn colours, sky flecks turned to leaf, grey bark), all with the parent's exact silhouette,
//   so nearby trees rarely look alike; Ezra's Ch 1 cabin, roof to roof with hut2's, wears a weathered remap of it.
// W6-S4-07: watered soil (tex-soil-wet, pack-time tone remap) reads clearly darker and richer than dry tilled soil
//   on screen, its rim stays darker than it, and W4-B08's glints and droplet keep their place on the front lip.
// Seeded (7), paused, and every wait is on state (layout read in the page, the open screen), never on time (rulings 9, 13).
import { chapter } from './helpers.mjs';

const hudGeo = (t) => t.page.evaluate(() => {
  const r = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
  const q = (s) => document.querySelector(s), hq = q('#h-quest'), cs = getComputedStyle(hq), ch = getComputedStyle(hq, '::after');
  const mask = ch.maskImage && ch.maskImage !== 'none' ? ch.maskImage : ch.webkitMaskImage;
  const hb = r(hq);
  return {
    hud: r(q('#hud')), stack: q('#hud').classList.contains('stack'), date: r(q('.hud-l')), stats: r(q('.h-stats')), btns: [...document.querySelectorAll('#hud .hbtn')].map(r), quest: hb,
    chev: { content: ch.content, mask: /^url\(/.test(mask || '') ? 'url' : String(mask), w: parseFloat(ch.width), h: parseFloat(ch.height), right: parseFloat(ch.right), padR: parseFloat(cs.paddingRight), bg: ch.backgroundColor, fg: cs.color },
  };
});
const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
const size = async (t, w, h) => {
  await t.page.setViewportSize({ width: w, height: h });
  await t.page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [w, h]);
  await t.game('act', 'render');
  await t.waitFrames(2);
};

export const tests = [
  {
    name: 'W6-S5-12 portrait phone HUD: date, purse and buttons share one 44 px row, the goals button is 44 px with a chevron, and Tab + Enter opens Journal Goals',
    async run(t) {
      const phone = t.viewport === 'mobile';
      await chapter(t, 1);
      await t.game('act', 'render');
      try {
        const sizes = phone ? [[390, 844], [360, 780], [320, 568]] : [[1280, 800]];
        for (const [w, h] of sizes) {
          const vp = `${w}x${h}`;
          await size(t, w, h);
          const H = await hudGeo(t);
          // The chevron: a whole-pixel mask in the text colour, inside the button's own right padding (clear of the text).
          t.equal([H.chev.content, H.chev.mask, H.chev.w, H.chev.h], ['""', 'url', 10, 14], `${vp}: #h-quest draws a 10x14 chevron`);
          t.expect(H.chev.padR >= H.chev.right + H.chev.w, `${vp}: the chevron sits in the button's right padding (${H.chev.right}+${H.chev.w} <= ${H.chev.padR})`);
          t.equal(H.chev.bg, H.chev.fg, `${vp}: the chevron is in the button's text colour`);
          if (phone) {
            const row1 = w >= 360 ? [H.date, H.stats, ...H.btns] : [H.date];
            const row2 = w >= 360 ? [] : [H.stats, ...H.btns];
            t.equal(row1.map((b) => b.h), row1.map(() => 44), `${vp}: every top-row box is 44 px tall`);
            t.equal(new Set(row1.map((b) => b.t)).size, 1, `${vp}: the top row's boxes share one top edge (${row1.map((b) => b.t)})`);
            if (row2.length) {
              t.equal(row2.map((b) => b.h), row2.map(() => 44), `${vp}: the stacked second row is 44 px tall too`);
              t.equal(new Set(row2.map((b) => b.t)).size, 1, `${vp}: the stacked second row shares one top edge`);
            }
            t.equal(H.quest.h, 44, `${vp}: the goals button is 44 px tall`);
            t.expect(H.quest.w >= H.hud.w - 16, `${vp}: the goals button spans the HUD (${H.quest.w}/${H.hud.w})`);
            if (w !== 360) await t.checkLayout(); // below 360 px the hotbar wraps 2x4 (Decision 179); at 360 px the 1x8 pixel hotbar is 388 px wide
            await t.page.screenshot({ path: `${t.shotDir}/w4-b23-hud-${vp}.png`, clip: { x: 0, y: 0, width: w, height: Math.min(h, H.hud.b + 8) } });
          }
        }
        if (phone) {
          // Landscape phones keep their own single-row HUD (not part of this item): still one row, 44 px buttons.
          await size(t, 844, 390);
          const L = await hudGeo(t);
          t.expect(L.hud.h <= 64 && L.btns.every((b) => b.h >= 44), `844x390: the landscape HUD is still one compact row (${L.hud.h} px)`);
          await t.checkLayout();
          await size(t, 390, 844);
        }
        await t.shot('w4-b23-hud-quest');

        // Keyboard: Tab reaches the goals button (its name says what it opens) and Enter opens Journal on Goals, even
        // when the Journal was last left on another tab.
        await t.game('scene', 'journal');
        await t.page.click('[data-act="jtab"]:not([data-arg="goals"])');
        await t.page.waitForSelector('[data-act="jtab"]:not([data-arg="goals"]).on');
        await t.game('act', 'closeAll');
        await t.game('act', 'render');
        await t.page.evaluate(() => { document.activeElement && document.activeElement.blur(); });
        let hit = false;
        for (let k = 0; k < 12 && !hit; k++) {
          await t.page.keyboard.press('Tab');
          hit = await t.page.evaluate(() => document.activeElement && document.activeElement.id === 'h-quest');
        }
        t.expect(hit, 'Tab reaches #h-quest');
        const name = await t.page.getAttribute('#h-quest', 'aria-label');
        t.expect(/^Chapter 1 goals: .*Open Journal goals\.$/.test(name || ''), `#h-quest has an accessible name that says it opens Journal goals (${name})`);
        await t.page.keyboard.press('Enter');
        await t.page.waitForSelector('#screen:not([hidden]) [data-act="jtab"][data-arg="goals"].on', { timeout: 3000 }).catch(() => {});
        const s = await t.state();
        t.equal(s.modal, 'journal', 'Enter on #h-quest opens the Journal');
        t.expect(!!(await t.page.$('[data-act="jtab"][data-arg="goals"].on')), 'on its Goals tab');
        await t.game('act', 'closeAll');
      } finally {
        await t.page.setViewportSize({ width: t.vp.width, height: t.vp.height });
      }
    },
  },
  {
    name: 'W6-S4-06 oaks and pines draw one of several pack-time remapped crowns per tile (same silhouette and footprint), and the two Ch 1 hillside cabins differ',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1, { at: 'town', time: 660 });
      await waitArt(t);
      // 1. The strips: cell 0 is the approved sprite pixel for pixel; every other cell is a palette remap of it (the
      //    same alpha mask, so the same silhouette and footprint) that changes a real share of its pixels.
      const strips = await t.page.evaluate(async () => {
        const man = ART_MANIFEST_PX['32'];
        const load = (n) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = `assets/px/32/${n}.png`; });
        const px = (im, sx, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, sx, 0, w, h, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
        const out = {};
        const pairs = { 'tree-oak-sp-v': 'tree-oak-sp', 'tree-oak-su-v': 'tree-oak-su', 'tree-oak-fa-v': 'tree-oak-fa', 'tree-oak-wi-v': 'tree-oak-wi', 'tree-oak-wi-snow-v': 'tree-oak-wi-snow', 'tree-pine-v': 'tree-pine', 'tree-pine-snow-v': 'tree-pine-snow', 'bld-hut-b': 'bld-hut', 'bld-hut-b-snow': 'bld-hut-snow' };
        for (const [s, p] of Object.entries(pairs)) {
          const e = man[s], pe = man[p];
          if (!e || !pe) { out[s] = { missing: true }; continue; }
          const [si, pi] = [await load(s), await load(p)];
          const [cw, chh] = e.cell || [e.w, e.h], n = e.cells || 1;
          const base = px(pi, 0, pe.w, pe.h), cells = [];
          for (let i = 0; i < n; i++) {
            const d = px(si, i * cw, cw, chh);
            let sameAlpha = cw === pe.w && chh === pe.h, diff = 0, opaque = 0;
            if (sameAlpha) for (let k = 0; k < d.length; k += 4) {
              if ((d[k + 3] > 0) !== (base[k + 3] > 0)) sameAlpha = false;
              if (d[k + 3] > 0) { opaque++; if (d[k] !== base[k] || d[k + 1] !== base[k + 1] || d[k + 2] !== base[k + 2]) diff++; }
            }
            cells.push({ sameAlpha, diff: opaque ? +(diff / opaque).toFixed(3) : 0 });
          }
          out[s] = { n, cell: [cw, chh], parent: [pe.w, pe.h], cells };
        }
        return out;
      });
      for (const [s, r] of Object.entries(strips)) {
        t.expect(!r.missing, `${s} ships in the runtime manifest`);
        if (r.missing) continue;
        const isStrip = s.startsWith('tree-');
        t.expect(r.n >= (isStrip ? 2 : 1), `${s} has ${r.n} cell(s)`);
        t.equal(r.cell, r.parent, `${s} cells keep the parent's ${r.parent} size`);
        t.expect(r.cells.every((c) => c.sameAlpha), `${s} cells keep the parent's exact silhouette (alpha mask)`);
        if (isStrip) t.equal(r.cells[0].diff, 0, `${s} cell 0 is the approved sprite, unchanged`);
        const changed = r.cells.slice(isStrip ? 1 : 0);
        t.expect(changed.every((c) => c.diff >= 0.2), `${s} recoloured cells change at least 20% of their pixels (${changed.map((c) => c.diff)})`);
      }

      // 2. In the world: same-kind trees within 3 tiles of each other rarely draw the identical crown (cell + mirror),
      //    in every chapter and season; each tree still draws at its parent's size, and its tile still blocks.
      const near = await t.page.evaluate(() => {
        const PA = window.__vovScene.PA, u = window.__vovScene.R.u, res = {};
        for (const ch of [1, 2, 3, 4, 5, 6]) {
          window.__game.scene({ era: ch, at: 'farmDoor' });
          const S = window.__vovApp.gm.S;
          const trees = Object.entries(S.objs).filter(([, o]) => o && o.t === 'tree').map(([k, o]) => { const [x, y] = k.split(',').map(Number); return { x, y, k: o.k || 'pine' }; });
          for (const sea of ['sp', 'su', 'fa', 'wi']) for (const snow of [false, true]) {
            let pairs = 0, same = 0, mirrorOnly = 0, sized = 0, blocks = 0;
            const look = trees.map((tr) => { const sp = PA.treeSprite(tr.k, sea, u, tr.x, tr.y, snow); return sp && { ...tr, name: sp.name, cell: sp.cell, flip: sp.flip, w: sp.c.width, h: sp.c.height }; }).filter(Boolean);
            const man = ART_MANIFEST_PX['32'];
            for (const a of look) {
              if (man[a.name] && man[a.name].w === a.w && man[a.name].h === a.h) sized++;
              if (window.__game.act('blocked', a.x, a.y)) blocks++;
            }
            for (let i = 0; i < look.length; i++) for (let j = i + 1; j < look.length; j++) {
              const a = look[i], b = look[j];
              if (a.name !== b.name || Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > 3) continue;
              pairs++;
              if (a.flip === b.flip) mirrorOnly++;
              if (a.cell === b.cell && a.flip === b.flip) same++;
            }
            res[`${ch}-${sea}${snow ? '-snow' : ''}`] = { n: look.length, sized, blocks, pairs, same, mirrorOnly };
          }
        }
        return res;
      });
      let P = 0, Sm = 0, M = 0;
      for (const [k, r] of Object.entries(near)) {
        t.equal([r.sized, r.blocks], [r.n, r.n], `${k}: every tree draws at its sprite's own size and its tile still blocks`);
        P += r.pairs; Sm += r.same; M += r.mirrorOnly;
      }
      t.log(`near same-kind tree pairs: ${P}; identical looks ${Sm} (${(Sm / P * 100).toFixed(1)}%), with the mirror alone ${M} (${(M / P * 100).toFixed(1)}%)`);
      t.expect(P > 1000, `enough nearby tree pairs were checked (${P})`);
      t.expect(Sm / P <= 0.1, `at most 10% of nearby same-kind trees look identical (${(Sm / P * 100).toFixed(1)}%; mirror alone ${(M / P * 100).toFixed(1)}%)`);

      // 3. The Ch 1 hillside cabins: hut2 keeps the approved cabin; Ezra's, roof to roof with it, wears the weathered remap.
      await chapter(t, 1, { at: 'town', time: 660 });
      await waitArt(t);
      const huts = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, PA = window.__vovScene.PA, u = window.__vovScene.R.u;
        const read = (c) => { const k = document.createElement('canvas'); k.width = c.width || c.naturalWidth; k.height = c.height || c.naturalHeight; const g = k.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0); return g.getImageData(0, 0, k.width, k.height).data; };
        const [ez, h2] = ['ezraHome', 'hut2'].map((id) => { const b = gm.world.buildings.find((x) => x.id === id); const a = PA.buildingArt(1, b), sp = PA.buildingSprite(1, b, u); return { id, x: b.x, y: b.y, w: b.w, art: a.name, flip: a.flip, sw: sp.w, sh: sp.h, d: read(sp.c) }; });
        // Against what Ezra's cabin drew before: the approved cabin, mirrored the same way.
        const was = read(PA.scaled('bld-hut', ez.sw, ez.sh, ez.flip));
        let diff = 0, n = 0;
        if (was.length === ez.d.length) for (let k = 0; k < ez.d.length; k += 4) if (ez.d[k + 3] > 0) { n++; if (Math.abs(ez.d[k] - was[k]) + Math.abs(ez.d[k + 1] - was[k + 1]) + Math.abs(ez.d[k + 2] - was[k + 2]) > 30) diff++; }
        const strip = ({ d, ...o }) => o;
        return { ez: strip(ez), h2: strip(h2), adjacent: Math.abs(ez.x - h2.x) <= ez.w + 1 && ez.y === h2.y, diff: n ? +(diff / n).toFixed(3) : 0 };
      });
      t.equal([huts.h2.art, huts.ez.art], ['bld-hut', 'bld-hut-b'], 'hut2 keeps bld-hut; Ezra\'s cabin draws its weathered remap bld-hut-b');
      t.equal([huts.ez.sw, huts.ez.sh], [huts.h2.sw, huts.h2.sh], 'both cabins keep the 5-tile cabin size');
      t.expect(huts.diff >= 0.4, `Ezra's cabin no longer draws the mirrored copy of hut2's: ${huts.diff} of its pixels changed visibly`);
      t.expect(huts.adjacent, 'the two cabins still stand side by side (layout unchanged)');
      t.log(`cabins: ${JSON.stringify(huts)}`);
      await t.game('act', 'goto', 'ezraHome', 'up');
      await t.waitFrames(3);
      await t.shot('w4-b23-ch1-cabins');
      await chapter(t, 1, { at: 'springs', time: 420, day: 3 });
      await waitArt(t);
      await t.waitFrames(3);
      await t.shot('w4-b23-springs-1807');
      await chapter(t, 1, { at: 'town', time: 660 });
      await waitArt(t);
      await t.waitFrames(3);
      await t.shot('w4-b23-ch1-town');
      await chapter(t, 1, { at: 'field', time: 800, day: 17 });
      await waitArt(t);
      await t.waitFrames(3);
      await t.shot('w4-b23-farm-1807-fall');
    },
  },
  {
    name: 'W6-S4-07 watered soil reads clearly darker and richer than dry tilled soil, with a darker rim, and its glints and droplet stay on the front lip',
    async run(t) {
      await chapter(t, 1, { at: 'field', time: 660, weather: 'clear' });
      await waitArt(t);
      // A field row with free ground south of it (as tests/w4-b08 picks it), its loose debris cleared.
      const row = await t.page.evaluate(() => {
        const gm = window.__vovApp.gm, S = gm.S, k = (x, y) => x + ',' + y;
        const free = (x, y) => !gm.fixed[k(x, y)] && !S.soil[k(x, y)] && !S.crops[k(x, y)];
        for (let y = 20; y <= 28; y++) {
          let ok = true;
          for (let x = 6; x <= 14 && ok; x++) ok = free(x, y) && free(x, y + 1);
          if (!ok) continue;
          for (let x = 6; x <= 14; x++) { delete S.objs[k(x, y)]; delete S.objs[k(x, y + 1)]; }
          let open = true;
          for (let x = 6; x <= 14 && open; x++) open = !window.__game.act('blocked', x, y) && !window.__game.act('blocked', x, y + 1);
          if (open) return y;
        }
        return null;
      });
      t.expect(row != null, `a free field row (${row})`);
      if (row == null) return;
      // Three watered tiles, a gap, three dry ones, a gap, and a watered tile under ripe corn.
      const soil = {};
      for (const x of [6, 7, 8]) soil[`${x},${row}`] = 2;
      for (const x of [10, 11, 12]) soil[`${x},${row}`] = 1;
      await t.game('setState', { soil, crops: [{ x: 14, y: row, id: 'corn', age: 6, watered: true }], player: { tx: 10, ty: row - 3, face: 'down' } });
      await t.game('step', 0);
      const m = await t.page.evaluate((row) => {
        const R = window.__vovScene.R, u = R.u, q = 2;
        const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const Y = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const lab = (r, g, b) => {
          const [lr, lg, lb] = [lin(r), lin(g), lin(b)];
          const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb), mm = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb), s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
          const L = 0.2104542553 * l + 0.7936177850 * mm - 0.0040720033 * s, a = 1.9779984951 * l - 2.4285922050 * mm + 0.4505937099 * s, bb = 0.0259040371 * l + 0.7827717662 * mm - 0.8086757660 * s;
          return [L, Math.hypot(a, bb)];
        };
        // The middle tile of each run: its inside (2 art px in from every edge, above the front lip) averaged.
        const tile = (x) => {
          const sx = Math.round((x - R.cam.x) * u), sy = Math.round((row - R.cam.y) * u);
          const d = R.ctx.getImageData(sx, sy, u, u).data;
          let n = 0, y = 0, L = 0, C = 0;
          for (let py = 2 * q; py < u - 4 * q; py++) for (let px = 2 * q; px < u - 2 * q; px++) {
            const i = (py * u + px) * 4, [l, c] = lab(d[i], d[i + 1], d[i + 2]);
            n++; y += Y(d[i], d[i + 1], d[i + 2]); L += l; C += c;
          }
          // the north rim, where the tile meets untilled ground (its top device-pixel row)
          const r0 = [d[(u >> 1) * 4], d[(u >> 1) * 4 + 1], d[(u >> 1) * 4 + 2]];
          return { Y: y / n, L: L / n, C: C / n, rimY: Y(...r0) };
        };
        return { wet: tile(7), dry: tile(11) };
      }, row);
      const ratio = (m.dry.Y + 0.05) / (m.wet.Y + 0.05);
      const sat = (s) => s.C / s.L;
      t.log(`dry Y ${m.dry.Y.toFixed(4)} L ${m.dry.L.toFixed(3)} C ${m.dry.C.toFixed(3)}; wet Y ${m.wet.Y.toFixed(4)} L ${m.wet.L.toFixed(3)} C ${m.wet.C.toFixed(3)}; contrast ${ratio.toFixed(2)}:1, saturation ${sat(m.wet).toFixed(3)} vs ${sat(m.dry).toFixed(3)}; wet rim Y ${m.wet.rimY.toFixed(4)}`);
      t.expect(ratio >= 2.8, `watered soil is clearly darker than dry tilled soil on screen (${ratio.toFixed(2)}:1, want >= 2.8:1)`);
      t.expect(m.dry.L - m.wet.L >= 0.2, `a clear lightness step dry -> wet (OKLab L ${m.dry.L.toFixed(3)} -> ${m.wet.L.toFixed(3)})`);
      t.expect(sat(m.wet) >= 1.4 * sat(m.dry), `watered soil is the richer colour for its lightness (C/L ${sat(m.wet).toFixed(3)} vs dry ${sat(m.dry).toFixed(3)})`);
      t.expect(m.wet.rimY < m.wet.Y, `the watered tile's rim stays darker than its soil (${m.wet.rimY.toFixed(4)} < ${m.wet.Y.toFixed(4)})`);
      // The non-colour cue (W4-B08 e41cfda) is unchanged: glints and droplet in the front 2 art px, under the corn too.
      const cue = await t.page.evaluate((row) => {
        const R = window.__vovScene.R, u = R.u, q = 2, PAL = [[88, 224, 255], [28, 74, 92], [216, 240, 255]];
        return [7, 11, 14].map((x) => {
          const d = R.ctx.getImageData(Math.round((x - R.cam.x) * u), Math.round((row - R.cam.y) * u), u, u).data;
          let all = 0, band = 0;
          for (let i = 0; i < d.length; i += 4) if (PAL.some(([r, g, b]) => d[i] === r && d[i + 1] === g && d[i + 2] === b)) { all++; if (Math.floor(i / 4 / u) >= u - 2 * q) band++; }
          return { x, all, band };
        });
      }, row);
      t.expect(cue[0].all >= 44 && cue[0].band >= 24, `a watered tile shows its glints and droplet (${JSON.stringify(cue[0])})`);
      t.equal(cue[1].all, 0, 'a dry tile shows no water cue');
      t.equal(cue[2].band, cue[0].band, `under ripe corn the front-lip cue is all there (${JSON.stringify(cue[2])})`);
      // Zoomed look for the report: the wet, dry and corn tiles.
      const clip = await t.page.evaluate((row) => { const R = window.__vovScene.R, ts = R.ts; return { x: Math.round((6 - R.cam.x) * ts), y: Math.round((row - 1 - R.cam.y) * ts), width: Math.round(9 * ts), height: Math.round(2.4 * ts) }; }, row);
      await t.page.screenshot({ path: `${t.shotDir}/w4-b23-soil-wet-dry.png`, clip });
      await t.shot('w4-b23-soil');
    },
  },
];
