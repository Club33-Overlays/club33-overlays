'use strict';
// Wires the controller loop + controller mode into the app. Windows only; elsewhere it does nothing.
const { loadXInput } = require('./xinput');
const { createControllerLoop } = require('./controller');
const { createPadMode } = require('./padmode');

function attach(ctx, { reader = loadXInput() } = {}) {
  const primary = () => ctx.store.get().packs.enabled.find((id) => ctx.overlays[id]) || null;
  const pad = createPadMode({
    overlay: () => ctx.overlays[primary()] || null,
    ovState: () => ctx.ovOf(primary()),
    openMain: () => ctx.openMain(),
    send: (w, ev) => w.webContents.send('c33-event', ev),
  });
  ctx.state.padMode = false;
  ctx.padMode = pad;
  if (!reader) { console.warn('controller: XInput not available, controller access off'); return pad; }
  const loop = createControllerLoop({
    reader,
    getSettings: () => ctx.store.get().controller,
    onCombo: () => { pad.toggle(); loop.setMode(pad.active); ctx.state.padMode = pad.active; ctx.refreshTray(); },
    onNav: (b) => { pad.nav(b); if (!pad.active) { loop.setMode(false); ctx.state.padMode = false; } },
  });
  return pad;
}
module.exports = { attach };
