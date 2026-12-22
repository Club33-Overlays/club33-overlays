'use strict';
// Club 33 Overlays — the app itself (main process). Wires settings, packs, windows, tray, hotkeys and IPC together.
const path = require('path');
const fs = require('fs');
const { app, ipcMain, globalShortcut, shell, BrowserWindow } = require('electron');
const { createStore } = require('../core/store');
const { loadPacks } = require('../core/packs');
const { registerHotkeys } = require('./hotkeys');
const { createOverlay, createMainWindow, createWizardWindow } = require('./windows');
const { buildTray } = require('./tray');
const { setQuitting } = require('./closepolicy');

if (process.env.C33_SMOKE_DIR) app.setPath('userData', process.env.C33_SMOKE_DIR);
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

// Alpha: keep a small log testers can send (tray → Open logs folder).
const LOG_DIR = path.join(app.getPath('userData'), 'logs');
function log(level, ...args) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const file = path.join(LOG_DIR, 'main.log');
    if (fs.existsSync(file) && fs.statSync(file).size > 2 * 1024 * 1024) fs.renameSync(file, path.join(LOG_DIR, 'main.old.log'));
    fs.appendFileSync(file, `${new Date().toISOString()} [${level}] ${args.map((a) => (a && a.stack) || String(a)).join(' ')}\n`);
  } catch { /* never let logging break the app */ }
}
for (const lvl of ['warn', 'error']) { const orig = console[lvl]; console[lvl] = (...a) => { log(lvl, ...a); orig(...a); }; }
process.on('uncaughtException', (e) => log('crash', e));
process.on('unhandledRejection', (e) => log('rejection', e));
app.on('web-contents-created', (_e, wc) => {
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (ev) => ev.preventDefault());   // a dropped file or stray link must not replace the page
  wc.on('console-message', (...a) => { const ev = a[0]; const lvl = ev && ev.level !== undefined ? ev.level : a[1]; const msg = ev && ev.message !== undefined ? ev.message : a[2]; if (lvl === 'error' || lvl === 3) log('page', wc.getURL().split('/').pop(), msg); });
  wc.on('render-process-gone', (_x, d) => log('renderer-gone', d.reason));
});
app.setAppUserModelId('com.batchdigitalstudio.club33overlays');

const PACKS_DIR = path.join(__dirname, '..', '..', 'packs');
let store, packs = [], overlays = {}, mainWin = null, wizardWin = null, hotkeyResult = { ok: [], failed: [] };
const dataCache = {};
const hooks = { afterReady: [], onProfileChange: [] };   // later modules (log follower, updater) attach here
const state = { updateReady: false };

const broadcast = (ev) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('c33-event', ev); };
const primaryPack = () => store.get().packs.enabled.find((id) => overlays[id]) || null;
const { offerNewPanels } = require('../core/newpanels.js');
const ovOf = (id) => {
  const pack = packs.find((p) => p.id === id);
  const offer = pack && offerNewPanels(store.get().overlay[id], pack.panels || []);
  if (offer) store.set({ overlay: { [id]: offer } });
  const defPanels = (pack ? pack.panels : []).filter((p) => p.default).map((p) => p.id);
  return { pinned: true, locked: false, visible: true, opacity: 1, compact: false, panels: defPanels, bounds: null, ...(store.get().overlay[id] || {}) };
};

function packData(id, name) {
  const key = `${id}/${name}`;
  if (dataCache[key]) return dataCache[key];
  const pack = packs.find((p) => p.id === id);
  if (!pack || !(pack.data || []).includes(name)) throw new Error(`unknown data ${key}`);
  dataCache[key] = JSON.parse(fs.readFileSync(path.join(pack.dir, 'data', `${name}.json`), 'utf8'));
  return dataCache[key];
}

