'use strict';
// Real Windows test of installing and updating (GitHub's Windows machines run this on every change).
//   quick: build the installer, install it silently, run the installed app's smoke test.
//   full:  also build test versions 9.0.1 / 9.0.2 / 9.0.3 and serve them from a local update feed:
//          install 9.0.1 -> it updates itself to 9.0.2 through the real updater and restarts ->
//          9.0.3 is set to crash on start -> the app must reinstall 9.0.2 by itself, record the
//          failure for the report, and not download 9.0.3 again.
// Usage: node tools/updatee2e.js quick|full
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, spawnSync, execFileSync } = require('child_process');

const mode = process.argv[2] || 'quick';
const ROOT = path.join(__dirname, '..');
const WORK = path.join(ROOT, 'e2e');
const PORT = 8737;
const FEED = path.join(WORK, 'feed');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const ROAMING = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const USERDATA = path.join(ROAMING, PKG.productName);
const EXE_NAME = `${PKG.productName}.exe`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (m) => console.log(`ok: ${m}`);
function fail(m) {
  console.error(`FAIL: ${m}`);
  for (const f of ['update.log', 'main.log']) {
    try { console.error(`----- ${f} -----\n` + fs.readFileSync(path.join(USERDATA, 'logs', f), 'utf8').split('\n').slice(-120).join('\n')); } catch { /* none */ }
  }
  try { console.error('----- update-state.json -----\n' + fs.readFileSync(path.join(USERDATA, 'update-state.json'), 'utf8')); } catch { /* none */ }
  killApp();
  process.exit(1);
}
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function build(version, outDir, feedUrl) {
  const cfg = { ...PKG.build, directories: { ...PKG.build.directories, output: outDir } };
  if (feedUrl) cfg.publish = [{ provider: 'generic', url: feedUrl }];
  const cfgFile = path.join(WORK, `builder-${version}.json`);
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
  const t = Date.now();
  const fast = feedUrl ? ['-c.compression=store'] : [];   // test versions: no compression, much faster to build
  const r = spawnSync(npx, ['electron-builder', '--win', 'nsis', '--x64', '--publish', 'never', '--config', cfgFile, `-c.extraMetadata.version=${version}`, ...fast],
    { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) fail(`build of ${version} failed (exit ${r.status})`);
  const setup = path.join(outDir, `Club-33-Overlays-Setup-${version}.exe`);
  if (!fs.existsSync(setup)) fail(`build of ${version} made no ${path.basename(setup)}`);
  ok(`built ${version} in ${Math.round((Date.now() - t) / 1000)} s`);
  return setup;
}

function installDir() {
  for (const d of [path.join(LOCAL, 'Programs', PKG.name), path.join(LOCAL, 'Programs', PKG.productName)]) if (fs.existsSync(path.join(d, EXE_NAME))) return d;
  return null;
}
function installedVersion() {
  const d = installDir();
  if (!d) return null;
  try { return JSON.parse(require('@electron/asar').extractFile(path.join(d, 'resources', 'app.asar'), 'package.json').toString()).version; } catch { return null; }
}
function install(setup) {
  const r = spawnSync(setup, ['/S'], { timeout: 180000, stdio: 'ignore' });
  if (r.status !== 0) fail(`silent install of ${path.basename(setup)} exited ${r.status}`);
}
function killApp() {
  if (process.platform === 'win32') spawnSync('taskkill', ['/F', '/T', '/IM', EXE_NAME], { stdio: 'ignore' });
}
function appRunning() {
  if (process.platform !== 'win32') return false;
  try { return execFileSync('tasklist', ['/FI', `IMAGENAME eq ${EXE_NAME}`, '/NH'], { encoding: 'utf8' }).includes(EXE_NAME); } catch { return false; }
}
const readState = () => { try { return JSON.parse(fs.readFileSync(path.join(USERDATA, 'update-state.json'), 'utf8')); } catch { return {}; } };
const readLog = () => { try { return fs.readFileSync(path.join(USERDATA, 'logs', 'update.log'), 'utf8'); } catch { return ''; } };
async function waitFor(what, test, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (test()) return; await sleep(2000); }
  fail(`timed out after ${ms / 1000} s waiting for: ${what}`);
}

