// W4-B12 (wave 4, WF-4 animation craft).
// W4-P-N05: background ambient animation (townsfolk, rain/snow, water glints, fog) runs on the sim's pausable world
//   clock (gm.anim.tick, W4-S2-04), so it holds still behind a modal and while paused, however often the modal
//   re-renders the scene, and resumes after; act('clock', ms) (R.clockAt) still pins it for deterministic captures.
// W4-S1-05: every held tool sits in the drawn fists (CHAR_RIG.handSocket on the native sheets, CHAR_RIG.fallbackSocket
//   on the Blender-px cells), held by its handle (TOOL_GRIP), and stays at least 4 art px clear of a tall hat.
import { chapter, freeField } from './helpers.mjs';

// The chapters whose native sheet ships (W3-B18: 1-3; W4-B27: 4-6, one chapter at a time).
const NATIVE = [1, 2, 3, 4, 5, 6];
// The shipped Ch 4-6 stewards' headwear the hat-clearance check measures on the native rig (June Vale, Ch 5, wears none).
const NATIVE_HATS = [[4, 'fedora'], [6, 'cap']];

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });
// The whole scene canvas, hashed (FNV-1a over its pixels), plus the ambient state the frame drew from.
const frame = (t) => t.page.evaluate(() => {
  const R = window.__vovScene.R, d = R.canvas.getContext('2d').getImageData(0, 0, R.canvas.width, R.canvas.height).data;
  let h = 2166136261;
  for (let i = 0; i < d.length; i += 4) { h ^= d[i] | (d[i + 1] << 8) | (d[i + 2] << 16); h = Math.imul(h, 16777619) >>> 0; }
  return { hash: h, frames: R.frames, tnow: R.tnow, anim: window.__vovApp.gm.anim.tick, folk: (R.folk ? R.folk.list : []).map((w) => +w.x.toFixed(3)).join(','), modal: window.__vovApp.ui.modal };
});
// Wait (on state, never on time) until the running game's world clock has moved on by n ticks.
const waitTicks = (t, n) => t.page.evaluate((n) => window.__vovApp.gm.anim.tick, n).then((a0) =>
  t.page.waitForFunction(([a0, n]) => window.__vovApp.gm.anim.tick >= a0 + n, [a0, n], { timeout: 10000 }));
// Wait until the scene has been drawn at least n more times.
const waitDraws = (t, n) => t.page.evaluate(() => window.__vovScene.R.frames).then((f0) =>
  t.page.waitForFunction(([f0, n]) => window.__vovScene.R.frames >= f0 + n, [f0, n], { timeout: 10000 }));

