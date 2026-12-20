'use strict';
// Updates. Installer builds (NSIS) update themselves via electron-updater. Zip (alpha) builds check the
// downloads repo on GitHub; the Update button downloads, checks and installs the new version, then restarts.
const fs = require('fs');
const path = require('path');
const { app, net, shell } = require('electron');
const { spawn } = require('child_process');
const { shouldNotify } = require('./updatecheck');
const { canSelfUpdate } = require('../core/selfupdate');
const { runSelfUpdate } = require('./selfinstall');
const { setQuitting } = require('./closepolicy');
const { pickUpdate, createReleaseChecker } = require('../core/releases');
const SIX_HOURS = 6 * 60 * 60 * 1000, FIVE_MIN = 5 * 60 * 1000;

function attachManual(ctx) {
  ctx.state.update = null;
  const latest = createReleaseChecker({ fetch: (u, o) => net.fetch(u, o) });
  const check = async (manual) => {
    try {
      const { release } = await latest();
      if (!release) { if (manual) ctx.broadcast({ type: 'update', status: 'none' }); return; }
      const upd = pickUpdate(app.getVersion(), release);
      if (upd) {
        const isNew = !ctx.state.update || ctx.state.update.version !== upd.version;
        ctx.state.update = upd; ctx.state.updateReady = true; ctx.refreshTray();
        if (isNew || manual) ctx.broadcast({ type: 'update', status: 'available', update: upd });
      } else if (manual) ctx.broadcast({ type: 'update', status: 'none' });
    } catch (e) { console.warn('update check failed:', e.message); if (manual) ctx.broadcast({ type: 'update', status: 'error', message: e.message }); }
  };
  ctx.hooks.checkUpdates = () => check(true);
  let busy = false;
  const install = () => {
    const upd = ctx.state.update;
    if (!upd) return null;
    const can = canSelfUpdate({ isPackaged: app.isPackaged, execPath: process.execPath, platform: process.platform });
    if (!can.ok || !upd.zip || !upd.sha256) {
      console.warn('one-click update not possible:', can.reason || 'release has no zip/checksum');
      shell.openExternal(upd.url);
      return { mode: 'manual', reason: can.reason || 'this release needs a manual download' };
    }
    if (busy) return { mode: 'auto', busy: true };
    busy = true;
    runSelfUpdate(upd, {
      fetch: (u) => net.fetch(u, { headers: { 'User-Agent': 'club33-overlays' } }),
      dataDir: app.getPath('userData'), installDir: can.installDir,
      onProgress: (e) => { ctx.state.updateProgress = e; ctx.broadcast({ type: 'update', ...e, update: upd }); if (e.status !== 'downloading') console.warn('update:', e.status, e.message || ''); },
      startHelper: (exe, args) => spawn(exe, args, { detached: true, stdio: 'ignore' }).unref(),
      quit: () => { setQuitting(true); setTimeout(() => app.quit(), 300); },
    }).finally(() => { busy = false; });
    return { mode: 'auto' };
  };
  ctx.hooks.installUpdate = install;
  require('electron').ipcMain.handle('setup:download-update', () => install());
  require('electron').ipcMain.handle('setup:check-update', () => check(true));
  // Always looking: at start, every 5 minutes, when the PC wakes up, and when the main window is opened.
  ctx.hooks.afterReady.push(() => {
    setTimeout(() => check(false), 10000);
    setInterval(() => check(false), FIVE_MIN);
    const { powerMonitor, app: a } = require('electron');
    powerMonitor.on('resume', () => setTimeout(() => check(false), 15000));
    let lastFocusCheck = 0;
    a.on('browser-window-focus', () => { if (Date.now() - lastFocusCheck > 60000) { lastFocusCheck = Date.now(); check(false); } });
  });
}

function attach(ctx) {
  if (!app.isPackaged || !fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'))) return attachManual(ctx);
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.on('update-available', (info) => ctx.broadcast({ type: 'update', status: 'downloading', version: info.version }));
  autoUpdater.on('update-downloaded', (info) => {
    if (!shouldNotify(app.getVersion(), info.version)) return;
    ctx.state.updateReady = true; ctx.refreshTray();
    ctx.broadcast({ type: 'update', status: 'ready', version: info.version });
  });
  autoUpdater.on('update-not-available', () => ctx.broadcast({ type: 'update', status: 'none' }));
  autoUpdater.on('error', (e) => ctx.broadcast({ type: 'update', status: 'error', message: String(e && e.message || e) }));
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  ctx.hooks.checkUpdates = check;
  ctx.hooks.installUpdate = () => { require('./closepolicy').setQuitting(true); autoUpdater.quitAndInstall(false, true); };
  ctx.hooks.afterReady.push(() => { setTimeout(check, 15000); setInterval(check, SIX_HOURS); });
}
module.exports = { attach };