function syncOverlays() {
  const enabled = new Set(store.get().packs.enabled);
  for (const id of Object.keys(overlays)) if (!enabled.has(id)) { overlays[id].destroy(); delete overlays[id]; }
  for (const id of enabled) {
    if (overlays[id] || !packs.some((p) => p.id === id)) continue;
    overlays[id] = createOverlay({
      packId: id,
      getOv: () => ovOf(id),
      setOv: (patch) => { store.set({ overlay: { [id]: patch } }); refreshTray(); },
      onEvent: (type) => broadcast({ type, packId: id }),
    });
  }
}

function openMain(tab, opts) {
  const send = () => { if (tab) mainWin.webContents.send('c33-event', { type: 'open-tab', tab, opts: opts || null }); };
  if (mainWin && !mainWin.isDestroyed()) { send(); mainWin.show(); mainWin.focus(); return mainWin; }
  mainWin = createMainWindow(tab);
  mainWin.webContents.once('did-finish-load', () => setTimeout(send, 300));
  mainWin.on('closed', () => { mainWin = null; });
  return mainWin;
}

function openWizard() {
  if (wizardWin && !wizardWin.isDestroyed()) { wizardWin.show(); wizardWin.focus(); return; }
  wizardWin = createWizardWindow();
  wizardWin.on('closed', () => { wizardWin = null; });
}

function applyHotkeys() {
  hotkeyResult = registerHotkeys(globalShortcut, store.get().hotkeys, {
    toggle: () => act('toggle'), lock: () => act('lock'), pin: () => act('pin'), main: () => act('main'),
  });
  return hotkeyResult;
}

function act(name, arg) {
  const ov = overlays[primaryPack()];
  switch (name) {
    case 'toggle': case 'lock': case 'pin': case 'reset': case 'hide': case 'show': if (ov) ov[name](); break;
    case 'show-silent': if (ov) ov.show(true); break;
    case 'main': openMain(); break;
    case 'wizard': openWizard(); break;
    case 'cheatsheet': openMain('cheatsheet'); break;
    case 'profile': store.setActiveProfile(arg); hooks.onProfileChange.forEach((f) => f()); broadcast({ type: 'profile-changed' }); break;
    case 'check-updates': if (hooks.checkUpdates) hooks.checkUpdates(true); break;
    case 'install-update': if (hooks.installUpdate) hooks.installUpdate(); break;
    case 'logs': shell.openPath(LOG_DIR); break;
    case 'quit': app.quit(); break;
    default: break;
  }
  refreshTray();
}

function refreshTray() {
  if (!store) return;
  buildTray({
    overlay: () => ovOf(primaryPack()), settings: () => store.get(), profiles: () => store.profiles(),
    activeProfile: () => store.activeProfile(), act, updateReady: state.updateReady,
  });
}

function registerIpc() {
  ipcMain.handle('state', () => ({
    settings: store.get(), profile: store.activeProfile(), profiles: store.profiles(), hotkeys: hotkeyResult,
    packs: packs.map(({ id, name, version, panels, tools }) => ({ id, name, version, panels, tools })),
    overlays: Object.fromEntries(Object.keys(overlays).map((id) => [id, ovOf(id)])), version: app.getVersion(), game: state.game || {}, update: state.update || null, padMode: !!state.padMode, server: module.exports.ctx && module.exports.ctx.serverState ? module.exports.ctx.serverState() : null,
  }));
  ipcMain.handle('settings:set', (_e, patch) => applySettings(patch));
}

function applySettings(patch) {
    const before = store.get();
    const s = store.set(patch);
    if (patch.hotkeys) applyHotkeys();
    if (patch.packs) { syncOverlays(); if (hooks.onPacksChanged) hooks.onPacksChanged(); }
    if (patch.overlay) for (const id of Object.keys(patch.overlay)) if (overlays[id]) overlays[id].apply();
    if (patch.logFollower && hooks.onLogSettings) hooks.onLogSettings(before.logFollower, s.logFollower);
    if (patch.livePosition && hooks.onLiveSettings) hooks.onLiveSettings(s.livePosition);
    broadcast({ type: 'settings-changed' }); refreshTray();
    return { settings: s, hotkeys: hotkeyResult };
}

