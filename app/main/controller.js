'use strict';
// Polls up to 4 controllers. Holding the combo opens/closes controller mode (onCombo);
// in controller mode, newly pressed buttons are sent to onNav. Disconnected slots are
// only probed once a second (XInput is slow on empty slots).
const { BUTTONS, parseCombo, createComboDetector, pressedEdges } = require('../core/gamepad.js');

const TICK_MS = 50, PROBE_MS = 1000, HOLD_MS = 1000;
const NAV = new Set(['DPAD_UP', 'DPAD_DOWN', 'DPAD_LEFT', 'DPAD_RIGHT', 'A', 'B', 'X', 'Y', 'LB', 'RB', 'MENU', 'VIEW']);

function safeMask(combo) {
  try { return parseCombo(combo); } catch { return parseCombo('L3+R3'); }
}

function createControllerLoop({ reader, getSettings, onCombo, onNav, setTimer = setTimeout, now = Date.now }) {
  let mode = false, stopped = false, lastProbe = -Infinity, comboKey = null, mask = 0;
  const pads = [0, 1, 2, 3].map(() => ({ connected: false, prev: 0, det: null }));

  function tick() {
    if (stopped) return;
    const s = getSettings() || {};
    if (!s.enabled) {
      pads.forEach((p) => { p.connected = false; p.prev = 0; p.det = null; });
      setTimer(tick, PROBE_MS);
      return;
    }
    const key = String(s.combo || 'L3+R3');
    if (key !== comboKey) { comboKey = key; mask = safeMask(key); pads.forEach((p) => { p.det = null; }); }
    const t = now();
    const probe = t - lastProbe >= PROBE_MS;
    if (probe) lastProbe = t;
    let any = false;
    pads.forEach((p, i) => {
      if (!p.connected && !probe) return;
      const b = reader.getButtons(i);
      if (!p.det) p.det = createComboDetector(mask, HOLD_MS);
      if (b === null || b === undefined) {
        if (p.connected) { p.connected = false; p.prev = 0; p.det.feed(null, t); }
        return;
      }
      p.connected = true; any = true;
      if (p.det.feed(b, t)) onCombo(i);
      if (mode) {
        for (const name of pressedEdges(p.prev, b)) {
          if (NAV.has(name) && !(BUTTONS[name] & mask)) onNav(name, i);
        }
      }
      p.prev = b;
    });
    setTimer(tick, any ? TICK_MS : Math.max(TICK_MS, PROBE_MS - (now() - lastProbe)));
  }
  setTimer(tick, 0);
  return {
    setMode(on) { mode = !!on; },
    get mode() { return mode; },
    stop() { stopped = true; },
  };
}
module.exports = { createControllerLoop, TICK_MS, HOLD_MS };
