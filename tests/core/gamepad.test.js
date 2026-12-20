import { describe, it, expect } from 'vitest';
const { BUTTONS, parseCombo, createComboDetector, pressedEdges } = require('../../app/core/gamepad.js');

describe('gamepad logic', () => {
  it('parses combos into button masks', () => {
    expect(parseCombo('L3+R3')).toBe(0x40 | 0x80);
    expect(parseCombo('VIEW+MENU')).toBe(0x20 | 0x10);
    expect(parseCombo('LB+RB+VIEW')).toBe(0x100 | 0x200 | 0x20);
    expect(() => parseCombo('L3+ZZ')).toThrow();
  });
  it('fires once after the combo is held for holdMs, not again while still held', () => {
    const d = createComboDetector(parseCombo('L3+R3'), 1000);
    const both = BUTTONS.L3 | BUTTONS.R3;
    expect(d.feed(both, 0)).toBe(false);
    expect(d.feed(both, 999)).toBe(false);
    expect(d.feed(both, 1000)).toBe(true);
    expect(d.feed(both, 1500)).toBe(false);
    expect(d.feed(both, 5000)).toBe(false);
    expect(d.feed(0, 5100)).toBe(false);
    expect(d.feed(both, 6000)).toBe(false);
    expect(d.feed(both, 7000)).toBe(true);
  });
  it('extra buttons held with the combo still count; releasing one resets', () => {
    const d = createComboDetector(parseCombo('L3+R3'), 1000);
    expect(d.feed(BUTTONS.L3 | BUTTONS.R3 | BUTTONS.A, 0)).toBe(false);
    expect(d.feed(BUTTONS.L3, 600)).toBe(false);
    expect(d.feed(BUTTONS.L3 | BUTTONS.R3, 700)).toBe(false);
    expect(d.feed(BUTTONS.L3 | BUTTONS.R3, 1600)).toBe(false);
    expect(d.feed(BUTTONS.L3 | BUTTONS.R3, 1700)).toBe(true);
  });
  it('a disconnected pad (null) mid-hold resets without firing', () => {
    const d = createComboDetector(parseCombo('L3+R3'), 1000);
    d.feed(BUTTONS.L3 | BUTTONS.R3, 0);
    expect(d.feed(null, 900)).toBe(false);
    expect(d.feed(BUTTONS.L3 | BUTTONS.R3, 1000)).toBe(false);
  });
  it('reports buttons that went down this frame', () => {
    expect(pressedEdges(0, BUTTONS.A | BUTTONS.DPAD_DOWN).sort()).toEqual(['A', 'DPAD_DOWN']);
    expect(pressedEdges(BUTTONS.A, BUTTONS.A)).toEqual([]);
    expect(pressedEdges(BUTTONS.A, BUTTONS.A | BUTTONS.B)).toEqual(['B']);
    expect(pressedEdges(null, BUTTONS.Y)).toEqual(['Y']);
  });
});
