// W4-B21 (wave 4, WF-6 feel_sensory_ui), items W6-S2-11, W6-S4-17 and W6-S6-11. All three were built by earlier
// batches; these tests pin what the WF-6 findings asked for as a player sees it:
// W6-S4-17: the Ch 1 hide stitches sit in the four unstretched corner slices of the era 9-slice (W3-B15 36f0b3d), so
//   the rendered frame of a screen panel and a HUD box shows no stitch-coloured pixel along its stretched top or left
//   band, and those bands are uniform (tests/w3-b15 checks the SVG itself; this checks the pixels on screen, so a slice
//   or width change in main.css fails too).
// W6-S6-11: with storage blocked the Title says so once, in its note; no toast is raised at boot, then or later (W3-B07
//   c28dfbe; tests/w3-b07 pins the lane at z-index 25 above the Title). Over an open screen a toast is drawn above the
//   panel, in the top lane, and never over a control below the panel head (footers, content rows).
// W6-S2-11: the panel and toast entrances (W5-S4-02/W5-S4-05) move only translate and opacity, and the game's own
//   Motion setting governs them like the system one: Reduced stops them with no system preference (the panel is at
//   its final place the moment it opens), Full keeps them under a system reduce. The nameplate on every pick and the
//   one ui_hotbar tick per Q/R/wheel change are pinned by tests/w4-b18 and tests/w4-b15.
// Nothing here is random (seed 7) and every wait is on state (the open screen, running animations, html classes),
// never on time (rulings 9 and 13).
import path from 'node:path';
import { chapter } from './helpers.mjs';

const STITCH = [232, 216, 176];

// Screenshot a rectangle of the page (CSS px at DPR 1) and decode it in the page into rows of [r, g, b].
async function grab(t, clip) {
  const buf = await t.page.screenshot({ clip });
  return t.page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, rows = [];
    for (let y = 0; y < c.height; y++) { const r = []; for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; r.push([d[i], d[i + 1], d[i + 2]]); } rows.push(r); }
    return rows;
  }, buf.toString('base64'));
}
const near = (a, b, k = 3) => Math.abs(a[0] - b[0]) <= k && Math.abs(a[1] - b[1]) <= k && Math.abs(a[2] - b[2]) <= k;

// The 8 px era frame around a box: where its stitch-coloured pixels are, and whether the stretched top and left bands
// (between the 8 px corners) are uniform along their length.
async function frameReport(t, sel) {
  const r = await t.page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.ceil(b.left), y: Math.ceil(b.top), w: Math.floor(b.right) - Math.ceil(b.left), h: Math.floor(b.bottom) - Math.ceil(b.top), bw: getComputedStyle(e).borderTopWidth }; }, sel);
  if (!r) return null;
  // The top 120 px at most; when the whole box fits, its bottom corners are corners too.
  const full = r.h <= 120;
  const px = await grab(t, { x: r.x, y: r.y, width: r.w, height: full ? r.h : 120 });
  const H = px.length, Wd = px[0].length, B = 8, yEnd = full ? H - B : H;
  const stitches = [];
  let odd = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
    const inRing = y < B || x < B || x >= Wd - B || (full && y >= H - B);
    if (inRing && near(px[y][x], STITCH)) stitches.push([x, y]);
  }
  for (let y = 0; y < B; y++) for (let x = B; x < Wd - B; x++) if (!near(px[y][x], px[y][B], 2)) odd++;
  for (let x = 0; x < B; x++) for (let y = B; y < yEnd; y++) if (!near(px[y][x], px[B][x], 2)) odd++;
  const inCorner = ([x, y]) => (x < B || x >= Wd - B) && (y < B || (full && y >= H - B));
  return { box: r, n: stitches.length, outside: stitches.filter((s) => !inCorner(s)).slice(0, 6), corners: new Set(stitches.filter(([x, y]) => inCorner([x, y]) && y < B).map(([x]) => (x < B ? 'L' : 'R'))).size, odd };
}

