// Boot, fixed-step loop, input, screen flow, saves and the window.__game test hooks.
import * as sim from './sim/sim.js';
import * as D from './sim/data.js';
import { hash } from './sim/rng.js';
import * as save from './sim/save.js';
import * as scene from './render/scene.js';
import * as ui from './ui.js';
import { play, ERA_STING_S, setEra, unlock, setVolume, setAmbience, setRoom, ambSpots, setAmbVol, setModalDuck, ambienceState, suspend as suspendAudio, resume as resumeAudio, contextState as audioContextState, audioState, audioList, audioRender } from './audio.js';
import { artCacheSize, clearArt } from './render/art.js';
import { PIXEL_FONT_LOADS, UI_THEME } from './render/palette.js';
import { ART, want, allNames } from './render/assets.js';
import * as PA from './render/painted.js';
import { terrainReady } from './render/terrain.js';

const T0 = performance.now();
const WHEEL_MS = 60;
const DEFAULT_KEYS = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], use: ['Space', 'KeyJ'], talk: ['KeyE', 'KeyK'], eat: ['KeyF'], prev: ['KeyQ'], next: ['KeyR'], inv: ['KeyI', 'KeyB'], journal: ['KeyL'], pause: ['Escape'], mute: ['KeyM'] };
const app = {
  gm: null, settings: null, storageOK: true, saveMode: 'story', saveReadOnly: false, saveReadOnlyReason: null, newerSaveVersion: null, lastWrittenSave: null, lastSavedAt: null,
  paused: false, hidden: false, seed: null, toastLog: [], held: new Set(), queue: [], modalQueue: [], sfx: [], hold: null,
  ui: { scene: 'title', modal: null, data: null, invTab: 'items', invPick: null, shopTab: 'buy', jTab: 'goals', keepQuest: true, move1: false, chestPick: null, rebinding: null, parentModal: null },
  fx: { wipe: null, animAt: null }, pad: { x: 0, y: 0 }, loadMs: 0, lastRenderTitle: false, dirty: true, wheelAt: -1e9,
};
window.__vovApp = app;
window.__vovScene = scene;

// ---------- storage ----------
const NEWER_SAVE_NOTICE = 'A save from a newer version was found; this visit will not overwrite it.';
const CROSS_TAB_NOTICE = 'Another tab updated the saved game; this visit will not overwrite it. Reload to load the latest save.';
// Whether the game on screen can be saved now (Pause's Save and quit, Settings' Reload to apply).
function canSaveNow() { return app.storageOK && (app.saveMode === 'replay' ? app.saveReadOnlyReason !== 'newer-version' : !app.saveReadOnly); }
app.canSave = canSaveNow;
function saveBlockedNotice() {
  if (app.saveReadOnlyReason === 'newer-version') return NEWER_SAVE_NOTICE;
  if (app.saveReadOnlyReason === 'other-tab') return CROSS_TAB_NOTICE;
  if (!app.storageOK) return 'Saving is unavailable in this browser (storage blocked). Progress lasts until you close the page.';
  return '';
}
function latchNewerSave(v) {
  const first = !app.saveReadOnly || app.saveReadOnlyReason !== 'newer-version';
  app.saveReadOnly = true;
  app.saveReadOnlyReason = 'newer-version';
  if (v != null) app.newerSaveVersion = v;
  return first;
}
function activeSaveKey() {
  return app.saveMode === 'replay' ? save.REPLAY_KEY : save.SAVE_KEY;
}
function store(k, v) {
  if (k === save.SAVE_KEY && app.saveReadOnly) return false;
  if (k === save.REPLAY_KEY && app.saveReadOnlyReason === 'newer-version') return false;
  try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; }
}
function load(k) { try { return localStorage.getItem(k); } catch { return null; } }
function probeStorage() { try { localStorage.setItem('vov-probe', '1'); localStorage.removeItem('vov-probe'); return true; } catch { return false; } }
function loadSettings() {
  let s = {};
  try { s = JSON.parse(load(save.SETTINGS_KEY) || '{}') || {}; } catch { s = {}; }
  const keys = { ...DEFAULT_KEYS, ...(s.keys || {}) };
  if (Array.isArray(keys.inv) && keys.inv.length === 2 && keys.inv[0] === 'KeyI' && keys.inv[1] === 'Tab') {
    keys.inv = ['KeyI', 'KeyB'];
  }
  // W5-S5-04: an action an older build's rebinding left with no key gets its free default keys back.
  for (const a in DEFAULT_KEYS) if (!keys[a]?.length) keys[a] = DEFAULT_KEYS[a].filter((c) => !Object.values(keys).some((cs) => cs?.includes(c)));
  // 'painted' (retired) reads as pixel
  return { text: s.text || 1, motion: s.motion || 'auto', touch: s.touch || 'auto', mute: !!s.mute, volume: s.volume ?? 0.5, ambVol: [0, 0.5, 1].includes(s.ambVol) ? s.ambVol : 0.5, assist: !!s.assist, contrast: !!s.contrast, gfx: s.gfx === 'simple' ? 'simple' : 'pixel', keys };
}
function saveSettings() { store(save.SETTINGS_KEY, JSON.stringify(app.settings)); }
// W6-S6-05: when a story save was written (save.serialize's savedAt); null for a save from before savedAt or unreadable.
function savedAtOf(text) {
  if (!text) return null;
  const m = /^\{"v":\d+,"savedAt":(\d+)[,}]/.exec(text);
  if (m) return +m[1];
  try { const o = JSON.parse(text); return o && typeof o.savedAt === 'number' ? o.savedAt : null; } catch { return null; }
}
// The story save this tab last loaded or wrote: a stored save it didn't write that is newer than this is another tab's.
function adoptStoredSave() { const cur = load(save.SAVE_KEY); app.lastWrittenSave = cur; app.lastSavedAt = savedAtOf(cur); }
// Another tab saved newer progress: autosave stays paused and the player picks Reload or Overwrite (asked again at the
// next held autosave if the prompt was closed). `quiet` (on the way to the Title, before a page reload) only holds.
function holdForOtherTab(quiet) {
  app.saveReadOnly = true;
  if (app.saveReadOnlyReason !== 'newer-version') app.saveReadOnlyReason = 'other-tab';
  if (!quiet) askTabConflict();
  if (app.ui.modal === 'pause') refreshModal();
}
function askTabConflict() {
  if (app.ui.scene !== 'game' || app.saveMode !== 'story' || app.saveReadOnlyReason !== 'other-tab') return;
  if (app.ui.modal === 'tabconflict' || app.modalQueue.some((f) => f.tabConflict)) return;
  const ask = () => { if (app.ui.scene === 'game' && app.saveReadOnlyReason === 'other-tab') openModal('tabconflict'); else closeModal(); };
  ask.tabConflict = true;
  queueModal(ask);
}
function overwriteOtherTab() {
  if (app.saveReadOnlyReason !== 'other-tab') { closeModal(); return; }
  app.saveReadOnly = false; app.saveReadOnlyReason = null;
  adoptStoredSave();
  closeModal();
  const ok = saveGame();
  ui.toast(ok ? 'Game saved.' : (saveBlockedNotice() || 'Saving is unavailable here.'), ok ? 'good' : 'warn');
}
function saveGame(opts = {}) {
  if (!app.gm || !app.storageOK) return false;
  const key = activeSaveKey();
  if (key === save.SAVE_KEY && app.saveReadOnly) { if (app.saveReadOnlyReason === 'other-tab' && !opts.quiet) askTabConflict(); return false; }
  if (app.saveReadOnlyReason === 'newer-version') return false;
  const existing = load(key);
  if (existing) {
    const info = save.inspectVersion(existing);
    if (info && info.newerVersion) {
      if (key === save.SAVE_KEY && latchNewerSave(info.v)) ui.toast(NEWER_SAVE_NOTICE, 'warn');
      return false;
    }
  }
  // W6-S6-05: a story save this tab didn't write, saved after the one it loaded or wrote, is another tab's newer
  // progress (even if its storage event never arrived): hold, never overwrite it silently. A save without savedAt
  // (from an older build) is no evidence either way and is saved over as before.
  if (key === save.SAVE_KEY && existing && existing !== app.lastWrittenSave) {
    const at = savedAtOf(existing);
    if (at != null && at > (app.lastSavedAt ?? -Infinity)) { holdForOtherTab(opts.quiet); return false; }
  }
  const payload = save.serialize(app.gm.S);
  const ok = store(key, payload);
  if (ok && key === save.SAVE_KEY) { app.lastWrittenSave = payload; app.lastSavedAt = savedAtOf(payload); }
  return ok;
}
function readSave(key = save.SAVE_KEY) {
  const t = load(key);
  if (!t) return null;
  try { return save.parse(t); } catch (e) {
    if (e && (e.code === 'NEWER_VERSION' || e.newerVersion)) {
      if (key === save.SAVE_KEY) latchNewerSave(e.v);
      return { error: String(e.message || e), newerVersion: true, futureVersion: true, v: e.v };
    }
    return { error: String(e.message || e) };
  }
}

