// W3-B15 (wave 3, WF-5 UI ecosystem).
// W5-S2-01: only the 5 retained pixel faces ship (the 3 retired display faces are gone with the 9 Simple-only ones), each
// preloaded at the weight it declares; the era display tokens, the bold hierarchy and the pixel wipe banner (W2-S2-02,
// fa8a753) are covered by art.test.mjs.
// W5-S2-02: every era frame's stretched centre bands are uniform (the Ch 1 hide stitches sit in the four 4x4 corners);
// the toast, #prompt, the Title notes and the dialogue Source toggle wear era pixel borders; the touch pad, knob and A/B
// buttons wear chamfered era frames with no clip-path.
import { chapter } from './helpers.mjs';

const RETIRED = ['Jacquard 12', 'Jacquarda Bastarda 9', 'Micro 5'];
const SIMPLE_ONLY = ['IM Fell English', 'Playfair Display', 'Josefin Sans', 'Righteous', 'Outfit', 'Alegreya', 'Nunito Sans'];
// Decode a CSS url("data:image/svg+xml,...") into an n x n RGBA grid and report its 9-slice centre bands.
const bands = (t, prop, slice) => t.page.evaluate(async ([prop, slice]) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(prop).trim();
  const src = v.slice(5, -2);
  const img = new Image();
  img.src = src;
  await img.decode();
  const n = img.naturalWidth, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, n, n).data, px = (x, y) => d.slice((y * n + x) * 4, (y * n + x) * 4 + 4).join(',');
  let bad = 0;
  for (let i = 0; i < n; i++) for (let k = slice + 1; k < n - slice; k++) { if (px(k, i) !== px(slice, i)) bad++; if (px(i, k) !== px(i, slice)) bad++; }
  const stitches = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (px(x, y) === '232,216,176,255') stitches.push(`${x},${y}`);
  return { n, bad, stitches, corner: px(0, 0), centre: px(n >> 1, n >> 1) };
}, [prop, slice]);

