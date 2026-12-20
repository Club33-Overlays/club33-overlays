'use strict';
// Runs a one-click update: download → check size + checksum → unpack → swap script → quit.
// Any failure before the last step leaves the installed app untouched.
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { verifyFile, extractUpdate: realExtract, buildSwapScript } = require('../core/selfupdate');

// Inside Electron, fs treats *.asar files as folders, so writing the new resources/app.asar never
// finishes. Turn that off while unpacking (Electron's process.noAsar) and put it back after.
async function withNoAsar(fn) {
  const before = process.noAsar;
  process.noAsar = true;
  try { return await fn(); } finally { process.noAsar = before; }
}
function timeout(promise, ms, msg) {
  let t;
  return Promise.race([promise, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(msg)), ms); })]).finally(() => clearTimeout(t));
}

async function runSelfUpdate(upd, { fetch, dataDir, installDir, onProgress, spawnScript, quit, extractUpdate = realExtract, unpackTimeoutMs = 5 * 60 * 1000 }) {
  const dir = path.join(dataDir, 'updates');
  const zip = path.join(dir, `${upd.version}.zip`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    onProgress({ status: 'downloading', version: upd.version, pct: 0 });
    const res = await fetch(upd.url);
    if (!res.ok) throw new Error(`download failed (HTTP ${res.status})`);
    const total = Number(res.headers.get('content-length')) || upd.size || 0;
    let got = 0, lastPct = -1;
    const counter = new (require('stream').Transform)({
      transform(chunk, _e, cb) {
        got += chunk.length;
        const pct = total ? Math.floor((got / total) * 100) : 0;
        if (pct !== lastPct) { lastPct = pct; onProgress({ status: 'downloading', version: upd.version, pct }); }
        cb(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(res.body), counter, fs.createWriteStream(`${zip}.part`));
    fs.renameSync(`${zip}.part`, zip);
    verifyFile(zip, upd);
    onProgress({ status: 'installing', version: upd.version });
    const appDir = await withNoAsar(() => timeout(extractUpdate(zip, path.join(dir, upd.version, 'app')), unpackTimeoutMs, 'unpacking the update took too long; nothing was changed'));
    await withNoAsar(async () => fs.rmSync(zip, { force: true }));
    const script = path.join(dir, `install-${upd.version}.cmd`);
    fs.writeFileSync(script, buildSwapScript({ sourceDir: appDir, installDir, logFile: path.join(dataDir, 'logs', 'update.log') }));
    fs.mkdirSync(path.join(dataDir, 'logs'), { recursive: true });
    spawnScript(script);
    onProgress({ status: 'restarting', version: upd.version });
    quit();
    return { ok: true };
  } catch (e) {
    for (const f of [zip, `${zip}.part`]) { try { fs.rmSync(f, { force: true }); } catch { /* ignore */ } }
    onProgress({ status: 'error', version: upd.version, message: e.message });
    return { ok: false, error: e.message };
  }
}
module.exports = { runSelfUpdate, withNoAsar };
