'use strict';
// Runs the last step of a one-click update inside the NEW version's exe: no windows, no command
// prompt. Waits for the old app (pid) to close, copies these files over the app folder, starts it.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { app } = require('electron');
const { applyUpdate } = require('../core/applyupdate');

function run(h) {
  process.noAsar = true;   // copying app.asar as a plain file (Electron would treat it as a folder)
  app.setPath('userData', path.join(os.tmpdir(), 'club33-update-helper'));
  const write = (line) => {
    if (!h.log) return;
    try { fs.mkdirSync(path.dirname(h.log), { recursive: true }); fs.appendFileSync(h.log, `${line}\n`); } catch { /* ignore */ }
  };
  applyUpdate(h, {
    isAlive: (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } },
    kill: (pid) => {
      if (process.platform === 'win32') execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], { windowsHide: true, stdio: 'ignore' });
      else process.kill(pid, 'SIGKILL');
    },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: Date.now,
    copy: (src, dst) => fs.cpSync(src, dst, { recursive: true, force: true }),
    launch: (exe) => {
      if (process.env.C33_HELPER_NO_LAUNCH) { write(`(test run) would start ${exe}`); return; }
      spawn(exe, [], { detached: true, stdio: 'ignore', cwd: path.dirname(exe) }).unref();
    },
    write,
  }).then((r) => app.exit(r.ok ? 0 : 1), (e) => { write(`update helper crashed: ${e && e.stack}`); app.exit(2); });
}

module.exports = { run };
