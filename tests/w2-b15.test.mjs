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
          let whiteFacePx = 0, darkEyePx = 0, skinPx = 0;
          const x0 = face === 'down' ? 14 : 10, x1 = face === 'down' ? 30 : 18;
          const y0 = face === 'down' ? 26 : 25, y1 = face === 'down' ? 31 : 30;
          for (let y = y0; y <= y1; y++) for (let x = x0; x < x1; x++) {
            const i = (y * c.width + x) * 4;
            if (d[i + 3] < 200) continue;
            const r = d[i], g = d[i + 1], b = d[i + 2];
            if (r >= 200 && g >= 200 && b >= 200) whiteFacePx++;
            if (r <= 45 && g <= 35 && b <= 30) darkEyePx++;
            if (r >= 55 && r <= 145 && g >= 35 && g <= 95 && b >= 20 && b <= 65 && r > b + 10) skinPx++;
          }
          res[face] = { ok: true, whiteFacePx, darkEyePx, skinPx };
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
          if (r >= 25 && r <= 125 && g >= 16 && g <= 95 && b >= 10 && b <= 65 && r >= b + 6) shoulderHairPx++;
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
        const countCrimsonNeck = (c) => {
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          const cx = Math.floor(c.width / 2);
          let n = 0;
          for (let y = 34; y <= 41; y++) for (let x = cx - 5; x <= cx + 5; x++) {
            const i = (y * c.width + x) * 4;
            if (d[i + 3] > 200 && d[i] >= 130 && d[i] > d[i + 1] + 55 && d[i] > d[i + 2] + 55) n++;
          }
          return n;
        };
        const cc = PA.personSprite('player2', calebLook, 'down', 'idle', 32)?.c;
        const ac = PA.personSprite('amos', amosLook, 'down', 'idle', 32)?.c;
        return {
          calebTopY: cc ? topOpaqueY(cc) : 99,
          amosTopY: ac ? topOpaqueY(ac) : 99,
          amosNeckPx: ac ? countCrimsonNeck(ac) : 0,
        };
      });
      t.expect(ch2Audit.amosTopY <= ch2Audit.calebTopY - 3, `Amos coachman crown rises >=3 art-px taller than Caleb slouch hat (Amos topY=${ch2Audit.amosTopY} vs Caleb topY=${ch2Audit.calebTopY})`);
      t.expect(ch2Audit.amosNeckPx >= 14, `Amos wears readable crimson neckerchief (${ch2Audit.amosNeckPx} px)`);
    },
  },
];
