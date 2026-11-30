#!/usr/bin/env node
// Zero-dependency bundler: turns games/<slug>/src/ into one self-contained games/<slug>/index.html.
//
//   node shared/tools/inline.mjs games/<slug> [--watch] [--out other.html]
//
// Input: games/<slug>/src/index.html, a normal HTML page that references local files:
//   <link rel="stylesheet" href="styles/main.css">   → inlined as <style>
//   <link rel="stylesheet" href="../assets/x.css" data-linked> → stays a link (to a file in assets/ or vendor/)
//   <script src="js/engine.js"></script>             → inlined as <script>
//   <script type="module" src="js/main.js"></script> → ES modules are bundled: each local `import ... from './x.js'`
//                                                       is resolved, wrapped in a function scope and ordered by dependency.
//   <!-- @inline data/schools.json as SCHOOLS -->     → becomes <script>const SCHOOLS = {...};</script>
// All paths, including @inline ones, resolve relative to src/ (use ../data/x.json for games/<slug>/data/).
// Imports become snapshots (`const { a } = __m3`), not live bindings: export objects you mutate,
// never a `let` you reassign later.
// Output is written to games/<slug>/index.html with a generated-file banner.
// Remote URLs (http:, https:, //) are a build error: games must not load anything from the network.
// The bundled module script is trimmed (trimJs below): comments, indentation and the spaces between tokens go, every
// string, template and regex literal is copied byte for byte, and a line break stays wherever a semicolon could be
// inserted. The build re-reads the result and stops if a single token differs. --no-trim writes the untrimmed bundle.

import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const target = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
if (!target) { console.error('usage: node shared/tools/inline.mjs games/<slug> [--watch] [--out file.html] [--no-trim]'); process.exit(2); }
const gameDir = path.resolve(target);
const srcDir = path.join(gameDir, 'src');
const entry = path.join(srcDir, 'index.html');
const outAt = args.indexOf('--out');
const outFile = outAt >= 0 ? path.resolve(args[outAt + 1]) : path.join(gameDir, 'index.html');

const isRemote = (u) => /^(https?:)?\/\//i.test(u);
// Normalise to LF: in a CRLF source the import rewrite below starts its match between CR and LF and leaves bare CRs.
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n?/g, '\n');
// Keep `</script>` and `</style>` inside inlined code from closing the tag early.
const safeScript = (s) => s.replace(/<\/script/gi, '<\\/script');
const safeStyle = (s) => s.replace(/<\/style/gi, '<\\/style');

// Strip CSS /* ... */ comments outside quoted strings so data URIs and content strings stay untouched.
function stripCssComments(css) {
  let out = '';
  for (let i = 0; i < css.length;) {
    const c = css[i];
    if (c === '"' || c === "'") {
      const q = c;
      let j = i + 1;
      while (j < css.length) {
        if (css[j] === '\\') { j += 2; continue; }
        if (css[j] === q) { j++; break; }
        j++;
      }
      out += css.slice(i, j);
      i = j;
      continue;
    }
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? css.length : end + 2;
      continue;
    }
    out += c;
    i++;
  }
  return out.replace(/\n[ \t]*\n+/g, '\n');
}

function inlineCss(file, seen = new Set()) {
  if (seen.has(file)) return '';
  seen.add(file);
  const raw = read(file).replace(/@import\s+(?:url\()?['"]([^'"]+)['"]\)?\s*;/g, (m, rel) => {
    if (isRemote(rel)) throw new Error(`remote @import not allowed: ${rel} in ${file}`);
    return inlineCss(path.resolve(path.dirname(file), rel), seen);
  });
  return stripCssComments(raw);
}

// Skip a '…' / "…" string or a `…${…}…` template starting at code[i]; returns the index just past it.
function skipQuoted(code, i) {
  const q = code[i];
  for (i++; i < code.length; i++) {
    const c = code[i];
    if (c === '\\') { i++; continue; }
    if (c === q) return i + 1;
    if (q === '`' && c === '$' && code[i + 1] === '{') {
      let depth = 1;
      for (i += 2; i < code.length && depth; i++) {
        const d = code[i];
        if (d === '"' || d === "'" || d === '`') { i = skipQuoted(code, i) - 1; continue; }
        if (d === '{') depth++; else if (d === '}') depth--;
      }
      i--;
    }
  }
  return code.length;
}

