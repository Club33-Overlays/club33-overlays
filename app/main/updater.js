'use strict';
// Updates. Installer builds (NSIS) update themselves via electron-updater. Zip (alpha) builds check the
// downloads repo on GitHub and show an "Update available" button that downloads the new zip.
const fs = require('fs');
const path = require('path');
const { app, net, shell } = require('electron');
const { shouldNotify } = require('./updatecheck');
const { pickUpdate, RELEASES_API } = require('../core/releases');
const SIX_HOURS = 6 * 60 * 60 * 1000, THIRTY_MIN = 30 * 60 * 1000;

function attachManual(ctx) {
  ctx.state.update = null;
  const check = async (manual) => {
    try {
      const res = await net.fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'club33-overlays' } });
      if (res.status === 404) { if (manual) ctx.broadcast({ type: 'update', status: 'none' }); return; }
      const upd = pickUpdate(app.getVersion(), await res.json());
      if (upd) {
        const isNew = !ctx.state.update || ctx.state.update.version !== upd.version;
        ctx.state.update = upd; ctx.state.updateReady = true; ctx.refreshTray();
        if (isNew || manual) ctx.broadcast({ type: 'update', status: 'available', update: upd });
      } else if (manual) ctx.broadcast({ type: 'update', status: 'none' });
    } catch (e) { console.warn('update check failed:', e.message); if (manual) ctx.broadcast({ type: 'update', status: 'error', message: e.message }); }
  };
  ctx.hooks.checkUpdates = () => check(true);
  ctx.hooks.installUpdate = () => { if (ctx.state.update) shell.openExternal(ctx.state.update.url); };
  require('electron').ipcMain.handle('setup:download-update', () => { if (ctx.state.update) shell.openExternal(ctx.state.update.url); return ctx.state.update; });
  require('electron').ipcMain.handle('setup:check-update', () => check(true));
  ctx.hooks.afterReady.push(() => { setTimeout(() => check(false), 10000); setInterval(() => check(false), THIRTY_MIN); });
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
