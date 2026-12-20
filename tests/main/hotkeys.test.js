import { describe, it, expect } from 'vitest';
const { registerHotkeys } = require('../../app/main/hotkeys.js');

function fakeShortcut(taken = []) {
  const reg = new Map();
  return {
    reg,
    register: (accel, fn) => { if (taken.includes(accel)) return false; reg.set(accel, fn); return true; },
    unregister: (accel) => reg.delete(accel),
  };
}
const map = { toggle: 'Ctrl+Alt+E', lock: 'Ctrl+Alt+L', pin: 'Ctrl+Alt+T', main: 'Ctrl+Alt+M' };

describe('registerHotkeys', () => {
  it('reports failed registrations and keeps the rest', () => {
    const gs = fakeShortcut(['Ctrl+Alt+L']);
    const hits = [];
    const r = registerHotkeys(gs, map, { toggle: () => hits.push('t'), lock: () => {}, pin: () => {}, main: () => {} });
    expect(r.failed).toEqual([{ action: 'lock', accel: 'Ctrl+Alt+L' }]);
    expect(r.ok).toEqual(['toggle', 'pin', 'main']);
    gs.reg.get('Ctrl+Alt+E')();
    expect(hits).toEqual(['t']);
  });
  it('unregisters the previous set before registering a new one', () => {
    const gs = fakeShortcut();
    const h = { toggle() {}, lock() {}, pin() {}, main() {} };
    registerHotkeys(gs, map, h);
    registerHotkeys(gs, { ...map, toggle: 'Ctrl+Alt+O' }, h);
    expect(gs.reg.has('Ctrl+Alt+E')).toBe(false);
    expect(gs.reg.has('Ctrl+Alt+O')).toBe(true);
  });
  it('treats an invalid accelerator (register throws) as failed', () => {
    const gs = fakeShortcut();
    gs.register = (a) => { if (a === 'bad') throw new Error('x'); return true; };
    const r = registerHotkeys(gs, { ...map, pin: 'bad' }, { toggle() {}, lock() {}, pin() {}, main() {} });
    expect(r.failed).toEqual([{ action: 'pin', accel: 'bad' }]);
  });
  it('skips empty accelerators without failing', () => {
    const r = registerHotkeys(fakeShortcut(), { ...map, main: '' }, { toggle() {}, lock() {}, pin() {}, main() {} });
    expect(r.ok).toEqual(['toggle', 'lock', 'pin']);
    expect(r.failed).toEqual([]);
  });
});
