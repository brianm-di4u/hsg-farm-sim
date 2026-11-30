// W4-B10 (wave 4, WF-3 materials_lighting).
// W3-S1-08: the composed character ramps (src/js/render/sprites.js) are checked against fixed OKLab steps, the same for
// every skin: SKINS[0..4] get a 0.10 shadow step and a visible highlight, SKINS[3..4] a warmer, longer umber key
// highlight, a skin too dark for EYE_INK gets a deeper eye ink (eyeInkFor), a near-black garment keeps an outline,
// shadow and base you can tell apart, and Sal wears a crisp white shirt (>= 42% L collar and cuffs) under the black vest.
// Mid and light garment colours keep their old ramps exactly.
// W3-S2-06: one MAT_LIGHT table in palette.js holds the era tint, time-of-day curve, weather washes, night, lamps,
// windows, signs, neon, water and shadow values that scene.js and terrain.js used to hold as their own constants; the
// world renders the same (scene fingerprint, logged and compared before/after in the batch report), and the vista's
// edge vignette is stepped in whole art pixels instead of a smooth gradient over the pixel panorama.
// (W3-P-N04, the pxLight() cache key's `bands`, was built in 2854a3f; tests/w4-b09.test.mjs reads the key's bands.)
// Every check here is deterministic: pure colour maths, a composed sprite from the fixed atlases, or a frame rendered
// with the clock frozen and Math.random pinned.
import { chapter } from './helpers.mjs';

const SP = new URL('../src/js/render/sprites.js', import.meta.url);
const DATA = new URL('../src/js/sim/data.js', import.meta.url);
const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });

