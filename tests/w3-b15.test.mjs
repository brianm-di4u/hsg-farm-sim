// W3-B15 (wave 3, WF-5 UI ecosystem).
// W5-S2-01: only the 5 retained pixel faces ship (the 3 retired display faces are gone with the 9 Simple-only ones), each
// preloaded at the weight it declares; the era display tokens, the bold hierarchy and the pixel wipe banner (W2-S2-02,
// fa8a753) are covered by art.test.mjs.
// W5-S2-02: every era frame's stretched centre bands are uniform (the Ch 1 hide stitches sit in the four 4x4 corners);
// the toast, #prompt, the Title notes and the dialogue Source toggle wear era pixel borders; the touch pad, knob and A/B
// buttons wear chamfered era frames with no clip-path.
// W5-S2-03: the HUD and the Morning Summary show 12x12 pixel weather icons beside the word (no emoji); the Pack satchel's
// leather reads >= 4.5:1 on the Ch 1/4/6 dark panels; an open in-game screen dims #hud to 0.45 and takes its pointer.
// W5-S2-04: --sem-* tokens follow each chapter's panel polarity (>= 3:1 on the panel) and colour the toast kinds and the
// low-energy stripes beside their glyphs; .btn, .tab, .tag and .kbd each have their own chrome. The AAA body.hc tokens and
// frames, the toast icons and the low-energy '!' are W3-B08's (a11y.test.mjs).
import { chapter } from './helpers.mjs';

