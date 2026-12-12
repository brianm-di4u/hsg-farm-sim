import { chapter, click } from './helpers.mjs';

export const tests = [
  {
    name: 'title and hooks',
    async run(t) {
      const s = await t.state();
      t.equal(s.scene, 'title', 'starts on the title');
      t.expect(t.loadMs < 2000, `hooks ready in ${t.loadMs} ms (< 2000)`);
      for (const a of ['newgame', 'open']) t.expect(await t.page.$(`[data-act="${a}"]`), `title has ${a}`);
      t.expect(await t.page.$('.title-menu button[disabled]'), 'Continue disabled without a save');
      await t.shot('01-title');
      await t.checkLayout();
    },
  },
  {
    name: 'help and about',
    async run(t) {
      await click(t, 'open', 'help');
      const help = await t.page.textContent('#screen');
      t.expect(/Controls/.test(help) && /touch pad/i.test(help) && /game content/i.test(help), 'help covers controls and the game-content note');
      await t.shot('02-help');
      await t.checkLayout();
      await click(t, 'close');
      await click(t, 'open', 'about');
      const about = await t.page.textContent('#screen');
      t.expect(/MIT/.test(about) && /mulberry32/.test(about), 'about credits license and samples');
      await t.shot('03-about');
      await t.checkLayout();
    },
  },
  {
    name: 'new game shows the chapter intro then the farm',
    async run(t) {
      await t.seed(3);
      await t.game('newGame', { skipIntro: false });
      let s = await t.state();
      t.equal(s.modal, 'card', 'intro card first');
      const txt = await t.page.textContent('#screen');
      t.expect(/Steam Valley/.test(txt) && /Calfait Creek/.test(txt) && /Source:/.test(txt), 'intro names the chapter and cites a source');
      await t.shot('03b-intro-card');
      await t.checkLayout();
      await click(t, 'cardnext');
      s = await t.state();
      t.equal(s.modal, null, 'card closed');
      t.equal(s.ch, 1, 'chapter 1');
      t.equal(s.date, 'Spring 1, 1807', 'date label');
      await t.game('pause');
      await t.shot('04-game');
      await t.checkLayout();
    },
  },
  {
    name: 'responsive phone portrait, small phone, landscape, safe-area, and modal isolation',
    viewports: ['mobile'],
    async run(t) {
      const restoreVp = async () => {
        await t.page.setViewportSize({ width: t.vp.width, height: t.vp.height });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.waitFrames(2);
      };
      try {
        // 1. Safe-area tokens (--safe-t/r/b/l) exist and inset #hud, #hotbar, #touch, .screen, and .dialog.
        await chapter(t, 1);
        const safeCheck = await t.page.evaluate(() => {
          const de = document.documentElement;
          const measure = () => ({
            hud: getComputedStyle(document.getElementById('hud')),
            hotbar: getComputedStyle(document.getElementById('hotbar')),
            touch: getComputedStyle(document.getElementById('touch')),
            screen: getComputedStyle(document.getElementById('screen')),
          });
          const readNums = () => {
            const m = measure();
            return {
              hudT: parseFloat(m.hud.paddingTop),
              hudL: parseFloat(m.hud.paddingLeft),
              hudR: parseFloat(m.hud.paddingRight),
              hotB: parseFloat(m.hotbar.bottom),
              touchL: parseFloat(m.touch.left),
              touchR: parseFloat(m.touch.right),
              touchB: parseFloat(m.touch.bottom),
              scrT: parseFloat(m.screen.paddingTop),
              scrB: parseFloat(m.screen.paddingBottom),
              scrL: parseFloat(m.screen.paddingLeft),
              scrR: parseFloat(m.screen.paddingRight),
            };
          };
          const a = readNums();
          de.style.setProperty('--safe-t', '20px');
          de.style.setProperty('--safe-r', '24px');
          de.style.setProperty('--safe-b', '18px');
          de.style.setProperty('--safe-l', '22px');
          const b = readNums();
          const cssRules = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } }).map((r) => r.cssText).join('\n');
          de.style.removeProperty('--safe-t');
          de.style.removeProperty('--safe-r');
          de.style.removeProperty('--safe-b');
          de.style.removeProperty('--safe-l');
          return {
            hasEnv: /--safe-t:\s*env\(safe-area-inset-top/.test(cssRules)
              && /--safe-r:\s*env\(safe-area-inset-right/.test(cssRules)
              && /--safe-b:\s*env\(safe-area-inset-bottom/.test(cssRules)
              && /--safe-l:\s*env\(safe-area-inset-left/.test(cssRules),
            dHudT: Math.round(b.hudT - a.hudT),
            dHudL: Math.round(b.hudL - a.hudL),
            dHudR: Math.round(b.hudR - a.hudR),
            dHotB: Math.round(b.hotB - a.hotB),
            dTouchL: Math.round(b.touchL - a.touchL),
            dTouchR: Math.round(b.touchR - a.touchR),
            dTouchB: Math.round(b.touchB - a.touchB),
            dScrT: Math.round(b.scrT - a.scrT),
            dScrB: Math.round(b.scrB - a.scrB),
            dScrL: Math.round(b.scrL - a.scrL),
            dScrR: Math.round(b.scrR - a.scrR),
          };
        });
        t.expect(safeCheck.hasEnv, 'defines --safe-t/r/b/l via env(safe-area-inset-*)');
        t.equal(safeCheck.dHudT, 20, '#hud respects --safe-t');
        t.equal(safeCheck.dHudL, 22, '#hud respects --safe-l');
        t.equal(safeCheck.dHudR, 24, '#hud respects --safe-r');
        t.equal(safeCheck.dHotB, 18, '#hotbar respects --safe-b');
        t.equal(safeCheck.dTouchL, 22, '#touch respects --safe-l');
        t.equal(safeCheck.dTouchR, 24, '#touch respects --safe-r');
        t.equal(safeCheck.dTouchB, 18, '#touch respects --safe-b');
        t.equal(safeCheck.dScrT, 20, '.screen respects --safe-t');
        t.equal(safeCheck.dScrB, 18, '.screen respects --safe-b');
        t.equal(safeCheck.dScrL, 22, '.screen respects --safe-l');
        t.equal(safeCheck.dScrR, 24, '.screen respects --safe-r');

        // 2. Mobile .px .hbtn targets are >= 44x44px.
        const hbtns = await t.page.$$eval('#hud .hbtn', (els) => els.map((e) => {
          const r = e.getBoundingClientRect();
          return { label: e.getAttribute('aria-label'), w: Math.round(r.width), h: Math.round(r.height) };
        }));
        t.equal(hbtns.length, 3, 'three HUD icon buttons present');
        for (const b of hbtns) t.expect(b.w >= 44 && b.h >= 44, `.hbtn "${b.label}" >= 44x44 (${b.w}x${b.h})`);

        // 5. Modal isolation on mobile: #hotbar and #touch hide whenever any modal (including dialog) is open, and .dialog respects --safe-b.
        t.equal(await t.page.$eval('#hotbar', (e) => e.hidden), false, '#hotbar visible in live play');
        t.equal(await t.page.$eval('#touch', (e) => e.hidden), false, '#touch visible in live play');
        await t.game('act', 'talk', 'josiah');
        let s = await t.state();
        t.equal(s.modal, 'dialog', 'dialogue modal opens');
        const dlgCheck = await t.page.evaluate(() => {
          const hot = document.getElementById('hotbar');
          const touch = document.getElementById('touch');
          const dlg = document.querySelector('.dialog');
          const b0 = parseFloat(getComputedStyle(dlg).bottom);
          document.documentElement.style.setProperty('--safe-b', '18px');
          const b1 = parseFloat(getComputedStyle(dlg).bottom);
          document.documentElement.style.removeProperty('--safe-b');
          return {
            hotHidden: hot.hidden,
            touchHidden: touch.hidden,
            hotDisp: getComputedStyle(hot).display,
            touchDisp: getComputedStyle(touch).display,
            dDlgB: Math.round(b1 - b0),
          };
        });
        t.equal(dlgCheck.hotHidden, true, '#hotbar hidden during dialogue');
        t.equal(dlgCheck.touchHidden, true, '#touch hidden during dialogue');
        t.equal(dlgCheck.hotDisp, 'none', '#hotbar display:none during dialogue');
        t.equal(dlgCheck.touchDisp, 'none', '#touch display:none during dialogue');
        t.equal(dlgCheck.dDlgB, 18, '.dialog respects --safe-b');
        await t.game('act', 'closeAll');
        await t.game('scene', 'inventory');
        t.equal(await t.page.$eval('#hotbar', (e) => e.hidden), true, '#hotbar hidden during inventory modal');
        t.equal(await t.page.$eval('#touch', (e) => e.hidden), true, '#touch hidden during inventory modal');
        await t.game('act', 'closeAll');
        t.equal(await t.page.$eval('#hotbar', (e) => e.hidden), false, '#hotbar restored after closing modal');
        t.equal(await t.page.$eval('#touch', (e) => e.hidden), false, '#touch restored after closing modal');

        // 3. 320x568 small-phone Title: overflow-y:auto and all buttons + .title-note fit completely inside 320x568.
        await t.page.setViewportSize({ width: 320, height: 568 });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.game('scene', 'title');
        await t.waitFrames(2);
        const smallTitle = await t.page.evaluate(() => {
          const sc = document.querySelector('.screen.title');
          const btns = [...document.querySelectorAll('.title-menu button')].map((el) => {
            const r = el.getBoundingClientRect();
            return { text: el.textContent.trim(), l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
          });
          const notes = [...document.querySelectorAll('.title-note')].map((el) => {
            const r = el.getBoundingClientRect();
            return { text: el.textContent.trim().slice(0, 32), l: r.left, r: r.right, t: r.top, b: r.bottom };
          });
          return { overflowY: getComputedStyle(sc).overflowY, btns, notes };
        });
        t.equal(smallTitle.overflowY, 'auto', '.screen.title enables overflow-y:auto');
        for (const b of smallTitle.btns) {
          t.expect(b.h >= 44, `320x568 title button "${b.text}" >= 44px tall (${Math.round(b.h)}px)`);
          t.expect(b.l >= -1 && b.r <= 321 && b.t >= -1 && b.b <= 569, `320x568 title button "${b.text}" inside viewport (${Math.round(b.l)},${Math.round(b.t)}..${Math.round(b.r)},${Math.round(b.b)})`);
        }
        for (const n of smallTitle.notes) {
          t.expect(n.l >= -1 && n.r <= 321 && n.t >= -1 && n.b <= 569, `320x568 .title-note "${n.text}" fits completely (${Math.round(n.t)}..${Math.round(n.b)} <= 568)`);
        }
        await t.checkLayout();
        await t.shot('01b-title-320x568');

        // 4a. 844x390 landscape Title: 2-column grid with 0 controls or notes outside 844x390.
        await t.page.setViewportSize({ width: 844, height: 390 });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.game('scene', 'title');
        await t.waitFrames(2);
        const landTitle = await t.page.evaluate(() => {
          const brand = document.querySelector('.title-wrap .brand').getBoundingClientRect();
          const menu = document.querySelector('.title-menu').getBoundingClientRect();
          const btns = [...document.querySelectorAll('.title-menu button')].map((el) => {
            const r = el.getBoundingClientRect();
            return { text: el.textContent.trim(), l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
          });
          const notes = [...document.querySelectorAll('.title-note')].map((el) => {
            const r = el.getBoundingClientRect();
            return { text: el.textContent.trim().slice(0, 32), l: r.left, r: r.right, t: r.top, b: r.bottom };
          });
          const cols = new Set(btns.map((b) => Math.round(b.l / 40))).size;
          return { brandRight: brand.right, menuLeft: menu.left, cols, btns, notes };
        });
        t.expect(landTitle.menuLeft >= landTitle.brandRight - 2, `844x390 Title splits brand left / menu right (${Math.round(landTitle.brandRight)} <= ${Math.round(landTitle.menuLeft)})`);
        t.expect(landTitle.cols >= 2, `844x390 .title-menu uses 2-column button grid (${landTitle.cols} cols)`);
        for (const b of landTitle.btns) {
          t.expect(b.h >= 44, `844x390 title button "${b.text}" >= 44px tall (${Math.round(b.h)}px)`);
          t.expect(b.l >= -1 && b.r <= 845 && b.t >= -1 && b.b <= 391, `844x390 title button "${b.text}" inside viewport (${Math.round(b.l)},${Math.round(b.t)}..${Math.round(b.r)},${Math.round(b.b)})`);
        }
        for (const n of landTitle.notes) {
          t.expect(n.l >= -1 && n.r <= 845 && n.t >= -1 && n.b <= 391, `844x390 .title-note "${n.text}" inside viewport (${Math.round(n.t)}..${Math.round(n.b)} <= 390)`);
        }
        await t.checkLayout();
        await t.shot('01c-title-844x390');

        // 4b. 844x390 landscape gameplay: short-edge R.mobile camera, single-row HUD, 108px #pad & 54/62px #abtns flanking 44px #hotbar.
        await chapter(t, 1);
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.waitFrames(2);
        const landPlay = await t.page.evaluate(() => {
          const R = window.__vovScene.R;
          const rect = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: Math.round(r.width), h: Math.round(r.height) }; };
          return {
            mobile: R.mobile,
            ts: R.ts,
            offsetY: R.offsetY,
            hud: rect('#hud'),
            hudL: rect('.hud-l'),
            quest: rect('#h-quest'),
            hudR: rect('.hud-r'),
            hbtns: [...document.querySelectorAll('#hud .hbtn')].map((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; }),
            pad: rect('#pad'),
            btnB: rect('#btn-b'),
            btnA: rect('#btn-a'),
            abtns: rect('.abtns'),
            hotbar: rect('#hotbar'),
            slots: [...document.querySelectorAll('#hotbar .slot')].map((e) => { const r = e.getBoundingClientRect(); return Math.min(Math.round(r.width), Math.round(r.height)); }),
          };
        });
        t.equal(landPlay.mobile, true, '844x390 sets short-edge R.mobile = true (CD-WF2-08)');
        t.expect(landPlay.ts >= 30 && landPlay.ts <= 38, `844x390 uses compact phone tile size (${landPlay.ts} px)`);
        t.equal(landPlay.offsetY, 0, '844x390 landscape keeps R.offsetY = 0');
        t.expect(landPlay.hud.h <= 64, `844x390 HUD is a single compact row (${landPlay.hud.h}px)`);
        t.expect(landPlay.hudL.r <= landPlay.quest.l + 1 && landPlay.quest.r <= landPlay.hudR.l + 1, '844x390 HUD regions sit left-to-right on one row');
        for (const b of landPlay.hbtns) t.expect(b.w >= 44 && b.h >= 44, `844x390 .hbtn >= 44x44 (${b.w}x${b.h})`);
        t.equal(landPlay.pad.w, 108, '844x390 #pad width is 108px');
        t.equal(landPlay.pad.h, 108, '844x390 #pad height is 108px');
        t.equal(landPlay.btnB.w, 54, '844x390 #btn-b is 54px');
        t.equal(landPlay.btnA.w, 62, '844x390 #btn-a is 62px');
        t.expect(landPlay.slots.every((v) => v >= 44), `844x390 #hotbar slots >= 44px (${Math.min(...landPlay.slots)})`);
        t.expect(landPlay.pad.r < landPlay.hotbar.l, `844x390 #pad (${Math.round(landPlay.pad.r)}) does not overlap #hotbar (${Math.round(landPlay.hotbar.l)})`);
        t.expect(landPlay.hotbar.r < landPlay.abtns.l, `844x390 #hotbar (${Math.round(landPlay.hotbar.r)}) does not overlap #abtns (${Math.round(landPlay.abtns.l)})`);
        await t.checkLayout();
        await t.shot('04b-game-844x390');

        // 4c. 667x375 small landscape phone: zero overlap between #pad, #hotbar, and #abtns.
        await t.page.setViewportSize({ width: 667, height: 375 });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.waitFrames(2);
        const sePlay = await t.page.evaluate(() => {
          const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
          return { pad: rect('#pad').right, hotL: rect('#hotbar').left, hotR: rect('#hotbar').right, abtnsL: rect('.abtns').left };
        });
        t.expect(sePlay.pad < sePlay.hotL && sePlay.hotR < sePlay.abtnsL, `667x375 controls flank hotbar with zero overlap (${Math.round(sePlay.pad)} < ${Math.round(sePlay.hotL)} .. ${Math.round(sePlay.hotR)} < ${Math.round(sePlay.abtnsL)})`);
        await t.checkLayout();
      } finally {
        await restoreVp();
      }
    },
  },
  {
    name: 'W2-S3-09 mobile safe-framing bounds and landscape vertical tiles (Pixel)',
    viewports: ['mobile'],
    async run(t) {
      const restoreVp = async () => {
        await t.page.setViewportSize({ width: t.vp.width, height: t.vp.height });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.waitFrames(2);
      };
      try {
        // 1. Portrait 390x844 Day-1 safe-framing: cabin door, gate, Ada, target tile, starter bed, east path, Cold Spring spur inside clear center window.
        await t.seed(3);
        await t.game('newGame', { skipIntro: true });
        await t.game('pause');
        await t.waitFrames(2);
        const port = await t.page.evaluate(() => {
          const sc = window.__vovScene;
          const sf = sc.safeFrame();
          const pt = (x, y) => sc.tileToScreen(x, y);
          const pts = {
            cabinDoor: pt(4.5, 13.0),
            gate: pt(4.5, 14.5),
            ada: pt(4.5, 14.9),
            target: pt(4.5, 15.5),
            starterBedTop: pt(4.5, 17.0),
            starterBedBot: pt(4.5, 18.9),
            eastPath: pt(8.5, 13.5),
            westSpur: pt(1.5, 13.5),
          };
          return { sf, pts, hasConst: !!sc.SAFE_FRAME };
        });
        t.equal(port.hasConst, true, 'exports scene.SAFE_FRAME bounds');
        t.equal(port.sf.mobile, true, 'portrait 390x844 sets R.mobile = true');
        t.expect(port.sf.offsetY < 0, `portrait applies upward safe offsetY (${port.sf.offsetY})`);
        t.expect(port.sf.chibiCss[0] >= 30 && port.sf.chibiCss[1] >= 45, `portrait chibi >= 30x45 CSS px (${port.sf.chibiCss.join('x')})`);
        for (const [name, p] of Object.entries(port.pts)) {
          t.expect(
            p.x >= 0 && p.x <= port.sf.cssW && p.y >= port.sf.clearRect.top && p.y <= port.sf.clearRect.bottom,
            `portrait Day-1 ${name} (${Math.round(p.x)},${Math.round(p.y)}) inside clear window y=${port.sf.clearRect.top}..${port.sf.clearRect.bottom}`,
          );
        }

        // 2. Landscape 844x390 Day-1 camera: short-edge R.mobile=true, 32-36 CSS px/tile, >=11 vertical tiles, chibi >=30x45, R.offsetY=0, focal landmarks clear.
        await t.page.setViewportSize({ width: 844, height: 390 });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.game('act', 'render');
        await t.waitFrames(2);
        const land = await t.page.evaluate(() => {
          const sc = window.__vovScene;
          const sf = sc.safeFrame();
          const pt = (x, y) => sc.tileToScreen(x, y);
          return {
            sf,
            pts: {
              cabinDoor: pt(4.5, 13.0),
              ada: pt(4.5, 14.9),
              target: pt(4.5, 15.5),
              campfire: pt(6.5, 14.2),
              eastPath: pt(10.5, 13.5),
            },
          };
        });
        t.equal(land.sf.mobile, true, '844x390 landscape sets short-edge R.mobile = true');
        t.expect(land.sf.ts >= 32 && land.sf.ts <= 36, `844x390 Pixel tile size in 32-36 CSS px (${land.sf.ts})`);
        t.expect(land.sf.verticalTiles >= 11, `844x390 shows >= 11 vertical tiles (${land.sf.verticalTiles}, vs broken 6.96)`);
        t.expect(land.sf.chibiCss[0] >= 30 && land.sf.chibiCss[1] >= 45, `844x390 chibi >= 30x45 CSS px (${land.sf.chibiCss.join('x')})`);
        t.equal(land.sf.offsetY, 0, '844x390 landscape sets R.offsetY = 0');
        for (const [name, p] of Object.entries(land.pts)) {
          t.expect(
            p.x >= 0 && p.x <= land.sf.cssW && p.y >= land.sf.clearRect.top && p.y <= land.sf.clearRect.bottom,
            `landscape Day-1 ${name} (${Math.round(p.x)},${Math.round(p.y)}) inside clear band y=${land.sf.clearRect.top}..${land.sf.clearRect.bottom}`,
          );
        }
        await t.checkLayout();
        await t.shot('04c-game-844x390-day1');
      } finally {
        await restoreVp();
      }
    },
  },
  {
    name: 'W2-S3-09 Simple mode (?art=0) 844x390 landscape short-edge camera',
    url: 'index.html?art=0',
    viewports: ['mobile'],
    async run(t) {
      const restoreVp = async () => {
        await t.page.setViewportSize({ width: t.vp.width, height: t.vp.height });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.waitFrames(2);
      };
      try {
        await t.seed(3);
        await t.game('newGame', { skipIntro: true });
        await t.page.setViewportSize({ width: 844, height: 390 });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.game('act', 'render');
        await t.waitFrames(2);
        const sf = await t.page.evaluate(() => window.__vovScene.safeFrame());
        t.equal(sf.mobile, true, 'Simple 844x390 sets short-edge R.mobile = true');
        t.expect(sf.ts >= 32 && sf.ts <= 36, `Simple 844x390 selects 32-36 CSS px/tile (${sf.ts})`);
        t.expect(sf.verticalTiles >= 11, `Simple 844x390 shows >= 11 vertical tiles (${sf.verticalTiles})`);
        t.expect(sf.chibiCss[0] >= 30 && sf.chibiCss[1] >= 45, `Simple 844x390 preserves chibi >= 30x45 CSS px (${sf.chibiCss.join('x')})`);
        t.equal(sf.offsetY, 0, 'Simple 844x390 sets R.offsetY = 0');
      } finally {
        await restoreVp();
      }
    },
  },
  {
    name: 'W5-P-N02 Title with an active save fits 1024x600, 320x568 and 844x390 (and scrolls, never clips, at 150%)',
    async run(t) {
      const restoreVp = async () => {
        await t.page.setViewportSize({ width: t.vp.width, height: t.vp.height });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.waitFrames(2);
      };
      try {
        await t.seed(5);
        await t.game('newGame', { skipIntro: true });
        t.expect(await t.game('act', 'save'), 'a Story save exists');
        const measure = () => t.page.evaluate(() => {
          const r = (e) => { const b = e.getBoundingClientRect(); return { text: e.textContent.trim().slice(0, 24), l: b.left, r: b.right, t: b.top, b: b.bottom, h: b.height }; };
          const sc = document.querySelector('.screen.title');
          return { btns: [...document.querySelectorAll('.title-menu button')].map(r), notes: [...document.querySelectorAll('.title-note')].map(r), overflowY: getComputedStyle(sc).overflowY, wrapTop: document.querySelector('.title-wrap').getBoundingClientRect().top };
        });
        for (const [w, h, text] of [[1024, 600, '1'], [320, 568, '1'], [844, 390, '1'], [1024, 600, '1.5']]) {
          await t.page.setViewportSize({ width: w, height: h });
          await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
          if (text !== '1') { await t.game('scene', 'settings'); await click(t, 'text', text); }
          await t.game('scene', 'title');
          await t.waitFrames(2);
          const m = await measure();
          const label = `${w}x${h}${text !== '1' ? ' at ' + text + 'x' : ''}`;
          t.equal(m.notes.length, 2, `${label}: the saved-game note and the disclosure note both show`);
          t.expect(/Saved: Chapter/.test(m.notes[0].text), `${label}: the first note names the save`);
          for (const e of [...m.btns, ...m.notes]) {
            t.expect(e.l >= -1 && e.r <= w + 1 && e.t >= -1 && e.b <= h + 1, `${label}: "${e.text}" inside the viewport (${Math.round(e.t)}..${Math.round(e.b)})`);
          }
          for (const b of m.btns) t.expect(b.h >= 44, `${label}: "${b.text}" >= 44 px tall`);
          await t.checkLayout();
          await t.shot(`w3b07-title-save-${w}x${h}${text !== '1' ? '-' + text : ''}`);
        }
        // 150% on a 320x568 phone may not fit; it scrolls inside .screen.title and nothing is cut off above.
        await t.page.setViewportSize({ width: 320, height: 568 });
        await t.page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await t.game('scene', 'title');
        await t.waitFrames(2);
        const m = await measure();
        t.equal(m.overflowY, 'auto', '.screen.title scrolls');
        t.expect(m.wrapTop >= 0, `320x568 at 1.5x: the Title starts on screen (${Math.round(m.wrapTop)})`);
        await t.checkLayout();
        await t.game('scene', 'settings');
        await click(t, 'text', '1');
      } finally {
        await restoreVp();
      }
    },
  },
];