export const tests = [
  {
    name: 'W3-S1-08 skin and dark-garment ramps keep perceptual steps; eyes read on SKINS[4]; mid colours unchanged',
    node: true,
    async run(t) {
      const sp = await import(SP.href), D = await import(DATA.href);
      const { okL, skinRamp, ramp, outlineOf, eyeInkFor, colorHsl, EYE_INK, RAMP_STEP } = sp;
      t.expect(typeof skinRamp === 'function' && typeof eyeInkFor === 'function' && typeof okL === 'function', 'sprites.js exports skinRamp, eyeInkFor and okL');
      const f = (v) => +v.toFixed(3);
      for (const [i, s] of D.SKINS.entries()) {
        const [sh, mid, hi] = skinRamp(s), eye = eyeInkFor(s), L = [sh, mid, hi].map(okL);
        t.log(`SKINS[${i}] ${s}: ramp ${sh} ${mid} ${hi} (OKLab L ${L.map(f).join(' / ')}), eye ${eye} (gap ${f(L[1] - okL(eye))})`);
        t.equal(mid, s, `SKINS[${i}] keeps its base colour`);
        t.expect(Math.abs(L[1] - L[0] - RAMP_STEP.skinShadow) < 0.006, `SKINS[${i}] shadow sits ${RAMP_STEP.skinShadow} OKLab L below the base (${f(L[1] - L[0])})`);
        t.expect(L[2] - L[1] >= RAMP_STEP.skinHi - 0.004, `SKINS[${i}] highlight is at least ${RAMP_STEP.skinHi} above the base (${f(L[2] - L[1])})`);
        t.expect(L[1] - okL(eye) >= RAMP_STEP.eye - 0.006, `SKINS[${i}] eye ink is >= ${RAMP_STEP.eye} OKLab L below the skin (${f(L[1] - okL(eye))})`);
        if (i >= 3) {
          t.expect(L[2] - L[1] >= RAMP_STEP.skinDarkHi, `SKINS[${i}] key highlight is a long warm umber step (${f(L[2] - L[1])})`);
          const [hh, hs] = colorHsl(hi), [bh] = colorHsl(s);
          t.expect(hh > bh && hs >= colorHsl(s)[1] - 0.02, `SKINS[${i}] highlight turns warmer and keeps its saturation (hue ${hh.toFixed(0)} vs ${bh.toFixed(0)}, S ${hs.toFixed(2)})`);
        }
      }
      t.equal(eyeInkFor(D.SKINS[0]), EYE_INK, 'light skins keep the calibrated EYE_INK');
      t.expect(eyeInkFor(D.SKINS[4]) !== EYE_INK, 'SKINS[4] takes a deeper eye ink');
      for (const c of ['#14121f', '#1a1a1a']) {
        const [sh, , hi] = ramp(c), o = outlineOf(c), L = [o, sh, c, hi].map(okL);
        t.log(`${c}: outline ${o} shadow ${sh} highlight ${hi} (OKLab L ${L.map(f).join(' / ')})`);
        t.expect(L[2] - L[1] >= RAMP_STEP.shadow - 0.006 && L[1] - L[0] >= RAMP_STEP.outline - 0.006, `${c}: outline, shadow and base are separate steps (${f(L[1] - L[0])}, ${f(L[2] - L[1])})`);
        t.expect(L[3] - L[2] >= RAMP_STEP.darkHi, `${c}: highlight lifts the form (${f(L[3] - L[2])})`);
      }
      // mid and light colours are untouched (values from the build before W3-S1-08)
      const pinned = { '#4c8fa8': ['#2b4e71', '#82bbc2', '#16253d'], '#b5654a': ['#7a2b29', '#c8a083', '#421519'], '#e85a4f': ['#ba0d29', '#eba088', '#64061e'], '#e4dccb': ['#b7855d', '#ebe9db', '#66402c'], '#7a5a3a': ['#522e21', '#b19866', '#2c1611'] };
      for (const [c, [sh, hi, o]] of Object.entries(pinned)) t.equal([ramp(c)[0], ramp(c)[2], outlineOf(c)], [sh, hi, o], `${c} ramp and outline unchanged`);
      const sal = D.PEOPLE.sal.look;
      t.expect(colorHsl(sal.shirt)[2] >= 0.42 && colorHsl(sal.vest)[2] < 0.15, `Sal: white shirt (L ${colorHsl(sal.shirt)[2].toFixed(2)}) under a black vest (${sal.vest})`);
    },
  },
  {
    name: 'W3-S1-08 Sal shows a >= 42% L collar and cuffs at night, and a SKINS[4] face shows its eyes',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 4, { at: 'club', time: 1260 });
      await waitArt(t);
      await t.game('step', 30);
      // stand on a free tile beside Sal, so the shot shows him under the night overlay
      const salNow = (await t.state()).npcs.find((n) => n.id === 'sal');
      t.log(`Sal at ${salNow.tx},${salNow.ty} (${salNow.place}${salNow.hidden ? ', indoors' : ''})`);
      if (!salNow.hidden) {
        for (const [dx, dy, f] of [[2, 0, 'left'], [-2, 0, 'right'], [0, 2, 'up'], [1, 1, 'left']]) {
          if (await t.game('act', 'blocked', salNow.tx + dx, salNow.ty + dy)) continue;
          await t.game('act', 'teleport', salNow.tx + dx, salNow.ty + dy, f); break;
        }
        await t.waitFrames(2);
      }
      await t.shot('w4-b10-sal-night-ch4');
      const sp = await import(SP.href), D = await import(DATA.href);
      const inks = [sp.EYE_INK, sp.eyeInkFor ? sp.eyeInkFor(D.SKINS[4]) : sp.EYE_INK];
      const r = await t.page.evaluate(([look, inks]) => {
        const sc = window.__vovScene, PA = sc.PA, u = sc.R.u, out = {};
        const lum = (r, g, b) => (Math.max(r, g, b) + Math.min(r, g, b)) / 510;
        for (const face of ['down', 'left', 'up']) {
          const sp = PA.personSprite('sal', look, face, 'idle', u);
          const c = sp.c, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          // below the face and above the knees: the shirt's collar, cuffs and sleeves
          let bright = 0;
          for (let y = Math.round(c.height * 0.5); y < Math.round(c.height * 0.75); y++) for (let x = 0; x < c.width; x++) {
            const i = (y * c.width + x) * 4;
            if (d[i + 3] > 200 && lum(d[i], d[i + 1], d[i + 2]) >= 0.42 && Math.abs(d[i] - d[i + 2]) < 40) bright++;
          }
          out[face] = { bright, source: sp.source };
        }
        // a composed SKINS[4] face: eye pixels and their contrast with the skin around them
        const look4 = { shirt: '#7a7a6a', pants: '#4a4a52', hat: 'none', hair: '#3a2a1a', skin: 4, muted: true };
        const sp4 = PA.personSprite('folk-w4b10', look4, 'down', 'idle', u);
        const c4 = sp4.c, d4 = c4.getContext('2d').getImageData(0, 0, c4.width, c4.height).data;
        const rl = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        let eyes = 0, skin = 0, skinLum = 0, eyeLum = 0;
        const hex = (r, g, b) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
        for (let y = 18; y < 36; y++) for (let x = 10; x < c4.width - 10; x++) {
          const i = (y * c4.width + x) * 4; if (d4[i + 3] < 200) continue;
          const r = d4[i], g = d4[i + 1], b = d4[i + 2];
          if (inks.includes(hex(r, g, b))) { eyes++; eyeLum += rl(r, g, b); } else if (hex(r, g, b) === '#5a3a26') { skin++; skinLum += rl(r, g, b); }
        }
        out.skin4 = { eyes, skin, cr: skin && eyes ? (skinLum / skin + 0.05) / (eyeLum / eyes + 0.05) : 0, source: sp4.source };
        return out;
      }, [D.PEOPLE.sal.look, inks]);
      t.log(JSON.stringify(r));
      for (const face of ['down', 'left', 'up']) t.expect(r[face].bright >= 20, `Sal ${face}: ${r[face].bright} px of >= 42% L white shirt show around the vest (${r[face].source})`);
      t.expect(r.skin4.eyes >= 4 && r.skin4.skin >= 30, `SKINS[4] face drawn with eyes (${r.skin4.eyes} eye px, ${r.skin4.skin} skin px)`);
      t.expect(r.skin4.cr >= 2.0, `SKINS[4] eyes stand at >= 2:1 against the skin (${r.skin4.cr.toFixed(2)}:1; 1.74:1 before W3-S1-08)`);
    },
  },
  {
    name: 'W3-S2-06 one MAT_LIGHT table holds the era, hour, weather, night, lamp, neon, water, shadow and vista lighting',
    node: true,
    async run(t) {
      const P = await import(new URL('../src/js/render/palette.js', import.meta.url).href);
      const M = P.MAT_LIGHT;
      t.expect(M && Object.isFrozen(M), 'palette.js exports a frozen MAT_LIGHT');
      for (const k of ['eraTint', 'todCurve', 'weatherWash', 'night', 'lamp', 'neon', 'water', 'shadow', 'vista']) t.expect(M && M[k], `MAT_LIGHT.${k} is there`);
      if (!M) return;
      t.equal(Object.keys(M.eraTint).map(Number), [1, 2, 3, 4, 5, 6], 'an era tint for every chapter');
      t.expect(M.water.sparkleMaxAlpha <= P.CONTRAST_LAYERS.L4.waterSparkleMaxAlpha && M.water.sparkleMaxAlpha <= 0.35, `water sparkles stay calm (<= L4's ${P.CONTRAST_LAYERS.L4.waterSparkleMaxAlpha}): ${M.water.sparkleMaxAlpha}`);
      t.equal(M.night.maxAlpha, P.CONTRAST_LAYERS.L5.nightMaxAlpha, 'the night ceiling is L5\'s');
      t.equal(M.night.col, P.NIGHT, 'NIGHT is the table\'s night colour (one copy)');
      t.equal(M.lamp, P.LIGHT, 'LIGHT is the table\'s lamp set (one copy)');
      t.equal(M.neon[4].club.toLowerCase(), P.PROTECTED_SPIKES.decoNeon1931.club.toLowerCase(), 'the 1931 CLUB neon matches the protected spike');
      // the renderers read the table instead of their own copies
      const fs = await import('node:fs');
      const src = (f) => fs.readFileSync(new URL('../src/js/render/' + f, import.meta.url), 'utf8');
      const scene = src('scene.js'), terrain = src('terrain.js');
      for (const lit of ["const ERA_TINT = { 1:", "const NEON = { 4:", "'rgba(34,46,70,0.32)'", "'rgba(214,226,240,0.12)'", '0.26 * day * day', "ctx.fillStyle = '#e8f6f2'", "'#ffa848', (PX.on ? 0.24", 'createRadialGradient(w / 2, h * 0.45']) t.expect(!scene.includes(lit), `scene.js no longer holds its own copy of ${lit}`);
      t.expect(/MAT_LIGHT/.test(scene) && /MAT_LIGHT\.water/.test(terrain), 'scene.js and terrain.js read MAT_LIGHT');
      t.expect(!terrain.includes("stroke(water.edge, '#cfe8e0'"), 'terrain.js no longer holds its own foam line');
    },
  },
  {
    // The vista's vignette: the panorama is drawn as before (whole-number enlargement, CD-WF6-04), and the darkening over
    // it is now stepped in whole art pixels instead of a smooth radial gradient (CD-WF2-03 / STYLE_FENCE).
    name: 'W3-S2-06 the vista vignette is stepped in whole art pixels over an unchanged panorama',
    viewports: ['desktop'],
    async run(t) {
      await t.seed(7);
      await t.game('scene', { era: 1, at: 'farmDoor' });
      // every chapter's panorama loaded (a vista without its art draws the vector fallback, which has no vignette)
      await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded >= s.artTotal; }, null, { timeout: 30000 });
      const V = (await import(new URL('../src/js/render/palette.js', import.meta.url).href)).MAT_LIGHT.vista.vignette, step = V.a / V.steps;
      const r = await t.page.evaluate(async (step) => {
        const man = ART_MANIFEST_PX['32'], out = [];
        for (const [ch, w, h] of [[1, 390, 844], [4, 1280, 800], [6, 844, 390]]) {
          const im = new Image(); im.src = 'assets/' + man['vista-' + ch].file; await im.decode();
          const a = document.createElement('canvas'); a.width = w; a.height = h; window.__vovScene.vista(a.getContext('2d'), w, h, ch);
          // the bare panorama, placed and scaled the way vista() does it on a fresh canvas
          const k0 = Math.max(w / im.naturalWidth, h / im.naturalHeight), k = Math.max(1, Math.ceil(k0 - 0.001)), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
          const ox = Math.round(Math.min(0, Math.max(w - dw, w / 2 - dw * 0.56))), oy = Math.round((h - dh) / 2);
          const b = document.createElement('canvas'); b.width = w; b.height = h; const bg = b.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(im, ox, oy, dw, dh);
          const A = a.getContext('2d').getImageData(0, 0, w, h).data, B = bg.getImageData(0, 0, w, h).data;
          // darkening per pixel, from the brightest channel: out = art * (1 - alpha) + vignette colour * alpha
          let offStep = 0, mixed = 0, cells = 0, brighter = 0, darkCorner = 0, centre = 0;
          const alphaAt = (x, y) => { const i = (y * w + x) * 4; const c = Math.max(B[i], B[i + 1], B[i + 2]); if (c < 120) return null; if (A[i] > B[i] + 1) brighter++; return Math.max(0, (c - Math.max(A[i], A[i + 1], A[i + 2])) / (c - 10)); };
          const px = ((ox % k) + k) % k, py = ((oy % k) + k) % k;
          for (let y = py; y + k <= h; y += k) for (let x = px; x + k <= w; x += k) {
            const seen = [];
            for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const v = alphaAt(x + i, y + j); if (v != null) seen.push(v); }
            if (seen.length < k * k) continue;
            cells++;
            if (Math.max(...seen) - Math.min(...seen) > 0.03) mixed++;
            const med = seen.sort((p, q) => p - q)[seen.length >> 1];
            if (Math.abs(med / step - Math.round(med / step)) * step > step / 4) offStep++;
          }
          for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { const v = alphaAt(x, y); if (v != null) darkCorner = Math.max(darkCorner, v); }
          { const v = alphaAt(Math.round(w / 2), Math.round(h * 0.45)); centre = v ?? 0; }
          out.push({ ch, w, h, k, cells, mixed, offStep, brighter, darkCorner: +darkCorner.toFixed(2), centre: +centre.toFixed(3) });
        }
        return out;
      }, step);
      t.log(`steps of ${step.toFixed(3)} alpha: ${JSON.stringify(r)}`);
      for (const v of r) {
        t.expect(v.cells > 100 && v.mixed / v.cells < 0.02, `Ch ${v.ch} ${v.w}x${v.h}: the vignette is uniform within each ${v.k}x${v.k} art pixel (${v.mixed} of ${v.cells} cells mixed)`);
        t.expect(v.offStep / v.cells < 0.03, `Ch ${v.ch}: every art pixel sits on one of the vignette's ${V.steps} alpha steps (${step.toFixed(3)} apart), not a smooth ramp (${v.offStep} of ${v.cells} off-step)`);
        t.equal(v.brighter, 0, `Ch ${v.ch}: the vignette only darkens the panorama`);
        t.expect(v.centre < 0.01 && v.darkCorner >= 0.25, `Ch ${v.ch}: clear centre (${v.centre}), darkened corners (${v.darkCorner})`);
      }
    },
  },
  {
    // W3-S2-06: the lighting refactor must not move a pixel of the world. This renders a fixed set of chapters, places,
    // hours and weathers with the clock frozen, Math.random pinned and particles cleared, twice, and hashes the world canvas and the
    // night/atmosphere overlay. The batch report compares the hashes from the build before MAT_LIGHT and after it.
    name: 'W3-S2-06 scene fingerprint across eras, hours and weathers (deterministic, logged)',
    viewports: ['desktop'],
    async run(t) {
      const cases = [];
      for (let ch = 1; ch <= 6; ch++) {
        cases.push([ch, 'farmDoor', 420, 'fog'], [ch, 'farmDoor', 600, 'clear'], [ch, 'farmDoor', 1040, 'rain'], [ch, 'farmDoor', 1190, 'snow'], [ch, 'town', 1300, 'clear']);
      }
      cases.push([4, 'club', 1260, 'clear'], [5, 'town', 1320, 'clear'], [1, 'springs', 470, 'fog']);
      const hashes = [];
      for (const [era, at, time, weather] of cases) {
        await t.seed(7);
        await t.game('scene', { era, at, time, weather });
        await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
        const one = () => t.page.evaluate(() => {
          let a = 0x2545f491; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
          const real = Math.random; Math.random = rnd;
          const sc = window.__vovScene;
          sc.clearFx(); // no particles left over from the last frame: each render starts from the same state
          try {
            window.__game.act('clock', 50000);
            window.__game.act('render');
          } finally { Math.random = real; window.__game.act('clock', null); }
          const fnv = (h, n) => Math.imul(h ^ n, 16777619) >>> 0;
          const hashOf = (c) => { if (!c || !c.width) return 'none'; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x = fnv(fnv(2166136261, c.width), c.height); for (let i = 0; i < d.length; i++) x = fnv(x, d[i]); return x.toString(16); };
          return `${hashOf(sc.R.canvas)}/${hashOf(sc.R.nightEl)}`;
        });
        const h1 = await one(), h2 = await one();
        t.expect(h1 === h2, `Ch ${era} ${at} ${time} ${weather}: two renders of the frozen frame match (${h1} vs ${h2})`);
        hashes.push(`${era}/${at}/${time}/${weather}=${h1}`);
      }
      t.log(`scene fingerprint: ${hashes.join(' ')}`);
    },
  },
];