const openScreen = async (t, name) => {
  await t.page.waitForFunction(() => !document.querySelector('#app > .screen.out'), null, { timeout: 5000 });
  await t.game('scene', name);
  await t.page.waitForSelector('#screen:not([hidden]) > *');
};
const setMotion = async (t, arg) => {
  await openScreen(t, 'settings');
  await t.page.click(`[data-act="motion"][data-arg="${arg}"]`);
  await t.page.waitForFunction((arg) => window.__game.getState().settings.motion === arg, arg, { timeout: 5000 });
  await t.game('act', 'closeAll');
};
// What moves the moment a screen opens and a toast appears.
const entrance = async (t, name) => {
  await t.page.waitForFunction(() => !document.querySelector('#app > .screen.out'), null, { timeout: 5000 });
  const o = await t.page.evaluate((name) => {
    window.__game.scene(name);
    const s = document.getElementById('screen'), p = s.firstElementChild, b = p.getBoundingClientRect();
    return { screen: s.getAnimations().map((a) => a.animationName), panel: p.getAnimations().map((a) => a.animationName), top0: b.top };
  }, name);
  await t.waitForAnimations();
  o.top1 = await t.page.evaluate(() => document.getElementById('screen').firstElementChild.getBoundingClientRect().top);
  o.toast = await t.page.evaluate(() => { window.__game.act('toast', 'Entrance check'); const e = [...document.querySelectorAll('#toasts .toast')].pop(); return e.getAnimations().map((a) => a.animationName); });
  await t.game('act', 'closeAll');
  await t.page.waitForFunction(() => !document.querySelector('#app > .screen.out') && !document.querySelector('#toasts .toast'), null, { timeout: 8000 });
  return o;
};

