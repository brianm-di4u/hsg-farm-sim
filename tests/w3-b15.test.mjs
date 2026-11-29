// W3-B15 (wave 3, WF-5 UI ecosystem).
// W5-S2-01: only the 5 retained pixel faces ship (the 3 retired display faces are gone with the 9 Simple-only ones), each
// preloaded at the weight it declares; the era display tokens, the bold hierarchy and the pixel wipe banner (W2-S2-02,
// fa8a753) are covered by art.test.mjs.
import { chapter } from './helpers.mjs';

const RETIRED = ['Jacquard 12', 'Jacquarda Bastarda 9', 'Micro 5'];
const SIMPLE_ONLY = ['IM Fell English', 'Playfair Display', 'Josefin Sans', 'Righteous', 'Outfit', 'Alegreya', 'Nunito Sans'];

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
];