// The code with strings, templates and comments blanked (newlines kept), for keyword checks.
function blankLiterals(code) {
  let out = '';
  for (let i = 0; i < code.length;) {
    const c = code[i];
    let end = -1;
    if (c === '"' || c === "'" || c === '`') end = skipQuoted(code, i);
    else if (c === '/' && code[i + 1] === '/') { end = code.indexOf('\n', i); if (end < 0) end = code.length; }
    else if (c === '/' && code[i + 1] === '*') { end = code.indexOf('*/', i + 2); end = end < 0 ? code.length : end + 2; }
    if (end < 0) { out += c; i++; continue; }
    out += code.slice(i, end).replace(/[^\n]/g, ' ');
    i = end;
  }
  return out;
}

// Whole-line // comments removed from module code: they are the largest part of the dead weight in a built page.
// Scans like blankLiterals, so a // inside a string or template is left alone; trailing comments stay.
function stripLineComments(code) {
  let out = '', lineStart = true;
  for (let i = 0; i < code.length;) {
    const c = code[i];
    if (c === '\n') { out += c; lineStart = true; i++; continue; }
    if (lineStart && (c === ' ' || c === '\t')) { out += c; i++; continue; }
    if (lineStart && c === '/' && code[i + 1] === '/') {
      const nl = code.indexOf('\n', i);
      out = out.replace(/[ \t]*$/, '');
      i = nl < 0 ? code.length : nl + 1;
      continue;
    }
    lineStart = false;
    let end = -1;
    if (c === '"' || c === "'" || c === '`') end = skipQuoted(code, i);
    else if (c === '/' && code[i + 1] === '/') { end = code.indexOf('\n', i); if (end < 0) end = code.length; }
    else if (c === '/' && code[i + 1] === '*') { end = code.indexOf('*/', i + 2); end = end < 0 ? code.length : end + 2; }
    if (end < 0) { out += c; i++; continue; }
    out += code.slice(i, end); i = end;
  }
  return out;
}

// ── Whitespace trimming of the bundled script ──────────────────────────────────────────────────────────────────────
// lexJs() splits code into tokens: ws (spaces), nl (a line break), com (a comment), str, tpl (a whole template literal,
// its ${…} parts included), re (a regex literal), word (identifier or keyword), num, p (punctuator).
// A `/` starts a regex unless it follows a value (a name that is not an operator keyword, a number, a literal, or a
// closing ) ] }); a regex, string or template that does not close on its own line is a build error.
const WORD_CH = /[\w$\\\u0080-￿]/;
const BEFORE_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
const PUNCT = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.',
  '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '**'];
const isGap = (k) => k.t === 'ws' || k.t === 'nl' || k.t === 'com';

function lexJs(code) {
  const fail = (what, at) => { throw new Error(`trim: ${what} at bundle offset ${at}: ${JSON.stringify(code.slice(at, at + 60))}`); };
  // Tokens from code[start]; with inTemplate, stops after the } that closes a template's ${ and returns that index.
  function run(start, inTemplate) {
    const toks = [];
    let depth = 0, j = start;
    const regexOk = () => {
      for (let k = toks.length - 1; k >= 0; k--) {
        const p = toks[k];
        if (isGap(p)) continue;
        if (p.t === 'word') return BEFORE_REGEX.has(p.s);
        if (p.t === 'p') return !(p.s === ')' || p.s === ']' || p.s === '}');
        return false;
      }
      return true;
    };
    while (j < code.length) {
      const c = code[j], at = j;
      let t, end;
      if (c === '}' && inTemplate && depth === 0) return j + 1;
      if (c === '\n') { t = 'nl'; end = j + 1; }
      else if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v' || c === ' ' || c === '﻿') {
        end = j + 1;
        while (end < code.length && /[ \t\r\f\v ﻿]/.test(code[end])) end++;
        t = 'ws';
      } else if (c === '/' && code[j + 1] === '/') { end = code.indexOf('\n', j); if (end < 0) end = code.length; t = 'com'; }
      else if (c === '/' && code[j + 1] === '*') { end = code.indexOf('*/', j + 2); if (end < 0) fail('unclosed comment', at); end += 2; t = 'com'; }
      else if (c === '"' || c === "'") {
        for (end = j + 1; end < code.length && code[end] !== c; end++) {
          if (code[end] === '\\') end++;
          else if (code[end] === '\n') fail('line break in a string', at);
        }
        if (end >= code.length) fail('unclosed string', at);
        end++; t = 'str';
      } else if (c === '`') {
        for (end = j + 1; end < code.length && code[end] !== '`'; end++) {
          if (code[end] === '\\') end++;
          else if (code[end] === '$' && code[end + 1] === '{') end = run(end + 2, true) - 1;
        }
        if (end >= code.length) fail('unclosed template', at);
        end++; t = 'tpl';
      } else if (c === '/' && regexOk()) {
        let cls = false;
        for (end = j + 1; end < code.length; end++) {
          const d = code[end];
          if (d === '\n') fail('line break in a regex', at);
          if (d === '\\') end++;
          else if (d === '[') cls = true;
          else if (d === ']') cls = false;
          else if (d === '/' && !cls) break;
        }
        if (end >= code.length) fail('unclosed regex', at);
        end++;
        while (end < code.length && /[a-z]/i.test(code[end])) end++;
        t = 're';
      } else if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(code[j + 1]))) {
        const m = /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?)n?/.exec(code.slice(j, j + 80));
        end = j + m[0].length; t = 'num';
      } else if (WORD_CH.test(c)) {
        end = j + 1;
        while (end < code.length && WORD_CH.test(code[end])) end++;
        t = 'word';
      } else {
        const p = PUNCT.find((q) => code.startsWith(q, j) && !(q === '?.' && /[0-9]/.test(code[j + 2]))) || c;
        end = j + p.length; t = 'p';
        if (p === '{') depth++;
        else if (p === '}') depth--;
      }
      toks.push({ t, s: code.slice(j, end) });
      j = end;
    }
    if (inTemplate) fail('unclosed ${ in a template', start);
    return toks;
  }
  return run(0, false);
}

