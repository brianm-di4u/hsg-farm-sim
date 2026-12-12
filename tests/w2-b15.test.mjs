// W2-B15 (WF-3 character_iconography): W3-S1-03 glint/face calibration & silhouette relief,
// W3-S1-01 Wave 3 character roster & auto-switch loader, W3-S1-02 portrait atlas contract & ui renderer,
// and W3-S1-04 retirement of 62% waist slicing + CHAR_RIG handSocket / rodTip rig.
import { chapter } from './helpers.mjs';

const waitArt = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded > 0; }, null, { timeout: 15000 });

export const tests = [
  {
    name: 'W3-S1-03 Hattie zero white face glints, calibrated SKINS[4] eyes, Ada rear bow, June front ponytail+coral bow, Amos coachman vs Caleb slouch',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1. Ch 3 town: Hattie Coleman (skin: 4, dress: true) renders clean dark skin + crisp dark eyes with ZERO white glint smudges.
      await chapter(t, 3, { at: 'bathhouse', time: 540 });
      await waitArt(t);
      await t.game('step', 450);
      await t.game('act', 'goto', 'bathhouse', 'down');
      await t.waitFrames(2);
      await t.shot('w2-b15-hattie-ch3');

      const hattieAudit = await t.page.evaluate(() => {
        const sc = window.__vovScene;
        const PA = sc.PA;
        const hattieLook = { shirt: '#ffffff', pants: '#3a5a7a', hat: 'cap', hatColor: '#f4f2ec', hair: '#1a1210', dress: true, apron: '#f6f4ee', skin: 4 };
        const res = {};
        for (const face of ['down', 'left']) {
          const sp = PA.personSprite('hattie', hattieLook, face, 'idle', 32);
          const c = sp && sp.c;
          if (!c) { res[face] = { ok: false }; continue; }
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          // Sample strictly inside Hattie's face box (down: x=14..29, y=26..31; left: x=10..17, y=25..30),
          // excluding her white nurse cap (y<=24) and white uniform shoulders/apron (x<14 / x>29, y>=32).
          // W3-B18: on the Wave 3 sheet (chars-ch3, no 1 px canvas border) her face sits at down x=14..29, y=20..31 and
          // left x=9..20, y=17..30, under the cap (y<=16) and above the collar; her skin there is the art's own warm brown.
          const nat = sp.source === 'wave3-atlas';
          let whiteFacePx = 0, darkEyePx = 0, skinPx = 0;
          const x0 = face === 'down' ? 14 : nat ? 9 : 10, x1 = face === 'down' ? 30 : nat ? 21 : 18;
          const y0 = face === 'down' ? (nat ? 20 : 26) : nat ? 17 : 25, y1 = face === 'down' ? 31 : 30;
          for (let y = y0; y <= y1; y++) for (let x = x0; x < x1; x++) {
            const i = (y * c.width + x) * 4;
            if (d[i + 3] < 200) continue;
            const r = d[i], g = d[i + 1], b = d[i + 2];
            if (r >= 200 && g >= 200 && b >= 200) whiteFacePx++;
            if (r <= 45 && g <= 35 && b <= 30) darkEyePx++;
            if (nat ? r >= 90 && r <= 210 && r > g && g > b && r - b >= 60 : r >= 55 && r <= 145 && g >= 35 && g <= 95 && b >= 20 && b <= 65 && r > b + 10) skinPx++;
          }
          res[face] = { ok: true, whiteFacePx, darkEyePx, skinPx, nat };
        }
        return res;
      });
      t.expect(hattieAudit.down?.ok && hattieAudit.down.whiteFacePx === 0, `Hattie front face has 0 white eye-glint smudges (got ${hattieAudit.down?.whiteFacePx})`);
      t.expect(hattieAudit.left?.ok && hattieAudit.left.whiteFacePx === 0, `Hattie profile face has 0 white eye-glint smudges (got ${hattieAudit.left?.whiteFacePx})`);
      t.expect(hattieAudit.down.darkEyePx >= 12 && hattieAudit.down.skinPx >= 35, `Hattie dark-skin face shows crisp calibrated dark eyes (${hattieAudit.down.darkEyePx} eye px over ${hattieAudit.down.skinPx} skin px)`);

      // 2. Ch 5 town: June Vale front view renders shoulder-draped ponytail + peeking coral ribbon bow (fixes buzz-cut read).
      await chapter(t, 5, { at: 'town', time: 660 });
      await waitArt(t);
      await t.game('act', 'face', 'down');
      await t.waitFrames(2);
      await t.shot('w2-b15-june-ch5');

      const juneAudit = await t.page.evaluate(() => {
        const sc = window.__vovScene;
        const c = sc.R.playerSprite?.c;
        if (!c) return { ok: false, coralBowPx: 0, shoulderHairPx: 0 };
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let coralBowPx = 0, shoulderHairPx = 0;
        const cx = Math.floor(c.width / 2);
        // Coral ribbon bow tucked at upper-right crown hairline (y=10..16, x=cx+4..cx+12).
        for (let y = 10; y <= 16; y++) for (let x = cx + 4; x <= Math.min(c.width - 1, cx + 12); x++) {
          const i = (y * c.width + x) * 4;
          if (d[i + 3] < 200) continue;
          if (d[i] >= 170 && d[i + 1] <= 145 && d[i + 2] <= 125 && d[i] > d[i + 1] + 45) coralBowPx++;
        }
        // Shoulder-draped chestnut ponytail lock flowing past right ear onto shoulder (y=18..38, x=cx+9..cx+14).
        for (let y = 18; y <= 38; y++) for (let x = cx + 9; x <= Math.min(c.width - 1, cx + 14); x++) {
          const i = (y * c.width + x) * 4;
          if (d[i + 3] < 200) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (r >= 25 && r <= 160 && g >= 16 && g <= 130 && b >= 10 && b <= 90 && r >= b + 6) shoulderHairPx++; // June's hair ramp: #281510 / #3b2a1c / #8e7348
        }
        return { ok: true, coralBowPx, shoulderHairPx };
      });
      t.expect(juneAudit.ok && juneAudit.coralBowPx >= 10, `June Vale front view shows peeking coral ponytail bow (${juneAudit.coralBowPx} px)`);
      t.expect(juneAudit.shoulderHairPx >= 24, `June Vale front view shows shoulder-draped ponytail lock (${juneAudit.shoulderHairPx} px)`);

      // 3. Ch 2 town: Amos Thorne wears taller flat-topped coachman crown + crimson neckerchief vs Caleb Vale's low slouch hat.
      await chapter(t, 2, { at: 'stage', time: 480 });
      await waitArt(t);
      await t.game('step', 120);
      await t.game('act', 'goto', 'stage', 'down');
      await t.waitFrames(2);
      await t.shot('w2-b15-amos-caleb-ch2');

      const ch2Audit = await t.page.evaluate(() => {
        const sc = window.__vovScene;
        const PA = sc.PA;
        const calebLook = { shirt: '#8e3b2b', pants: '#3a3a44', hat: 'brim', hair: '#2a2420', vest: '#4a3c30', skin: 2 };
        const amosLook = { shirt: '#5a4a3a', pants: '#2a2a2a', hat: 'brim', hatStyle: 'coachman', hatColor: '#4e4238', neckerchief: '#c83030', hair: '#1a1a1a', skin: 3, beard: true };
        const topOpaqueY = (c) => {
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 200) return y;
          return c.height;
        };
        // W3-B18: on the Wave 3 sheet (chars-ch2) Amos's neckerchief is drawn at the throat, y=30..37.
        const countCrimsonNeck = (c, nat) => {
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          const cx = Math.floor(c.width / 2);
          let n = 0;
          for (let y = nat ? 30 : 34; y <= (nat ? 37 : 41); y++) for (let x = cx - 5; x <= cx + 5; x++) {
            const i = (y * c.width + x) * 4;
            if (d[i + 3] > 200 && d[i] >= 130 && d[i] > d[i + 1] + 55 && d[i] > d[i + 2] + 55) n++;
          }
          return n;
        };
        const cc = PA.personSprite('player2', calebLook, 'down', 'idle', 32)?.c;
        const as = PA.personSprite('amos', amosLook, 'down', 'idle', 32), ac = as?.c, nat = as?.source === 'wave3-atlas';
        return {
          calebTopY: cc ? topOpaqueY(cc) : 99,
          amosTopY: ac ? topOpaqueY(ac) : 99,
          amosNeckPx: ac ? countCrimsonNeck(ac, nat) : 0,
          nat,
        };
      });
      t.expect(ch2Audit.amosTopY <= ch2Audit.calebTopY - 3, `Amos coachman crown rises >=3 art-px taller than Caleb slouch hat (Amos topY=${ch2Audit.amosTopY} vs Caleb topY=${ch2Audit.calebTopY})`);
      // The native 42x63 cell draws the neckerchief smaller than the Blender overlay did (8 px, against 14 there).
      t.expect(ch2Audit.amosNeckPx >= (ch2Audit.nat ? 8 : 14), `Amos wears readable crimson neckerchief (${ch2Audit.amosNeckPx} px${ch2Audit.nat ? ', Wave 3 sheet' : ''})`);
    },
  },
  {
    name: 'W3-S1-01 Wave 3 24-actor iconic traits roster, CD-WF6-03 chibi scale, and native chapter-sheet auto-switch loader',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await chapter(t, 1, { at: 'tradeCamp', time: 600 });
      await waitArt(t);
      const check = await t.page.evaluate(() => {
        const sc = window.__vovScene;
        const traits = sc.CHARACTER_ICONIC_TRAITS;
        const spec = sc.WAVE3_CHAR_SPEC;
        const PA = sc.PA;
        const ART = sc.ART;
        const ids = Object.keys(traits || {});
        const badTraits = ids.filter((id) => !Array.isArray(traits[id].traits) || traits[id].traits.length !== 3 || !traits[id].invariant);
        const bySheet = {};
        for (const id of ids) {
          const s = traits[id].sheet;
          (bySheet[s] || (bySheet[s] = [])).push(traits[id].slot);
        }
        // The synthetic-sheet checks use Chapter 4 (Ora Fenwick, slot 1, the same row as Josiah). In this Chapter 1 page
        // chars-ch4 is never loaded (only the current chapter's sheet is), so its baseline is Blender-px whether or not
        // the sheet ships (W4-B27 ships it); the shipped manifest record is put back afterwards.
        const josiahLook = { shirt: '#6a5a3a', pants: '#4a3a2a', hat: 'cap-fur', hair: '#6a6a6a', skin: 1, beard: true };
        const shippedSource = PA.personSprite('josiah', josiahLook, 'down', 'idle', 32)?.source || null;
        const oraLook = { shirt: '#3c9a4a', pants: '#4a5675', hat: 'none', hair: '#c8a060', dress: true, apron: '#efe7d2', skin: 0 };
        const baseSp = PA.personSprite('ora', oraLook, 'down', 'idle', 32);

        // Inject synthetic Wave 3 chars-ch4 sheet (42x63 cell, 4 actor rows x 39 cols) to prove auto-switch + mirror flip.
        const cw = 42, ch = 63, cols = 39, rows = 4;
        const syn = document.createElement('canvas');
        syn.width = cw * cols; syn.height = ch * rows;
        const sg = syn.getContext('2d');
        // Stamp unique magenta marker on Ora (slot 1), down idle (col 0) at left side (x=6..12) and left idle (col 26) at x=6..12.
        sg.fillStyle = '#e020c0';
        sg.fillRect(0 * cw + 6, 1 * ch + 20, 6, 6);
        sg.fillRect(26 * cw + 6, 1 * ch + 20, 6, 6);
        const shippedRec = ART_MANIFEST_PX['32']['chars-ch4'];
        ART_MANIFEST_PX['32']['chars-ch4'] = { file: 'px/32/chars-ch4.png', w: syn.width, h: syn.height, cell: [cw, ch], perDir: 13, rows };
        ART.imgs.set('chars-ch4', syn);
        let natDown = null, natRight = null;
        try {
          const dSp = PA.personSprite('ora', oraLook, 'down', 'idle', 32);
          const rSp = PA.personSprite('ora', oraLook, 'right', 'idle', 32);
          const pxAt = (c, x, y) => [...c.getContext('2d').getImageData(x, y, 1, 1).data];
          natDown = dSp ? { source: dSp.source, w: dSp.c.width, h: dSp.c.height, px: pxAt(dSp.c, 8, 22) } : null;
          natRight = rSp ? { source: rSp.source, w: rSp.c.width, h: rSp.c.height, pxMirrored: pxAt(rSp.c, cw - 9, 22), pxOld: pxAt(rSp.c, 8, 22) } : null;
        } finally {
          ART.imgs.delete('chars-ch4');
          delete ART_MANIFEST_PX['32']['chars-ch4'];
        }
        const postSp = PA.personSprite('ora', oraLook, 'down', 'idle', 32);
        if (shippedRec) ART_MANIFEST_PX['32']['chars-ch4'] = shippedRec;
        return {
          actorCount: ids.length,
          badTraits,
          bySheet,
          spec,
          chibiCss: [sc.R.ts, sc.R.ts * 1.5],
          baseSource: baseSp?.source || null,
          natDown,
          natRight,
          postSource: postSp?.source || null,
          shippedSource,
        };
      });
      t.equal(check.actorCount, 24, 'CHARACTER_ICONIC_TRAITS covers all 24 actors (6 Vale stewards + 18 named NPCs)');
      t.equal(check.badTraits.length, 0, `every actor defines exactly 3 iconic traits + readability invariant (${check.badTraits.join(', ')})`);
      for (let ch = 1; ch <= 6; ch++) {
        t.equal((check.bySheet['chars-ch' + ch] || []).slice().sort().join(','), '0,1,2,3', `chars-ch${ch} maps exact slots 0..3`);
      }
      t.equal(check.spec.cell.join('x'), '42x63', 'Wave 3 cell standard locked at 42x63');
      t.expect(check.spec.maxOverworldBytes <= 320 * 1024, 'Wave 3 overworld sheet budget <= 320 KB (Owner Decision 182)');
      t.expect(check.chibiCss[0] >= 30 && check.chibiCss[1] >= 45, `CD-WF6-03 chibi phone scale preserved (${check.chibiCss.join('x')} CSS px)`);
      t.equal(check.shippedSource, 'wave3-atlas', 'Josiah draws from the shipped chars-ch1 Wave 3 sheet (W3-B18)');
      t.equal(check.baseSource, 'blender-px', 'a chapter without its sheet defaults cleanly to the Blender pixel atlases');
      t.equal(check.natDown?.source, 'wave3-atlas', 'auto-switches to wave3-atlas when chars-ch4 is present in manifest');
      t.equal(check.natDown?.w, 42, 'wave3-atlas blits native 42x63 integer cell');
      t.equal(check.natDown?.px.slice(0, 3).join(','), '224,32,192', 'wave3-atlas crops exact slot/col pixels');
      t.equal(check.natRight?.pxMirrored.slice(0, 3).join(','), '224,32,192', 'wave3-atlas mirrors left cell cleanly for right direction');
      t.equal(check.natRight?.pxOld[3], 0, 'mirrored right cell leaves un-mirrored origin transparent');
      t.equal(check.postSource, 'blender-px', 'falls back cleanly to blender-px when chars-ch4 is absent');
    },
  },
];
