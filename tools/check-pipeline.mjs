#!/usr/bin/env node
// Lean read-only technical-art & pipeline validator for Valley of Vapors (W3-S5-04, CD-WF3-04..07).
// Never modifies or deletes files. Exits 0 only when all selected gates pass.
//   node tools/check-pipeline.mjs [--json] [--only gate1,gate2]
// Gates: px32_parity, single_tier, orphans, prefixes_and_scale, key_holes, workspace_escapes, budgets, atlas_batches
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, '..');
const D = await import(pathToFileURL(path.join(GAME, 'src/js/sim/data.js')).href);
const SP = await import(pathToFileURL(path.join(GAME, 'src/js/render/sprites.js')).href);
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const onlyIdx = args.indexOf('--only');
const onlySet = onlyIdx >= 0 && args[onlyIdx + 1] ? new Set(args[onlyIdx + 1].split(',').map((s) => s.trim()).filter(Boolean)) : null;

const MAX_HTML_BYTES = 750 * 1024;
const MAX_PX32_BYTES = Math.round(2.1 * 1024 * 1024);
const SCALE_BOUNDS = {
  'prop-hut': { maxW: 64 },
  'street-hydrant': { maxW: 24 },
  iconMaxDim: 32,
};

function readPngSize(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (['node_modules', '.git', 'screenshots'].includes(ent.name)) continue;
      walkFiles(p, exts, out);
    } else if (!exts || exts.some((e) => ent.name.endsWith(e))) {
      out.push(p);
    }
  }
  return out;
}

