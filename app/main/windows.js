'use strict';
// The overlay window (one per enabled pack), the main window and the setup wizard window.
const path = require('path');
const { BrowserWindow, screen } = require('electron');
const { clampToDisplays, MIN_W, MIN_H } = require('../core/geometry');
const { closeDecision, isQuitting } = require('./closepolicy');

const RENDERER = path.join(__dirname, '..', 'renderer');
const ICON = path.join(__dirname, '..', 'assets', 'icon.png');
const webPreferences = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false };
const workAreas = () => {
  const prim = screen.getPrimaryDisplay();
  return [prim, ...screen.getAllDisplays().filter((d) => d.id !== prim.id)].map((d) => d.workArea);
};

function createOverlay({ packId, getOv, setOv, onEvent }) {
  const ov = getOv();
  const b = clampToDisplays(ov.bounds, workAreas());
  const win = new BrowserWindow({
    ...b, minWidth: MIN_W, minHeight: MIN_H,
    frame: false, transparent: true, resizable: true, skipTaskbar: true,
    minimizable: false, maximizable: false, fullscreenable: false, hasShadow: false, show: false,
    alwaysOnTop: ov.pinned !== false, backgroundColor: '#00000000', title: 'Club 33 Overlay', webPreferences,
  });
  win.loadFile(path.join(RENDERER, 'overlay.html'), { query: { pack: packId } });

  const apply = () => {
    const o = getOv();
    win.setAlwaysOnTop(o.pinned !== false, 'screen-saver');
    win.setVisibleOnAllWorkspaces(o.pinned !== false, { visibleOnFullScreen: true });
    win.setIgnoreMouseEvents(!!o.locked, { forward: true });
    win.setFocusable(!o.locked);
    win.webContents.send('overlay-state', { pinned: o.pinned !== false, locked: !!o.locked, visible: win.isVisible(), opacity: typeof o.opacity === 'number' ? o.opacity : 1, compact: !!o.compact });
  };
  win.once('ready-to-show', () => { apply(); if (ov.visible !== false) win.showInactive(); });

  let t;
  const saveBounds = () => { clearTimeout(t); t = setTimeout(() => setOv({ bounds: win.getBounds() }), 500); };
  win.on('moved', () => { saveBounds(); onEvent('overlay-moved'); });
  win.on('resized', () => { saveBounds(); onEvent('overlay-resized'); });
  win.on('close', (e) => { if (closeDecision({ allowClose: win.allowClose, quitting: isQuitting() }) === 'hide') { e.preventDefault(); actions.hide(); } });

  const rescue = () => { const nb = clampToDisplays(win.getBounds(), workAreas()); win.setBounds(nb); setOv({ bounds: nb }); };
  screen.on('display-removed', rescue);
  screen.on('display-metrics-changed', rescue);

  const actions = {
    win, apply, rescue,
    show(silent) { if (win.isVisible()) return; setOv({ visible: true }); win.showInactive(); apply(); if (!silent) onEvent('overlay-toggled'); },
    hide() { setOv({ visible: false }); win.hide(); apply(); onEvent('overlay-toggled'); },
    toggle() { if (win.isVisible()) actions.hide(); else actions.show(); },
    lock() { setOv({ locked: !getOv().locked }); apply(); onEvent('overlay-locked'); },
    pin() { setOv({ pinned: getOv().pinned === false }); apply(); onEvent('overlay-pinned'); },
    reset() { const nb = clampToDisplays(null, workAreas()); win.setBounds(nb); setOv({ bounds: nb }); actions.show(); },
    destroy() { win.allowClose = true; screen.removeListener('display-removed', rescue); screen.removeListener('display-metrics-changed', rescue); win.close(); },
  };
  return actions;
}

function createMainWindow(tab) {
  const win = new BrowserWindow({
    width: 1180, height: 800, minWidth: 820, minHeight: 560, show: false, backgroundColor: '#0d0d12',
    title: 'Club 33 Overlays', icon: ICON, autoHideMenuBar: true, webPreferences,
  });
  win.loadFile(path.join(RENDERER, 'main.html'), { query: tab ? { tab } : {} });
  win.once('ready-to-show', () => win.show());
  return win;
}

function createWizardWindow() {
  const win = new BrowserWindow({
    width: 860, height: 680, minWidth: 720, minHeight: 600, show: false, backgroundColor: '#0d0d12',
    title: 'Club 33 Overlays — Setup', icon: ICON, autoHideMenuBar: true, webPreferences,
  });
  win.loadFile(path.join(RENDERER, 'wizard.html'));
  win.once('ready-to-show', () => win.show());
  return win;
}

module.exports = { createOverlay, createMainWindow, createWizardWindow };
