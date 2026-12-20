'use strict';
// Main-process side of the setup wizard: game detection, display-mode check, log file picker.
const path = require('path');
const fs = require('fs');
const { ipcMain, dialog } = require('electron');
const { detectGame } = require('../core/steam');
const { readWindowMode, windowModeStatus } = require('../../packs/enshrouded/logic/gameconfig');

function attach(ctx) {
  let gameDir = null;
  const findGame = () => {
    if (gameDir && fs.existsSync(gameDir)) return gameDir;
    const lp = ctx.store.get().logFollower.path;
    if (lp && fs.existsSync(lp)) return (gameDir = path.dirname(lp));
    return (gameDir = detectGame('Enshrouded'));
  };
  ipcMain.handle('setup:detect', () => {
    const dir = findGame();
    const logPath = dir && fs.existsSync(path.join(dir, 'enshrouded.log')) ? path.join(dir, 'enshrouded.log') : (dir ? path.join(dir, 'enshrouded.log') : null);
    return { gameDir: dir, logPath };
  });
  ipcMain.handle('setup:windowMode', () => {
    const dir = findGame();
    const mode = dir ? readWindowMode(dir) : null;
    return { mode, ...windowModeStatus(mode) };
  });
  ipcMain.handle('setup:browse-log', async () => {
    const r = await dialog.showOpenDialog({ title: 'Find enshrouded.log', properties: ['openFile'], filters: [{ name: 'Enshrouded log', extensions: ['log'] }] });
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
  });
  ipcMain.handle('setup:show-overlay', () => ctx.act('show'));
  ipcMain.handle('setup:open', () => ctx.openWizard());
  ipcMain.handle('setup:finished', () => { ctx.refreshTray(); ctx.broadcast({ type: 'setup-finished' }); });
}
module.exports = { attach };