function loadRuntimeRefs() {
  const srcJs = walkFiles(path.join(GAME, 'src', 'js'), ['.js']).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const refs = new Set();
  // Exact quoted asset names anywhere in src/js
  for (const m of srcJs.matchAll(/['"]([a-z0-9]+(?:-[a-z0-9A-Za-z]+)*)['"]/g)) refs.add(m[1]);
  // Dynamic families constructed by prefix in src/js
  const painted = fs.readFileSync(path.join(GAME, 'src/js/render/painted.js'), 'utf8');
  const dataJs = fs.readFileSync(path.join(GAME, 'src/js/sim/data.js'), 'utf8');
  const worldJs = fs.readFileSync(path.join(GAME, 'src/js/sim/world.js'), 'utf8');
  // Buildings: BLD table + HOUSE_TYPE + snow variants
  for (const m of painted.matchAll(/:\s*(?:\[\s*)?'([a-z0-9-]+)'/g)) {
    refs.add('bld-' + m[1]);
    refs.add('bld-' + m[1] + '-snow');
  }
  for (const m of worldJs.matchAll(/'(farm-[a-z0-9-]+)'/g)) {
    refs.add('bld-' + m[1]);
    refs.add('bld-' + m[1] + '-snow');
  }
  // Crops, items, and fish from data.js -> crop-<id> and icon-<id>
  for (const id of Object.keys(D.CROPS || {})) {
    refs.add('crop-' + id);
    refs.add('icon-' + id);
  }
  for (const id of Object.keys(D.ITEMS || {})) {
    if (!id.startsWith('seed:')) refs.add('icon-' + id);
  }
  for (const id of Object.keys(D.FISH || {})) {
    refs.add('icon-' + id);
  }
  // Vistas 1..6, trees, animals, characters, core world props, street lamps/props, farm/town decos
  for (let ch = 1; ch <= 6; ch++) refs.add('vista-' + ch);
  for (const sea of ['sp', 'su', 'fa', 'wi']) refs.add('tree-oak-' + sea);
  for (const n of [
    'tree-pine', 'tree-magnolia', 'animal-cow', 'animal-goat', 'animal-hen',
    'chars-trousers', 'chars-dress', 'chars-overlay', 'portraits',
    'bin', 'trough', 'sign', 'campfire', 'rock', 'outcrop', 'crystal', 'tuft', 'bush', 'stump',
    'icon-coin', 'icon-crate', 'icon-tiller',
  ]) refs.add(n);
  for (let ch = 1; ch <= 6; ch++) refs.add('chars-ch' + ch);
  refs.add('chars-folk');
  // Lamps referenced in painted.js LAMP table
  const lampBlock = painted.match(/const LAMP\s*=\s*\{([\s\S]*?)\};/);
  if (lampBlock) {
    for (const m of lampBlock[1].matchAll(/'([a-z0-9-]+)'/g)) refs.add(m[1]);
  }
  // Props / decos / tiles referenced in scene.js & painted.js
  for (const m of srcJs.matchAll(/['"]((?:prop|deco|street|tile|lamp|tex|icon|bld)-[a-z0-9A-Za-z-]+)['"]/g)) refs.add(m[1]);
  // Dedicated auto-switch props checked via 'prop-' + t
  for (const t of ['hut', 'stand', 'fund']) refs.add('prop-' + t);
  return refs;
}

const results = [];
function runGate(id, fn) {
  if (onlySet && !onlySet.has(id)) return;
  const failures = [];
  const notes = [];
  fn(failures, notes);
  results.push({ id, passed: failures.length === 0, failures, notes });
}

const pxDir = path.join(GAME, 'assets', 'px');
const px32Dir = path.join(pxDir, '32');
const runtimeManPath = path.join(pxDir, 'manifest.json');
const inlinePath = path.join(pxDir, 'inline.json');
const pxManPath = path.join(GAME, 'art-src', 'px-manifest.json');
const runtimeMan = fs.existsSync(runtimeManPath) ? JSON.parse(fs.readFileSync(runtimeManPath, 'utf8')) : {};
const inlineJson = fs.existsSync(inlinePath) ? JSON.parse(fs.readFileSync(inlinePath, 'utf8')) : {};
const pxMan = fs.existsSync(pxManPath) ? JSON.parse(fs.readFileSync(pxManPath, 'utf8')) : null;
const px32Files = fs.existsSync(px32Dir) ? fs.readdirSync(px32Dir).filter((f) => f.endsWith('.png')).sort() : [];

// 1. Single-tier assets/px/32/ parity
runGate('px32_parity', (fail, note) => {
  if (!fs.existsSync(px32Dir)) { fail.push('missing assets/px/32/ directory'); return; }
  const m32 = runtimeMan['32'] || {};
  const diskSet = new Set(px32Files.map((f) => f.slice(0, -4)));
  for (const name of diskSet) {
    if (!m32[name]) fail.push(`assets/px/32/${name}.png missing from assets/px/manifest.json["32"]`);
    else {
      const sz = readPngSize(path.join(px32Dir, name + '.png'));
      if (!sz || sz.w !== m32[name].w || sz.h !== m32[name].h) {
        fail.push(`${name}: manifest ${m32[name].w}x${m32[name].h} != PNG ${sz ? sz.w + 'x' + sz.h : 'invalid'}`);
      }
    }
    if (!name.endsWith('-snow') && pxMan && !pxMan.assets?.[name]) {
      fail.push(`assets/px/32/${name}.png missing from art-src/px-manifest.json`);
    }
  }
  for (const name of Object.keys(m32)) {
    if (!diskSet.has(name)) fail.push(`manifest.json["32"].${name} has no file on disk`);
  }
  if (pxMan?.assets) {
    for (const name of Object.keys(pxMan.assets)) {
      if (!diskSet.has(name)) fail.push(`art-src/px-manifest.json.${name} missing in assets/px/32/`);
    }
  }
  note.push(`${px32Files.length} PNGs verified against manifest.json["32"] and art-src/px-manifest.json`);
});

// 2. Zero 16/ or 24/ leftovers
runGate('single_tier', (fail, note) => {
  for (const tier of ['16', '24']) {
    if (fs.existsSync(path.join(pxDir, tier))) fail.push(`dead pixel tier directory still present: assets/px/${tier}/`);
    if (runtimeMan[tier]) fail.push(`dead tier "${tier}" key still present in assets/px/manifest.json`);
    if (inlineJson[tier]) fail.push(`dead tier "${tier}" key still present in assets/px/inline.json`);
  }
  note.push(`manifest tiers=[${Object.keys(runtimeMan).join(',')}], inline tiers=[${Object.keys(inlineJson).join(',')}]`);
});

// 3. Zero unreferenced orphan PNGs in assets/px/32/
runGate('orphans', (fail, note) => {
  const refs = loadRuntimeRefs();
  const orphans = [];
  for (const f of px32Files) {
    const name = f.slice(0, -4);
    const base = name.endsWith('-snow') ? name.slice(0, -5) : name;
    if (!refs.has(name) && !refs.has(base)) orphans.push(name);
  }
  if (orphans.length) fail.push(`${orphans.length} unreferenced orphan PNG(s) in assets/px/32/: ${orphans.join(', ')}`);
  note.push(`checked ${px32Files.length} PNGs against ${refs.size} runtime references`);
});

// 4. Disjoint bld-*/prop-* prefixes & chibi SCALE_BOUNDS
runGate('prefixes_and_scale', (fail, note) => {
  const paintedSrc = fs.readFileSync(path.join(GAME, 'src/js/render/painted.js'), 'utf8');
  const propImgMatch = paintedSrc.match(/const PROP_IMG\s*=\s*\{([^}]+)\}/);
  if (propImgMatch) {
    for (const m of propImgMatch[1].matchAll(/(\w+)\s*:\s*'([^']+)'/g)) {
      const [, propKey, imgName] = m;
      if (imgName.startsWith('bld-') || imgName.startsWith('icon-')) {
        fail.push(`PROP_IMG.${propKey} reuses cross-class sprite '${imgName}' (CD-WF3-05 forbids bld-*/icon-* in PROP_IMG)`);
      }
    }
  }
  // prop-hut <= 64 px
  const propHutPath = path.join(px32Dir, 'prop-hut.png');
  if (!fs.existsSync(propHutPath)) {
    fail.push('missing dedicated assets/px/32/prop-hut.png (<= 64 px; CD-WF3-05)');
  } else {
    const sz = readPngSize(propHutPath);
    if (!sz || sz.w > SCALE_BOUNDS['prop-hut'].maxW) fail.push(`prop-hut width ${sz?.w}px exceeds <= ${SCALE_BOUNDS['prop-hut'].maxW}px`);
  }
  // street-hydrant <= 24 px (both width & height; knee fixture 16x22)
  const hydrantPath = path.join(px32Dir, 'street-hydrant.png');
  if (fs.existsSync(hydrantPath)) {
    const sz = readPngSize(hydrantPath);
    if (!sz || Math.max(sz.w, sz.h) > SCALE_BOUNDS['street-hydrant'].maxW) {
      fail.push(`street-hydrant ${sz ? sz.w + 'x' + sz.h : 'invalid'} exceeds <= ${SCALE_BOUNDS['street-hydrant'].maxW}px (CD-WF3-05)`);
    }
  }
  // Normalized icons: max(w, h) <= 32 px
  const oversizedIcons = [];
  for (const f of px32Files) {
    if (!f.startsWith('icon-')) continue;
    const sz = readPngSize(path.join(px32Dir, f));
    if (sz && Math.max(sz.w, sz.h) > SCALE_BOUNDS.iconMaxDim) {
      oversizedIcons.push(`${f.slice(0, -4)}(${sz.w}x${sz.h})`);
    }
  }
  if (oversizedIcons.length) {
    fail.push(`${oversizedIcons.length} icon-* sprite(s) exceed ${SCALE_BOUNDS.iconMaxDim}px max dim: ${oversizedIcons.slice(0, 8).join(', ')}${oversizedIcons.length > 8 ? ' ...' : ''}`);
  }
  note.push('checked PROP_IMG disjointness, prop-hut, street-hydrant, and icon-* bounds');
});

// 5. key_holes manifest compliance (CD-WF3-06)
runGate('key_holes', (fail, note) => {
  if (!pxMan || !pxMan.assets) { fail.push('missing or invalid art-src/px-manifest.json'); return; }
  const bldAllowTrue = new Set(['bld-radio']);
  let bldCount = 0;
  for (const [name, rec] of Object.entries(pxMan.assets)) {
    if (name.startsWith('bld-')) {
      bldCount++;
      const want = bldAllowTrue.has(name);
      if (Boolean(rec.key_holes) !== want) {
        fail.push(`${name}: key_holes=${rec.key_holes}, expected ${want} (CD-WF3-06)`);
      }
    } else if (name.startsWith('animal-')) {
      if (Boolean(rec.key_holes) !== false) fail.push(`${name}: animal key_holes must be false`);
    }
  }
  note.push(`verified ${bldCount} bld-* entries (key_holes=false except bld-radio=true)`);
});

// 6. Zero ../ workspace escapes in runtime/build/test code
runGate('workspace_escapes', (fail, note) => {
  const dirs = [path.join(GAME, 'src'), path.join(GAME, 'tests'), path.join(GAME, 'shared', 'tools')];
  const badRe = /(?:\.\.\/_council|\.\.\/\.\.\/(?:reference|research|_council|shared)|C:\\\\?HSAR Games)/;
  let scanned = 0;
  for (const d of dirs) {
    for (const f of walkFiles(d, ['.js', '.mjs', '.html', '.css'])) {
      scanned++;
      const text = fs.readFileSync(f, 'utf8');
      const m = text.match(badRe);
      if (m) fail.push(`${path.relative(GAME, f)}: workspace escape reference "${m[0]}"`);
    }
  }
  note.push(`scanned ${scanned} source/test/tool files`);
});

// 7. Bundle & asset budgets
runGate('budgets', (fail, note) => {
  const htmlPath = path.join(GAME, 'index.html');
  const htmlBytes = fs.existsSync(htmlPath) ? fs.statSync(htmlPath).size : 0;
  const px32Bytes = px32Files.reduce((s, f) => s + fs.statSync(path.join(px32Dir, f)).size, 0);
  if (htmlBytes > MAX_HTML_BYTES) {
    fail.push(`index.html is ${(htmlBytes / 1024).toFixed(1)} KB (budget <= ${(MAX_HTML_BYTES / 1024).toFixed(0)} KB)`);
  }
  if (px32Bytes > MAX_PX32_BYTES) {
    fail.push(`assets/px/32/ is ${(px32Bytes / 1024 / 1024).toFixed(2)} MiB (budget <= 2.10 MiB)`);
  }
  note.push(`index.html=${(htmlBytes / 1024).toFixed(1)} KB (<=750 KB), assets/px/32/=${(px32Bytes / 1024 / 1024).toFixed(2)} MiB (<=2.10 MiB)`);
});

// 8. Chapter-batched character atlases (W3-S1-13, WF-3 CONTRACT.md §1 and §4, Owner Decision 94)
// The Wave 3 cast ships as 8 atlases, never as loose per-actor PNGs: chars-ch1..6 (one per chapter, 4 actors: slot 0
// the Vale steward, slots 1-3 the chapter's people), chars-folk (the muted L3 commuters) and portraits (48x64 busts,
// one column per chapter). Each is recorded in art-src/px-manifest.json, under `assets` once packed and shipped or
// under `pending` until its generated sources exist; tools/pack-chars-px.py --native --only <name> packs one batch.
// Budgets from the contract: overworld sheets <= 320 KB together, portraits <= 65 KB, the whole cast <= 350 KB (240 and
// 305 KB until Owner Decisions 181 and 182 raised them for the townsfolk sheet's two looks per era).
const ATLAS_BUDGET = { overworld: 320 * 1024, portraits: 65 * 1024, cast: 350 * 1024 };
runGate('atlas_batches', (fail, note) => {
  if (!pxMan) { fail.push('missing or invalid art-src/px-manifest.json'); return; }
  const m32 = runtimeMan['32'] || {};
  const spec = SP.WAVE3_CHAR_SPEC, roster = SP.CHARACTER_ICONIC_TRAITS;
  const sheets = [...spec.sheets, 'portraits'];
  const state = {};
  let overworld = 0, portraits = 0, shippedCh = 0;
  for (const name of sheets) {
    const rec = pxMan.assets?.[name] || pxMan.pending?.[name] || null;
    const shipped = !!pxMan.assets?.[name];
    state[name] = rec ? (shipped ? 'shipped' : 'pending') : 'unrecorded';
    if (!rec) { fail.push(`${name}: not recorded in art-src/px-manifest.json (assets or pending)`); continue; }
    if (rec.origin !== 'wave3-atlas' || rec.packer !== 'pack-chars-px.py') fail.push(`${name}: origin/packer must be wave3-atlas / pack-chars-px.py (got ${rec.origin} / ${rec.packer})`);
    if (name === 'portraits') {
      if (JSON.stringify(rec.cell) !== '[48,64]' || JSON.stringify(rec.grid) !== '[6,4]') fail.push(`portraits: cell ${JSON.stringify(rec.cell)} grid ${JSON.stringify(rec.grid)}, want 48x64 cells in a 6x4 grid`);
      const want = [1, 2, 3, 4, 5, 6].map((c) => `portraits-ch${c}.png`);
      if (JSON.stringify(rec.sources) !== JSON.stringify(want)) fail.push(`portraits: sources must be one generated row per chapter (${want.join(', ')})`);
    } else {
      if (JSON.stringify(rec.cell) !== JSON.stringify(spec.cell) || rec.per_dir !== spec.perDir) fail.push(`${name}: cell ${JSON.stringify(rec.cell)} per_dir ${rec.per_dir}, want ${spec.cell.join('x')} / ${spec.perDir}`);
      const ch = +(name.match(/^chars-ch(\d)$/) || [])[1];
      if (ch) {
        // the chapter's roster in slot order: the sheet's rows are the slots nativeCharCrop() reads
        const want = Object.values(roster).filter((a) => a.ch === ch).sort((a, b) => a.slot - b.slot).map((a) => a.id);
        const got = (rec.actors || []).map((a) => a.id);
        if (JSON.stringify(got) !== JSON.stringify(want)) fail.push(`${name}: actors [${got.join(', ')}] must be the Ch ${ch} roster in slot order [${want.join(', ')}]`);
        const badTool = (rec.actors || []).filter((a, i) => (i === 0) !== !!a.tool).map((a) => a.id);
        if (badTool.length) fail.push(`${name}: only the slot-0 steward has a tool sheet (${badTool.join(', ')})`);
        // W4-B27 (ruling 17): a steward's tired walk ships as one extra row after the actors (manifest.json tiredRow)
        const badTired = (rec.actors || []).filter((a, i) => i !== 0 && a.tired).map((a) => a.id);
        if (badTired.length) fail.push(`${name}: only the slot-0 steward has a tired-walk sheet (${badTired.join(', ')})`);
      } else {
        if (rec.muted !== true) fail.push(`${name}: the commuter sheet is packed muted (muted: true, the L3 -12..-15% S rule)`);
        // W4-B28 (ruling 17): the commuter sheet has rows per era: every passer-by look names its chapter (2-6, the
        // chapters with townsfolk), walks only (no tool or tired sheet), and every such chapter has at least one row
        const acts = rec.actors || [];
        if (acts.length) {
          const bad = acts.filter((a) => !(a.ch >= 2 && a.ch <= 6) || a.tool || a.tired).map((a) => a.id);
          if (bad.length) fail.push(`${name}: each passer-by look needs a chapter 2-6 and a walk sheet only (${bad.join(', ')})`);
          const none = [2, 3, 4, 5, 6].filter((c) => !acts.some((a) => a.ch === c));
          if (none.length) fail.push(`${name}: no passer-by row for Chapter ${none.join(', ')} (rows per era, ruling 17)`);
        }
      }
    }
    if (!shipped) continue;
    const e = m32[name], file = path.join(px32Dir, name + '.png');
    if (!e || !fs.existsSync(file)) { fail.push(`${name}: recorded as shipped but missing from assets/px/32/ or manifest.json["32"]`); continue; }
    const nAct = (rec.actors || []).length, nTired = (rec.actors || []).filter((a) => a.tired).length;
    if (name !== 'portraits' && (JSON.stringify(e.cell) !== JSON.stringify(spec.cell) || e.perDir !== spec.perDir || e.rows !== nAct + nTired)) {
      fail.push(`${name}: manifest.json cell ${JSON.stringify(e.cell)} perDir ${e.perDir} rows ${e.rows}, want ${spec.cell.join('x')} / ${spec.perDir} / ${nAct + nTired}`);
    }
    if (name !== 'portraits' && (nTired ? e.tiredRow !== nAct : e.tiredRow != null)) fail.push(`${name}: manifest.json tiredRow ${e.tiredRow}, want ${nTired ? nAct : 'none'} (the steward's tired walk follows the actors)`);
    if (name === 'chars-folk') {
      const want = {};
      (rec.actors || []).forEach((a, i) => { (want[a.ch] = want[a.ch] || []).push(i); });
      if (JSON.stringify(e.eraRows || null) !== JSON.stringify(want)) fail.push(`chars-folk: manifest.json eraRows ${JSON.stringify(e.eraRows)}, want ${JSON.stringify(want)} (the rows of each chapter's passers-by)`);
    }
    if (e.w !== rec.shipped_w || e.h !== rec.shipped_h) fail.push(`${name}: px-manifest shipped ${rec.shipped_w}x${rec.shipped_h} != manifest.json ${e.w}x${e.h}`);
    const bytes = fs.statSync(file).size;
    if (name === 'portraits') portraits += bytes; else { overworld += bytes; if (name.startsWith('chars-ch')) shippedCh++; }
  }
  const kb = (b) => (b / 1024).toFixed(1);
  if (overworld > ATLAS_BUDGET.overworld) fail.push(`overworld sheets ${kb(overworld)} KB > ${kb(ATLAS_BUDGET.overworld)} KB`);
  if (portraits > ATLAS_BUDGET.portraits) fail.push(`portraits ${kb(portraits)} KB > ${kb(ATLAS_BUDGET.portraits)} KB`);
  if (overworld + portraits > ATLAS_BUDGET.cast) fail.push(`Wave 3 cast ${kb(overworld + portraits)} KB > ${kb(ATLAS_BUDGET.cast)} KB`);
  const pending = sheets.filter((n) => state[n] !== 'shipped');
  const room = ATLAS_BUDGET.overworld - overworld, left = spec.sheets.filter((n) => state[n] !== 'shipped').length;
  note.push(sheets.map((n) => `${n}=${state[n]}`).join(', '));
  note.push(`overworld ${kb(overworld)}/${kb(ATLAS_BUDGET.overworld)} KB (${shippedCh} chapter sheets; the ${left} still to pack share ${kb(room)} KB, ~${kb(left ? room / left : 0)} KB each), portraits ${kb(portraits)}/${kb(ATLAS_BUDGET.portraits)} KB`);
  if (pending.length) note.push(`still to pack: ${pending.join(', ')}`);
});

const failed = results.filter((r) => !r.passed);
if (asJson) {
  console.log(JSON.stringify({ passed: failed.length === 0, gates: results }, null, 2));
} else {
  for (const r of results) {
    console.log(`${r.passed ? 'PASS' : 'FAIL'}  ${r.id.padEnd(18)} ${r.notes.join('; ')}`);
    for (const f of r.failures) console.log(`      ✗ ${f}`);
  }
  console.log(`\n${results.length - failed.length}/${results.length} pipeline gates passed`);
}
process.exit(failed.length ? 1 : 0);
