'use strict';
// World map: the player's own screenshot of the game's map, kept on this PC only (see app/core/mappicture.js).
const path = require('path');
const { app, ipcMain, dialog, BrowserWindow } = require('electron');
const { createMapPicture } = require('../core/mappicture');

function attach(ctx) {
  const mp = createMapPicture(path.join(app.getPath('userData'), 'data'));
  const changed = () => ctx.broadcast({ type: 'map-picture-changed' });
  ipcMain.handle('mappic:get', () => mp.get());
  ipcMain.handle('mappic:pick', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: 'Pick your screenshot of the Enshrouded map', properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    if (r.canceled || !r.filePaths.length) return { ok: false, canceled: true };
    const res = mp.use(r.filePaths[0]);
    if (res.ok) changed();
    return res;
  });
  ipcMain.handle('mappic:align', (_e, al) => { const ok = mp.setAlign(al); if (ok) changed(); return ok; });
  ipcMain.handle('mappic:remove', () => { mp.remove(); changed(); return true; });
}

module.exports = { attach };
