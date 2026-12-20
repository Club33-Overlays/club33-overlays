import { describe, it, expect } from 'vitest';
const { createPadMode } = require('../../app/main/padmode.js');

function fakes(ovState = { visible: false, locked: true }) {
  const log = [];
  const st = { ...ovState };
  const ovWin = { name: 'ov', focus: () => log.push('focus ov'), blur: () => log.push('blur ov'), setFocusable: (f) => log.push(`focusable ${f}`), isDestroyed: () => false };
  const mainWin = { name: 'main', focus: () => log.push('focus main'), isDestroyed: () => false };
  const ov = { win: ovWin, show: () => { st.visible = true; log.push('show'); }, hide: () => { st.visible = false; log.push('hide'); }, lock: () => { st.locked = !st.locked; log.push('lock-toggle'); } };
  const sent = [];
  const pm = createPadMode({
    overlay: () => ov, ovState: () => ({ ...st }), openMain: () => { log.push('open main'); return mainWin; },
    send: (w, ev) => sent.push([w.name, ev]),
  });
  return { pm, st, log, sent };
}

describe('controller mode', () => {
  it('entering shows + unlocks the overlay, focuses it, and tells the page', () => {
    const f = fakes();
    f.pm.toggle();
    expect(f.pm.active).toBe(true);
    expect(f.st).toEqual({ visible: true, locked: false });
    expect(f.log).toContain('focus ov');
    expect(f.sent).toContainEqual(['ov', { type: 'pad-mode', on: true }]);
  });
  it('leaving puts the overlay back exactly how it was', () => {
    const f = fakes({ visible: false, locked: true });
    f.pm.toggle(); f.pm.toggle();
    expect(f.pm.active).toBe(false);
    expect(f.st).toEqual({ visible: false, locked: true });
    expect(f.sent).toContainEqual(['ov', { type: 'pad-mode', on: false }]);
  });
  it('an overlay that was already open and unlocked stays that way', () => {
    const f = fakes({ visible: true, locked: false });
    f.pm.toggle(); f.pm.toggle();
    expect(f.st).toEqual({ visible: true, locked: false });
    expect(f.log).not.toContain('hide');
  });
  it('navigation buttons go to the overlay page', () => {
    const f = fakes(); f.pm.toggle(); f.sent.length = 0;
    f.pm.nav('DPAD_DOWN'); f.pm.nav('A');
    expect(f.sent).toEqual([['ov', { type: 'pad', button: 'DPAD_DOWN' }], ['ov', { type: 'pad', button: 'A' }]]);
  });
  it('Y moves to the main window and B comes back; B on the overlay leaves controller mode', () => {
    const f = fakes(); f.pm.toggle(); f.sent.length = 0;
    f.pm.nav('Y');
    expect(f.log).toContain('open main');
    f.pm.nav('A');
    expect(f.sent).toContainEqual(['main', { type: 'pad', button: 'A' }]);
    expect(f.sent).toContainEqual(['main', { type: 'pad-mode', on: true }]);
    f.pm.nav('B');
    expect(f.pm.active).toBe(true);
    f.pm.nav('DPAD_UP');
    expect(f.sent[f.sent.length - 1]).toEqual(['ov', { type: 'pad', button: 'DPAD_UP' }]);
    f.pm.nav('B');
    expect(f.pm.active).toBe(false);
  });
  it('ignores navigation when not in controller mode, and survives no overlay', () => {
    const f = fakes(); f.pm.nav('A');
    expect(f.sent).toEqual([]);
    const pm = createPadMode({ overlay: () => null, ovState: () => ({}), openMain: () => null, send: () => {} });
    expect(() => { pm.toggle(); pm.nav('A'); pm.toggle(); }).not.toThrow();
  });
});
