'use strict';
// The last step of a one-click update, run by the NEW version's own exe (no command window):
// wait for the old app to close (close it if it hangs), copy the new files over the app folder
// (never deletes anything), then start the updated app. If copying fails, start the old one again.
const fs = require('fs');
const path = require('path');

const FLAG = '--c33-apply-update';
const EXE = 'Club 33 Overlays.exe';
const WAIT_MS = 20000, AFTER_KILL_MS = 10000, COPY_TRIES = 30, TRY_GAP_MS = 1000;

function helperArgs({ source, target, pid, log }) {
  return [FLAG, `--source=${source}`, `--target=${target}`, `--pid=${pid}`, `--log=${log}`];
}

function parseApplyArgs(argv) {
  if (!Array.isArray(argv) || !argv.includes(FLAG)) return null;
  const get = (k) => { const a = argv.find((x) => typeof x === 'string' && x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : null; };
  const source = get('source'), target = get('target'), pid = Number(get('pid')), log = get('log');
  if (!source || !target || !Number.isInteger(pid) || pid <= 0) return null;
  return { source, target, pid, log: log || null };
}

const isAppDir = (d) => fs.existsSync(path.join(d, EXE)) && fs.existsSync(path.join(d, 'resources', 'app.asar'));

async function applyUpdate({ source, target, pid }, { isAlive, kill, sleep, now, copy, launch, write }) {
  const stamp = () => new Date().toISOString();
  const log = (m) => { try { write(`[${stamp()}] update: ${m}`); } catch { /* logging never stops the update */ } };
  const startOld = () => { try { launch(path.join(target, EXE)); } catch (e) { log(`could not start the app: ${e.message}`); } };

  if (!isAppDir(source)) { log(`FAILED: ${source} is not an unpacked Club 33 Overlays`); startOld(); return { ok: false, error: 'bad source' }; }

  log(`waiting for the app (pid ${pid}) to close`);
  const t0 = now();
  while (isAlive(pid) && now() - t0 < WAIT_MS) await sleep(250);
  if (isAlive(pid)) {
    log('the app is still running; closing it');
    try { kill(pid); } catch (e) { log(`could not close it: ${e.message}`); }
    const t1 = now();
    while (isAlive(pid) && now() - t1 < AFTER_KILL_MS) await sleep(250);
  }
  log('the app has closed; copying the new files');

  for (let i = 1; i <= COPY_TRIES; i++) {
    try {
      copy(source, target);
      log('copied; starting the updated app');
      startOld();
      return { ok: true };
    } catch (e) {
      log(`files busy (${e.code || e.message}), try ${i} of ${COPY_TRIES}`);
      await sleep(TRY_GAP_MS);
    }
  }
  log('COPY FAILED; starting the old version again');
  startOld();
  return { ok: false, error: 'copy failed' };
}

module.exports = { FLAG, helperArgs, parseApplyArgs, applyUpdate, isAppDir };
