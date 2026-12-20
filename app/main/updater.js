'use strict';
// Self-update from GitHub Releases (public installers-only repo). Downloads quietly; never restarts by itself.
const { app } = require('electron');
const { shouldNotify } = require('./updatecheck');
const SIX_HOURS = 6 * 60 * 60 * 1000;

function attach(ctx) {
  const fs = require('fs'); const path = require('path');
  // Zip (alpha) builds have no installer, so there is nothing to auto-update: say so instead of failing every 6 h.
  if (!app.isPackaged || !fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'))) {
    ctx.hooks.checkUpdates = () => ctx.broadcast({ type: 'update', status: app.isPackaged ? 'manual-build' : 'dev-build' });
    return;
  }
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
