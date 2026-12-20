'use strict';
// One-click updates for the unzipped (alpha) app: download the new zip, check its size and
// checksum, unpack it next to the user's data, then a small script waits for the app to close,
// copies the new files over the app folder (never deletes anything), and starts it again.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const extract = require('extract-zip');

const EXE = 'Club 33 Overlays.exe';

function parseSha256(body) {
  const m = /sha256:\s*([0-9a-f]{64})\b/i.exec(String(body || ''));
  return m ? m[1].toLowerCase() : null;
}

function canSelfUpdate({ isPackaged, execPath, platform }) {
  if (!isPackaged) return { ok: false, reason: 'running from source' };
  if (platform !== 'win32') return { ok: false, reason: 'Windows only' };
  const installDir = path.dirname(execPath);
  if (path.basename(execPath) !== EXE || !fs.existsSync(path.join(installDir, 'resources', 'app.asar'))) return { ok: false, reason: 'not the unzipped app folder' };
  try {
    const probe = path.join(installDir, `.c33-write-test-${process.pid}`);
    fs.writeFileSync(probe, ''); fs.unlinkSync(probe);
  } catch { return { ok: false, reason: 'the app folder is read-only (e.g. Program Files)', installDir }; }
  return { ok: true, installDir };
}

function verifyFile(file, { size, sha256 }) {
  const st = fs.statSync(file);
  if (size && st.size !== size) throw new Error(`download size ${st.size} ≠ expected ${size}`);
  if (!sha256) throw new Error('release has no checksum; not installing');
  const got = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  if (got !== sha256) throw new Error('download checksum does not match; not installing');
  return true;
}

async function extractUpdate(zipFile, outDir) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  await extract(zipFile, { dir: path.resolve(outDir) });
  if (!fs.existsSync(path.join(outDir, EXE)) || !fs.existsSync(path.join(outDir, 'resources', 'app.asar'))) throw new Error('downloaded file is not a Club 33 Overlays update');
  return outDir;
}

const BAD = /["%\r\n]/;
function buildSwapScript({ sourceDir, installDir, logFile }) {
  for (const p of [sourceDir, installDir, logFile]) if (!p || BAD.test(p)) throw new Error(`unsafe path for update script: ${p}`);
  const exe = `${installDir}\\${EXE}`;
  return [
    '@echo off',
    'chcp 65001 >nul',
    `set "LOG=${logFile}"`,
    'echo [%date% %time%] update: waiting for the app to close>>"%LOG%"',
    'set /a n=0',
    ':wait',
    `tasklist /FI "IMAGENAME eq ${EXE}" 2>nul | find /I "${EXE}" >nul`,
    'if errorlevel 1 goto copy',
    'set /a n+=1',
    'if %n% GEQ 90 goto giveup',
    'ping -n 2 127.0.0.1 >nul',
    'goto wait',
    ':copy',
    'ping -n 2 127.0.0.1 >nul',
    `robocopy "${sourceDir}" "${installDir}" /E /R:10 /W:1 /NFL /NDL /NP >>"%LOG%"`,
    'if errorlevel 8 goto failed',
    'echo [%date% %time%] update: copied, starting the app>>"%LOG%"',
    `start "" "${exe}"`,
    'exit /b 0',
    ':failed',
    'echo [%date% %time%] update: COPY FAILED, starting the old version>>"%LOG%"',
    `start "" "${exe}"`,
    'exit /b 1',
    ':giveup',
    'echo [%date% %time%] update: the app did not close; nothing changed>>"%LOG%"',
    'exit /b 1',
    '',
  ].join('\r\n');
}

module.exports = { EXE, parseSha256, canSelfUpdate, verifyFile, extractUpdate, buildSwapScript };