export const tests = [
  {
    name: 'W6-S4-17 the rendered Ch 1 frame keeps its hide stitches in the corners: uniform stretched bands on a screen panel and a HUD box',
    viewports: ['desktop'],
    async run(t) {
      await chapter(t, 1);
      await t.waitForStable();
      const hud = await frameReport(t, '#hud .panel-s');
      t.expect(hud && hud.box.bw === '8px', `the HUD box wears the 8 px era frame (${hud && hud.box.bw})`);
      t.expect(hud && hud.n >= 4 && hud.outside.length === 0 && hud.corners === 2, `HUD box: stitch pixels only in the top corners (${JSON.stringify(hud && { n: hud.n, outside: hud.outside, corners: hud.corners })})`);
      t.equal(hud && hud.odd, 0, 'HUD box: the stretched top and left bands are uniform');
      await openScreen(t, 'settings');
      await t.waitForAnimations();
      const pan = await frameReport(t, '#screen .panel');
      t.expect(pan && pan.box.bw === '8px', `the panel wears the 8 px era frame (${pan && pan.box.bw})`);
      t.expect(pan && pan.n >= 4 && pan.outside.length === 0 && pan.corners === 2, `panel: stitch pixels only in the top corners (${JSON.stringify(pan && { n: pan.n, outside: pan.outside, corners: pan.corners })})`);
      t.equal(pan && pan.odd, 0, 'panel: the stretched top and left bands are uniform');
      const b = pan.box;
      await t.page.screenshot({ path: path.join(t.shotDir, 'w4b21-ch1-panel-corner.png'), clip: { x: b.x, y: b.y, width: 96, height: 48 } });
      await t.shot('w4b21-ch1-settings');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W6-S6-11 storage blocked: the Title says so once, in its note, and no toast is raised at boot or after the fonts load',
    initScript: () => {
      const no = () => { throw new Error('storage blocked'); };
      Object.defineProperty(window, 'localStorage', { get: no, configurable: true });
      // Counts every node added to #toasts from the first parse on (before the game's own script runs).
      window.__b21Toasts = 0;
      new MutationObserver((ms) => { for (const m of ms) if (m.target.id === 'toasts') window.__b21Toasts += m.addedNodes.length; }).observe(document, { childList: true, subtree: true });
    },
    async run(t) {
      await t.page.waitForFunction(() => window.__game.getState().modal === 'title' && window.__game.isIdle() && document.fonts.status === 'loaded', null, { timeout: 10000 });
      await t.waitForStable();
      const r = await t.page.evaluate(() => {
        const says = (e) => /unavailable|Storage is blocked/i.test(e.textContent);
        return {
          notes: [...document.querySelectorAll('.title-note')].filter(says).length,
          anywhere: [...document.querySelectorAll('#screen *')].filter((e) => !e.children.length && says(e)).length,
          toasts: document.querySelectorAll('#toasts .toast').length, added: window.__b21Toasts, log: window.__game.getState().toasts,
        };
      });
      t.equal((await t.state()).storageOK, false, 'storage detected as blocked');
      t.equal(r.notes, 1, 'one Title note says saving is unavailable');
      t.equal(r.anywhere, 1, 'and it is said once on the Title');
      t.expect(r.toasts === 0 && r.added === 0 && !r.log.some((x) => /unavailable|blocked/i.test(x)), `no toast was raised at boot (${JSON.stringify(r)})`);
      await t.shot('w4b21-storage-blocked-title');
    },
  },
  {
    name: 'W6-S6-11 over an open screen a toast is drawn above the panel in the top lane and covers no control below the panel head',
    async run(t) {
      await chapter(t, 1);
      const covered = [];
      for (const name of ['inventory', 'settings', 'shop', 'pause']) {
        await openScreen(t, name);
        await t.waitForAnimations();
        await t.game('act', 'toast', 'You shipped 12 Corn for $240 tonight, the market was kind.', 'good');
        await t.waitForAnimations();
        const r = await t.page.evaluate(() => {
          const z = (e) => +getComputedStyle(e).zIndex || 0;
          const tb = document.querySelector('#toasts .toast').getBoundingClientRect(), s = document.getElementById('screen');
          const head = s.querySelector('.panel-head'), hb = head && head.getBoundingClientRect();
          const hit = (b) => b.width && b.top < tb.bottom && tb.top < b.bottom && b.left < tb.right && tb.left < b.right;
          const ctl = [...s.querySelectorAll('button, [data-act], input, select')].filter((e) => hit(e.getBoundingClientRect()));
          return { above: z(document.getElementById('toasts')) > z(s), top: Math.round(tb.top), bottom: Math.round(tb.bottom), vh: innerHeight,
            below: ctl.filter((e) => !(head && head.contains(e))).map((e) => e.dataset.act || e.tagName), inHead: ctl.filter((e) => head && head.contains(e)).map((e) => e.dataset.act || e.tagName), headBottom: hb ? Math.round(hb.bottom) : null };
        });
        t.expect(r.above, `${name}: the toast lane is stacked above the screen`);
        t.expect(r.top <= 40 && r.bottom < r.vh / 2, `${name}: the toast sits in the top lane (${r.top}-${r.bottom})`);
        t.equal(r.below.join(','), '', `${name}: no control below the panel head is under the toast`);
        if (r.inHead.length) covered.push(`${name}: ${r.inHead.join(',')}`);
        await t.shot(`w4b21-toast-over-${name}`, { animations: true });
        await t.game('act', 'closeAll');
        await t.page.waitForFunction(() => !document.querySelector('#toasts .toast'), null, { timeout: 8000 });
      }
      t.log(`panel-head controls under the toast while it shows (WF-5 contract top lane): ${covered.join('; ') || 'none'}`);
    },
  },
  {
    name: 'W6-S2-11 panel and toast entrances move only translate and opacity; Motion: Reduced stops them with no system preference',
    async run(t) {
      await chapter(t, 3);
      const kf = await t.page.evaluate(() => Object.fromEntries([...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => /^(t-in|t-out|t-bump|scr-in|scr-out|rise8|rise10)$/.test(r.name))
        .map((r) => [r.name, [...new Set([...r.cssRules].flatMap((k) => [...k.style]))].join(' ')])));
      t.equal(Object.keys(kf).sort().join(' '), 'rise10 rise8 scr-in scr-out t-bump t-in t-out', 'all seven entrance and exit keyframes are present');
      for (const [n, props] of Object.entries(kf)) t.expect(props.split(' ').every((p) => p === 'translate' || p === 'opacity'), `${n} moves only translate/opacity (${props})`);
      let o = await entrance(t, 'inventory');
      t.expect(o.screen.includes('scr-in') && o.panel.includes('rise8') && o.toast.includes('t-in'), `Follow system, no preference: the screen fades in, the panel settles and the toast drops in (${JSON.stringify(o)})`);
      await setMotion(t, 'reduced');
      t.expect(await t.page.evaluate(() => document.documentElement.classList.contains('rm')), 'Reduced sets html.rm');
      o = await entrance(t, 'inventory');
      t.expect(!o.screen.length && !o.panel.length && !o.toast.length, `Reduced: nothing moves on open or on a toast (${JSON.stringify(o)})`);
      t.equal(o.top0, o.top1, 'Reduced: the panel is at its final place the moment it opens');
      await setMotion(t, 'auto');
    },
  },
  {
    name: 'W6-S2-11 system reduce: the entrances stop under Follow system, and Motion: Full brings them back',
    reducedMotion: true,
    async run(t) {
      await chapter(t, 3);
      let o = await entrance(t, 'inventory');
      t.expect(!o.screen.length && !o.panel.length && !o.toast.length && o.top0 === o.top1, `Follow system under reduce: nothing moves (${JSON.stringify(o)})`);
      await setMotion(t, 'full');
      o = await entrance(t, 'inventory');
      t.expect(o.screen.includes('scr-in') && o.panel.includes('rise8') && o.toast.includes('t-in'), `Full: the entrances play under the system rule (${JSON.stringify(o)})`);
      await setMotion(t, 'auto');
    },
  },
];
