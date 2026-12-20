'use strict';
const path = require('path');
const { Tray, Menu, nativeImage } = require('electron');

let tray = null;
// ctx: { overlay(), settings(), profiles(), activeProfile(), act(name, arg) }
function buildTray(ctx) {
  if (!tray) {
    const icon = nativeImage.createFromPath(path.join(__dirname, '..', '..', 'assets', 'icon.png'));
    tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon.resize({ width: 16, height: 16 }));
    tray.setToolTip('Club 33 Overlays');
    tray.on('double-click', () => ctx.act('toggle'));
  }
  const ov = ctx.overlay() || {};
  const active = ctx.activeProfile();
  const hk = ctx.settings().hotkeys;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Show / hide overlay  (${hk.toggle})`, click: () => ctx.act('toggle') },
    { label: ov.locked ? `Unlock overlay  (${hk.lock})` : `Lock overlay (clicks pass through)  (${hk.lock})`, click: () => ctx.act('lock') },
    { label: `Always on top  (${hk.pin})`, type: 'checkbox', checked: ov.pinned !== false, click: () => ctx.act('pin') },
    { label: `Open main window  (${hk.main})`, click: () => ctx.act('main') },
    { type: 'separator' },
    { label: `Character: ${active.name}`, submenu: ctx.profiles().map((p) => ({ label: p.name, type: 'radio', checked: p.id === active.id, click: () => ctx.act('profile', p.id) })) },
    { label: 'Hotkey cheat sheet', click: () => ctx.act('cheatsheet') },
    { label: 'Run setup again', click: () => ctx.act('wizard') },
    { label: 'Reset overlay position', click: () => ctx.act('reset') },
    { label: 'Open logs folder (for bug reports)', click: () => ctx.act('logs') },
    { label: ctx.updateReady ? 'Update ready — restart to install' : 'Check for updates', click: () => ctx.act(ctx.updateReady ? 'install-update' : 'check-updates') },
    { type: 'separator' },
    { label: 'Quit Club 33 Overlays', click: () => ctx.act('quit') },
  ]));
  return tray;
}
module.exports = { buildTray };