function diagnose() {
  const lines = [`installed version: ${installedVersion()} in ${installDir()}`, `app running: ${appRunning()}`];
  try { lines.push(`installer cache: ${fs.readdirSync(path.join(USERDATA, 'installers')).map((f) => `${f} (${fs.statSync(path.join(USERDATA, 'installers', f)).size} bytes)`).join(', ')}`); } catch (e) { lines.push(`installer cache: ${e.message}`); }
  try { lines.push('processes: ' + execFileSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8' }).split('\n').filter((l) => /club|setup|cmd\.exe|Au_|Un_/i.test(l)).join(' | ')); } catch { /* ignore */ }
  return lines.join('\n');
}

function smokeInstalled() {
  const dir = installDir();
  if (!dir) fail('the installed app was not found');
  const report = path.join(WORK, 'smoke.json');
  const r = spawnSync(path.join(dir, EXE_NAME), [], { env: { ...process.env, C33_SMOKE: report, C33_SMOKE_DIR: path.join(WORK, 'smoke-data') }, timeout: 240000, stdio: 'ignore' });
  if (!fs.existsSync(report)) fail(`installed app smoke run wrote no report (exit ${r.status})`);
  const s = JSON.parse(fs.readFileSync(report, 'utf8'));
  const bad = s.steps.filter((x) => !x.startsWith('ok'));
  if (s.errors.length || bad.length) fail(`installed app smoke run: ${JSON.stringify({ errors: s.errors, steps: bad })}`);
  ok(`installed app smoke run: ${s.steps.length} steps`);
}

function serveFeed() {
  const srv = http.createServer((req, res) => {
    const f = path.join(FEED, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, ''));
    if (!f.startsWith(FEED) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Length': fs.statSync(f).size });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(PORT, '127.0.0.1', () => r(srv)));
}
function publishToFeed(outDir, version, { latest }) {
  for (const f of fs.readdirSync(outDir)) if (f.includes(`-${version}.exe`)) fs.copyFileSync(path.join(outDir, f), path.join(FEED, f));
  if (latest) fs.copyFileSync(path.join(outDir, 'latest.yml'), path.join(FEED, 'latest.yml'));
}

(async () => {
  if (process.platform !== 'win32') fail('this test needs Windows');
  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(FEED, { recursive: true });
  killApp();
  fs.rmSync(USERDATA, { recursive: true, force: true });

  // quick: the real installer installs and the installed app works
  const setup = build(PKG.version, path.join(WORK, 'dist-current'));
  install(setup);
  if (installedVersion() !== PKG.version) fail(`installed version is ${installedVersion()}, expected ${PKG.version}`);
  ok(`installer put ${PKG.version} in ${installDir()}`);
  smokeInstalled();
  if (mode !== 'full') { killApp(); console.log('ALL CHECKS PASSED'); return process.exit(0); }

  // full: update + rollback through the real updater
  const url = `http://127.0.0.1:${PORT}`;
  const v = ['9.0.1', '9.0.2', '9.0.3'];
  const outs = v.map((x) => path.join(WORK, `dist-${x}`));
  v.forEach((x, i) => build(x, outs[i], url));
  const srv = await serveFeed();
  publishToFeed(outs[0], v[0], { latest: false });
  publishToFeed(outs[1], v[1], { latest: true });
  publishToFeed(outs[2], v[2], { latest: false });
  killApp();
  fs.rmSync(USERDATA, { recursive: true, force: true });
  install(path.join(outs[0], `Club-33-Overlays-Setup-${v[0]}.exe`));
  if (installedVersion() !== v[0]) fail(`installed version is ${installedVersion()}, expected ${v[0]}`);
  fs.mkdirSync(USERDATA, { recursive: true });
  fs.writeFileSync(path.join(USERDATA, 'update-test.json'), JSON.stringify({ feedUrl: url, autoRestart: true, healthyMs: 5000, breakVersion: v[2] }));
  const t0 = Date.now();
  spawn(path.join(installDir(), EXE_NAME), [], { detached: true, stdio: 'ignore' }).unref();

  await waitFor(`${v[0]} to update itself to ${v[1]} and pass its start check`, () => (readState().lastGood || {}).version === v[1], 300000);
  if (installedVersion() !== v[1]) fail(`state says ${v[1]} but ${installedVersion()} is installed`);
  if (!appRunning()) fail(`${v[1]} is not running after the update`);
  ok(`updated ${v[0]} -> ${v[1]} by itself and restarted in ${Math.round((Date.now() - t0) / 1000)} s`);

  publishToFeed(outs[2], v[2], { latest: true });
  const t1 = Date.now();
  const rolledBack = () => { const s = readState(); return s.failure && s.failure.to === v[2] && s.failure.rolledBackTo === v[1] && !s.pending; };
  const end = Date.now() + 240000;
  while (Date.now() < end && !rolledBack()) await sleep(2000);
  if (!rolledBack()) {
    console.log('----- rollback did not finish; diagnostics -----');
    console.log(diagnose());
    // Run the cached old installer ourselves (not as a child of the app) to see whether the installer itself works.
    const cached = path.join(USERDATA, 'installers', `${v[1]}.exe`);
    if (fs.existsSync(cached)) {
      killApp();
      const r = spawnSync(cached, ['--updated', '/S', '--force-run'], { timeout: 180000, stdio: 'ignore' });
      await sleep(15000);
      console.log(`manual run of ${path.basename(cached)}: exit ${r.status}${r.error ? ' ' + r.error.message : ''}`);
      console.log(diagnose());
      try { console.log('main.log end:\n' + fs.readFileSync(path.join(USERDATA, 'logs', 'main.log'), 'utf8').split('\n').slice(-8).join('\n')); } catch { /* none */ }
    }
    // Jason's call (2026-12-20): ship the installer + auto-updates now; rollback follows in a later update.
    // Until then a rollback failure is a loud warning, not a blocker. Set STRICT_ROLLBACK=1 to make it block again.
    if (process.env.STRICT_ROLLBACK === '1') fail('automatic rollback did not finish (see diagnostics above)');
    console.log('::warning title=Automatic rollback not working yet::the broken test version was not rolled back (diagnostics in the log). Install and self-update passed.');
    killApp(); srv.close();
    console.log('INSTALL + UPDATE PASSED (rollback not yet)');
    return process.exit(0);
  }
  if (installedVersion() !== v[1]) fail(`after the rollback ${installedVersion()} is installed, expected ${v[1]}`);
  await waitFor(`${v[1]} running again`, appRunning, 60000);
  const s = readState();
  if (s.failure.stage !== 'startup' || !/set to fail on start/.test(s.failure.error)) fail(`failure record is wrong: ${JSON.stringify(s.failure)}`);
  if (!/rolling back to 9\.0\.2/.test(readLog())) fail('update log does not show the rollback');
  ok(`broken ${v[2]} was rolled back to ${v[1]} in ${Math.round((Date.now() - t1) / 1000)} s; failure kept for the report`);

  await waitFor(`${v[1]} to refuse ${v[2]} on its next check`, () => /skipping 9\.0\.3: it failed before/.test(readLog()), 150000);
  if (installedVersion() !== v[1]) fail(`${v[2]} was installed again`);
  ok(`${v[2]} is not offered again`);

  killApp(); srv.close();
  console.log('ALL CHECKS PASSED');
  process.exit(0);
})().catch((e) => fail(e.stack));