// Two tokens that were apart in the source keep one space only where joining them would read differently: two names
// or numbers, a regex before a name (its flags), a number before `.`, + + and - -, / before / or * (a comment), and
// <! -> </ (HTML comment and end-tag look-alikes).
const KEEP_SPACE = (a, b) => {
  const x = a.s[a.s.length - 1], y = b.s[0];
  return (WORD_CH.test(x) && WORD_CH.test(y)) || (a.t === 're' && WORD_CH.test(y)) || (a.t === 'num' && y === '.')
    || (x === '+' && y === '+') || (x === '-' && y === '-') || (x === '/' && (y === '/' || y === '*'))
    || (x === '<' && (y === '!' || y === '/')) || (x === '-' && y === '>');
};
// A line break can go only where no semicolon could be inserted for it: after these punctuators, or before these
// (never after a word, so `return`, `throw`, `break`, `continue`, `yield` and `async` keep theirs, and never before
// ++ -- ( [ ` / + - or a name, where the break ends a statement).
const JOIN_AFTER = new Set([';', '{', ',', '(', '[', '=', ':', '?', '&&', '||', '??']);
const JOIN_BEFORE = new Set(['}', ')', ']', ',', ';', '.', '?.', '?', ':', '&&', '||', '??']);

function trimJs(code) {
  const toks = lexJs(code);
  let out = '', prev = null, nl = false, gap = false;
  for (const k of toks) {
    if (k.t === 'nl') { nl = true; continue; }
    if (k.t === 'ws') { gap = true; continue; }
    if (k.t === 'com') { if (k.s.includes('\n')) nl = true; else gap = true; continue; }
    if (prev) {
      const join = nl && ((prev.t === 'p' && JOIN_AFTER.has(prev.s)) || (k.t === 'p' && JOIN_BEFORE.has(k.s)));
      if (nl && !join) out += '\n';
      else if ((gap || nl) && KEEP_SPACE(prev, k)) out += ' ';
    }
    out += k.s;
    prev = k; nl = false; gap = false;
  }
  // Proof: the trimmed code holds exactly the same tokens in the same order.
  const sig = (ts) => ts.filter((k) => !isGap(k));
  const a = sig(toks), b = sig(lexJs(out));
  const bad = a.length !== b.length ? Math.min(a.length, b.length) : a.findIndex((k, i) => k.t !== b[i].t || k.s !== b[i].s);
  if (bad >= 0) throw new Error(`trim: token ${bad} differs after trimming (${JSON.stringify(a[bad])} vs ${JSON.stringify(b[bad])})`);
  return out;
}

