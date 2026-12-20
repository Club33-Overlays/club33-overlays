import { describe, it, expect } from 'vitest';
const { createControllerLoop } = require('../../app/main/controller.js');
const { BUTTONS } = require('../../app/core/gamepad.js');

function fakeReader() {
  const pads = [null, null, null, null];
  return { pads, getButtons: (i) => pads[i] };
}
function clock() {
  let now = 0; const timers = [];
  return { now: () => now, setTimer: (fn, ms) => { timers.push({ fn, at: now + ms }); return timers.length; },
    advance(ms) { const end = now + ms; for (;;) { timers.sort((a, b) => a.at - b.at); const t = timers[0]; if (!t || t.at > end) break; timers.shift(); now = t.at; t.fn(); } now = end; } };
}

describe('controller loop', () => {
  it('fires onCombo once when L3+R3 is held for a second on any pad', () => {
    const r = fakeReader(), c = clock(); let combos = 0;
    createControllerLoop({ reader: r, getSettings: () => ({ enabled: true, combo: 'L3+R3' }), onCombo: () => combos++, onNav: () => {}, setTimer: c.setTimer, now: c.now });
    c.advance(2100);                      // no pad yet: idle checks
    r.pads[2] = BUTTONS.L3 | BUTTONS.R3;  // pad 2 plugged in, holding
    c.advance(2100 + 1100);
    expect(combos).toBe(1);
    c.advance(3000);
    expect(combos).toBe(1);
  });
  it('sends navigation presses only in controller mode', () => {
    const r = fakeReader(), c = clock(); const nav = [];
    r.pads[0] = 0;
    const loop = createControllerLoop({ reader: r, getSettings: () => ({ enabled: true, combo: 'L3+R3' }), onCombo: () => {}, onNav: (b) => nav.push(b), setTimer: c.setTimer, now: c.now });
    c.advance(100); r.pads[0] = BUTTONS.A; c.advance(100); r.pads[0] = 0; c.advance(100);
    expect(nav).toEqual([]);
    loop.setMode(true);
    r.pads[0] = BUTTONS.DPAD_DOWN; c.advance(100); r.pads[0] = 0; c.advance(100);
    r.pads[0] = BUTTONS.A; c.advance(100); r.pads[0] = BUTTONS.A | BUTTONS.B; c.advance(100);
    expect(nav).toEqual(['DPAD_DOWN', 'A', 'B']);
  });
  it('does nothing when disabled, and unplugging mid-hold resets the hold', () => {
    const r = fakeReader(), c = clock(); let combos = 0; let enabled = false;
    createControllerLoop({ reader: r, getSettings: () => ({ enabled, combo: 'L3+R3' }), onCombo: () => combos++, onNav: () => {}, setTimer: c.setTimer, now: c.now });
    r.pads[0] = BUTTONS.L3 | BUTTONS.R3; c.advance(3000);
    expect(combos).toBe(0);
    enabled = true; r.pads[0] = 0; c.advance(1500);
    r.pads[0] = BUTTONS.L3 | BUTTONS.R3; c.advance(600);
    r.pads[0] = null; c.advance(100);
    r.pads[0] = BUTTONS.L3 | BUTTONS.R3; c.advance(600);
    expect(combos).toBe(0);
    c.advance(1500);
    expect(combos).toBe(1);
  });
  it('a bad combo setting falls back to L3+R3 instead of crashing', () => {
    const r = fakeReader(), c = clock(); let combos = 0;
    r.pads[0] = BUTTONS.L3 | BUTTONS.R3;
    createControllerLoop({ reader: r, getSettings: () => ({ enabled: true, combo: 'NOPE' }), onCombo: () => combos++, onNav: () => {}, setTimer: c.setTimer, now: c.now });
    c.advance(1300);
    expect(combos).toBe(1);
  });
  it('loadXInput returns null off Windows instead of throwing', () => {
    const { loadXInput } = require('../../app/main/xinput.js');
    expect(loadXInput('linux')).toBeNull();
  });
});