function registerIpcRest() {
  ipcMain.handle('progress:get', (_e, id) => store.progress(id));
  ipcMain.handle('progress:set', (_e, id, patch) => { const p = store.setProgress(id, patch); broadcast({ type: 'progress-changed', packId: id }); return p; });
  ipcMain.handle('profiles:list', () => ({ profiles: store.profiles(), active: store.activeProfile() }));
  ipcMain.handle('profiles:switch', (_e, id) => { act('profile', id); return store.activeProfile(); });
  ipcMain.handle('profiles:add', (_e, name) => { const p = store.addProfile(name); refreshTray(); return p; });
  ipcMain.handle('profiles:summaries', (_e, packId) => store.profileSummaries(String(packId || '')));
  ipcMain.handle('profiles:delete', (_e, id) => { const wasActive = store.activeProfile().id === id; const ok = store.deleteProfile(id); if (ok) { if (wasActive) hooks.onProfileChange.forEach((f) => f()); refreshTray(); broadcast({ type: 'profile-changed' }); } return ok; });
  ipcMain.handle('profiles:copy-build', (_e, id, packId, build) => store.copyBuildTo(id, String(packId || ''), build));
  ipcMain.handle('profiles:rename', (_e, id, name) => { store.renameProfile(id, name); refreshTray(); broadcast({ type: 'profile-changed' }); });
  ipcMain.handle('pack:data', (_e, id, name) => packData(id, name));
  ipcMain.handle('pack:list', () => packs.map(({ id, name, version, panels, tools }) => ({ id, name, version, panels, tools })));
  ipcMain.on('overlay', (_e, a) => act(a));
  ipcMain.on('open-main', (_e, tab, opts) => openMain(tab, opts));
  ipcMain.handle('setup:resize-overlay', (_e, a) => {
    const ov = overlays[a && a.packId];
    if (!ov) return;
    if (a.done) { store.set({ overlay: { [a.packId]: { bounds: ov.win.getBounds() } } }); broadcast({ type: 'overlay-resized', packId: a.packId }); return; }
    const b = ov.win.getBounds();
    ov.win.setBounds({ ...b, width: Math.max(260, Math.round(a.width)), height: Math.max(140, Math.round(a.height)) });
  });
  ipcMain.on('open-external', (_e, url) => { if (/^https:\/\//.test(String(url))) shell.openExternal(url); });
}

app.on('second-instance', () => openMain());
app.on('window-all-closed', (e) => e.preventDefault());   // keep running in the tray
app.on('before-quit', () => setQuitting(true));
app.on('will-quit', () => globalShortcut.unregisterAll());

app.whenReady().then(() => {
  log('info', `start v${app.getVersion()}`);
  store = createStore(path.join(app.getPath('userData'), 'data'));
  packs = loadPacks(PACKS_DIR, (m) => console.warn(m));
  module.exports.ctx = { store, packs, packData, broadcast, act, applySettings, hooks, state, applyHotkeys, refreshTray, overlays, ovOf, openWizard, openMain };
  registerIpc();
  registerIpcRest();
  require('./setup').attach(module.exports.ctx);
  require('./logfollow').attach(module.exports.ctx);
  require('./updater').attach(module.exports.ctx);
  require('./controllerattach').attach(module.exports.ctx);
  require('./charimport').attach(module.exports.ctx);
  require('./serverattach').attach(module.exports.ctx);
  require('./iconcache').attach(module.exports.ctx);
  require('./pagereader').attach(module.exports.ctx);
  require('./liveattach').attach(module.exports.ctx);
  require('./spotsattach').attach(module.exports.ctx);
  require('./mappicattach').attach(module.exports.ctx);
  if (process.env.C33_SMOKE) require('./smoke').attach(module.exports.ctx);
  applyHotkeys();
  syncOverlays();
  refreshTray();
  for (const f of hooks.afterReady) f();
  if (!store.get().setupDone) openWizard();
});

module.exports = { hooks };