export const tests = [
  {
    name: 'W5-S2-01 only the 5 retained pixel faces ship, each loaded at its declared weight',
    async run(t) {
      await chapter(t, 1);
      await t.page.waitForFunction(() => document.fonts.status === 'loaded', null, { timeout: 10000 });
      const r = await t.page.evaluate(() => ({
        faces: [...document.fonts].map((f) => `${f.family.replace(/["']/g, '')} ${f.weight}`).sort(),
        status: [...document.fonts].map((f) => f.status),
        css: [...document.styleSheets].map((s) => { try { return [...s.cssRules].map((x) => x.cssText).join('\n'); } catch { return ''; } }).join('\n'),
      }));
      t.equal(r.faces.join(', '), 'DotGothic16 400, Jersey 10 400, Pixelify Sans 400 700, Silkscreen 400, Silkscreen 700, Vapors Pixel 400', `exactly the 5 retained families at their own weights (${r.faces.join(', ')})`);
      t.expect(r.status.every((s) => s === 'loaded'), `every bundled face is loaded at boot (${r.status.join(',')})`);
      for (const f of [...RETIRED, ...SIMPLE_ONLY]) t.expect(!r.css.includes(f), `${f} is named nowhere in the shipped CSS`);
    },
  },
  {
    name: 'W5-S2-02 uniform 9-slice bands, corner stitches, framed toast/prompt/notes/summary and chamfered touch frames',
    async run(t) {
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch);
        const f = await bands(t, '--px-frame', 4);
        t.equal(f.bad, 0, `Ch ${ch}: the era frame's stretched bands (x/y 4..7) are uniform (${f.bad} odd pixels)`);
        if (ch === 1) t.equal(f.stitches.join(' '), '2,2 9,2 2,9 9,9', `Ch 1 hide stitches sit only in the four corner slices (${f.stitches.join(' ')})`);
        for (const [prop, slice, n] of [['--px-oct', 6, 16], ['--px-oct-acc', 6, 16], ['--px-oct-pad', 11, 26]]) {
          const o = await bands(t, prop, slice);
          t.expect(o.n === n && o.bad === 0 && o.corner.endsWith(',0') && o.centre.split(',')[3] !== '0', `Ch ${ch}: ${prop} is a ${n}-unit chamfered frame with uniform bands, see-through corners and a filled middle (${JSON.stringify(o)})`);
        }
      }
      await chapter(t, 1);
      await t.game('act', 'toast', 'Frame check', 'good');
      await t.game('step', 1);
      const r = await t.page.evaluate(() => {
        const cs = (el) => getComputedStyle(el);
        const d = document.createElement('div');
        d.className = 'dialog';
        d.innerHTML = '<details><summary class="small">Source</summary>x</details>';
        document.getElementById('app').appendChild(d);
        const sum = cs(d.querySelector('summary')), sumBefore = getComputedStyle(d.querySelector('summary'), '::before').content;
        const out = {
          toast: [cs(document.querySelector('#toasts .toast')).borderImageSource.slice(0, 30), cs(document.querySelector('#toasts .toast')).boxShadow],
          prompt: cs(document.getElementById('prompt')).borderImageSource.slice(0, 30),
          summary: [sum.borderTopStyle, sum.borderTopWidth, sum.boxShadow, sumBefore],
          touch: ['#pad', '#pad .knob', '#btn-a', '#btn-b'].map((s) => { const c = cs(document.querySelector(s)); return [s, c.clipPath, c.borderImageSource.slice(0, 30), c.borderImageSlice]; }),
        };
        d.remove();
        return out;
      });
      t.expect(r.toast[0].startsWith('url("data:image/svg+xml') && /inset/.test(r.toast[1]), `the toast wears the era frame with an inner kind bar (${r.toast.join(' | ')})`);
      t.expect(r.prompt.startsWith('url("data:image/svg+xml'), `#prompt wears the era frame (${r.prompt})`);
      t.expect(r.summary[0] === 'solid' && r.summary[1] === '2px' && /2px 2px 0px/.test(r.summary[2]) && r.summary[3] === '"+ "', `a dialogue Source toggle has a stepped 2 px border, a pixel shadow and a + sign (${r.summary.join(' | ')})`);
      for (const [s, clip, img, slice] of r.touch) t.expect(clip === 'none' && img.startsWith('url("data:image/svg+xml') && /fill/.test(slice), `${s}: a chamfered era frame, no clip-path (${clip}, ${slice})`);
      await t.game('scene', 'title');
      await t.waitFrames(2);
      const note = await t.page.$eval('.title-note', (e) => { const c = getComputedStyle(e); return [c.borderTopStyle, c.borderTopWidth, c.borderTopColor, c.boxShadow, getComputedStyle(document.documentElement).getPropertyValue('--ui-border')]; });
      t.expect(note[0] === 'solid' && note[1] === '2px' && /0px 0px 0px 2px/.test(note[3]) && /4px 4px 0px 2px/.test(note[3]), `the Title note has a stepped 2 px era border, a dark ring and a pixel shadow (${note.join(' | ')})`);
      await t.shot('w3b15-title-notes');
    },
  },
  {
    name: 'W5-S2-02 touch controls, toast and prompt in play (visual check)',
    viewports: ['mobile'],
    async run(t) {
      await chapter(t, 1);
      await t.game('act', 'toast', 'Planted 3 radish seeds', 'good');
      await t.game('step', 2);
      await t.waitIdle();
      await t.shot('w3b15-touch-ch1');
      await chapter(t, 4);
      await t.game('act', 'toast', 'Not enough energy', 'warn');
      await t.game('step', 2);
      await t.waitIdle();
      await t.shot('w3b15-touch-ch4');
      t.expect(await t.page.$eval('#touch', (e) => !e.hidden), 'the touch controls show on a phone');
    },
  },
];