const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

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
  {
    name: 'W5-S2-03 pixel weather icons, a brighter Pack satchel and the HUD dimmed behind screens',
    async run(t) {
      await chapter(t, 2);
      const EMOJI = /[\u2600-\u27BF]|[\u{1F300}-\u{1FAFF}]/u;
      for (const [w, word] of [['clear', 'Clear'], ['rain', 'Rain'], ['snow', 'Snow'], ['fog', 'Fog']]) {
        await t.page.evaluate((w) => { window.__vovApp.gm.S.weather = w; }, w);
        await t.game('step', 1);
        const r = await t.page.evaluate(async () => {
          const el = document.getElementById('h-wx'), img = el.querySelector('img.wx-ic');
          if (img) await img.decode().catch(() => {});
          return { text: el.textContent, src: img && img.src.slice(0, 26), nw: img && img.naturalWidth, nh: img && img.naturalHeight, w: img && img.getBoundingClientRect().width, alt: img && img.alt };
        });
        t.expect(/^data:image\/svg\+xml,%3Csvg/.test(r.src || '') && r.nw === 12 && r.nh === 12 && r.w === 12 && r.alt === '', `${w}: a 12x12 pixel SVG icon (${JSON.stringify(r)})`);
        t.expect(r.text === word && !EMOJI.test(r.text), `${w}: the word "${word}" stays, with no emoji (${r.text})`);
      }
      await t.game('setState', { summary: { date: 'Spring 2, 1871', shipped: [], total: 0, rent: 0, wilted: 0 } });
      await t.page.evaluate(() => { window.__vovApp.gm.S.weather = 'rain'; window.__game.scene('summary'); });
      await t.waitIdle();
      const sum = await t.page.evaluate(() => { const p = [...document.querySelectorAll('#screen p')].find((e) => /Weather today/.test(e.textContent)); return p && { text: p.textContent, icon: !!p.querySelector('img.wx-ic') }; });
      t.expect(sum && sum.icon && /Weather today: Rain \(crops are watered\)\./.test(sum.text) && !EMOJI.test(sum.text), `the Morning Summary shows the icon and the word (${JSON.stringify(sum)})`);
      await t.game('act', 'closeAll');
      // The satchel: its main leather colour against each dark panel (and HC's).
      for (const ch of [1, 4, 6]) {
        await chapter(t, ch);
        const s = await t.page.evaluate(() => {
          const b = document.querySelector('.hbtn[data-arg="inventory"]'), v = getComputedStyle(b).getPropertyValue('--ic');
          const svg = decodeURIComponent(v.slice(v.indexOf(',') + 1, v.lastIndexOf('"')));
          const n = {};
          for (const m of svg.matchAll(/fill="(#[0-9a-f]{6})"/gi)) n[m[1].toLowerCase()] = (n[m[1].toLowerCase()] || 0) + 1;
          return { n, bg: getComputedStyle(document.documentElement).getPropertyValue('--ui-bg').trim() };
        });
        const body = Object.entries(s.n).filter(([c]) => c !== '#2e1c10').sort((a, b) => b[1] - a[1])[0][0];
        t.expect(ratio(body, s.bg) >= 4.5, `Ch ${ch}: the satchel leather ${body} reads ${ratio(body, s.bg).toFixed(2)}:1 on ${s.bg}`);
        t.expect(ratio(body, '#0A0C0F') >= 4.5, `Ch ${ch}: and on the high-contrast panel`);
      }
      // An open screen dims the HUD and takes its pointer; closing restores it; the Title never dims.
      await chapter(t, 3);
      const hud = () => t.page.evaluate(() => { const c = getComputedStyle(document.getElementById('hud')); return [c.opacity, c.pointerEvents, document.body.classList.contains('modal-open')]; });
      t.equal((await hud()).join(), '1,none,false', 'in play the HUD is at full strength');
      await t.game('scene', 'inventory');
      t.equal((await hud()).join(), '0.45,none,true', 'behind the Pack the HUD sits at 0.45');
      t.equal(await t.page.evaluate(() => [...document.querySelectorAll('#hud > *')].map((e) => getComputedStyle(e).pointerEvents).join()), 'none,none,none', 'and none of its panels takes the pointer');
      await t.shot('w3b15-hud-dim');
      await t.game('act', 'closeAll');
      t.equal((await hud()).join(), '1,none,false', 'closing the screen restores it');
      t.equal(await t.page.evaluate(() => getComputedStyle(document.querySelector('#hud > *')).pointerEvents), 'auto', 'and its panels take the pointer again');
      await t.game('scene', 'title');
      t.equal(await t.page.evaluate(() => document.body.classList.contains('modal-open')), false, 'the Title is not dimmed as a modal');
    },
  },
  {
    name: 'W5-S2-04 semantic tokens by panel polarity, toast and low-energy colours, and distinct btn/tab/tag/kbd chrome',
    async run(t) {
      const DARK = { opportunity: '#F4C542', positive: '#7EE88A', thermal: '#58E0FF', warning: '#F2A541', danger: '#FF6B5A' };
      const LIGHT = { opportunity: '#8A5A00', positive: '#1E6B2E', thermal: '#0F5D7A', warning: '#9A4D00', danger: '#B42318' };
      const tok = () => t.page.evaluate(() => { const cs = getComputedStyle(document.documentElement); return { bg: cs.getPropertyValue('--ui-bg').trim(), sem: Object.fromEntries(['opportunity', 'positive', 'thermal', 'warning', 'danger'].map((k) => [k, cs.getPropertyValue('--sem-' + k).trim()])) }; });
      for (let ch = 1; ch <= 6; ch++) {
        await chapter(t, ch);
        const r = await tok(), want = [1, 4, 6].includes(ch) ? DARK : LIGHT;
        t.equal(JSON.stringify(r.sem), JSON.stringify(want), `Ch ${ch}: the ${[1, 4, 6].includes(ch) ? 'dark' : 'light'}-panel semantic set`);
        const low = Object.entries(r.sem).filter(([, c]) => ratio(c, r.bg) < 3).map(([k, c]) => `${k} ${ratio(c, r.bg).toFixed(2)}`);
        t.equal(low.length, 0, `Ch ${ch}: every semantic colour reads >= 3:1 on the panel ${r.bg} (${low.join(', ')})`);
      }
      // Toast kinds and the low-energy stripes use the tokens (Ch 4, a dark panel).
      await chapter(t, 4);
      const rgb = (h) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
      for (const [kind, k] of [['good', 'positive'], ['warn', 'warning'], ['quest', 'opportunity']]) {
        await t.game('act', 'toast', `Kind ${kind}`, kind);
        await t.game('step', 1);
        const s = await t.page.evaluate((txt) => { const e = [...document.querySelectorAll('#toasts .toast')].find((x) => x.textContent.includes(txt)); return e && { bar: getComputedStyle(e).boxShadow, icon: getComputedStyle(e, '::before').content }; }, `Kind ${kind}`);
        t.expect(s && s.bar.includes(rgb(DARK[k])) && s.icon !== 'none', `a ${kind} toast's bar is --sem-${k} beside its icon (${JSON.stringify(s)})`);
      }
      await t.page.evaluate(() => { window.__vovApp.gm.S.energy = 8; });
      await t.game('step', 1);
      const stripe = await t.page.evaluate(() => getComputedStyle(document.querySelector('.h-energy.low .bar i')).backgroundImage);
      t.expect(stripe.includes(rgb(DARK.danger)) && /repeating-linear-gradient/.test(stripe), `low energy is striped in --sem-danger (${stripe.slice(0, 90)})`);
      // Chrome: the Help screen holds buttons, a Legend tag and key caps; the Journal holds tabs.
      await t.game('scene', 'help');
      await t.waitIdle();
      const look = (sel, pseudo) => t.page.evaluate(([sel, pseudo]) => { document.activeElement?.blur(); const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e, pseudo); return { shadow: c.boxShadow, bg: c.backgroundColor, color: c.color, border: c.borderTopWidth, content: c.content, w: c.width }; }, [sel, pseudo || null]);
      const btn = await look('#screen .btn:not([disabled])'), tag = await look('#screen .tag'), kbd = await look('#screen .kbd');
      const fg = await t.page.evaluate(() => getComputedStyle(document.querySelector('#screen .panel')).color);
      t.expect(btn && /0px 2px 0px/.test(btn.shadow.replace(/inset[^,]*(,|$)/g, '')), `.btn is raised: a bevel and a 2 px ledge (${btn && btn.shadow})`);
      t.expect(tag && tag.bg === fg && tag.shadow === 'none' && tag.border === '2px', `.tag is a filled flat badge in the text colour (${JSON.stringify(tag)})`);
      t.expect(kbd && /inset/.test(kbd.shadow) && !/0px 2px 0px/.test(kbd.shadow.replace(/inset[^,]*(,|$)/g, '')) && kbd.bg !== 'rgba(0, 0, 0, 0)', `.kbd is a recessed keycap (${JSON.stringify(kbd)})`);
      await t.shot('w3b15-chrome-help');
      await t.game('act', 'closeAll');
      await t.game('scene', 'journal');
      await t.waitIdle();
      const tab = await look('#screen .tab'), notch = await look('#screen .tab', '::after');
      t.expect(tab && !/0px 2px 0px/.test(tab.shadow.replace(/inset[^,]*(,|$)/g, '')) && notch && notch.content === '""' && notch.w === '6px', `.tab is a flat folder tab with a notched corner (${JSON.stringify({ tab, notch })})`);
      t.expect(new Set([btn.shadow, tag.shadow, kbd.shadow, tab.shadow]).size === 4, 'the four chrome roles are all different');
      await t.shot('w3b15-chrome-tabs');
    },
  },
];
