'use strict';
// Electron side of updates: the installed app (NSIS) updates itself through electron-updater from the
// public downloads repo. Checks about every minute, on wake and when a window gets focus. All the
// decisions (health check, rollback, failure report) live in updatemanager.js / core/updatestate.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const { app, ipcMain, dialog, net } = require('electron');
const { spawn } = require('child_process');
const { createUpdateManager } = require('./updatemanager');

const RELEASES = 'https://github.com/Club33-Overlays/club33-overlays-releases/releases/download';
const ONE_MIN = 60 * 1000;
const installerName = (v) => `Club-33-Overlays-Setup-${v}.exe`;

// Only the Windows update test (tools/updatee2e.js) writes this file; normal installs never have it.
function readTestConfig() {
  try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'update-test.json'), 'utf8')) || {}; } catch { return {}; }
}

function canAutoUpdate() {
  return app.isPackaged && process.platform === 'win32' && fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'));
}

function makeManager({ updater, broadcast }) {
  const ud = app.getPath('userData');
  const test = readTestConfig();
  const feed = test.feedUrl ? test.feedUrl.replace(/\/$/, '') : null;
  return createUpdateManager({
    version: app.getVersion(), updater, broadcast,
    stateFile: path.join(ud, 'update-state.json'), installersDir: path.join(ud, 'installers'), logFile: path.join(ud, 'logs', 'update.log'),
    system: `${os.type()} ${os.release()} ${os.arch()}`, healthyMs: test.healthyMs || 20000, autoRestart: !!test.autoRestart, keepOwnInstaller: canAutoUpdate(),
    fetchInstaller: async (v, dest) => {
      const url = feed ? `${feed}/${installerName(v)}` : `${RELEASES}/v${v}/${installerName(v)}`;
      const res = await net.fetch(url, { headers: { 'User-Agent': 'club33-overlays' } });
      if (!res.ok) throw new Error(`download of ${installerName(v)} failed: HTTP ${res.status}`);
      fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
    },
    // A hidden PowerShell launcher (not a child the installer would close) first force-closes every
    // Club 33 Overlays process - a crashed version can hang instead of exiting, and the installer only
    // installs once the app is gone - then runs the old installer and waits for it.
    runInstaller: (file, args) => {
      if (process.platform !== 'win32') return spawn(file, args, { detached: true, stdio: 'ignore' }).unref();
      const q = (x) => `'${String(x).replace(/'/g, "''")}'`;
      const script = [
        `Start-Sleep -Milliseconds 500`,
        `Stop-Process -Name ${q(path.basename(process.execPath, '.exe'))} -Force -ErrorAction SilentlyContinue`,
        `Start-Sleep -Seconds 2`,
        `Start-Process -FilePath ${q(file)} -ArgumentList ${args.map(q).join(',')} -Wait`,
      ].join('; ');
      const enc = Buffer.from(script, 'utf16le').toString('base64');
      spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', enc],
        { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    },
    // Leave right away so the installer finds the app already closed.
    quit: () => {
      try { require('./closepolicy').setQuitting(true); } catch { /* early crash */ }
      setTimeout(() => app.exit(0), 50);
      setTimeout(() => process.exit(0), 3000).unref();   // backstop if Electron doesn't exit
    },
  });
}

function attach(ctx) {
  let updater;
  if (canAutoUpdate()) {
    updater = require('electron-updater').autoUpdater;
    updater.autoDownload = false;            // the manager decides (skips versions that failed before)
    updater.autoInstallOnAppQuit = false;    // install only when the player clicks Restart
    updater.allowPrerelease = false;
    const feed = readTestConfig().feedUrl;
    if (feed) updater.setFeedURL({ provider: 'generic', url: feed });
    // Closing normally hides to the tray; an update restart must really quit.
    const realInstall = updater.quitAndInstall.bind(updater);
    updater.quitAndInstall = (silent, runAfter) => { require('./closepolicy').setQuitting(true); realInstall(silent, runAfter); };
  } else {
    updater = new EventEmitter();            // dev, smoke runs, old zip copies: nothing to install
    updater.checkForUpdates = async () => null;
    updater.downloadUpdate = async () => null;
    updater.quitAndInstall = () => {};
  }
  let m = null;
  const sync = () => { if (!m) return; ctx.state.update = m.status(); ctx.state.updateReady = ctx.state.update.status === 'ready'; ctx.refreshTray(); };
  m = makeManager({ updater, broadcast: (e) => { ctx.broadcast(e); sync(); } });
  if (updater.logger !== undefined) updater.logger = { info: (x) => m.log(x), warn: (x) => m.log('warn', x), error: (x) => m.log('error', x), debug: () => {} };
  ctx.updates = m;
  m.start().then(sync);
  ctx.hooks.checkUpdates = () => m.check();
  ctx.hooks.installUpdate = () => m.installNow();
  ipcMain.handle('setup:check-update', () => m.check());
  ipcMain.handle('setup:download-update', () => ({ mode: m.installNow() ? 'auto' : 'none' }));
  ipcMain.handle('setup:update-status', () => m.status());
  ipcMain.handle('setup:update-dismiss', () => { m.dismissFailure(); sync(); });
  ipcMain.handle('setup:update-report', async () => {
    const f = m.status().failure || {};
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Save update report', defaultPath: path.join(app.getPath('downloads'), `club33-update-report-${f.to || 'unknown'}.md`),
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    });
    if (canceled || !filePath) return { saved: false };
    fs.writeFileSync(filePath, m.report());
    return { saved: true, path: filePath };
  });
  ctx.hooks.afterReady.push(() => {
    m.appReady();
    const check = () => m.check();
    setTimeout(check, 10000);
    setInterval(check, ONE_MIN);
    const { powerMonitor } = require('electron');
    powerMonitor.on('resume', () => setTimeout(check, 15000));
    let last = 0;
    app.on('browser-window-focus', () => { if (Date.now() - last > 30000) { last = Date.now(); check(); } });
  });
  return m;
}

// The app failed to even load (an exception while starting). If this is a fresh update, go back.
function startupCrash(err) {
  const m = makeManager({ updater: Object.assign(new EventEmitter(), { checkForUpdates: async () => null, downloadUpdate: async () => null, quitAndInstall: () => {} }) });
  app.whenReady().then(async () => {
    const action = await m.crashed(err);
    if (action !== 'rollback') {
      // Nothing to go back to: tell the player (a rollback must never show this: the box blocks the exit).
      dialog.showErrorBox('Club 33 Overlays could not start', String((err && (err.stack || err.message)) || err));
      app.exit(1);
    }
  });
}

// For the Windows update test only: make one chosen version fail on start.
function testBreakCheck() {
  const t = readTestConfig();
  if (t.breakVersion && t.breakVersion === app.getVersion()) throw new Error(`test: version ${t.breakVersion} is set to fail on start`);
}

module.exports = { attach, startupCrash, testBreakCheck, readTestConfig, installerName };
