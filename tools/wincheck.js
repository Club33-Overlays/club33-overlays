'use strict';
// Real-machine checks of a packaged build (CI runs this on GitHub's Windows machines):
//  1. the packaged app starts and its smoke run passes (incl. unpacking a real update zip),
//  2. the one-click update's last step works: the NEW exe waits for the old app, copies itself
//     over the app folder, and starts the updated app,
//  3. the same when the old app refuses to close (it must be closed after ~20 s).
// Usage: node tools/wincheck.js <unpacked app dir> <exe file name> [update zip]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync, execFileSync } = require('child_process');

const [unpacked, exeName, zip] = process.argv.slice(2);
if (!unpacked || !exeName) { console.error('usage: wincheck.js <unpacked dir> <exe name> [zip]'); process.exit(2); }
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'c33-wincheck-'));
const isWin = process.platform === 'win32';
const fail = (msg) => { console.error(`FAIL: ${msg}`); process.exit(1); };
const ok = (msg) => console.log(`ok: ${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const extra = isWin ? [] : ['--no-sandbox', '--disable-gpu'];

function runApp(exe, args, env, timeoutMs) {
  const r = spawnSync(exe, [...args, ...extra], { env: { ...process.env, ...env }, timeout: timeoutMs, stdio: 'ignore', windowsHide: true });
  return r.status;
}

function copyApp(dir, asarText) {
  fs.cpSync(unpacked, dir, { recursive: true });
  if (asarText) fs.writeFileSync(path.join(dir, 'resources', 'app.asar'), asarText);
  // Linux dry runs only: the helper checks for the Windows exe name, which Linux builds don't have.
  if (!isWin && !fs.existsSync(path.join(dir, 'Club 33 Overlays.exe'))) fs.writeFileSync(path.join(dir, 'Club 33 Overlays.exe'), 'placeholder');
  return dir;
}

function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }

function processesFrom(dir) {
  if (!isWin) return [];
  const out = execFileSync('powershell', ['-NoProfile', '-Command', `Get-Process | Where-Object { $_.Path -like '${dir.replace(/'/g, "''")}*' } | ForEach-Object { $_.Id }`], { encoding: 'utf8', windowsHide: true });
  return out.split(/\s+/).filter(Boolean).map(Number);
}

async function updateCase(name, oldAppSeconds) {
  const src = copyApp(path.join(work, `${name}-src`));
  const dst = copyApp(path.join(work, `${name}-dst`), 'OLD ASAR');
  fs.writeFileSync(path.join(dst, 'keep-me.txt'), 'mine');
  // Stand-in for the old app. On Linux it must not be our child (a finished child would linger as a zombie while we wait).
  const old = isWin
    ? spawn(process.execPath, ['-e', `setTimeout(() => {}, ${oldAppSeconds * 1000})`], { stdio: 'ignore' })
    : { pid: Number(execFileSync('sh', ['-c', `sleep ${oldAppSeconds} >/dev/null 2>&1 & echo $!`], { encoding: 'utf8' }).trim()), kill() { try { process.kill(this.pid); } catch { /* gone */ } } };
  const log = path.join(work, `${name}-update.log`);
  const started = Date.now();
  const status = runApp(path.join(src, exeName), ['--c33-apply-update', `--source=${src}`, `--target=${dst}`, `--pid=${old.pid}`, `--log=${log}`],
    { C33_HELPER_NO_LAUNCH: isWin ? '' : '1' }, 120000);
  const secs = Math.round((Date.now() - started) / 1000);
  const text = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '(no log)';
  console.log(text.trim().split('\n').map((l) => `   ${l}`).join('\n'));
  if (status !== 0) fail(`${name}: helper exited with ${status}`);
  if (!fs.readFileSync(path.join(dst, 'resources', 'app.asar')).equals(fs.readFileSync(path.join(src, 'resources', 'app.asar')))) fail(`${name}: app.asar was not replaced`);
  if (fs.readFileSync(path.join(dst, 'keep-me.txt'), 'utf8') !== 'mine') fail(`${name}: an unrelated file was changed`);
  if (alive(old.pid)) { old.kill(); fail(`${name}: the old app is still running`); }
  if (!/copied; starting the updated app/.test(text)) fail(`${name}: log does not show the copy`);
  ok(`${name}: updated in ${secs} s`);
  if (isWin) {
    await sleep(8000);
    const pids = processesFrom(dst);
    if (!pids.length) fail(`${name}: the updated app was not started from the app folder`);
    ok(`${name}: the updated app started (${pids.length} process${pids.length > 1 ? 'es' : ''})`);
    for (const pid of pids) { try { process.kill(pid); } catch { /* already gone */ } }
    await sleep(2000);
  }
}

(async () => {
  // 1. packaged smoke run
  const report = path.join(work, 'smoke.json');
  const status = runApp(path.join(unpacked, exeName), [], { C33_SMOKE: report, C33_SMOKE_DIR: path.join(work, 'smoke-data'), ...(zip ? { C33_SMOKE_ZIP: zip } : {}) }, 240000);
  if (!fs.existsSync(report)) fail(`smoke run wrote no report (exit ${status})`);
  const r = JSON.parse(fs.readFileSync(report, 'utf8'));
  const bad = r.steps.filter((s) => !s.startsWith('ok'));
  if (r.errors.length || bad.length) fail(`smoke run: ${JSON.stringify({ errors: r.errors, steps: bad })}`);
  ok(`packaged app smoke run: ${r.steps.length} steps${r.unpack ? `, update zip unpacked in ${r.unpack.ms} ms` : ''}`);
  // 2 + 3. one-click update, last step
  await updateCase('normal-close', 4);
  await updateCase('stuck-old-app', 600);
  console.log('ALL CHECKS PASSED');
  process.exit(0);
})().catch((e) => fail(e.stack));