export const tests = [
  {
    name: 'W4-P-N05 townsfolk, rain/snow, water and fog hold still behind a modal and while paused, resume after, and R.clockAt still pins them',
    viewports: ['desktop'],
    async run(t) {
      for (const weather of ['rain', 'snow', 'fog']) {
        // Ch 3 at the bridge: the creek's glints, the Central Avenue passers-by and the weather all in view (fog at 07:00).
        await chapter(t, 3, { at: 'bridge', time: weather === 'fog' ? 420 : 700, weather }); // 07:00 fog is at full strength
        await waitArt(t);
        await t.game('act', 'clock', null);
        await t.game('resume');
        await waitTicks(t, 3);
        const run0 = await frame(t);
        await waitTicks(t, 20);
        const run1 = await frame(t);
        t.expect(run0.folk.length > 0, `${weather}: passers-by are on screen (${run0.folk})`);
        t.expect(run1.hash !== run0.hash && run1.folk !== run0.folk, `${weather}: the running scene animates (${run0.anim} -> ${run1.anim})`);

        // A modal: every UI click re-renders the scene behind it (app.dirty), and nothing in it moves.
        await t.game('scene', 'inventory'); // opens the Pack and draws the scene once behind it
        const m0 = await frame(t);
        for (let i = 0; i < 6; i++) {
          await t.page.evaluate(() => { window.__vovApp.dirty = true; });
          await waitDraws(t, 1);
        }
        // and real clicks on the open Pack (pick a slot, drop it on another, pick it back)
        for (const i of [2, 3, 2]) await t.page.click('#screen [data-act="slot"][data-arg="' + i + '"]');
        await t.page.evaluate(() => { window.__vovApp.dirty = true; });
        await waitDraws(t, 1);
        const m1 = await frame(t);
        t.expect(m1.modal, `${weather}: a modal is open (${m1.modal})`);
        t.expect(m1.frames >= m0.frames + 6, `${weather}: the scene re-rendered behind the modal (${m1.frames - m0.frames} draws)`);
        t.equal(m1.tnow, m0.tnow, `${weather}: the world clock holds behind the modal`);
        t.equal(m1.folk, m0.folk, `${weather}: passers-by hold their places behind the modal`);
        t.equal(m1.hash, m0.hash, `${weather}: the scene behind the modal is pixel-identical across re-renders`);
        await t.game('act', 'closeAll');

        // Paused (no modal): the scene draws every frame and stays pixel-identical.
        await t.game('pause');
        await waitDraws(t, 2);
        const p0 = await frame(t);
        await waitDraws(t, 12);
        const p1 = await frame(t);
        t.expect(p1.frames >= p0.frames + 12, `${weather}: the paused scene keeps drawing (${p1.frames - p0.frames} draws)`);
        t.equal([p1.tnow, p1.folk, p1.hash], [p0.tnow, p0.folk, p0.hash], `${weather}: the paused scene is pixel-identical frame to frame`);

        // Resumed: it moves on again.
        await t.game('resume');
        await waitTicks(t, 20);
        const r1 = await frame(t);
        t.expect(r1.tnow > p1.tnow && r1.folk !== p1.folk && r1.hash !== p1.hash, `${weather}: the scene resumes after the pause (${p1.anim} -> ${r1.anim})`);

        // R.clockAt pins the clock for captures: the same pinned time draws the same frame, another time another.
        // The ambient steam and smoke are live particles drawn from Math.random (not part of this item), so each
        // capture starts from an empty pool and a seeded Math.random (ruling 9).
        await t.game('pause');
        const pinned = (ms) => t.page.evaluate((ms) => {
          let x = 12345; const rnd = Math.random;
          Math.random = () => { x = (x + 0x6D2B79F5) | 0; let r = Math.imul(x ^ (x >>> 15), 1 | x); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
          try { window.__vovScene.clearFx(); window.__game.act('clock', ms); } finally { Math.random = rnd; }
        }, ms).then(() => frame(t));
        const c1 = await pinned(40000);
        const c2 = await pinned(47000);
        const c3 = await pinned(40000);
        t.equal([c1.tnow, c2.tnow], [40000, 47000], `${weather}: act('clock') sets the animation time`);
        t.expect(c2.hash !== c1.hash && c2.folk !== c1.folk, `${weather}: another pinned time draws another frame`);
        t.equal([c3.hash, c3.folk], [c1.hash, c1.folk], `${weather}: the same pinned time draws the same frame`);
        await t.game('act', 'clock', null);
      }
      await t.shot('w4-b12-ambient-fog-paused');
    },
  },
  {
    name: 'W4-S1-05 every held tool is drawn at its CHAR_RIG socket (native and Blender-px rigs, all four facings, strike, pour, sweep and the Ch 5-6 tiller)',
    viewports: ['desktop'],
    async run(t) {
      // ch: [[state, tool, len, imp]...]. A chapter whose sheet ships draws the native rig (NATIVE); the Blender-px rig is
      // checked on Ch 4 with its sheet taken out of the manifest for the run (W4-B27 ships chars-ch4..6).
      const plan = { 1: [['ACT_STRIKE', 'hoe', 15, 3], ['ACT_STRIKE', 'axe', 17, 4], ['ACT_POUR', 'jug', 15, 2], ['ACT_SWEEP', 'scythe', 14, 2]],
        4: [['ACT_STRIKE', 'hoe', 15, 3], ['ACT_STRIKE', 'pick', 17, 4], ['ACT_POUR', 'jug', 15, 2], ['ACT_SWEEP', 'scythe', 14, 2]],
        5: [['ACT_TILLER', 'hoe', 17, 3], ['ACT_STRIKE', 'axe', 17, 4]] };
      for (const [ch, hide] of [[1, false], [4, false], [5, false], [4, true]]) {
        await chapter(t, ch);
        await waitArt(t);
        const [f] = await freeField(t);
        await t.game('act', 'teleport', f.x, f.y, 'down');
        const out = await t.page.evaluate(([specs, hide]) => {
          const app = window.__vovApp, sc = window.__vovScene, R = sc.R, A = app.gm.anim, S = app.gm.S, TK = sc.TICK_MS, T = 300000, bad = [], seen = new Set();
          const man = ART_MANIFEST_PX['32'], key = 'chars-ch' + S.ch, rec = man[key];
          if (hide) delete man[key];
          let drawn = 0, nat = null;
          window.__game.act('clock', T);
          for (const face of ['down', 'up', 'left', 'right']) for (const [st, tool, len, imp] of specs) {
            S.player.face = face;
            for (let k = 0; k <= len; k++) {
              Object.assign(A, { st, tool, len, imp, t0: A.tick - k }); R.useBeat = imp * TK; R.useT = T - k * TK - 1; R.feel = []; R.lastTool = null;
              window.__game.act('render');
              if (!R.lastAct.tool) continue;
              drawn++; nat = R.nat;
              const rig = R.nat ? sc.CHAR_RIG.handSocket : sc.CHAR_RIG.fallbackSocket, prof = R.lastAct.prof, L = R.lastTool;
              // a strike's body is back on its idle cell for the two recovery beats (use5-6)
              const keys = prof === 'strike' && !/^use[0-4]$/.test(R.lastAct.frame) ? ['use5', 'use6'] : [R.lastAct.frame];
              const ok = L && L.sock && keys.some((key) => { const s = rig[face][prof][key]; return s && L.hx === s.hx && L.hy === s.hy && L.deg === s.angleDeg; });
              seen.add(face + ':' + prof);
              if (!ok) bad.push(`${face} ${prof} ${tool} ${R.lastAct.frame}: ${JSON.stringify(L)}`);
            }
          }
          window.__game.act('clock', null);
          if (hide && rec) man[key] = rec;
          return { bad, drawn, nat, seen: [...seen] };
        }, [plan[ch], hide]);
        const nat = !hide && NATIVE.includes(ch);
        t.expect(out.drawn >= 40, `Ch ${ch}${hide ? ' (sheet hidden)' : ''}: tool frames drawn (${out.drawn})`);
        t.equal(out.nat, nat, `Ch ${ch}${hide ? ' (sheet hidden)' : ''} draws the ${nat ? 'native' : 'Blender-px'} rig`);
        t.equal(out.bad.length, 0, `Ch ${ch}: every held tool sits on its socket (${out.bad.slice(0, 6).join(' | ')})`);
        t.expect(out.seen.length === 4 * new Set(plan[ch].map((p) => p[0])).size, `Ch ${ch}: all four facings for each profile (${out.seen.join(' ')})`);
      }
      // The hoe and the tiller are held by the handle (TOOL_GRIP), never by the blade or the machine.
      const grip = await t.page.evaluate(() => {
        const sc = window.__vovScene, out = {};
        for (const id of ['hoe', 'axe', 'pick', 'scythe', 'tiller', 'jug']) {
          const ic = sc.PA.iconSprite(id, 32), c = document.createElement('canvas'); c.width = ic.naturalWidth || ic.width; c.height = ic.naturalHeight || ic.height;
          const g = c.getContext('2d'); g.drawImage(ic, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, [gx, gy] = sc.TOOL_GRIP[id];
          let far = 0, n = 0;
          for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 128) { n++; if (Math.hypot(x - gx, y - gy) > 16) far++; }
          out[id] = { solid: d[(gy * c.width + gx) * 4 + 3] > 128, farShare: +(far / n).toFixed(2) };
        }
        return out;
      });
      for (const [id, g] of Object.entries(grip)) t.expect(g.solid, `${id}: the grip pixel is on the tool (${JSON.stringify(g)})`);
      // most of the hoe (its blade) and the tiller (its machine) lie far from the hands
      t.expect(grip.hoe.farShare >= 0.4 && grip.tiller.farShare >= 0.4, `the hoe and the tiller are held at the handle end (${grip.hoe.farShare}, ${grip.tiller.farShare} of their pixels > 16 px from the grip)`);
      // The tiller is pushed two-handed at the waist on both rigs.
      const til = await t.page.evaluate(() => { const r = window.__vovScene.CHAR_RIG, o = []; for (const rig of ['handSocket', 'fallbackSocket']) for (const f of ['down', 'up', 'left', 'right']) for (const s of Object.values(r[rig][f].tiller)) o.push([rig, f, s.hx, s.hy]); return o; });
      t.expect(til.length === 24 && til.every(([, f, hx, hy]) => hy >= -20 && hy <= -12 && (f === 'left' || f === 'right' || Math.abs(hx) <= 1)), `tiller sockets at the waist, centred facing down/up (${til.map((s) => s.join(':')).join(' ')})`);
    },
  },
  {
    name: 'W4-S1-05 every held tool stays at least 4 art px clear of a slouch hat, bonnet, fedora and toque, in all four facings',
    viewports: ['desktop'],
    async run(t) {
      // Native rig: Caleb's slouch hat (Ch 2), Nora's bonnet (Ch 3) and, as W4-B27 ships them, Ray's fedora (Ch 4) and
      // Sam's cap (Ch 6), each on its own sheet (ruling 17: rerun against the native Ch 4-6 sheets). Blender-px rig:
      // the Ch 4 steward composed with each tall hat (slouch brim, bonnet, fedora, toque).
      const grab = async (ch) => {
        await chapter(t, ch);
        await waitArt(t);
        const pre = await t.page.evaluate((id) => { const o = {}; for (const f of ['down', 'up', 'left', 'right']) for (const fr of ['idle', 'use0', 'use1', 'use2', 'use3', 'use4']) { const sp = window.__vovScene.PA.personSprite(id, {}, f, fr, 32); o[f + '|' + fr] = { url: sp.c.toDataURL(), ox: sp.ox, oy: sp.oy, src: sp.source }; } return o; }, 'player' + ch);
        t.expect(Object.values(pre).every((v) => v.src === 'wave3-atlas'), `Ch ${ch} steward drawn from the native sheet`);
        return pre;
      };
      const extra = [];
      for (const [ch, hat] of NATIVE_HATS) extra.push({ id: 'player' + ch, hat, rows: 4, pre: await grab(ch) });
      const pre2 = await grab(2);
      await chapter(t, 3);
      await waitArt(t);
      const native = await t.page.evaluate(clearance, { rig: 'handSocket', sprites: [{ id: 'player2', hat: 'slouch', rows: 4, pre: pre2 }, { id: 'player3', hat: 'bonnet', rows: { down: 4, left: 4, right: 4, up: 12 } }, ...extra] });
      await chapter(t, 4);
      await waitArt(t);
      const L4 = { shirt: '#c8452b', pants: '#1f2f5c', hair: '#1f1a16', skin: 2 };
      // the Blender-px rig never draws the shipped sheet: synthetic ids off the roster always compose from the atlases
      const fallback = await t.page.evaluate(clearance, { rig: 'fallbackSocket', sprites: ['brim', 'bonnet', 'fedora', 'toque'].map((h) => ({ id: 'w4b12-' + h, hat: h, look: { ...L4, hat: h }, bare: { id: 'w4b12-none', look: { ...L4, hat: 'none' } } })) });
      for (const [name, r] of [['native', native], ['Blender-px', fallback]]) {
        t.expect(r.masks.every((m) => m.down > 20), `${name}: each hat is found facing down (${r.masks.map((m) => m.hat + ':' + m.down).join(' ')})`);
        t.expect(r.checked >= 4 * 19 * r.masks.length, `${name}: ${r.checked} socket x tool x hat checks`);
        const close = r.rows.filter((x) => x.d < 4);
        t.equal(close.length, 0, `${name}: tools keep >= 4 art px from the hat (min ${r.min}; ${close.slice(0, 8).map((x) => `${x.face} ${x.prof} ${x.fk} ${x.icon} ${x.hat} d=${x.d}`).join(' | ')})`);
      }
      await t.shot('w4-b12-rig');
    },
  },
];

// In the page: for every facing, profile and frame of a rig, draw the steward and the held tool with the game's own
// drawHeldTool, take the tool pixels that show (the frame with the tool minus the frame without it, so a tool behind
// the body counts only where it peeks out) and measure their distance to the hat's pixels. The part of the handle
// inside the fist (within 6 art px of the grip, where the drawn hands are) is the hold itself and is not counted.
// Hat pixels: on a composed (Blender-px) sprite, what changes when the hat is taken off; on a native sheet, the idle
// cell's hat (flood-filled from the crown through the crown's colours, plus its outline), found in each use cell by
// template match, since the hat rides the head.
async function clearance({ rig, sprites }) {
  const sc = window.__vovScene, PA0 = sc.PA, RIG = sc.CHAR_RIG[rig], GRIP_R = 6;
  const pre = {};
  for (const s of sprites) if (s.pre) for (const [k, v] of Object.entries(s.pre)) { const im = new Image(); im.src = v.url; await im.decode(); pre[s.id + '|' + k] = { c: im, ox: v.ox, oy: v.oy }; }
  const person = (id, look, face, frame) => pre[id + '|' + face + '|' + frame] || PA0.personSprite(id, look || {}, face, frame, 32);
  const W = 140, H = 140, FX = 70, FY = 100;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const px = (c) => c.getContext('2d').getImageData(0, 0, W, H).data;
  const at = (sp) => { const c = mk(); c.getContext('2d').drawImage(sp.c, FX + sp.ox, FY + sp.oy); return c; };
  const cache = new Map();
  const hatMask = (spec, face, frame) => {
    const ck = spec.id + face + frame; if (cache.has(ck)) return cache.get(ck);
    const sp = person(spec.id, spec.look, face, frame), a = px(at(sp)), m = new Uint8Array(W * H);
    const same = (p, i, q, j) => p[i * 4] === q[j * 4] && p[i * 4 + 1] === q[j * 4 + 1] && p[i * 4 + 2] === q[j * 4 + 2];
    if (spec.bare) {
      const b = px(at(person(spec.bare.id, spec.bare.look, face, frame)));
      for (let i = 0; i < W * H; i++) if (a[i * 4 + 3] > 0 && (b[i * 4 + 3] === 0 || !same(a, i, b, i))) m[i] = 1;
    } else if (frame === 'idle') {
      let top = -1; for (let y = 0; y < H && top < 0; y++) for (let x = 0; x < W; x++) if (a[(y * W + x) * 4 + 3] > 0) { top = y; break; }
      const key = (i) => (a[i * 4] << 16) | (a[i * 4 + 1] << 8) | a[i * 4 + 2], dark = (i) => a[i * 4] + a[i * 4 + 1] + a[i * 4 + 2] < 120, solid = (i) => a[i * 4 + 3] > 0;
      const pal = new Set(), st = [];
      for (let y = top; y < top + (spec.rows[face] ?? spec.rows); y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (solid(i) && !dark(i)) pal.add(key(i)); }
      for (let y = top; y < top + 2; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (solid(i) && !dark(i)) { m[i] = 1; st.push(i); } }
      while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, j = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && !m[j] && solid(j) && !dark(j) && pal.has(key(j))) { m[j] = 1; st.push(j); } } }
      const edge = []; for (let i = 0; i < W * H; i++) if (m[i]) { const x = i % W, y = (i / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (y + dy) * W + x + dx; if (solid(j) && dark(j)) edge.push(j); } }
      for (const j of edge) m[j] = 1;
    } else {
      const I = hatMask(spec, face, 'idle'), ia = px(at(I.sp));
      let best = [0, 0, -1];
      for (let dy = -12; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) { let n = 0; for (const i of I.hp) { const x = i % W + dx, y = ((i / W) | 0) + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const j = y * W + x; if (a[j * 4 + 3] > 0 && same(a, j, ia, i)) n++; } if (n > best[2]) best = [dx, dy, n]; }
      for (const i of I.hp) { const x = i % W + best[0], y = ((i / W) | 0) + best[1]; if (x >= 0 && y >= 0 && x < W && y < H && a[(y * W + x) * 4 + 3] > 0) m[y * W + x] = 1; }
    }
    const hp = []; for (let i = 0; i < W * H; i++) if (m[i]) hp.push(i);
    const r = { hp, sp }; cache.set(ck, r); return r;
  };
  const shown = (sp, face, sock, icon) => {
    const c0 = at(sp), c1 = mk(), g = c1.getContext('2d');
    if (sock.zBehind) sc.drawHeldTool(g, FX, FY, face, sock, icon, 32);
    g.drawImage(sp.c, FX + sp.ox, FY + sp.oy);
    if (!sock.zBehind) sc.drawHeldTool(g, FX, FY, face, sock, icon, 32);
    const A = px(c0), B = px(c1), out = [];
    for (let i = 0; i < W * H; i++) if (A[i * 4] !== B[i * 4] || A[i * 4 + 1] !== B[i * 4 + 1] || A[i * 4 + 2] !== B[i * 4 + 2] || A[i * 4 + 3] !== B[i * 4 + 3]) out.push(i);
    return out;
  };
  const dist = (tool, hp, gx, gy) => { let d = Infinity; for (const i of tool) { const x = i % W, y = (i / W) | 0; if ((x - gx) ** 2 + (y - gy) ** 2 <= GRIP_R * GRIP_R) continue; for (const j of hp) { const e = (x - j % W) ** 2 + (y - ((j / W) | 0)) ** 2; if (e < d) d = e; } } return Math.sqrt(d); };
  const ICONS = { strike: ['hoe', 'axe', 'pick'], pour: ['jug'], sweep: ['scythe'], tiller: ['tiller'] };
  const rows = [];
  for (const face of ['down', 'up', 'left', 'right']) for (const [prof, frames] of Object.entries(RIG[face])) for (const [fk, sock] of Object.entries(frames)) {
    const frame = /^use[56]$/.test(fk) ? 'idle' : fk;
    for (const s of sprites) for (const icon of ICONS[prof]) {
      const h = hatMask(s, face, frame), v = shown(h.sp, face, sock, icon);
      rows.push({ face, prof, fk, icon, hat: s.hat, d: +dist(v, h.hp, FX + sock.hx, FY + sock.hy).toFixed(2), n: v.length });
    }
  }
  const masks = sprites.map((s) => ({ hat: s.hat, down: hatMask(s, 'down', 'idle').hp.length }));
  return { rows, masks, checked: rows.length, min: Math.min(...rows.map((r) => r.d)) };
}
