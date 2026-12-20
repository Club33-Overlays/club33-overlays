'use strict';
// Registers the global hotkeys. Ones another app already owns are reported, not fatal.
let current = [];
function registerHotkeys(globalShortcut, map, handlers) {
  for (const a of current) { try { globalShortcut.unregister(a); } catch { /* ignore */ } }
  current = [];
  const ok = [], failed = [];
  for (const action of ['toggle', 'lock', 'pin', 'main']) {
    const accel = map[action];
    if (!accel) continue;
    let good = false;
    try { good = globalShortcut.register(accel, () => handlers[action]()); } catch { good = false; }
    if (good) { ok.push(action); current.push(accel); } else failed.push({ action, accel });
  }
  return { ok, failed };
}
module.exports = { registerHotkeys };
