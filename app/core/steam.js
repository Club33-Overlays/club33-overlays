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

module.exports = { parseLibraryFolders, findGameDir, steamRoot, detectGame, logPathIn };