// Names bound by the declarators of `export const|let|var …` starting at code[i]:
//   a = 1, b = 2   { a, b: c, d = 1, ...e } = o   [x, , y] = arr
// Scans to the end of the statement (top-level `;`, or a newline that ASI would end it at).
function declaredNames(code, i, where) {
  const names = [];
  let depth = 0, expectName = true, last = '';
  while (i < code.length) {
    if (expectName) {
      const m = /^\s*([\w$]+|\{[^{}]*\}|\[[^[\]]*\])/.exec(code.slice(i, i + 4000));
      if (!m) throw new Error(`unsupported export declaration in ${where}: ${code.slice(i, i + 60).trim()}`);
      const p = m[1];
      if (p[0] === '{' || p[0] === '[') {
        for (let part of p.slice(1, -1).split(',')) {
          part = part.trim().replace(/^\.\.\./, '').split('=')[0].trim();
          if (p[0] === '{' && part.includes(':')) part = part.split(':')[1].trim();
          if (!part) continue;
          if (!/^[\w$]+$/.test(part)) throw new Error(`unsupported destructuring export in ${where}: ${p}`);
          names.push(part);
        }
      } else names.push(p);
      i += m[0].length; expectName = false; last = 'x';
      continue;
    }
    const c = code[i];
    if (c === '"' || c === "'" || c === '`') { i = skipQuoted(code, i); last = 'x'; continue; }
    if (c === '/' && code[i + 1] === '/') { const e = code.indexOf('\n', i); i = e < 0 ? code.length : e; continue; }
    if (c === '/' && code[i + 1] === '*') { const e = code.indexOf('*/', i + 2); i = e < 0 ? code.length : e + 2; continue; }
    if (c === '\\') { i += 2; continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (depth === 0 && c === ',') expectName = true;
    else if (depth === 0 && c === ';') break;
    else if (depth === 0 && c === '\n') {
      const next = (/\S/.exec(code.slice(i, i + 200)) || [''])[0];
      if (!/[,=+\-*/%&|^<>?:([{.!~]/.test(last) && !/[,.?:+\-*/%&|^=<>]/.test(next)) break;
    }
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return names;
}

// Minimal ES module bundler for local relative imports. Supports:
//   import X from './a.js'; import { a, b as c } from './a.js'; import * as ns from './a.js'; import './a.js';
//   export const/let/var a = 1, b = 2; export const { a, b } = o; export function/class name;
//   export { a, b as c }; export default expr;
// Any other `export` form fails the build rather than shipping a stray keyword.
function bundleModules(entryFile) {
  const order = [];
  const ids = new Map();
  const visit = (file, stack = []) => {
    if (ids.has(file)) return;
    if (stack.includes(file)) throw new Error('circular import: ' + [...stack, file].map((f) => path.relative(srcDir, f)).join(' → '));
    const code = read(file);
    const deps = [];
    code.replace(/^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]\s*;?/gm, (m, spec) => {
      if (isRemote(spec)) throw new Error(`remote import not allowed: ${spec} in ${file}`);
      if (!spec.startsWith('.')) throw new Error(`bare import not supported (vendor it into src/): ${spec} in ${file}`);
      deps.push(path.resolve(path.dirname(file), spec));
    });
    for (const d of deps) visit(d, [...stack, file]);
    ids.set(file, '__m' + ids.size);
    order.push(file);
  };
  visit(entryFile);

  const parts = [];
  for (const file of order) {
    const id = ids.get(file);
    let code = read(file);
    const exportsList = [];
    code = code.replace(/^\s*import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]\s*;?/gm, (m, what, spec) => {
      const dep = ids.get(path.resolve(path.dirname(file), spec));
      const out = [];
      what = what.trim();
      const ns = what.match(/^\*\s+as\s+([\w$]+)$/);
      if (ns) return `const ${ns[1]} = ${dep};`;
      const def = what.match(/^([\w$]+)\s*(?:,\s*(\{[\s\S]*\}))?$/);
      let named = what.startsWith('{') ? what : null;
      if (def) { out.push(`const ${def[1]} = ${dep}.default;`); named = def[2] || null; }
      if (named) {
        const specs = named.replace(/[{}]/g, '').split(',').map((s) => s.trim()).filter(Boolean)
          .map((s) => { const [a, b] = s.split(/\s+as\s+/); return b ? `${a.trim()}: ${b.trim()}` : a.trim(); });
        out.push(`const { ${specs.join(', ')} } = ${dep};`);
      }
      return out.join(' ');
    });
    code = code.replace(/^\s*import\s+['"]([^'"]+)['"]\s*;?/gm, '');
    code = code.replace(/^(\s*)export\s+default\s+/m, (m, ws) => { exportsList.push('default: __default'); return `${ws}const __default = `; });
    const where = path.relative(srcDir, file);
    code = code.replace(/^(\s*)export\s+(const|let|var)(?=[\s{[])/gm, (m, ws, kw, off, all) => {
      exportsList.push(...declaredNames(all, off + m.length, where));
      return `${ws}${kw}`;
    });
    code = code.replace(/^(\s*)export\s+(function\s*\*?|async\s+function\s*\*?|class)\s*([\w$]+)/gm, (m, ws, kw, name) => { exportsList.push(name); return `${ws}${kw.trim()} ${name}`; });
    code = code.replace(/^\s*export\s*\{([^}]*)\}\s*;?/gm, (m, list) => {
      for (const s of list.split(',').map((x) => x.trim()).filter(Boolean)) {
        const [a, b] = s.split(/\s+as\s+/);
        exportsList.push(b ? `${b.trim()}: ${a.trim()}` : a.trim());
      }
      return '';
    });
    const stray = /^[ \t]*export\b.*$/m.exec(blankLiterals(code));
    if (stray) {
      const line = code.slice(0, stray.index).split('\n').length;
      throw new Error(`unsupported export form in ${where} (bundled line ${line}): ${stray[0].trim().slice(0, 80)}`);
    }
    parts.push(`// ── ${path.relative(srcDir, file).replace(/\\/g, '/')}\nconst ${id} = (() => {\n${stripLineComments(code)}\nreturn { ${exportsList.join(', ')} };\n})();`);
  }
  return parts.join('\n\n');
}

function build() {
  let html = read(entry);
  html = html.replace(/<link\s+[^>]*rel=["']stylesheet["'][^>]*>/gi, (tag) => {
    const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
    if (!href) return tag;
    if (isRemote(href)) throw new Error('remote stylesheet not allowed: ' + href);
    const file = path.resolve(srcDir, href);
    // data-linked: the stylesheet stays a file beside the page (it must sit in the game's assets/ or vendor/, the
    // folders the portal ships with index.html) and is linked relative to the game folder, where index.html lives.
    if (/\sdata-linked\b/i.test(tag)) {
      const rel = path.relative(gameDir, file).split(path.sep);
      if (!['assets', 'vendor'].includes(rel[0]) || !fs.existsSync(file)) throw new Error(`a data-linked stylesheet must be a file in assets/ or vendor/: ${href}`);
      return `<link rel="stylesheet" href="${rel.join('/')}">`;
    }
    return `<style>\n${safeStyle(inlineCss(file))}\n</style>`;
  });
  html = html.replace(/<script\s+([^>]*)src=["']([^"']+)["']([^>]*)><\/script>/gi, (tag, pre, src, post) => {
    if (isRemote(src)) throw new Error('remote script not allowed: ' + src);
    const file = path.resolve(srcDir, src);
    if (/type=["']module["']/i.test(pre + post)) {
      const js = `"use strict";\n${bundleModules(file)}`;
      return `<script>\n${safeScript(args.includes('--no-trim') ? js : trimJs(js))}\n</script>`;
    }
    return `<script>\n${safeScript(read(file))}\n</script>`;
  });
  html = html.replace(/<!--\s*@inline\s+(\S+)\s+as\s+(\w+)\s*-->/g, (m, rel, name) => {
    const file = path.resolve(srcDir, rel);
    const raw = read(file);
    const value = rel.endsWith('.json') ? JSON.stringify(JSON.parse(raw)) : JSON.stringify(raw);
    return `<script>const ${name} = ${safeScript(value)};</script>`;
  });
  const banner = `<!-- GENERATED by shared/tools/inline.mjs from src/ – edit src/, not this file. ${new Date().toISOString()} -->\n`;
  html = html.replace(/^(<!doctype html>)/i, `$1\n${banner}`);
  fs.writeFileSync(outFile, html);
  console.log(`built ${path.relative(process.cwd(), outFile)} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
}

build();
if (args.includes('--watch')) {
  let timer = null;
  fs.watch(srcDir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => { try { build(); } catch (e) { console.error('build failed:', e.message); } }, 100);
  });
  console.log('watching ' + path.relative(process.cwd(), srcDir));
}
