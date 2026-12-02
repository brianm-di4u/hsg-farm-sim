// W4-B27 (wave 4, WF-3 character art; Owner Decision 164, rulings 8, 12 and 17): the Chapter 4-6 steward sheets.
// W4-OD164-01..03: chars-ch4..6 ship as generated pixel sheets in the approved Chapter 1-3 style (W3-B18's prompts,
//   pixelize and pack steps), one chapter at a time. Each steward also gets a tired-walk row (ruling 17, W4-S1-14): the
//   shoulder sag is drawn into whole cells (CD-WF3-01: no slicing), packed after the four actors (manifest tiredRow 4)
//   and drawn while the player walks tired (FATIGUED_WALK, energy <= 15); tool cells and named people are unchanged.
// Every check reads state or pixels; nothing is random and nothing waits on time (rulings 9 and 13).
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chapter } from './helpers.mjs';

const GAME = new URL('../', import.meta.url);
const readJson = (p) => JSON.parse(fs.readFileSync(new URL(p, GAME), 'utf8'));
// The Chapter 4-6 sheets this batch has shipped so far, and where to stand in each chapter.
const SHIPPED = [[4, 'radio'], [5, 'town'], [6, 'market']];
const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });

export const tests = [
  {
    name: 'W4-OD164 the Ch 4-6 stewards\' tired-walk rows: whole cells that sag the shoulders and head, steward only, tool cells untouched',
    viewports: ['desktop'],
    async run(t) {
      for (const [ch, at] of SHIPPED) {
        await chapter(t, ch, { at, time: 600 });
        await waitArt(t);
        const r = await t.page.evaluate((ch) => {
          const sc = window.__vovScene, PA = sc.PA, roster = sc.CHARACTER_ICONIC_TRAITS, man = ART_MANIFEST_PX['32'], e = man['chars-ch' + ch];
          const look = { shirt: '#808080', pants: '#404040', hat: 'none', skin: 1 }, tired = { ...look, tired: true };
          const id = 'player' + ch, npc = Object.keys(roster).find((k) => roster[k].ch === ch && roster[k].slot === 1);
          const info = (c) => {
            const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let h = 0, top = -1, ys = 0, n = 0;
            for (let i = 0; i < d.length; i += 4) {
              h = (h * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13 + d[i + 3]) | 0;
              if (d[i + 3] > 0) { const y = Math.floor(i / 4 / c.width); if (top < 0) top = y; if (y < 40) { ys += y; n++; } }
            }
            return { h, top, cy: n ? ys / n : 0 };
          };
          const out = { tiredRow: e && e.tiredRow, rows: e && e.rows, faces: {}, srcs: new Set(), useSame: true, npcSame: true, offSame: null };
          for (const face of ['down', 'up', 'left', 'right']) {
            const f = { differ: 0, cells: 0, dTop: 0, dCy: 0, stride: 0 };
            for (const fr of ['idle', 'walk0', 'walk1', 'walk2', 'walk3', 'walk4', 'walk5']) {
              const a = PA.personSprite(id, look, face, fr, 32), b = PA.personSprite(id, tired, face, fr, 32);
              out.srcs.add(b.source);
              const A = info(a.c), B = info(b.c);
              f.cells++; if (A.h !== B.h) f.differ++;
              if (fr !== 'idle') { f.stride++; f.dTop += B.top - A.top; f.dCy += B.cy - A.cy; }
              const na = PA.personSprite(npc, look, face, fr, 32), nb = PA.personSprite(npc, tired, face, fr, 32);
              if (info(na.c).h !== info(nb.c).h) out.npcSame = false;
            }
            for (const fr of ['use0', 'use1', 'use2', 'use3', 'use4']) if (info(PA.personSprite(id, look, face, fr, 32).c).h !== info(PA.personSprite(id, tired, face, fr, 32).c).h) out.useSame = false;
            f.dTop /= f.stride; f.dCy /= f.stride;
            out.faces[face] = f;
          }
          // without the row in the manifest (an older sheet) the tired look draws the normal cells
          const keep = e.tiredRow; delete e.tiredRow;
          try { out.offSame = info(PA.personSprite(id, tired, 'down', 'walk1', 32).c).h === info(PA.personSprite(id, look, 'down', 'walk1', 32).c).h; } finally { e.tiredRow = keep; }
          out.srcs = [...out.srcs];
          return out;
        }, ch);
        t.log(`Ch ${ch}: ${JSON.stringify(r.faces)}`);
        t.equal([r.tiredRow, r.rows], [4, 5], `chars-ch${ch} ships the steward's tired walk as row 4 after the four actors`);
        t.equal(r.srcs, ['wave3-atlas'], `Ch ${ch} tired cells are whole native cells`);
        for (const [face, f] of Object.entries(r.faces)) {
          t.equal(f.differ, f.cells, `Ch ${ch} ${face}: every idle and walk cell has its own tired drawing (${f.differ}/${f.cells})`);
          t.expect(f.dTop >= 0.5 && f.dCy >= 0.4, `Ch ${ch} ${face}: the tired stride sags (head top ${f.dTop.toFixed(2)} px lower, upper body ${f.dCy.toFixed(2)} px lower on average)`);
        }
        t.expect(r.useSame, `Ch ${ch}: the tool cells are the same whether tired or not`);
        t.expect(r.npcSame, `Ch ${ch}: named people never draw the steward's tired row`);
        t.expect(r.offSame, `Ch ${ch}: a sheet without a tired row draws the normal cells`);
      }
    },
  },
  {
    name: 'W4-OD164 in play a tired walk draws the tired row; a rested walk and the same walk under the tool never do',
    viewports: ['desktop'],
    async run(t) {
      const [ch] = SHIPPED[0];
      const walk = async (energy) => {
        await chapter(t, ch);
        await waitArt(t);
        await t.page.evaluate((e) => { const S = window.__vovApp.gm.S; S.energy = e; S.player.walk = 0; }, energy);
        await t.page.keyboard.down('ArrowRight');
        const out = await t.page.evaluate((ch) => {
          const sc = window.__vovScene, R = sc.R, PA = sc.PA, A = window.__vovApp.gm.anim, pl = window.__vovApp.gm.S.player, res = { n: 0, tired: 0, normal: 0, other: [], st: new Set() };
          for (let i = 0; i < 120; i++) {
            window.__game.step(1);
            if (!pl.moving || !R.playerSprite) continue;
            res.n++; res.st.add(A.st);
            // a native sheet's cell is the same canvas whatever the look, so the chapter look is not needed here
            const f = R.lastAct.frame, base = {};
            const t1 = PA.personSprite('player' + ch, { ...base, tired: true }, pl.face, f, R.u), n1 = PA.personSprite('player' + ch, base, pl.face, f, R.u);
            if (R.playerSprite.c === t1.c && t1.c !== n1.c) res.tired++;
            else if (R.playerSprite.c === n1.c) res.normal++;
            else res.other.push(f);
          }
          res.st = [...res.st];
          return res;
        }, ch);
        await t.page.keyboard.up('ArrowRight');
        await t.game('step', 1);
        return out;
      };
      const rested = await walk(100), tired = await walk(10);
      t.log(JSON.stringify({ rested, tired }));
      t.expect(rested.n >= 60 && rested.st.every((s) => s === 'WALK'), `Ch ${ch}: a rested walk (${rested.n} moving frames, ${rested.st.join('/')})`);
      t.equal([rested.tired, rested.normal], [0, rested.n], `Ch ${ch}: a rested walk draws only the normal rows`);
      t.expect(tired.n >= 40 && tired.st.every((s) => s === 'FATIGUED_WALK'), `Ch ${ch}: a tired walk at energy 10 (${tired.n} moving frames, ${tired.st.join('/')})`);
      t.equal([tired.tired, tired.normal], [tired.n, 0], `Ch ${ch}: every frame of a tired walk draws the tired row (${tired.other.join(',')})`);
      await t.shot(`w4-b27-ch${ch}-tired-walk`);
    },
  },
  {
    name: 'W4-OD164 the About credit names the chapters whose people come from the AI-made sheets (Decision 4, CD-WF0-04)',
    viewports: ['desktop'],
    async run(t) {
      const top = Math.max(3, ...SHIPPED.map(([c]) => c));
      await chapter(t, 1);
      await t.game('scene', 'about');
      const about = await t.page.textContent('#screen');
      if (top < 6) t.expect(new RegExp(`the Chapter 1–${top} people were made for this game with AI image tools`).test(about), `About names the Chapter 1–${top} people as AI-made`);
      else t.expect(/the stewards and named people of every chapter\b.* were made for this game with AI image tools/.test(about), 'About names every chapter\'s stewards and named people as AI-made');
      // W4-B28: the townsfolk draw from the Blender-px atlases until chars-folk ships; About names Blender exactly then
      const folk = await t.page.evaluate(() => !!ART_MANIFEST_PX['32']['chars-folk']);
      t.equal(/Blender renders/.test(about), !folk, `About names Blender renders only while the townsfolk still use them (chars-folk ${folk ? 'ships' : 'not shipped'})`);
      if (folk) t.expect(/to the passing townsfolk, were made for this game with AI image tools/.test(about), 'About names the passing townsfolk as AI-made');
      t.expect(!/finished by hand/i.test(about), 'never "finished by hand"');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W4-OD164 chars-ch4..6 are recorded, packed with their tired rows and inside the WF-3 overworld budget',
    node: true,
    async run(t) {
      const r = spawnSync(process.execPath, ['tools/check-pipeline.mjs', '--only', 'atlas_batches', '--json'], { cwd: fileURLToPath(GAME), encoding: 'utf8' });
      const gate = JSON.parse(r.stdout).gates[0];
      t.log(gate.notes.join(' | '));
      t.expect(gate.passed, `atlas_batches passes (${gate.failures.join('; ')})`);
      const pxm = readJson('art-src/px-manifest.json'), man = readJson('assets/px/manifest.json')['32'];
      let bytes = 0;
      for (const n of ['chars-ch1', 'chars-ch2', 'chars-ch3', 'chars-ch4', 'chars-ch5', 'chars-ch6', 'chars-folk']) if (man[n]) bytes += fs.statSync(new URL('assets/' + man[n].file, GAME)).size;
      t.expect(bytes <= 320 * 1024, `overworld sheets ${(bytes / 1024).toFixed(1)} KB <= 320 KB (Owner Decision 182)`);
      for (const [ch] of SHIPPED) {
        const rec = pxm.assets['chars-ch' + ch], e = man['chars-ch' + ch];
        t.expect(rec && !(pxm.pending || {})['chars-ch' + ch], `chars-ch${ch} moved from pending into assets`);
        t.equal(rec.actors[0].tool, `player${ch}-tool.png`, `chars-ch${ch}: the steward's tool sheet is recorded`);
        t.equal(rec.actors[0].tired, `player${ch}-tired.png`, `chars-ch${ch}: the steward's tired-walk sheet is recorded`);
        t.equal([e.w, e.h, e.rows, e.tiredRow, e.perDir], [1638, 315, 5, 4, 13], `chars-ch${ch}: 1638x315, 5 rows (tired row 4), 13 cells per direction`);
      }
    },
  },
  {
    name: 'W4-OD164 owner-look captures of each shipped Ch 4-6 steward: four facings, walk, tired walk, tool use and night (Decision 94)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      for (const [ch] of SHIPPED) {
        for (const [time, tag] of [[600, 'day'], [1290, 'night']]) {
          await chapter(t, ch, { time, weather: 'clear' });
          await waitArt(t);
          const pose = (face, st, k, tool) => t.page.evaluate(([face, st, k, tool]) => {
            const app = window.__vovApp, sc = window.__vovScene, R = sc.R, A = app.gm.anim, S = app.gm.S, TK = sc.TICK_MS, T = 300000;
            window.__game.act('clock', T);
            S.player.face = face; S.player.moving = st.endsWith('WALK'); S.player.walk = k * 7;
            if (tool) { Object.assign(A, { st, tool, len: 15, imp: 3, t0: A.tick - k }); R.useBeat = 3 * TK; R.useT = T - k * TK - 1; }
            else { Object.assign(A, { st, tool: null }); R.useT = -1e9; }
            R.feel = []; R.lastTool = null;
            window.__game.act('render');
            return { frame: R.lastAct.frame, tool: R.lastAct.tool, src: R.nat ? 'wave3-atlas' : 'blender-px', tired: R.tiredDrawn };
          }, [face, st, k, tool]);
          const shots = tag === 'night' || t.vp.width < 700 ? [['down', 'IDLE', 0, null, 'idle-down']]
            : [['down', 'IDLE', 0, null, 'idle-down'], ['up', 'IDLE', 0, null, 'idle-up'], ['left', 'IDLE', 0, null, 'idle-left'], ['right', 'IDLE', 0, null, 'idle-right'],
              ['right', 'WALK', 1, null, 'walk-right'], ['down', 'FATIGUED_WALK', 1, null, 'tired-walk-down'], ['left', 'FATIGUED_WALK', 3, null, 'tired-walk-left'],
              // the hoe as each chapter really uses it: struck in Ch 4, pushed as the Garden tiller in Ch 5-6
              ...(ch < 5 ? [['down', 'ACT_STRIKE', 1, 'hoe', 'hoe-overhead-down'], ['left', 'ACT_STRIKE', 3, 'hoe', 'hoe-impact-left']]
                : [['down', 'ACT_TILLER', 3, 'hoe', 'tiller-push-down'], ['left', 'ACT_STRIKE', 3, 'pick', 'pick-impact-left']]),
              ['down', 'ACT_STRIKE', 1, 'axe', 'axe-overhead-down'], ['up', 'ACT_STRIKE', 2, 'axe', 'axe-swing-up'], ['left', 'ACT_POUR', 2, 'jug', 'jug-pour-left']];
          const vp = t.vp.width < 700 ? 'mobile' : 'desktop';
          for (const [face, st, k, tool, name] of shots) {
            const r = await pose(face, st, k, tool);
            t.expect(r.src === 'wave3-atlas', `Ch ${ch} ${tag} ${name}: drawn from the native sheet (${JSON.stringify(r)})`);
            const full = await t.shot(`w4-b27-ch${ch}-${tag}-${name}-${vp}`, { wait: false });
            // and the steward up close: 3 x 3.5 tiles around the feet, from the same frame
            const clip = await t.page.evaluate(() => {
              const sc = window.__vovScene, pl = window.__vovApp.gm.S.player, p = sc.tileToScreen(pl.x, pl.y), b = sc.R.canvas.getBoundingClientRect(), ts = sc.R.ts;
              return { x: Math.max(0, b.left + p.x - 1.5 * ts), y: Math.max(0, b.top + p.y - 2.6 * ts), width: 3 * ts, height: 3.5 * ts };
            });
            await t.page.screenshot({ path: full.file.replace(/\.png$/, '-zoom.png'), clip });
          }
          await t.game('act', 'clock', null);
        }
      }
    },
  },
];