// ---------- settings ----------
function reducedMotion() {
  const m = app.settings.motion;
  if (m === 'reduced') return true;
  if (m === 'full') return false;
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function touchWanted() {
  const t = app.settings.touch;
  if (t === 'on') return true;
  if (t === 'off') return false;
  return (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;
}
function applySettings() {
  const s = app.settings;
  scene.updateUiFont(s.text);
  // W5-S5-03: high-contrast tokens and frames
  document.body.classList.toggle('hc', !!s.contrast); ui.applyTheme();
  scene.R.reduced = reducedMotion();
  // W5-S4-06: one root contract for the CSS (html.rm zeroes UI motion; html.motion-full lifts the system rule)
  const de = document.documentElement.classList;
  de.toggle('rm', scene.R.reduced); de.toggle('motion-full', s.motion === 'full');
  setVolume(s.volume, s.mute);
  setAmbVol(s.ambVol);
  if (app.gm) app.gm.S.assist = s.assist;
  layoutVisibility();
}
function layoutVisibility() {
  const g = app.ui.scene === 'game';
  const modalOpen = !!app.ui.modal;
  document.getElementById('hud').hidden = !g;
  document.getElementById('hotbar').hidden = !g || modalOpen;
  const touch = g && !modalOpen && touchWanted();
  document.getElementById('touch').hidden = !touch;
  // W5-S3-03: the nameplate and #prompt lift over the pad only when it shows
  document.body.classList.toggle('touch-on', touch);
  if (!g || modalOpen) document.getElementById('prompt').hidden = true;
  // W5-S5-02: the world sits behind an open screen
  for (const id of ['hud', 'hotbar', 'touch', 'view']) document.getElementById(id).inert = modalOpen;
  // W5-S2-03: an open in-game screen dims the HUD behind it (the Title is not a modal)
  document.body.classList.toggle('modal-open', g && modalOpen);
}

// W4-S5-02: the era frame and the UI's material voice change together.
function theme(ch) { ui.applyTheme(ch); setEra(ch); }
// W4-S5-02: one hotbar selection path for digits, Q/R, the wheel and hotbar clicks; the voice climbs with the slot.
// W5-S5-02: announced
// W4-S4-06: one tick per actual change; the selected slot's own digit or click stays silent (still announced)
// W5-P-N06: every pick shows the nameplate again, so asking for the slot already held answers on screen too
function selectSlot(i) { const S = app.gm.S, it = S.inv[i]; if (S.sel !== i) play('ui_hotbar', i); S.sel = i; ui.revealName(); ui.say(`Slot ${i + 1}: ${it ? D.itemName(it.id, S) : 'empty'}`); }
// W5-S1-03: one-tap mute (M, or Menu > Mute sound); Settings keeps its own Sound on / Muted / volume controls.
function toggleMute() {
  app.settings.mute = !app.settings.mute; saveSettings(); applySettings();
  if (app.ui.modal === 'pause' || app.ui.modal === 'settings') refreshModal();
  ui.toast(app.settings.mute ? 'Sound muted' : 'Sound on');
}

// ---------- game lifecycle ----------
function startGame(gm, intro) {
  // one monotonic animation clock
  if (app.gm && app.gm !== gm && app.gm.anim && gm.anim) gm.anim.tick = Math.max(gm.anim.tick, app.gm.anim.tick);
  app.gm = gm;
  gm.S.assist = app.settings.assist;
  app.ui.scene = 'game'; app.autoAct = null; app.next = null; app.sfx.length = 0; scene.clearFx();
  clearArt(); scene.clearRenderCaches(); // W3-S4-05: a new or loaded game starts with empty render caches
  adoptStoredSave(); // W6-S6-05: a started or loaded game knows the story save it begins from
  closeModal(true);
  theme(gm.S.ch); ui.resetHud();
  scene.invalidateChunks(); scene.snapCamera(gm);
  layoutVisibility();
  gm.events.length = 0;
  if (intro) introCard(gm.S.ch);
  app.dirty = true;
}
function newGame(opts = {}) {
  const seed = opts.seed ?? app.seed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
  app.saveMode = opts.replay ? 'replay' : 'story';
  const prev = readSave(save.SAVE_KEY);
  // Owner Decision 166: a Chapter Select replay starts with a story arrival's purse, not the chapter's starter money.
  const money = opts.money ?? (opts.replay ? sim.replayPurse(opts.era || 1) : undefined);
  const gm = sim.newGame({ seed, era: opts.era || 1, money });
  if (prev && prev.chaptersReached) for (const c of prev.chaptersReached) if (!gm.S.chaptersReached.includes(c)) gm.S.chaptersReached.push(c);
  const skip = opts.skipIntro ?? !!window.__TEST__;
  startGame(gm, !skip);
  if (opts.paused) app.paused = true;
  if (!opts.noSave) saveGame();
  if (app.saveReadOnly && app.saveReadOnlyReason === 'newer-version') ui.toast(NEWER_SAVE_NOTICE, 'warn');
  return gm;
}
function continueGame(replay = false) {
  const key = replay ? save.REPLAY_KEY : save.SAVE_KEY;
  const s = readSave(key);
  if (!s || s.error) {
    ui.toast(s && s.newerVersion ? NEWER_SAVE_NOTICE : (s && s.error ? 'That save could not be loaded: ' + s.error : 'No save found.'), 'warn');
    return false;
  }
  if (!replay && app.saveReadOnlyReason === 'other-tab') {
    app.saveReadOnly = false;
    app.saveReadOnlyReason = null;
  }
  app.saveMode = replay ? 'replay' : 'story';
  startGame(sim.attach(s), false);
  ui.toast(replay ? `Resumed Chapter ${s.ch} replay. ${sim.dateLabel(s)}.` : `Welcome back. ${sim.dateLabel(s)}.`);
  return true;
}
function toTitle() {
  if (app.gm && app.ui.scene === 'game') saveGame({ quiet: true });
  app.ui.scene = 'title'; scene.clearFx();
  closeModal(true);
  theme(3);
  { const nf = document.getElementById('nightfx'); nf.getContext('2d').clearRect(0, 0, nf.width, nf.height); scene.R.nightOn = false; }
  layoutVisibility();
  const s = readSave(save.SAVE_KEY);
  const rep = readSave(save.REPLAY_KEY);
  const info = (s && s.newerVersion) || app.saveReadOnlyReason === 'newer-version'
    ? NEWER_SAVE_NOTICE
    : app.saveReadOnlyReason === 'other-tab'
      ? CROSS_TAB_NOTICE
      : s && !s.error
        ? `Saved: Chapter ${s.ch}, ${sim.dateLabel(s)} · $${Math.round(s.money).toLocaleString('en-US')}`
        : s && s.error
          ? 'The saved game could not be read.'
          : (!app.storageOK ? 'Saving is unavailable. Storage is blocked: progress will not be saved after you close this tab.' : '');
  const hasStory = !!(s && !s.error && app.saveReadOnlyReason !== 'newer-version');
  const replayInfo = (rep && !rep.error && app.saveReadOnlyReason !== 'newer-version') ? { ch: rep.ch, date: sim.dateLabel(rep) } : null;
  ui.titleScreen(hasStory, info, replayInfo);
  app.ui.modal = 'title';
  app.lastRenderTitle = false;
}

// ---------- modals ----------
function openModal(name, data) {
  const gm = app.gm;
  // a sale stays undoable only while its shop is open
  if (name !== app.ui.modal) { app.ui.chestPick = null; if (gm) gm.lastSale = null; }
  // W5-S5-02: remember the control that opened the first screen; the last close gives focus back to it.
  if (!app.ui.modal && !app.ui.ret) { const a = document.activeElement; app.ui.ret = a && a !== document.body && !a.closest('#screen') ? a : null; }
  app.ui.modal = name; app.ui.data = data ?? null;
  app.held.clear(); app.pad.x = app.pad.y = 0; app.hold = null; flushSfx(); scene.revealSoil();
  layoutVisibility();
  switch (name) {
    case 'inventory': ui.inventoryScreen(gm, app.ui.invTab, app.ui.invPick); break;
    case 'journal': ui.journalScreen(gm, app.ui.jTab); break;
    case 'shop': ui.shopScreen(gm, app.ui.shopTab); break;
    case 'bin': ui.binScreen(gm, app.ui.keepQuest); break;
    case 'stand': ui.standScreen(gm); break;
    case 'chest': ui.chestScreen(gm, app.ui.move1, app.ui.chestPick); break;
    case 'settings': ui.settingsScreen(app.ui.rebinding); break;
    case 'help': ui.helpScreen(); break;
    case 'about': ui.aboutScreen(); break;
    case 'pause': {
      ui.pauseScreen(canSaveNow(), saveBlockedNotice(), app.saveMode === 'replay');
      break;
    }
    case 'confirmnew': ui.confirmNewGameScreen(data); break;
    case 'tabconflict': ui.tabConflictScreen(); break;
    case 'chapters': ui.chaptersScreen(chaptersReached()); break;
    case 'bed': ui.bedScreen(gm); break;
    case 'fund': ui.fundScreen(gm); break;
    case 'sign': {
      ui.signScreen(data, gm);
      if (data === 'quarry') sim.readFacts(gm.S, ['c-archaeology', 'f-novaculite-quarries', 'f-razor-stone']);
      else if (data === 'springs') sim.readFacts(gm.S, D.springFactsFor(gm.S.ch));
      else if (typeof data === 'string' && data.startsWith('plaque:')) {
        const [, chStr, bId] = data.split(':');
        const pl = D.buildingPlaque(+chStr, bId);
        if (pl && pl.facts) sim.readFacts(gm.S, pl.facts);
      } else if (typeof data === 'string' && data.startsWith('nook:')) {
        const np = D.nookPlaque(gm.S.ch, data.slice(5));
        if (np && np.facts) sim.readFacts(gm.S, np.facts);
      }
      break;
    }
    case 'dialog': ui.dialogScreen(data, gm); if (data.facts) sim.readFacts(gm.S, data.facts); break;
    case 'card': ui.cardScreen(data); if (data.facts) sim.readFacts(gm.S, data.facts); break;
    case 'summary': ui.summaryScreen(gm, data); break;
    default: break;
  }
}
function refreshModal() { if (app.ui.modal && app.ui.modal !== 'title') ui.refresh(() => openModal(app.ui.modal, app.ui.data)); }
function closeModal(all) {
  const parent = all ? null : app.ui.parentModal;
  if (all) app.modalQueue.length = 0;
  ui.hide();
  const was = app.ui.modal;
  app.ui.modal = null; app.ui.data = null; app.ui.invPick = null; app.ui.rebinding = null; app.ui.parentModal = null;
  // W5-P-N03: a screen opened from Pause closes back to Pause
  if (parent) return openModal(parent);
  if (!all && app.modalQueue.length) { const next = app.modalQueue.shift(); next(); return; }
  const r = app.ui.ret; app.ui.ret = null;
  if (!all && app.ui.scene === 'title' && was !== 'title') { toTitle(); app.dirty = true; return; }
  layoutVisibility();
  if (!all && r && r.isConnected && !r.closest('[hidden]')) r.focus({ preventScroll: true });
  app.dirty = true;
}
function queueModal(fn) { if (app.ui.modal) app.modalQueue.push(fn); else fn(); }
function chaptersReached() { const s = readSave(); const r = new Set([1, ...(s && s.chaptersReached || []), ...(app.gm ? app.gm.S.chaptersReached : [])]); return [...r]; }

function introCard(ch, estate = null) {
  const C = D.CHAPTERS[ch];
  const paras = estate && estate.payout > 0
    ? [...C.intro, `Estate settlement: ${estate.count} ${estate.name.toLowerCase()}${estate.count > 1 ? 's' : ''} retired to a neighbor for $${estate.payout.toLocaleString('en-US')} (75% of purchase value).`]
    : C.intro;
  // W2-S4-04: the card ends on the chapter's spatial invitation, and Begin lands with the Day-1 arrival toast.
  openModal('card', { kicker: `Chapter ${ch} · ${C.year}`, title: C.title, paras, facts: C.introFacts, note: `You play ${C.who}. The Vale family, their neighbors and all prices are fictional game content.`, invite: C.invite, button: 'Begin', after: 'arrive' });
}
// W2-S4-04: Begin on a chapter's first day names the steward and the house in view, and points east down the farm path.
function arrive() { const S = app.gm?.S; if (S && S.day === 0 && app.ui.scene === 'game') ui.toast(D.arrivalLine(S.ch)); }
function closingCard(from) {
  const C = D.CHAPTERS[from];
  const animals = app.gm?.S?.animals || [];
  let note = null;
  if (from < 6) {
    // W1-S1-17: the generational handoff, so the cleared fields and the retired livestock of the next chapter are expected.
    const N = D.CHAPTERS[from + 1];
    note = `In ${N.year} the farm passes to ${N.who}. The fields lie fallow in the years between, so the new steward breaks fresh ground. Placed fences, chests and sprinklers stay; huts and stands retire.`;
    const entry = D.SHOPS[from]?.stock.find(([id]) => id === 'animal');
    const payout = entry && animals.length ? Math.round(animals.length * entry[1] * 0.75) : 0;
    const aName = D.ANIMALS[D.CHAPTERS[from].animal]?.name.toLowerCase() || 'animal';
    if (payout > 0) note += ` Retiring livestock (${animals.length} ${aName}${animals.length > 1 ? 's' : ''}) will pass to a neighbor for $${payout.toLocaleString('en-US')} (75% estate settlement) as the era turns.`;
  }
  openModal('card', { kicker: `Chapter ${from} closes`, title: `${C.title}: what came next`, paras: [from === 6 ? 'The springs still steam, and the valley keeps changing.' : `The years pass. Here is what history records about the time after ${C.year}.`], facts: C.closing, note, button: from === 6 ? 'Continue' : 'Turn the era', after: 'turn' });
}

// ---------- era turn ----------
function doTurn() {
  const gm = app.gm;
  const from = gm.S.ch;
  const r = sim.turnEra(gm);
  if (!r) return;
  scene.clearFx();
  clearArt(); scene.clearRenderCaches(); // W3-S4-05: the last era's composed sprites, lights and shadows go
  // W4-S5-03: the turn speaks in the new era's voice; the last one plays the chronicle cadence
  play(r.to == null ? 'finale' : 'era', r.to);
  if (r.to == null) {
    const S = gm.S;
    const st = S.stats || { shipped: 0, earned: 0, caught: 0, harvested: 0 };
    openModal('card', {
      kicker: 'Vale Family Chronicle · 1807–2026',
      title: 'The valley through the ages',
      paras: [
        'Six generations of the Vale family worked the same Gulpha Creek homestead—from Ada\'s 1807 flatboat landing to Sam\'s 2026 farmers\' market.',
        'The farm stays open: keep tending the valley in free play, or start a new chronicle from the title screen.',
      ],
      chronicle: {
        totalDays: S.totalDays || 0,
        stats: { harvested: st.harvested || 0, shipped: st.shipped || 0, caught: st.caught || 0, earned: Math.round(st.earned || 0) },
        almanac: (S.almanac || []).length,
        entries: (S.chronicle || []).map((c) => ({ ...c })),
      },
      facts: [],
      button: 'Keep farming',
    });
    saveGame();
    return;
  }
  theme(r.to); ui.resetHud(); scene.invalidateChunks(); scene.snapCamera(gm);
  saveGame();
  startWipe(from, r.to, () => introCard(r.to, r.estate));
}
function startWipe(from, to, done) {
  const c = document.getElementById('wipe');
  // W5-S4-06: reduced motion turns the era at once and says so in #sr
  if (scene.R.reduced) { c.hidden = true; ui.say(`The era turns: Chapter ${to}, ${D.CHAPTERS[to].year}.`); done(); return; }
  c.hidden = false;
  // W4-P-N03: nothing pressed before the wipe fires after it
  app.queue.length = 0; app.held.clear(); app.pad.x = app.pad.y = 0; app.hold = null;
  c.width = Math.round(c.clientWidth * scene.R.dpr) || window.innerWidth; c.height = Math.round(c.clientHeight * scene.R.dpr) || window.innerHeight;
  const a = document.createElement('canvas'); a.width = c.width; a.height = c.height; scene.vista(a.getContext('2d'), a.width, a.height, from);
  const b = document.createElement('canvas'); b.width = c.width; b.height = c.height; scene.vista(b.getContext('2d'), b.width, b.height, to);
  // the era stinger swells to the sweep's midpoint
  app.fx.wipe = { t0: performance.now(), dur: ERA_STING_S * 1000, a, b, c, done, from, to };
}
function drawWipe(now) {
  const w = app.fx.wipe;
  const t = app.fx.animAt != null ? app.fx.animAt : now - w.t0;
  const p = Math.max(0, Math.min(1, t / w.dur));
  const ctx = w.c.getContext('2d');
  ctx.drawImage(w.a, 0, 0);
  // A sweep from one era's painting to the next (eased) over a fifth of the width. Pixel style (W4-S3-02): a hard-edged
  // curtain whose edge thins through a 4x4 Bayer dither in whole art pixels; simple style: a feathered gradient.
  const e = p * p * (3 - 2 * p), band = w.c.width * 0.2, x = -band + e * (w.c.width + 2 * band), q = Math.max(1, Math.round(2 * scene.R.dpr));
  if (!w.m) { w.m = document.createElement('canvas'); w.m.width = w.c.width; w.m.height = w.c.height; }
  const mg = w.m.getContext('2d');
  mg.globalCompositeOperation = 'source-over'; mg.clearRect(0, 0, w.m.width, w.m.height); mg.drawImage(w.b, 0, 0);
  if (scene.R.pixel) {
    if (!w.d) {
      const c = document.createElement('canvas'), g = c.getContext('2d'), n = Math.ceil(2 * band / q), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      c.width = w.c.width + n * q; c.height = 4 * q; g.fillRect(0, 0, w.c.width, c.height);
      for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) if (1 - (i + 0.5) / n > (B[j * 4 + (i & 3)] + 0.5) / 16) g.fillRect(w.c.width + i * q, j * q, q, q);
      w.d = mg.createPattern(c, 'repeat-y');
    }
    w.d.setTransform(new DOMMatrix([1, 0, 0, 1, Math.round((x - band) / q) * q - w.c.width, 0]));
    mg.fillStyle = w.d;
  } else { const gr = mg.createLinearGradient(x - band, 0, x + band, 0); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); mg.fillStyle = gr; }
  mg.globalCompositeOperation = 'destination-in'; mg.fillRect(0, 0, w.m.width, w.m.height);
  ctx.drawImage(w.m, 0, 0);
  const yearText = `${D.CHAPTERS[w.from].year}  →  ${D.CHAPTERS[w.to].year}`;
  const titleText = `Chapter ${w.to} · ${D.CHAPTERS[w.to].title}`;
  if (scene.R.pixel) {
    // Stepped target-era pixel strip in bundled Silkscreen + Vapors Pixel (W2-S2-02 / CD-WF2-03, preserving vista-1..6).
    const th = UI_THEME[w.to] || UI_THEME[3];
    const bh = 40 * q;
    const bx = Math.min(20 * q, Math.round(w.c.width * 0.04));
    const bw = Math.max(40 * q, w.c.width - bx * 2);
    const by = Math.max(4 * q, w.c.height - bh - 6 * q);
    ctx.imageSmoothingEnabled = false;
    // Outer notched pixel ink border
    ctx.fillStyle = '#120e0a';
    ctx.fillRect(bx + q, by, bw - 2 * q, bh);
    ctx.fillRect(bx, by + q, bw, bh - 2 * q);
    // Era-colored frame with crisp top-left highlight & bottom-right bevel
    ctx.fillStyle = th.border;
    ctx.fillRect(bx + q, by + q, bw - 2 * q, bh - 2 * q);
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(bx + q, by + q, bw - 2 * q, q);
    ctx.fillRect(bx + q, by + q, q, bh - 2 * q);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(bx + q, by + bh - 2 * q, bw - 2 * q, q);
    ctx.fillRect(bx + bw - 2 * q, by + q, q, bh - 2 * q);
    // Inner era panel fill + top accent hairline
    ctx.fillStyle = th.bg;
    ctx.fillRect(bx + 3 * q, by + 3 * q, bw - 6 * q, bh - 6 * q);
    ctx.fillStyle = th.accent;
    ctx.fillRect(bx + 4 * q, by + 4 * q, bw - 8 * q, q);
    // Exact integer multiples of Silkscreen & Vapors Pixel's 8-px bitmap grids (desktop 16/8px @2x = 32/16 CSS px; mobile 24/16px @1x).
    const yearPx = q === 1 ? 16 : (w.c.width < 420 ? 24 : 32);
    const subPx = 8 * q;
    const yearFont = `700 ${yearPx}px Silkscreen, DotGothic16, sans-serif`;
    const subFont = `400 ${subPx}px "Vapors Pixel", DotGothic16, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cx = Math.round(w.c.width / 2);
    ctx.fillStyle = th.fg;
    ctx.font = yearFont;
    ctx.fillText(yearText, cx, Math.round(by + 16 * q));
    ctx.fillStyle = th.muted;
    ctx.font = subFont;
    ctx.fillText(titleText, cx, Math.round(by + 30 * q));
    ctx.textBaseline = 'alphabetic';
    scene.R.lastWipeBanner = { mode: 'pixel', curtain: 'dither', font: yearFont, subFont, from: w.from, to: w.to, yearText, titleText };
  } else {
    ctx.fillStyle = 'rgba(16,14,12,0.7)'; ctx.fillRect(0, w.c.height - 70 * scene.R.dpr, w.c.width, 70 * scene.R.dpr);
    const font = `bold ${Math.round(26 * scene.R.dpr)}px Georgia, serif`;
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = font;
    ctx.fillText(yearText, w.c.width / 2, w.c.height - 26 * scene.R.dpr);
    scene.R.lastWipeBanner = { mode: 'simple', font, subFont: null, from: w.from, to: w.to, yearText, titleText };
  }
  if (p >= 1 && app.fx.animAt == null) endWipe();
}
function endWipe() { const w = app.fx.wipe; app.fx.wipe = null; w.c.hidden = true; w.done(); }
// W5-S4-04: from 400 ms in, a fresh Space/Enter, click or tap ends the wipe (never while a test holds the clock)
function skipWipe() { const w = app.fx.wipe; if (w && app.fx.animAt == null && performance.now() - w.t0 >= 400) endWipe(); }

// ---------- events from the sim ----------
// W5-S4-01: a refusal inside a screen nudges the control that asked (its re-rendered copy), or the panel
const nudge = () => queueMicrotask(() => { const s = document.getElementById('screen'), a = document.activeElement; ui.pulse(s.contains(a) && a !== s ? a : s.firstElementChild, 'shake-refuse'); });
function drainEvents() {
  const gm = app.gm;
  if (!gm || !gm.events.length) return;
  const evs = gm.events.splice(0);
  for (const e of evs) {
    switch (e.type) {
      case 'toast': ui.toast(e.text, e.kind); break;
      case 'sound': if (e.id === 'nope' && app.ui.modal) { cue('ui_refuse', e.arg); nudge(); } else cue(e.id, e.arg); break;
      case 'pop': scene.addPop(e.x, e.y, e.item, e.n, e.to); scene.addFx(e.to ? 'catch' : 'leaf', e.x, e.y); break;
      case 'card': queueModal(() => openModal('card', { kicker: 'History', title: e.title, facts: e.facts })); break;
      case 'goals': cue('goals'); ui.toast(e.ch === 6 ? 'Every goal is done! Sleep to finish the story.' : 'All five goals done! Go to bed to turn the era.', 'quest'); break;
      case 'slept': {
        const sum = e.summary;
        scene.clearFx();
        // W4-S4-02: a 02:00 collapse is a thud, not the sleep cadence
        play(sum && sum.passOut ? 'collapse' : 'sleep');
        saveGame();
        queueModal(() => openModal('summary', sum));
        if (e.turn && !gm.S.finished) app.modalQueue.push(() => closingCard(gm.S.ch));
        if (gm.S.day % 7 === 0 && !e.turn) ui.toast(`A new season: ${D.SEASON_NAME[sim.season(gm.S)]}. Check the store for new seeds.`, 'good');
        break;
      }
      case 'chapter': theme(e.ch); break;
      case 'heart': { play('heart'); const n = gm.S.npcs[e.npc]; if (n) scene.addHearts(n.x, n.y); break; }
      case 'giftHearts': { const n = gm.S.npcs[e.npc]; if (n) scene.addGiftHearts(n.x, n.y); break; }
      case 'bite': { const f = gm.S.fishing; if (f) { scene.animNow(gm); scene.fishBite(f.x, f.y); ui.say('Bite! Use to reel in.'); } break; }
      default: break;
    }
  }
  app.dirty = true;
}

// ---------- actions ----------
function handleResult(r, t, extra = 0) {
  const gm = app.gm;
  if (!r) return;
  if (r.talk) return openTalk(r.talk);
  if (r.bed) return openModal('bed');
  if (r.shop) { app.ui.shopTab = 'buy'; return openModal('shop'); }
  if (r.bin) return openModal('bin');
  if (r.stand) return openModal('stand');
  if (r.chest) return openModal('chest');
  if (r.fund) return openModal('fund');
  if (r.sign) return openModal('sign', r.sign);
  if (r.eat) { sim.eat(gm, r.eat); return; }
  if (r.fx) {
    const kind = r.fx === 'water' ? 'water' : r.fx === 'dirt' ? 'dirt' : r.fx === 'spark' ? 'spark' : 'chip';
    // the unified impact beat (W4-S2-03, CD-WF4-02)
    const baseDelay = (scene.R.pixel ? scene.IMPACT_MS[kind] : 0) + extra;
    if (r.tiles && r.tiles.length) {
      const step = scene.R.reduced ? 0 : 40;
      scene.R.lastFxBatch = r.tiles.map(([tx, ty], idx) => {
        const delay = baseDelay + idx * step;
        scene.addFx(kind, tx, ty, delay);
        return { kind, x: tx, y: ty, delay };
      });
    } else if (t) {
      scene.addFx(kind, t.x, t.y, baseDelay);
      scene.R.lastFxBatch = [{ kind, x: t.x, y: t.y, delay: baseDelay }];
    }
  }
}
function openTalk(id) {
  const d = sim.talk(app.gm, id);
  if (d) openModal('dialog', d);
}
function doUse(at, hold, queued) {
  const gm = app.gm;
  if (at) { const p = gm.S.player; const dx = at.x + 0.5 - p.x, dy = at.y + 0.5 - (p.y - 0.3); p.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); }
  const t = at || sim.target(gm), S = gm.S, k = t.x + ',' + t.y, sel = sim.selected(S), crop = S.crops[k];
  const now = scene.animNow(gm), e0 = gm.events.length;
  const had = { obj: S.objs[k] ? S.objs[k].t : null, crop: !!crop, ripe: !!crop && sim.isRipe(crop), forage: !!S.forage[k], fishing: !!S.fishing };
  const snap = { tool: sel ? sel.id : null, face: S.player.face, targets: [[t.x, t.y]] };
  // W4-S2-02: a press in the first 4 ticks of a tool pose commits now (tick 0) but its pose, sound and FX wait for that
  // pose to reach tick 4 (at most 7 ticks / 116 ms buffered), so the earlier contact is never cut off.
  const defer = queued && busy(gm.anim) ? gm.anim.t0 + 4 - gm.anim.tick : 0;
  const r = sim.use(gm, at ? { x: at.x, y: at.y } : undefined);
  let st = null, P = null;
  if (r && r.done) { if (r.tiles) snap.targets = r.tiles; st = actState(r, snap, had, S); P = enterAct(gm, st, snap, now, e0, defer); }
  else if (r && r.none && !defer) sim.animStart(gm, 'REFUSE_BUMP', snap);
  handleResult(r, t, defer * scene.TICK_MS);
  impactFeel(r, t, had, now + defer * scene.TICK_MS, P ? P.imp * scene.TICK_MS : 0);
  // W4-S2-02: a held Space/J/A repeats tool chores, seeds and harvests at the pose's cadence; a refusal stops it.
  if (hold && app.hold) app.hold.every = st && (r.fx || st === 'ACT_SWEEP' || (st === 'ACT_PLANT_HARVEST' && (had.ripe || had.forage || (sel && D.ITEMS[sel.id].kind === 'seed')))) ? Math.max(15, P.len) : 0;
}
// W4-S2-01: the state a successful use enters (a refusal bumps; a modal, a talk or a meal enters none).
function actState(r, snap, had, S) {
  if (had.fishing) return 'FISH_REEL';
  if (S.fishing) return 'FISH_CAST';
  if (had.ripe || had.forage) return 'ACT_PLANT_HARVEST';
  if (r.fx === 'dirt') return S.ch >= 5 ? 'ACT_TILLER' : 'ACT_STRIKE';
  if (r.fx === 'chip' || r.fx === 'spark') return 'ACT_STRIKE';
  return snap.tool === 'jug' ? 'ACT_POUR' : snap.tool === 'scythe' ? 'ACT_SWEEP' : 'ACT_PLANT_HARVEST';
}
// Enter the state on this tick (the sim has committed) and hold the action's contact sounds for its impact tick, so
// sound, FX, recoil and the soil reveal land together (CD-WF4-02).
function enterAct(gm, st, snap, now, e0, defer = 0) {
  const P = sim.animSpec(st, snap.tool), t0 = gm.anim.tick + defer;
  if (defer) app.next = { st, snap, t0 };
  else { app.next = null; sim.animStart(gm, st, snap); scene.R.useT = now; scene.R.useBeat = P.imp * scene.TICK_MS; }
  const evs = gm.events.splice(e0);
  for (const e of evs) if (e.type === 'sound' && e.id !== 'nope') app.sfx.push({ id: e.id, arg: e.arg, at: t0 + P.imp, x: snap.targets[0][0], y: snap.targets[0][1] }); else gm.events.push(e);
  return P;
}
function flushSfx() { for (const s of app.sfx.splice(0)) cue(s.id, s.arg, s.x, s.y); }
// W4-S3-01: the world VFX a gameplay cue carries, landing with its sound on the contact tick: on the action's tile, or
// over the player for a restore, a craft and a quest or goal.
const CUE_FX = { swish: 'sweep', plant: 'plant', cast: 'cast', eat: 'plus', soak: 'plus', craft: 'glint', quest: 'burst', goals: 'burst' };
function cue(id, arg, x, y) {
  play(id, arg);
  // W4-S1-04: a scratch makes the pen hop
  if (id === 'pet') { scene.R.petAt = scene.animNow(app.gm); if (app.gm) scene.addPetHearts(app.gm.S.animals); } // W6-S4-11: and a heart puff
  const k = CUE_FX[id], gm = app.gm;
  if (!k || !gm) return;
  const p = gm.S.player, t = scene.fxOverHead(k) ? { x: Math.floor(p.x), y: Math.floor(p.y - 0.1) } : x == null ? sim.target(gm) : { x, y };
  scene.addFx(k, t.x, t.y);
}
// W4-S2-03: hit-stop, recoil and the refusal bump for an action's result (scene draws them; the sim never waits).
function impactFeel(r, t, had, now, beat) {
  const S = app.gm.S, kick = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[S.player.face];
  if (!r || r.talk || r.eat) return;
  if (r.none) return scene.impact({ at: now + scene.IMPACT_MS.reach, x: t.x, y: t.y, bump: S.player.face === 'left' ? -1 : 1 });
  if (r.caught) return scene.impact({ at: now + scene.IMPACT_MS.reel, x: t.x, y: t.y, stop: 3, kick, flash: true });
  if (!r.done) return;
  const k = t.x + ',' + t.y, obj = S.objs[k] ? S.objs[k].t : null, strike = r.fx === 'chip' || r.fx === 'spark';
  const broke = strike && had.obj && (!obj || (had.obj === 'tree' && obj === 'stump'));
  const tiller = r.fx === 'dirt' && r.tiles && r.tiles.length > 1;
  scene.impact({ at: now + beat, x: t.x, y: t.y, stop: broke ? 3 : strike || tiller ? 2 : 0, shake: strike && !!obj, bounce: !r.fx && had.crop && !!S.crops[k], kick: broke || tiller ? kick : null, flash: true });
}
function doTalk() {
  const gm = app.gm;
  if (gm.S.fishing) {
    const now = scene.animNow(gm), f = gm.S.fishing, e0 = gm.events.length, r = sim.reel(gm);
    if (r.done) enterAct(gm, 'FISH_REEL', { tool: 'rod', face: gm.S.player.face, targets: [[f.x, f.y]] }, now, e0);
    handleResult(r); return impactFeel(r, { x: f.x, y: f.y }, {}, now, scene.IMPACT_MS.reel);
  }
  const t = sim.target(gm);
  const npc = sim.npcAt(gm, t.x, t.y);
  if (npc) return openTalk(npc);
  const r = sim.interactAt(gm, t.x, t.y);
  if (r) return handleResult(r, t);
  const sel = sim.selected(gm.S);
  if (sel && D.ITEMS[sel.id].energy) sim.eat(gm, sel.id);
}
const busy = (A) => A && /^ACT_/.test(A.st) && A.tick - A.t0 < 4;
function tickOnce() {
  const gm = app.gm, A = gm.anim;
  while (app.queue.length) {
    const a = app.queue[0];
    app.queue.shift();
    if (app.ui.modal) continue;
    if (a.k === 'use') doUse(a.at, a.hold, true);
    else if (a.k === 'talk') doTalk();
    else if (a.k === 'eat') { const s = sim.selected(gm.S); if (s) sim.eat(gm, s.id); }
    drainEvents();
  }
  if (app.ui.modal || app.fx.wipe) return;
  let mx = 0, my = 0;
  const k = app.settings.keys, held = (a) => k[a].some((c) => app.held.has(c));
  if (held('left')) mx -= 1; if (held('right')) mx += 1; if (held('up')) my -= 1; if (held('down')) my += 1;
  if (!mx && !my) { const m = app.pad.fineAt != null && performance.now() - app.pad.fineAt >= 80 ? 0.55 : 1; mx = app.pad.x * m; my = app.pad.y * m; }
  const walking = !!gm.S.autoPath;
  sim.tick(gm, { mx, my });
  if (app.next && A.tick >= app.next.t0) { const n = app.next; app.next = null; sim.animStart(gm, n.st, n.snap); scene.R.useT = scene.animNow(gm); scene.R.useBeat = A.imp * scene.TICK_MS; }
  while (app.sfx.length && app.sfx[0].at <= A.tick) { const s = app.sfx.shift(); cue(s.id, s.arg, s.x, s.y); }
  // W4-S5-04: a soft footstep on each stride contact (walk frames 0 and 3: every 14 ticks, 20 when fatigued).
  const pl = gm.S.player;
  if (pl.moving && /WALK$/.test(A.st) && pl.walk % (A.st === 'FATIGUED_WALK' ? 20 : 14) === 0) play(sim.stepSurface(gm));
  const h = app.hold;
  if (h && h.every && !app.queue.length && !gm.S.fishing && A.tick - A.t0 >= h.every) { app.queue.push({ k: 'use', hold: true }); if (h.code === 'btn-a') ui.pulse(document.getElementById('btn-a'), 'rep'); }
  // A tap's action fires on arrival; moving by hand (or a walk that ends early) cancels it.
  if (app.autoAct && (mx || my || !gm.S.autoPath)) { const a = app.autoAct; app.autoAct = null; if (walking && !gm.S.autoPath && !mx && !my && (!a.npc || sim.npcAt(gm, a.x, a.y) === a.npc)) app.queue.push({ k: 'use', at: { x: a.x, y: a.y } }); }
  drainEvents();
}

// ---------- input ----------
function keyAction(code) {
  for (const [a, codes] of Object.entries(app.settings.keys)) if (codes.includes(code)) return a;
  return null;
}
function onKeyDown(e) {
  unlock();
  // W4-P-N03: the era wipe takes no input
  if (app.fx.wipe) { const sk = /^(Space|Enter)$/.test(e.code); if (sk || keyAction(e.code) || /^Digit[1-8]$/.test(e.code)) e.preventDefault(); if (sk && !e.repeat) skipWipe(); return; }
  if (app.ui.rebinding) { e.preventDefault(); if (!e.repeat) rebindKey(app.ui.rebinding, e.code); return; }
  const act = keyAction(e.code);
  if (act === 'mute') { e.preventDefault(); if (!e.repeat) toggleMute(); return; }
  if (app.ui.modal) {
    if (e.code === 'Tab') {
      const sc = document.getElementById('screen');
      const focusables = sc ? [...sc.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden') : [];
      if (focusables.length) {
        const i = focusables.indexOf(document.activeElement);
        const next = e.shiftKey
          ? (i <= 0 ? focusables[focusables.length - 1] : focusables[i - 1])
          : (i < 0 || i >= focusables.length - 1 ? focusables[0] : focusables[i + 1]);
        e.preventDefault();
        next.focus();
      }
      return;
    }
    // A held key's auto-repeat never presses the button a newly opened screen focuses (a held Space at the bin).
    if (e.repeat) { e.preventDefault(); return; }
    // W5-S5-02: Left/Right move along a tablist and open the tab (the refresh keeps it focused).
    const tb = document.activeElement;
    if (/^Arrow(Left|Right)$/.test(e.code) && tb.getAttribute('role') === 'tab') {
      e.preventDefault();
      const all = [...tb.parentElement.children], n = all[(all.indexOf(tb) + (e.code === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
      n.focus(); n.click(); return;
    }
    if (e.code === 'Escape' || (act === 'pause' && e.code !== 'Space')) {
      e.preventDefault();
      if (app.ui.modal === 'title') return;
      play('ui_close');
      if (['card', 'summary'].includes(app.ui.modal)) return cardNext();
      return closeModal();
    }
    if ((act === 'inv' && app.ui.modal === 'inventory') || (act === 'journal' && app.ui.modal === 'journal')) { e.preventDefault(); play('ui_close'); return closeModal(); }
    return;
  }
  if (app.ui.scene !== 'game') return;
  if (act) e.preventDefault();
  if (/^Digit[1-8]$/.test(e.code)) return selectSlot(+e.code.slice(5) - 1);
  if (e.repeat && act !== 'up' && act !== 'down' && act !== 'left' && act !== 'right') return;
  switch (act) {
    case 'up': case 'down': case 'left': case 'right': app.held.add(e.code); break;
    case 'use': app.queue.push({ k: 'use', hold: true }); app.hold = { code: e.code, every: 0 }; break;
    case 'talk': app.queue.push({ k: 'talk' }); break;
    // eaten inside tickOnce, never from the DOM handler
    case 'eat': app.queue.push({ k: 'eat' }); break;
    case 'prev': selectSlot((app.gm.S.sel + sim.HOTBAR - 1) % sim.HOTBAR); break;
    case 'next': selectSlot((app.gm.S.sel + 1) % sim.HOTBAR); break;
    case 'inv': play('ui_open'); openModal('inventory'); break;
    case 'journal': play('ui_open'); openModal('journal'); break;
    case 'pause': play('ui_open'); openModal('pause'); break;
  }
}
// W5-S5-04: Esc cancels; Tab, Enter and the system keys stay reserved for menus; a key taken from an action that has
// no other key swaps that action onto this action's old key, so no action is left without one. #sr says what happened.
const RESERVED = /^(Tab|Enter|NumpadEnter|Meta|OS|ContextMenu)/;
function rebindKey(a, code) {
  const K = app.settings.keys, L = ui.ACTIONS, name = ui.keyName(code);
  let note;
  if (code === 'Escape') note = 'Key change cancelled.';
  else if (RESERVED.test(code)) { note = `${name} is kept for menus. Press another key, or Cancel.`; ui.say(note); return ui.refresh(() => ui.settingsScreen(a, note)); }
  else {
    const old = K[a], spare = old.find((c) => c !== code);
    let moved = '';
    for (const [b, codes] of Object.entries(K)) {
      if (b === a || !codes.includes(code)) continue;
      K[b] = codes.filter((c) => c !== code);
      if (!K[b].length && spare) { K[b] = [spare]; moved = ` ${L[b]} moved to ${ui.keyName(spare)}.`; }
    }
    K[a] = [code, ...old.filter((c) => c !== code && !(moved && c === spare))].slice(0, 2);
    saveSettings();
    note = `${L[a]}: ${name}.${moved}`;
  }
  app.ui.rebinding = null; ui.say(note);
  ui.refresh(() => ui.settingsScreen(null, note));
}
function onKeyUp(e) { app.held.delete(e.code); if (app.hold && app.hold.code === e.code) app.hold = null; }

function canvasPointer(e) {
  unlock();
  if (app.ui.scene !== 'game' || app.ui.modal || app.fx.wipe || !app.gm) return;
  const gm = app.gm, p = gm.S.player;
  app.autoAct = null;
  // W4-P-N02: with a line out, a tap anywhere reels (hooking a biting fish); it never walks off and drops the line.
  if (gm.S.fishing) { app.queue.push({ k: 'use' }); return; }
  const rect = e.target.getBoundingClientRect();
  const t = scene.screenToTile(e.clientX - rect.left, e.clientY - rect.top);
  const px = Math.floor(p.x), py = Math.floor(p.y - 0.1);
  const ax = Math.abs(t.x - px), ay = Math.abs(t.y - py), diag = ax === 1 && ay === 1;
  // A 4-way neighbour is used where it is. A diagonal one is walked beside, faced and then used, so the swing and the
  // Ch 5-6 tiller line run along the player's facing.
  if (ax + ay === 1) { app.queue.push({ k: 'use', at: t }); return; }
  if (!ax && !ay) return;
  // Walk there (or next to it when it's blocked or actionable). W4-S2-02: an actionable tile (a person, a door, a fixed
  // prop, a ripe crop, forage or a target the held tool works on) is faced and used on arrival; plain ground is walk-only.
  const act = tapAct(gm, t.x, t.y);
  let goal = t, face = null;
  if (diag || act || sim.blocked(gm, t.x, t.y)) {
    const opts = [[0, 1, 'up'], [-1, 0, 'right'], [1, 0, 'left'], [0, -1, 'down']].map(([dx, dy, f]) => ({ x: t.x + dx, y: t.y + dy, f })).filter((o) => !sim.blocked(gm, o.x, o.y));
    if (!opts.length) return;
    opts.sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py));
    goal = opts[0]; face = goal.f;
  }
  const path = pathTo(gm, px, py, goal.x, goal.y);
  if (path && path.length) { gm.S.autoPath = path; gm.S.autoFace = face; if (diag || act) app.autoAct = { x: t.x, y: t.y, npc: act === 'talk' ? sim.npcAt(gm, t.x, t.y) : null }; }
}
const PROP_ACT = new Set(['bin', 'trough', 'sign', 'fund', 'chest', 'stand', 'hut', 'yard']);
function tapAct(gm, x, y) {
  const S = gm.S, k = x + ',' + y, o = sim.objAt(gm, x, y), c = S.crops[k], sel = sim.selected(S), id = sel && sel.id, kind = id && D.ITEMS[id].kind;
  if (sim.npcAt(gm, x, y)) return 'talk';
  if (x >= 0 && y >= 0 && gm.bmap[y * 60 + x] >= 0) return 'use';
  if ((o && PROP_ACT.has(o.t)) || (c && sim.isRipe(c)) || S.forage[k] || gm.world.special[k]) return 'use';
  if (!id) return null;
  if (o && !o.placed && ((id === 'axe' && ((o.t === 'tree' && o.k !== 'magnolia') || o.t === 'stump')) || (id === 'pick' && ['rock', 'outcrop', 'crystal'].includes(o.t)) || (id === 'scythe' && o.t === 'tuft'))) return 'use';
  if ((c && c.dead && id === 'scythe') || (S.soil[k] && !c && kind === 'seed') || (S.soil[k] === 1 && id === 'jug') || (id === 'rod' && sim.isWater(sim.ground(gm, x, y)))) return 'use';
  return null;
}
function pathTo(gm, sx, sy, gx, gy) {
  // Reuse the sim's BFS through a throwaway nav cache.
  const W = 60, H = 44;
  const prev = new Int32Array(W * H).fill(-1);
  const start = sy * W + sx, goal = gy * W + gx;
  prev[start] = start; const q = [start];
  for (let i = 0; i < q.length; i++) {
    const c = q[i]; if (c === goal) break;
    const cx = c % W, cy = (c / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx; if (prev[n] !== -1 || sim.blocked(gm, nx, ny)) continue;
      prev[n] = c; q.push(n);
    }
  }
  if (prev[goal] === -1) return null;
  const out = [];
  for (let c = goal; c !== start; c = prev[c]) out.push({ x: c % W, y: (c / W) | 0 });
  return out.reverse();
}

function setupTouch() {
  const pad = document.getElementById('pad'), knob = pad.querySelector('.knob');
  let id = null;
  const move = (e) => {
    const r = pad.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy), max = r.width / 2;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    knob.style.transform = `translate(${dx * 0.6}px, ${dy * 0.6}px)`;
    // W4-S2-02: a 10 px deadzone, a 10-24 px precision ring along the four row directions, and a full 8-way stride from
    // 24 px. A thumb resting 80 ms in the precision ring walks at 0.55x; one sweeping through it keeps the full stride.
    if (len < 10) { app.pad.x = app.pad.y = 0; app.pad.fineAt = null; return; }
    const fine = len < 24, st = Math.PI / (fine ? 2 : 4), a = Math.round(Math.atan2(dy, dx) / st) * st;
    app.pad.fineAt = fine ? app.pad.fineAt ?? performance.now() : null;
    app.pad.x = Math.round(Math.cos(a) * 1000) / 1000; app.pad.y = Math.round(Math.sin(a) * 1000) / 1000;
  };
  pad.addEventListener('pointerdown', (e) => { unlock(); id = e.pointerId; try { pad.setPointerCapture(id); } catch { /* */ } move(e); e.preventDefault(); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; app.pad.x = app.pad.y = 0; app.pad.fineAt = null; knob.style.transform = ''; };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  // W5-S4-01: .pressed holds the 2 px press while a finger is down (the pointerdown default is prevented)
  const btnA = document.getElementById('btn-a'), btnB = document.getElementById('btn-b'), releaseA = () => { btnA.classList.remove('pressed'); if (app.hold && app.hold.code === 'btn-a') app.hold = null; };
  btnA.addEventListener('pointerdown', (e) => {
    e.preventDefault(); unlock();
    if (app.ui.modal || app.fx.wipe) return;
    btnA.classList.add('pressed');
    try { btnA.setPointerCapture(e.pointerId); } catch { /* */ }
    // held A repeats (W4-S2-02)
    app.queue.push({ k: 'use', hold: true }); app.hold = { code: 'btn-a', every: 0 };
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btnA.addEventListener(ev, releaseA);
  btnB.addEventListener('pointerdown', (e) => { e.preventDefault(); unlock(); btnB.classList.add('pressed'); if (!app.ui.modal && !app.fx.wipe) app.queue.push({ k: 'talk' }); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btnB.addEventListener(ev, () => btnB.classList.remove('pressed'));
}

// ---------- clicks on UI ----------
function cardNext() {
  const d = app.ui.data;
  closeModal();
  if (d && d.after === 'turn') doTurn();
  else if (d && d.after === 'arrive') arrive();
}
const UI_VERB = { open: 'ui_open', close: 'ui_close', cardnext: 'ui_close', invtab: 'ui_tab', shoptab: 'ui_tab', jtab: 'ui_tab' };
// W5-P-N03: a press and click both on the dimmed backdrop (outside the panel) closes these utility screens.
const BACKDROP_CLOSE = new Set(['inventory', 'journal', 'shop', 'bin', 'stand', 'chest', 'settings', 'help', 'about', 'chapters', 'sign', 'fund', 'pause']);
function onClick(e) {
  if (e.target.id === 'screen' && app.backdropDown && BACKDROP_CLOSE.has(app.ui.modal)) { play('ui_close'); closeModal(); app.dirty = true; return; }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act, arg = el.dataset.arg;
  unlock();
  if (act !== 'hot') play(UI_VERB[act] || 'ui_tap');
  const gm = app.gm;
  switch (act) {
    case 'open': if (arg === 'journal' && el.dataset.tab) app.ui.jTab = el.dataset.tab; app.ui.parentModal = app.ui.modal === 'pause' ? 'pause' : null; openModal(arg); break;
    case 'close': closeModal(); break;
    case 'cardnext': cardNext(); break;
    case 'continue': continueGame(false); break;
    case 'continuereplay': continueGame(true); break;
    case 'newgame': {
      const existing = readSave(save.SAVE_KEY);
      if (existing && !existing.error && !app.saveReadOnly) openModal('confirmnew', existing);
      else newGame({});
      break;
    }
    case 'confirmnew': newGame({}); break;
    // W6-S6-05: another tab saved newer progress; Reload plays on from it, Overwrite saves this game over it
    case 'tabreload': continueGame(false); break;
    case 'taboverwrite': overwriteOtherTab(); break;
    case 'chapter': newGame({ era: +arg, replay: true }); break;
    case 'title': toTitle(); break;
    case 'mutetoggle': toggleMute(); break;
    case 'save': {
      const saved = saveGame();
      ui.toast(saved ? (app.saveMode === 'replay' ? 'Replay saved.' : 'Game saved.') : (saveBlockedNotice() || 'Saving is unavailable here.'), saved ? 'good' : 'warn');
      break;
    }
    case 'hot': selectSlot(+arg); break;
    case 'slot': {
      const i = +arg;
      if (app.ui.invPick != null && app.ui.invPick !== i) { sim.swapSlots(gm.S, app.ui.invPick, i); app.ui.invPick = null; }
      else { app.ui.invPick = app.ui.invPick === i ? null : i; if (i < sim.HOTBAR) gm.S.sel = i; }
      refreshModal(); break;
    }
    case 'invtab': app.ui.invTab = arg; app.ui.invPick = null; refreshModal(); break;
    case 'craft': sim.craft(gm, arg); drainEvents(); refreshModal(); break;
    case 'eat': sim.eat(gm, arg); drainEvents(); refreshModal(); break;
    case 'shoptab': app.ui.shopTab = arg; refreshModal(); break;
    case 'buy': { const [id, n] = arg.split('|'); sim.buy(gm, id, +n); drainEvents(); refreshModal(); break; }
    case 'sell': { const [id, n] = arg.split('|'); sim.sell(gm, id, +n); drainEvents(); refreshModal(); break; }
    case 'ship': case 'ship1': sim.toBin(gm, +arg, act === 'ship1' ? 1 : undefined); drainEvents(); refreshModal(); break;
    case 'undosale': sim.undoSale(gm); refreshModal(); break;
    case 'unship': sim.fromBin(gm, +arg); refreshModal(); break;
    case 'keepquest': app.ui.keepQuest = !app.ui.keepQuest; refreshModal(); break;
    case 'standadd': sim.toStand(gm, +arg); drainEvents(); refreshModal(); break;
    case 'standtake': sim.fromStand(gm, +arg); drainEvents(); refreshModal(); break;
    case 'shipall': { const r = sim.shipProduce(gm, app.ui.keepQuest); drainEvents(); if (r.kept > 0) ui.toast(`Kept ${r.kept} delivery-quest item${r.kept > 1 ? 's' : ''} in your pack.`); refreshModal(); break; }
    case 'cslot': case 'pslot': {
      const toC = act === 'pslot', it = (toC ? gm.S.inv : gm.S.chest)[+arg];
      if (it) {
        app.ui.chestPick = it.id;
        const tool = D.ITEMS[it.id].kind === 'tool';
        if (!(toC ? sim.toChest : sim.fromChest)(gm.S, +arg, e.shiftKey || app.ui.move1 ? 1 : undefined)) ui.toast(toC && tool ? 'Tools stay in your pack.' : toC ? 'The chest is full.' : 'Pack is full.', 'warn');
      }
      refreshModal(); break;
    }
    case 'move1': app.ui.move1 = !app.ui.move1; refreshModal(); break;
    case 'deposit': sim.depositMatching(gm.S); refreshModal(); break;
    case 'jtab': app.ui.jTab = arg; refreshModal(); break;
    case 'give': { const sel = sim.selected(gm.S); const r = sim.give(gm, arg, sel && sel.id); drainEvents(); if (r && r.text) { const d = { ...app.ui.data, giftText: r.text, hearts: sim.hearts(gm.S.npcs[arg].pts) }; openModal('dialog', d); } break; }
    // W6-S3-06: goods change hands only here, on the player's Hand over (all, a part for now, or one chosen crop) or
    // Deliver anyway (a whole order, using goods another open order needs); the dialogue then shows what is still open.
    case 'handin': case 'deliver': {
      const [npcId, qid, pick] = arg.split('|');
      const r = act === 'deliver' ? sim.deliverQuest(gm, npcId, qid, { allowReserved: true }) : sim.handIn(gm, npcId, qid, { pick: pick || null });
      drainEvents();
      if (r) {
        const prev = app.ui.data || {}, v = sim.handInView(gm, npcId);
        const d = { ...prev, lines: [...(prev.lines || []), r.text], reminders: [...v.reminders, ...(prev.otherReminders || [])], handIn: v.handIn, confirmDeliver: v.confirmDeliver, done: r.done || prev.done, hearts: r.hearts };
        openModal('dialog', d);
      }
      break;
    }
    case 'sleep': closeModal(); sim.sleep(gm); drainEvents(); break;
    case 'sleepturn': closeModal(); sim.sleep(gm, { turn: !gm.S.finished }); drainEvents(); break;
    case 'donate': sim.donate(gm, +arg); drainEvents(); refreshModal(); break;
    case 'text': app.settings.text = +arg; saveSettings(); applySettings(); refreshModal(); break;
    case 'motion': app.settings.motion = arg; saveSettings(); applySettings(); refreshModal(); break;
    case 'touch': app.settings.touch = arg; saveSettings(); applySettings(); refreshModal(); break;
    case 'mute': app.settings.mute = arg === 'on'; saveSettings(); applySettings(); refreshModal(); break;
    case 'amb': app.settings.ambVol = +arg; saveSettings(); applySettings(); refreshModal(); break;
    case 'vol': app.settings.volume = +arg; app.settings.mute = false; saveSettings(); applySettings(); play('coin'); refreshModal(); break;
    case 'assist': app.settings.assist = arg === 'on'; saveSettings(); applySettings(); refreshModal(); break;
    case 'contrast': app.settings.contrast = arg === 'on'; saveSettings(); applySettings(); refreshModal(); break;
    // W5-S1-05: Settings shows Reload to apply beside Graphics while the choice waits for a reload (no toast).
    case 'gfx': if (app.settings.gfx !== arg) { app.settings.gfx = arg; saveSettings(); } refreshModal(); break;
    case 'gfxreload': if (app.gm && app.ui.scene === 'game') saveGame({ quiet: true }); location.reload(); break;
    case 'rebind': app.ui.rebinding = arg; ui.say(`${ui.ACTIONS[arg]}: press a key, or Cancel.`); ui.refresh(() => ui.settingsScreen(arg)); break;
    case 'rebindcancel': rebindKey(app.ui.rebinding, 'Escape'); break;
    case 'resetkeys': app.settings.keys = JSON.parse(JSON.stringify(DEFAULT_KEYS)); saveSettings(); refreshModal(); break;
  }
  app.dirty = true;
}

// ---------- loop ----------
let acc = 0, lastT = 0;
function onHide() {
  app.hidden = true;
  app.held.clear();
  app.queue.length = 0;
  app.pad.x = app.pad.y = 0;
  // hold-to-repeat stops with the tab (W4-S2-02)
  app.hold = null; app.sfx.length = 0;
  lastT = 0;
  acc = 0;
  suspendAudio();
}
function onVisibilityChange() {
  if (document.hidden) {
    onHide();
  } else {
    app.hidden = false;
    lastT = 0;
    acc = 0;
    resumeAudio();
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  const t0 = performance.now();
  frameBody(now);
  const ms = performance.now() - t0;
  app.frameMs = app.frameMs == null ? ms : app.frameMs * 0.95 + ms * 0.05;
  app.frameMax = Math.max(app.frameMax || 0, ms);
}
// W4-S5-05: the ambience bed follows the chapter, the weather and the night, and ducks under any modal or the era wipe.
// W4-S5-01: the place underfoot picks channel A's place bed, and the clock, season, weather and nearby sources pick the
// sparse spots (birds 06:00-11:00 on dry days, summer and fall crickets after 20:00, the Ch 1 campfires within 4 tiles,
// the Ch 4 RADIO and CLUB within 5, steam, the mill, the lake and the Row's bells). Fishing keeps only the outdoors.
function syncAmbience() {
  const gm = app.ui.scene === 'game' && app.gm, S = gm && gm.S;
  setModalDuck(!!app.ui.modal || !!app.fx.wipe);
  const [place, near, zone] = S ? ambPlace(gm) : ['valley', undefined, 'farm'];
  setAmbience(S ? S.ch : 0, !S || S.weather === 'clear' ? (S && (S.time >= 1200 || S.time < 330) ? 'night' : 'day') : S.weather, place, near);
  setRoom(zone);
  ambSpots(S ? ambSpotKinds(gm, place) : []);
}
// W4-S4-04: the single nearest landmark that dominates where the player stands (ties go to the first listed): within
// 2 tiles of its body its place bed is full and open; out to LAND_MAX it fades as (1 - d'/6)^1.8 and darkens from
// 6500 Hz to 420 Hz (d' = d - 2), panned toward it within +/-0.35. Distances step in quarter tiles, so the bed is
// retargeted only as the player moves (about 10 Hz at walking pace). Returns [place, [share, low-pass Hz, pan], zone].
const LAND_MAX = 8;
function ambPlace(gm) {
  const { ch, player: { x, y } } = gm.S, box = (x0, x1, y0, y1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
  const L = [['springs', box(49, 59, 6, 21), 54], ['cold', Math.hypot(x - 9, y - 3.5), 9]];
  if (ch === 2 || ch === 3) L.push(['mill', box(22, 31, 27, 34), 26.5]);
  if (ch >= 4) L.push(['lake', Math.max(0, 32 - y), x]);
  L.push(['creek', Math.abs(x - 23), 23]);
  let best = null, bw = 0;
  for (const [p, d, lx] of L) {
    const u = Math.max(0, Math.round(d * 4) / 4 - 2) / (LAND_MAX - 2), w = u < 1 ? (1 - u) ** 1.8 : 0;
    if (w > bw) { bw = w; best = [p, [+w.toFixed(3), Math.round(6500 * (420 / 6500) ** u), Math.round(Math.max(-1, Math.min(1, (lx - x) / 4)) * 7) / 20], 0]; }
  }
  const zone = best && (best[0] === 'springs' || best[0] === 'lake') ? best[0] : y <= 6 ? 'ridge' : x >= 24 && ch > 1 ? 'town' : 'farm';
  if (!best) return ['valley', undefined, zone];
  best[2] = zone;
  return best;
}
function ambSpotKinds(gm, place) {
  const S = gm.S, { x, y } = S.player, wx = S.weather, dry = wx !== 'rain' && wx !== 'snow', sea = sim.season(S), out = [];
  const near = (b, r) => Math.hypot(Math.max(b.x - x, 0, x - b.x - (b.w || 0)), Math.max(b.y - y, 0, y - b.y - (b.h || 0))) <= r;
  if (wx === 'rain') out.push('drop');
  if (S.time >= 1200) { if (dry && (sea === 'su' || sea === 'fa')) out.push('cricket'); }
  else if (S.time < 660 && dry) out.push('bird');
  if (S.ch === 1 && gm.world.lamps.some((l) => l.k === 'fire' && near(l, 4))) out.push('crackle');
  if (place !== 'valley' && place !== 'creek') out.push({ springs: 'steam', mill: 'wood', lake: 'lap', cold: 'drop' }[place]);
  if (S.fishing) return out.filter((k) => k !== 'wood');
  if (S.ch === 4 && gm.world.buildings.some((b) => (b.id === 'radio' || b.id === 'club') && near(b, 5))) out.push('muffled');
  if (S.ch === 3 && (place === 'valley' || place === 'creek') && x >= 24 && x <= 50 && y >= 6 && y <= 28) out.push('bell');
  return [...new Set(out)];
}
function frameBody(now) {
  if (app.hidden || document.hidden) { lastT = 0; acc = 0; return; }
  syncAmbience();
  const dt = Math.min(0.25, lastT ? (now - lastT) / 1000 : 0); lastT = now;
  if (app.fx.wipe) { drawWipe(now); return; }
  if (app.ui.scene === 'title') { if (!app.lastRenderTitle || app.titleArt !== ART.loaded) renderTitle(); return; }
  if (!app.gm) return;
  if (!app.paused && !app.ui.modal) {
    acc += dt;
    let n = 0;
    while (acc >= 1 / 60 && n < 10) { tickOnce(); acc -= 1 / 60; n++; }
    if (n >= 10) acc = 0;
  } else { acc = 0; if (app.queue.length && !app.ui.modal) tickOnce(); }
  if (app.ui.modal && app.portraitArt !== ART.loaded && PA.peopleReady()) { app.portraitArt = ART.loaded; ui.repaintPortraits(); }
  if (!app.ui.modal || app.dirty || ART.dirty) render();
}
function render() {
  const gm = app.gm;
  if (gm.S.ch !== app.artCh) { app.artCh = gm.S.ch; wantChapter(gm.S.ch); wantAll(); }
  scene.draw(gm, { showTarget: !app.ui.modal && app.ui.scene === 'game', modal: app.ui.modal });
  ui.hud(gm);
  const pr = document.getElementById('prompt');
  const actDesc = app.ui.modal ? { action: 'use', text: '' } : ui.describeTargetAction(gm);
  // W5-S4-03: the prompt pops in (90 ms, 4 px) when it appears, and a bite turns it gold with a 2-step hop
  if (actDesc.text) {
    const key = touchWanted() ? (actDesc.action === 'talk' ? 'B' : 'A') : ui.keyName(app.settings.keys[actDesc.action][0]); const s = `${key}: ${actDesc.text}`;
    if (pr.textContent !== s) pr.textContent = s;
    pr.classList.toggle('bite', gm.S.fishing?.phase === 'bite');
    if (pr.hidden) { pr.hidden = false; ui.pulse(pr, 'pop'); }
  } else pr.hidden = true;
  app.dirty = false;
}
function renderTitle() {
  const c = scene.R.canvas, ctx = scene.R.ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const s = readSave();
  const ch = s && !s.error ? s.ch : 3;
  want(['vista-' + ch]);
  scene.vista(ctx, c.width, c.height, ch);
  app.lastRenderTitle = true; app.titleArt = ART.loaded;
}

// ---------- test hooks ----------
function compact() {
  const gm = app.gm;
  const base = { scene: app.ui.scene, modal: app.ui.modal, parentModal: app.ui.parentModal, paused: app.paused, hidden: app.hidden, reduced: scene.R.reduced, loadMs: app.loadMs, settings: { ...app.settings, keys: app.settings.keys }, storageOK: app.storageOK, saveMode: app.saveMode, saveReadOnly: app.saveReadOnly, saveReadOnlyReason: app.saveReadOnlyReason, toasts: app.toastLog.slice(-8), wipe: !!app.fx.wipe, ts: scene.R.ts, px: scene.R.pixel ? { T: scene.R.u, k: scene.R.k } : null, touch: touchWanted(), audioPlayed: audioState.played, audioSuspended: audioState.suspended, audioResuming: audioState.resuming, audioLastFlush: audioState.lastFlush ? { ...audioState.lastFlush } : null, audioContextState: audioContextState(), audioLimiter: audioState.hasLimiter, audioSoftClip: audioState.hasSoftClip, audioNoiseBuffers: audioState.noiseBufferCount, audioNoiseAllocs: audioState.noiseBufferAllocs, audioLog: audioState.log.slice(), audioEra: audioState.era, amb: ambienceState(), audioSeq: audioState.seq, audioVary: (audioState.vlog || []).slice(), artCache: artCacheSize() };
  if (!gm) return base;
  const S = gm.S;
  const t = sim.target(gm);
  return {
    ...base, ch: S.ch, era: S.ch, chapter: D.CHAPTERS[S.ch].title, year: sim.year(S), day: S.day, totalDays: S.totalDays, season: sim.season(S), dayOfSeason: sim.dayOfSeason(S), date: sim.dateLabel(S),
    time: S.time, clock: sim.clock(S), weather: S.weather, money: S.money, energy: S.energy, maxEnergy: S.maxEnergy, seed: S.seed,
    player: { x: +S.player.x.toFixed(3), y: +S.player.y.toFixed(3), tx: Math.floor(S.player.x), ty: Math.floor(S.player.y - 0.1), face: S.player.face, moving: S.player.moving },
    target: { x: t.x, y: t.y }, sel: S.sel, selItem: sim.selected(S)?.id || null, jug: S.jug,
    inv: S.inv.filter(Boolean).map((i) => ({ id: i.id, n: i.n })), invSlots: S.inv.map((i) => (i ? i.id : null)),
    soil: S.soil, crops: Object.entries(S.crops).map(([k, c]) => { const [x, y] = k.split(',').map(Number); return { x, y, id: c.id, age: c.age, stage: sim.cropStage(c), ripe: sim.isRipe(c), dead: !!c.dead }; }),
    objs: Object.keys(S.objs).length, objAt: null, forage: Object.entries(S.forage).map(([k, id]) => ({ k, id })), bin: S.bin, standStock: S.standStock || [], lastEstate: S.lastEstate || null, shopDiscount: sim.shopDiscount(S), soakDiscount: sim.soakDiscount(S),
    npcs: Object.entries(S.npcs).map(([id, n]) => ({ id, x: +n.x.toFixed(2), y: +n.y.toFixed(2), tx: Math.floor(n.x), ty: Math.floor(n.y - 0.1), place: n.place, hidden: n.hidden, pts: n.pts, hearts: sim.hearts(n.pts) })),
    quests: Object.entries(S.quests).map(([id, st]) => ({ id, done: st.done, goal: !!sim.QUEST[id].goal, progress: sim.questProgress(gm, sim.QUEST[id]) })),
    goalsDone: sim.goalsDone(S), goalsDoneCount: sim.goalsDoneCount(S), midpoint: sim.chapterMidpoint(S), fundStage: sim.fundMilestone(S.cstats?.donated || 0, S)?.at || 0, doorBeacon: sim.goalsDone(S) && !S.finished, spotlight: sim.dayOneSpotlight(S), binGlint: sim.binGlint(S), canTurn: sim.goalsDone(S) && !S.finished, fishing: S.fishing ? { ...S.fishing } : null, ripples: Object.entries(S.ripples || {}).map(([k, water]) => { const [x, y] = k.split(',').map(Number); return { x, y, water }; }), animals: S.animals.length, trough: S.trough, penOut: S.penOut,
    almanac: S.almanac.length, almanacIds: S.almanac, stats: { ...(S.stats || { shipped: 0, earned: 0, caught: 0, harvested: 0 }) }, chronicle: (S.chronicle || []).map((c) => ({ ...c })), chapterEarned: S.chapterEarned, houseStyle: S.houseStyle, flags: S.flags, springDraws: { hot: S.springDraws?.hot || 0, cold: S.springDraws?.cold || 0 }, summary: S.summary, finished: S.finished,
    places: gm.world.places, buildings: gm.world.buildings.map((b) => ({ id: b.id, type: b.type, x: b.x, y: b.y, w: b.w, h: b.h, front: b.front, label: b.label })),
    chunkBakes: scene.R.chunkBakes, bakeMs: +(scene.R.bakeMs || 0).toFixed(1), bakeLog: (scene.R.bakeLog || []).slice(), crispLog: (scene.R.crispLog || []).slice(), artLoaded: ART.loaded, artPending: ART.pending, artFailed: ART.failed.slice(), artTotal: allNames().length, vectorFallback: [...scene.R.fallback],
    painted: { terrain: terrainReady(), people: PA.peopleReady(), buildings: gm.world.buildings.filter((b) => PA.buildingSprite(S.ch, b, scene.R.u)).length }, frames: scene.R.frames, anim: gm.anim ? gm.anim.tick : 0, act: { st: gm.anim.st || 'IDLE', tool: gm.anim.tool || null, k: gm.anim.tick - (gm.anim.t0 ?? gm.anim.tick) }, particles: scene.activeParticleCount(), frameMs: +(app.frameMs || 0).toFixed(2), srText: document.getElementById('sr').textContent, cam: { ...scene.R.cam }, autoPath: S.autoPath ? S.autoPath.length : 0,
  };
}
function deepMerge(t, p) {
  for (const [k, v] of Object.entries(p)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && t[k] && typeof t[k] === 'object' && !Array.isArray(t[k])) deepMerge(t[k], v);
    else t[k] = v;
  }
}
const hooks = {
  seed(n) { app.seed = n >>> 0; if (app.gm) app.gm.S.rs = hash(n, 'run') | 0; return n; },
  audioList() { return audioList(); },
  audioRender(name, seconds, wantWav, opts) { return audioRender(name, seconds, wantWav, opts); },
  getState: compact,
  setState(p = {}) {
    const gm = app.gm; if (!gm) return compact();
    const S = gm.S;
    const q = { ...p };
    if (q.inv) { S.inv = new Array(24).fill(null); q.inv.forEach((it, i) => { if (it) S.inv[i] = { id: it.id, n: it.n ?? 1 }; }); delete q.inv; }
    if (q.crops) { S.crops = {}; for (const c of q.crops) { S.crops[c.x + ',' + c.y] = { id: c.id, age: c.age ?? 0, h: 0, dead: !!c.dead }; if (!S.soil[c.x + ',' + c.y]) S.soil[c.x + ',' + c.y] = c.watered ? 2 : 1; } delete q.crops; }
    if (q.player) { const pl = q.player; if (pl.tx != null) { S.player.x = pl.tx + 0.5; S.player.y = pl.ty + 0.9; } if (pl.face) S.player.face = pl.face; delete q.player; }
    if (q.quests) { for (const [id, st] of Object.entries(q.quests)) S.quests[id] = { ...(S.quests[id] || {}), ...st }; delete q.quests; }
    if (q.npcs) { for (const [id, v] of Object.entries(q.npcs)) Object.assign(S.npcs[id] || {}, v); delete q.npcs; }
    const house = q.houseStyle !== undefined;
    deepMerge(S, q);
    if (house) sim.rebuildWorld(gm);
    gm.navVersion++;
    sim.checkQuests(gm); drainEvents();
    scene.snapCamera(gm); ui.resetHud(); app.dirty = true; render();
    return compact();
  },
  isIdle() { return (!app.fx.wipe || app.fx.animAt != null) && ART.pending === 0 && app.fontsReady !== false && !ui.busy(); },
  step(n = 1) { app.paused = true; for (let i = 0; i < n; i++) tickOnce(); if (app.ui.scene === 'game' && app.gm) render(); return compact(); },
  pause() { app.paused = true; return true; },
  bench(b) { scene.R.bench = b || null; app.dirty = true; return true; },
  resume() { app.paused = false; return true; },
  scene(name) {
    if (name && typeof name === 'object') {
      app.saveMode = name.replay ? 'replay' : 'story';
      const gm = sim.newGame({ seed: app.seed ?? 1, era: name.era || 1, money: name.money });
      startGame(gm, false);
      if (name.at) { const p = gm.world.places[name.at]; if (p) { gm.S.player.x = p.x + 0.5; gm.S.player.y = p.y + 0.9; } }
      if (name.time != null) gm.S.time = name.time;
      if (name.day != null) { gm.S.day = name.day; sim.startDay(gm, false); if (name.time != null) gm.S.time = name.time; }
      if (name.time != null) sim.spawnRipples(gm, gm.S.time >= 720 ? 1 : 0);
      if (name.weather) gm.S.weather = name.weather;
      if (name.paused !== false) app.paused = true;
      scene.snapCamera(gm); render();
      return compact();
    }
    if (name === 'title') { toTitle(); return compact(); }
    if (name === 'game') { if (!app.gm) newGame({ seed: app.seed ?? 1, noSave: true }); app.ui.scene = 'game'; closeModal(true); layoutVisibility(); render(); return compact(); }
    if (!app.gm && !['settings', 'help', 'about', 'chapters'].includes(name)) newGame({ seed: app.seed ?? 1, noSave: true });
    if (name === 'card') { introCard(app.gm.S.ch); return compact(); }
    if (name === 'summary') { openModal('summary', app.gm.S.summary || { date: sim.dateLabel(app.gm.S), shipped: [], total: 0, rent: 0, wilted: 0 }); return compact(); }
    if (['settings', 'help', 'about', 'chapters'].includes(name) && app.ui.scene === 'title') { openModal(name); return compact(); }
    if (app.ui.scene !== 'game') { app.ui.scene = 'game'; closeModal(true); layoutVisibility(); }
    openModal(name);
    render();
    return compact();
  },
  newGame(opts = {}) { newGame({ ...opts }); if (opts.paused) app.paused = true; render(); return compact(); },
  act(name, ...args) {
    const gm = app.gm;
    const r = (() => {
      switch (name) {
        case 'use': doUse(); return true;
        case 'interact': case 'talkKey': doTalk(); return true;
        case 'useAt': doUse({ x: args[0], y: args[1] }); return true;
        case 'face': gm.S.player.face = args[0]; return true;
        case 'select': gm.S.sel = args[0]; return true;
        case 'selectItem': { const i = gm.S.inv.findIndex((it) => it && it.id === args[0]); if (i >= 0) { if (i >= sim.HOTBAR) { sim.swapSlots(gm.S, i, sim.HOTBAR - 1); gm.S.sel = sim.HOTBAR - 1; } else gm.S.sel = i; } return i >= 0; }
        case 'teleport': gm.S.player.x = args[0] + 0.5; gm.S.player.y = args[1] + 0.9; if (args[2]) gm.S.player.face = args[2]; scene.snapCamera(gm); return true;
        case 'goto': { const p = gm.world.places[args[0]]; if (!p) return false; gm.S.player.x = p.x + 0.5; gm.S.player.y = p.y + 0.9; gm.S.player.face = args[1] || 'up'; scene.snapCamera(gm); return true; }
        case 'ship': { const i = gm.S.inv.findIndex((it) => it && it.id === args[0]); return i >= 0 && sim.toBin(gm, i, args[1]); }
        case 'stockStand': { const i = gm.S.inv.findIndex((it) => it && it.id === args[0]); return i >= 0 && sim.toStand(gm, i, args[1]); }
        case 'unstockStand': return sim.fromStand(gm, args[0]);
        case 'shopList': return sim.shopList(gm.S);
        case 'canCraft': return sim.canCraft(gm.S, args[0]);
        case 'buy': return sim.buy(gm, args[0], args[1] ?? 1);
        case 'sell': return sim.sell(gm, args[0], args[1] ?? 1);
        case 'undoSale': return sim.undoSale(gm);
        case 'craft': return sim.craft(gm, args[0]);
        case 'eat': return sim.eat(gm, args[0]);
        case 'sleep': closeModal(true); sim.sleep(gm, { turn: !!args[0] }); return true;
        case 'sleepSkip': { closeModal(true); sim.sleep(gm, { turn: !!args[0] }); const evs = gm.events.splice(0); evs.filter((e) => e.type === 'toast').forEach((e) => app.toastLog.push(e.text)); saveGame(); return true; }
        case 'talk': { const d = sim.talk(gm, args[0]); if (d) openModal('dialog', d); return d; }
        case 'give': return sim.give(gm, args[0], args[1]);
        case 'cast': return sim.use(gm);
        case 'reel': return sim.reel(gm);
        case 'fishWeights': return sim.fishWeights(gm.S, args[0], args[1]);
        case 'rollFish': return sim.rollFish(gm.S, args[0], args[1]);
        case 'turnEra': { closeModal(true); doTurn(); return true; }
        case 'completeGoals': { for (const q of sim.goalsFor(gm.S.ch)) gm.S.quests[q.id].done = true; return true; }
        case 'card': { const C = D.CHAPTERS[gm.S.ch]; openModal('card', { kicker: 'History', title: args[1] || 'History', facts: args[0] || C.closing }); return true; }
        case 'closingCard': closingCard(gm.S.ch); return true;
        case 'toast': ui.toast(args[0], args[1]); return true;
        case 'animAt': app.fx.animAt = args[0]; if (app.fx.wipe) drawWipe(performance.now()); return true;
        case 'endWipe': app.fx.animAt = null; if (app.fx.wipe) endWipe(); return true;
        case 'close': closeModal(); return true;
        case 'closeAll': closeModal(true); return true;
        case 'cardNext': cardNext(); return true;
        case 'save': return saveGame();
        case 'reloadSave': return continueGame();
        case 'loadRaw': { try { const s = save.parse(args[0]); startGame(sim.attach(s), false); return true; } catch (e) { return String(e.message); } }
        case 'rawSave': return load(save.SAVE_KEY);
        case 'fill': { const gmS = gm.S; for (const [id, n] of args[0]) sim.addItem(gmS, id, n); return true; }
        case 'objAt': { const o = sim.objAt(gm, args[0], args[1]); return o ? { ...o } : null; }
        case 'blocked': return sim.blocked(gm, args[0], args[1]);
        case 'placeOf': return sim.placeOf(gm, args[0]);
        case 'hoeMisfire': return sim.hoeMisfire(gm, args[0], args[1]);
        case 'describe': return ui.describeTarget(gm);
        case 'sizeLog': return PA.SIZES ? PA.SIZES.log : null;
        case 'clock': scene.R.clockAt = args[0] == null ? null : +args[0]; return true;
        case 'spriteSizes': return { tile: scene.R.ts, person: [scene.R.ts, scene.R.ts * 1.5] };
        case 'render': render(); return true;
      }
      return null;
    })();
    // A hook action on a paused, unpinned clock is shown settled (impact landed, pose back to idle), as the old wall
    // clock showed it by capture time; keyboard/touch input and step() animate on the sim tick.
    if (app.paused && scene.R.clockAt == null && ['use', 'useAt', 'interact', 'talkKey', 'cast', 'reel'].includes(name)) { scene.settle(); flushSfx(); }
    drainEvents(); if (app.ui.scene === 'game' && app.gm) render();
    return r && typeof r === 'object' ? JSON.parse(JSON.stringify(r)) : r;
  },
};
window.__game = hooks;

// ---------- painted art ----------
// The chapter on screen loads first; the rest follows in the background.
function wantChapter(ch) {
  const b = PA.buildingNames(ch);
  return want(allNames().filter((n) => (!n.startsWith('vista-') || n === 'vista-' + ch || n === 'vista-' + (ch + 1)) && (!n.startsWith('bld-') || b.has(n)) && (!n.startsWith('chars-ch') || n === 'chars-ch' + ch)));
}
function wantAll() { if (!app.wantedAll) { app.wantedAll = true; setTimeout(() => want(allNames()), 1200); } }

// ---------- boot ----------
function boot() {
  if (document.fonts && document.fonts.load) {
    app.fontsReady = false;
    // W5-S2-01: each bundled pixel face at the weight it declares (Simple mode's stacks are system fonts)
    const loads = PIXEL_FONT_LOADS.map(([wt, f]) => document.fonts.load(`${wt} 16px "${f}"`).catch(() => null));
    Promise.all(loads).then(() => { app.fontsReady = true; clearArt(); app.lastRenderTitle = false; app.dirty = true; });
  }
  app.storageOK = probeStorage();
  app.settings = loadSettings();
  scene.setup(document.getElementById('view'));
  ui.init(app, typeof FACTS !== 'undefined' ? FACTS.facts : []);
  applySettings();
  setupTouch();
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  app.hidden = !!document.hidden;
  window.addEventListener('blur', () => { app.held.clear(); app.pad.x = app.pad.y = 0; app.hold = null; });
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onHide);
  window.addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== save.SAVE_KEY) return;
    const next = e.key === save.SAVE_KEY ? e.newValue : load(save.SAVE_KEY);
    if (next) {
      const info = save.inspectVersion(next);
      if (info && info.newerVersion) {
        latchNewerSave(info.v);
        ui.toast(NEWER_SAVE_NOTICE, 'warn');
        if (app.ui.scene === 'title') toTitle();
        else if (app.ui.modal === 'pause') refreshModal();
        return;
      }
    }
    // W6-S6-05: autosave pauses and the player is asked (Reload or Overwrite) instead of only told
    if (app.ui.scene === 'game' && app.saveMode === 'story' && next !== app.lastWrittenSave) {
      holdForOtherTab(false);
    } else if (app.ui.scene === 'title') {
      toTitle();
    }
  });
  document.getElementById('view').addEventListener('pointerdown', canvasPointer);
  document.getElementById('wipe').addEventListener('pointerdown', (e) => { e.preventDefault(); skipWipe(); });
  // W4-S4-06: the wheel steps at most one slot per WHEEL_MS, so a fast spin ticks at a steady rate, never a buzz
  document.getElementById('view').addEventListener('wheel', (e) => { if (app.gm && !app.ui.modal && !app.fx.wipe && app.ui.scene === 'game') { e.preventDefault(); if (e.timeStamp - app.wheelAt < WHEEL_MS) return; app.wheelAt = e.timeStamp; selectSlot((app.gm.S.sel + (e.deltaY > 0 ? 1 : sim.HOTBAR - 1)) % sim.HOTBAR); } }, { passive: false });
  document.getElementById('app').addEventListener('click', onClick);
  document.getElementById('screen').addEventListener('pointerdown', (e) => { app.backdropDown = e.target === e.currentTarget; });
  window.addEventListener('resize', () => { scene.resize(); app.lastRenderTitle = false; app.dirty = true; layoutVisibility(); });
  if (window.matchMedia) window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', applySettings);
  // W5-P-N02: a blocked storage is explained by the Title note, not by a boot toast behind it
  toTitle();
  app.loadMs = Math.round(performance.now() - T0);
  requestAnimationFrame(frame);
}
boot();
