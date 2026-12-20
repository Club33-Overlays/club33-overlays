'use strict';
// Xbox-style controller logic (pure): button masks, the hold-to-open combo, and newly pressed buttons.
const BUTTONS = Object.freeze({
  DPAD_UP: 0x1, DPAD_DOWN: 0x2, DPAD_LEFT: 0x4, DPAD_RIGHT: 0x8, MENU: 0x10, VIEW: 0x20,
  L3: 0x40, R3: 0x80, LB: 0x100, RB: 0x200, A: 0x1000, B: 0x2000, X: 0x4000, Y: 0x8000,
});
const COMBOS = ['L3+R3', 'VIEW+MENU', 'LB+RB+VIEW'];

function parseCombo(str) {
  let mask = 0;
  for (const part of String(str).split('+')) {
    const bit = BUTTONS[part.trim().toUpperCase()];
    if (!bit) throw new Error(`unknown button "${part}"`);
    mask |= bit;
  }
  return mask;
}

// true exactly once per continuous hold of every button in `mask` for at least holdMs.
function createComboDetector(mask, holdMs) {
  let since = null, fired = false;
  return {
    feed(buttons, now) {
      if (buttons === null || buttons === undefined || (buttons & mask) !== mask) { since = null; fired = false; return false; }
      if (since === null) since = now;
      if (!fired && now - since >= holdMs) { fired = true; return true; }
      return false;
    },
  };
}

function pressedEdges(prev, cur) {
  const before = prev || 0;
  return Object.entries(BUTTONS).filter(([, bit]) => (cur & bit) && !(before & bit)).map(([n]) => n);
}

module.exports = { BUTTONS, COMBOS, parseCombo, createComboDetector, pressedEdges };
