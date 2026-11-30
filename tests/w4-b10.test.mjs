// W4-B10 (wave 4, WF-3 materials_lighting).
// W3-S1-08: the composed character ramps (src/js/render/sprites.js) are checked against fixed OKLab steps, the same for
// every skin: SKINS[0..4] get a 0.10 shadow step and a visible highlight, SKINS[3..4] a warmer, longer umber key
// highlight, a skin too dark for EYE_INK gets a deeper eye ink (eyeInkFor), a near-black garment keeps an outline,
// shadow and base you can tell apart, and Sal wears a crisp white shirt (>= 42% L collar and cuffs) under the black vest.
// Mid and light garment colours keep their old ramps exactly.
// (W3-P-N04, the pxLight() cache key's `bands`, was built in 2854a3f; tests/w4-b09.test.mjs reads the key's bands.)
// Every check here is deterministic: pure colour maths, or a composed sprite from the fixed atlases.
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
];
