'use strict';
// Finds Steam libraries and installed games (read-only). Windows: Steam path from the registry.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function parseLibraryFolders(text) {
  const out = [];
  const re = /"path"\s+"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(String(text)))) out.push(m[1].replace(/\\\\/g, '\\'));
  return out;
}

function findGameDir(libraries, folderName, exists = fs.existsSync) {
  for (const lib of libraries) {
    const dir = path.win32.join(lib, 'steamapps', 'common', folderName);
    if (exists(dir)) return dir;
  }
  return null;
}

function steamRoot() {
  try {
    const out = execFileSync('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { encoding: 'utf8', windowsHide: true });
    const m = /SteamPath\s+REG_SZ\s+(.+)/.exec(out);
    if (m) return m[1].trim().replace(/\//g, '\\');
  } catch { /* fall through */ }
  return 'C:\\Program Files (x86)\\Steam';
}

function steamLibraries() {
  const root = steamRoot();
  try { return [...new Set([root, ...parseLibraryFolders(fs.readFileSync(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8'))])]; } catch { return [root]; }
}

function detectGame(folderName) {
  const root = steamRoot();
  let libs = [root];
  try { libs = [...new Set([root, ...parseLibraryFolders(fs.readFileSync(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8'))])]; } catch { /* only root */ }
  return findGameDir(libs, folderName);
}

function logPathIn(dir, exists = fs.existsSync, name = 'enshrouded.log') {
  if (!dir) return null;
  const p = path.win32.join(dir, name);
  return exists(p) ? p : null;
}

const ENSHROUDED_APP_ID = '1203620';
// Enshrouded character saves: <Steam>\userdata\<account>\1203620\remote\characterN.ksd (+ any extra folders).
function findCharacterSaves(root, extraDirs = [], appId = ENSHROUDED_APP_ID) {
  const dirs = [];
  try {
    for (const acc of fs.readdirSync(path.join(root, 'userdata'))) dirs.push({ dir: path.join(root, 'userdata', acc, appId, 'remote'), account: acc });
  } catch { /* no userdata */ }
  for (const d of extraDirs || []) dirs.push({ dir: d, account: null });
  const out = [];
  for (const { dir, account } of dirs) {
    let names = [];
    try { names = fs.readdirSync(dir); } catch { continue; }
    for (const file of names) {
      if (!/^character\d+\.ksd$/i.test(file)) continue;
      const p = path.join(dir, file);
      try { const st = fs.statSync(p); if (st.isFile()) out.push({ path: p, account, file, mtimeMs: st.mtimeMs, size: st.size }); } catch { /* gone */ }
    }
  }
  return out.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

module.exports = { steamLibraries, parseLibraryFolders, findGameDir, steamRoot, detectGame, logPathIn, findCharacterSaves, ENSHROUDED_APP_ID };
