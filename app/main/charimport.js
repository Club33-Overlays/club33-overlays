'use strict';
// Character import, main-process side. Every read is of a temporary COPY of the save; the original
// is never opened for writing, moved or locked. Nothing changes until apply().
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { findCharacterSaves } = require('../core/steam');
const { readCharacterSave } = require('../../packs/enshrouded/logic/savechar');
const { planImport } = require('../../packs/enshrouded/logic/importchar');

const PACK = 'enshrouded';
const zstd = (frame) => new Uint8Array(zlib.zstdDecompressSync(frame));
const FORMAT_MSG = "Couldn't read this save (format changed after a game update?). Nothing was changed.";

function createCharImport({ steamRoot, extraDirs, tmpDir, packData, getProgress, setProgress, broadcast, getWorldKnowledge }) {
  let allowed = new Map();   // path → listing entry

  function readCopy(src) {
    const tmp = path.join(tmpDir(), `c33-save-${crypto.randomBytes(6).toString('hex')}.ksd`);
    try {
      fs.copyFileSync(src, tmp);
      return readCharacterSave(fs.readFileSync(tmp), packData('gameids'), zstd);
    } finally {
      try { fs.unlinkSync(tmp); } catch { /* already gone */ }
    }
  }

  function list() {
    const saves = findCharacterSaves(steamRoot(), extraDirs());
    allowed = new Map();
    return saves.map((s) => {
      const entry = { ...s, name: null, level: null, error: null };
      try { const c = readCopy(s.path); entry.name = c.name; entry.level = c.level; } catch { entry.error = FORMAT_MSG; }
      allowed.set(s.path, entry);
      return entry;
    });
  }

  function addPicked(file) {
    if (!/\.ksd$/i.test(String(file || ''))) return null;
    let st; try { st = fs.statSync(file); } catch { return null; }
    const entry = { path: file, account: null, file: path.basename(file), mtimeMs: st.mtimeMs, size: st.size, name: null, level: null, error: null };
    try { const c = readCopy(file); entry.name = c.name; entry.level = c.level; } catch { entry.error = FORMAT_MSG; }
    allowed.set(file, entry);
    return entry;
  }

  function plan(file) {
    if (!allowed.has(file)) return { ok: false, error: 'Pick a save from the list first.' };
    let parsed;
    try { parsed = readCopy(file); } catch (e) { return { ok: false, error: FORMAT_MSG, detail: e.message }; }
    let questids = null; try { questids = packData('questids'); } catch { /* optional in older fixtures */ }
    const data = { skills: packData('skills'), items: packData('items'), recipes: packData('recipes'), blocks: packData('blocks').blocks, gameids: packData('gameids'), questids };
    const worldKnowledge = getWorldKnowledge ? getWorldKnowledge() : null;
    const r = planImport(parsed, data, getProgress(), new Date(), { worldKnowledge });
    return { ok: true, ...r };
  }

  return {
    list,
    addPicked,
    preview(file) { const r = plan(file); return r.ok ? { ok: true, summary: r.summary } : r; },
    apply(file) {
      const r = plan(file);
      if (!r.ok) return r;
      setProgress(r.patch);
      broadcast({ type: 'progress-changed', packId: PACK });
      return { ok: true, summary: r.summary };
    },
  };
}

// Electron wiring (not used by tests).
function attach(ctx) {
  const { ipcMain, app, dialog, BrowserWindow } = require('electron');
  const steam = require('../core/steam');
  const os = require('os');
  const ci = createCharImport({
    steamRoot: () => process.env.C33_SMOKE_STEAM || steam.steamRoot(),
    extraDirs: () => [path.join(os.homedir(), 'Saved Games', 'Enshrouded')],
    tmpDir: () => app.getPath('temp'),
    packData: (n) => ctx.packData(PACK, n),
    getProgress: () => ctx.store.progress(PACK),
    setProgress: (patch) => ctx.store.setProgress(PACK, patch),
    broadcast: ctx.broadcast,
    getWorldKnowledge: () => (ctx.state && ctx.state.server && ctx.state.server.data && ctx.state.server.data.knowledge) || null,
  });
  ctx.charImport = ci;
  ipcMain.handle('setup:char-list', () => ci.list());
  ipcMain.handle('setup:char-preview', (_e, a) => ci.preview(a && a.path));
  ipcMain.handle('setup:char-apply', (_e, a) => { const r = ci.apply(a && a.path); ctx.refreshTray(); return r; });
  ipcMain.handle('setup:char-pick', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, { title: 'Pick an Enshrouded character save', properties: ['openFile'], filters: [{ name: 'Enshrouded save', extensions: ['ksd'] }] });
    return r.canceled || !r.filePaths.length ? null : ci.addPicked(r.filePaths[0]);
  });
  return ci;
}

module.exports = { createCharImport, attach, FORMAT_MSG };
