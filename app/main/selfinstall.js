'use strict';
// Runs a one-click update: download → check size + checksum → unpack → swap script → quit.
// Any failure before the last step leaves the installed app untouched.
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { verifyFile, extractUpdate, buildSwapScript } = require('../core/selfupdate');

async function runSelfUpdate(upd, { fetch, dataDir, installDir, onProgress, spawnScript, quit }) {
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
    const appDir = await extractUpdate(zip, path.join(dir, upd.version, 'app'));
    fs.rmSync(zip, { force: true });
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
module.exports = { runSelfUpdate };
