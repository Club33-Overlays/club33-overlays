'use strict';
// Drives updates without touching Electron directly (everything comes in through deps, so it's testable):
// background download -> "ready" -> restart installs silently -> the new version has HEALTHY_MS to prove
// itself -> last good version. A crash before that reinstalls the last good version and keeps a report.
const fs = require('fs');
const path = require('path');
const U = require('../core/updatestate');
const { shouldNotify } = require('./updatecheck');

function createUpdateManager(d) {
  const healthyMs = d.healthyMs || 20000;
  const now = d.now || Date.now;
  const later = d.setTimeout || setTimeout;
  let state = U.empty();
  let ready = null, progress = null, healthy = false, rollingBack = false;

  const log = (...a) => {
    const line = `[${new Date(now()).toISOString()}] ${a.map((x) => (x instanceof Error ? x.stack || x.message : typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}\n`;
    try { fs.mkdirSync(path.dirname(d.logFile), { recursive: true }); fs.appendFileSync(d.logFile, line); } catch { /* logging must never break updates */ }
  };
  const load = () => { try { state = U.load(fs.readFileSync(d.stateFile, 'utf8')); } catch { state = U.empty(); } };
  const save = () => { try { fs.mkdirSync(path.dirname(d.stateFile), { recursive: true }); fs.writeFileSync(d.stateFile, JSON.stringify(state, null, 2)); } catch (e) { log('could not save update state:', e); } };
  const installerPath = (v) => path.join(d.installersDir, `${v}.exe`);
  const send = (e) => { try { d.broadcast && d.broadcast({ type: 'update', ...e }); } catch { /* window gone */ } };

  async function ensureInstaller(v) {
    const p = installerPath(v);
    if (fs.existsSync(p) && fs.statSync(p).size > 0) return p;
    fs.mkdirSync(d.installersDir, { recursive: true });
    log(`downloading the installer for ${v}`);
    const tmp = p + '.part';
    await d.fetchInstaller(v, tmp);
    fs.renameSync(tmp, p);
    return p;
  }

  async function rollback(target) {
    if (rollingBack) return;
    rollingBack = true;
    log(`rolling back to ${target}`);
    state = U.startRollback(state, { target }); save();
    try {
      const file = await ensureInstaller(target);
      d.runInstaller(file, ['--updated', '/S', '--force-run']);
      log(`started the ${target} installer; closing this version`);
    } catch (e) {
      log('rollback failed:', e);
      state = { ...state, failure: { ...(state.failure || {}), rollbackError: String(e && e.message || e) } }; save();
    }
    d.quit();
  }

  function cleanupInstallers(keep) {
    try {
      for (const f of fs.readdirSync(d.installersDir)) if (f !== `${keep}.exe`) fs.rmSync(path.join(d.installersDir, f), { force: true });
    } catch { /* nothing to clean */ }
  }

  async function becameHealthy() {
    healthy = true;
    state = U.markHealthy(state, { version: d.version, now: now() }); save();
    log(`${d.version} started fine; it is now the last good version`);
    if (d.keepOwnInstaller === false) return;
    try { await ensureInstaller(d.version); cleanupInstallers(d.version); } catch (e) { log('could not keep this version\'s installer (rollback would download it):', e); }
  }

  const api = {
    async start() {
      load();
      const r = U.onStart(state, { version: d.version, now: now() });
      state = r.state; save();
      log(`start ${d.version}: ${r.action}`);
      if (r.action === 'rollback') { await rollback(r.target); return 'rollback'; }
      if (r.action === 'verify') api.needsCheck = true;
      if (r.action === 'install-failed') send({ status: 'failed', failure: state.failure });
      if (state.failure) send({ status: 'failed', failure: state.failure });
      return r.action;
    },
    needsCheck: false,
    // Main window has loaded: start the health timer if this version still has to prove itself.
    appReady() {
      if (!api.needsCheck || healthy) return;
      later(() => { if (!rollingBack) return becameHealthy(); }, healthyMs);
    },
    async crashed(err) {
      load();
      log(`${d.version} crashed while starting:`, err);
      const r = U.crash(state, { version: d.version, error: (err && (err.stack || err.message)) || String(err), now: now() });
      state = r.state; save();
      if (r.action === 'rollback') { await rollback(r.target); return 'rollback'; }
      return r.action;
    },
    isHealthy: () => healthy,
    installNow() {
      if (!ready) return false;
      state = U.beforeInstall(state, { from: d.version, to: ready, now: now() }); save();
      log(`installing ${ready} (from ${d.version}) and restarting`);
      send({ status: 'restarting', version: ready });
      d.updater.quitAndInstall(true, true);
      return true;
    },
    status: () => ({ status: ready ? 'ready' : progress ? 'downloading' : 'idle', version: ready || (progress && progress.version) || null, pct: progress ? progress.pct : null, failure: state.failure }),
    report: () => {
      let text = '';
      try { text = fs.readFileSync(d.logFile, 'utf8'); } catch { /* no log yet */ }
      return U.buildReport({ failure: state.failure, state, appVersion: d.version, system: d.system, log: text });
    },
    dismissFailure() { state = U.dismissFailure(state); save(); send({ status: 'failure-dismissed' }); },
    check: () => Promise.resolve(d.updater.checkForUpdates()).catch((e) => log('check failed:', e)),
    log,
  };

  let pendingVersion = null;
  d.updater.on('update-available', (info) => {
    const v = info && info.version;
    if (!v || !shouldNotify(d.version, v)) return;
    if (U.isBlocked(state, v)) { log(`skipping ${v}: it failed before`); return; }
    if (ready === v || pendingVersion === v) return;
    pendingVersion = v;
    log(`update ${v} found; downloading`);
    progress = { version: v, pct: 0 };
    send({ status: 'downloading', version: v, pct: 0 });
    Promise.resolve(d.updater.downloadUpdate()).catch((e) => { log('download failed:', e); pendingVersion = null; progress = null; send({ status: 'error', message: String(e && e.message || e) }); });
  });
  d.updater.on('download-progress', (p) => {
    const pct = Math.round((p && p.percent) || 0);
    const version = (progress && progress.version) || pendingVersion;
    progress = { version, pct };
    send({ status: 'downloading', version, pct });
  });
  d.updater.on('update-downloaded', (info) => {
    const v = info && info.version;
    if (!v || U.isBlocked(state, v)) return;
    try {
      if (info.downloadedFile && fs.existsSync(info.downloadedFile)) {
        fs.mkdirSync(d.installersDir, { recursive: true });
        fs.copyFileSync(info.downloadedFile, installerPath(v));
      }
    } catch (e) { log('could not keep a copy of the installer:', e); }
    ready = v; progress = null; pendingVersion = null;
    log(`update ${v} downloaded; waiting for restart`);
    send({ status: 'ready', version: v });
    if (d.autoRestart) api.installNow();
  });
  d.updater.on('error', (e) => { log('updater error:', e); });
  return api;
}

module.exports = { createUpdateManager };
