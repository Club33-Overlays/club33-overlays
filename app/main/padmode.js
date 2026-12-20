'use strict';
// Controller mode: the combo brings the overlay up, unlocked and focused, so a controller can
// drive it. Leaving puts the overlay back exactly as it was. Y = main window, B = back / leave.
function createPadMode({ overlay, ovState, openMain, send }) {
  let active = false, saved = null, target = 'overlay', mainWin = null;
  const alive = (w) => w && !(w.isDestroyed && w.isDestroyed());
  const ovWin = () => { const ov = overlay(); return ov && alive(ov.win) ? ov.win : null; };
  const cur = () => (target === 'main' && alive(mainWin) ? mainWin : ovWin());
  const tell = (w, ev) => { if (alive(w)) send(w, ev); };

  function enter() {
    const ov = overlay();
    active = true; target = 'overlay';
    if (!ov) return;
    saved = { ...(ovState() || {}) };
    if (!saved.visible) ov.show();
    if (saved.locked) ov.lock();
    if (ov.win.setFocusable) ov.win.setFocusable(true);
    if (ov.win.focus) ov.win.focus();   // unverified on Windows: a fullscreen game may keep focus
    tell(ov.win, { type: 'pad-mode', on: true });
  }

  function leave() {
    const ov = overlay();
    if (alive(mainWin)) tell(mainWin, { type: 'pad-mode', on: false });
    active = false; target = 'overlay'; mainWin = null;
    if (!ov || !saved) return;
    tell(ov.win, { type: 'pad-mode', on: false });
    const now = ovState() || {};
    if (saved.locked && !now.locked) ov.lock();
    if (!saved.visible && now.visible) ov.hide();
    else if (ov.win.blur) ov.win.blur();
    saved = null;
  }

  return {
    get active() { return active; },
    toggle() { if (active) leave(); else enter(); },
    nav(button) {
      if (!active) return;
      if (button === 'Y' && target === 'overlay') {
        mainWin = openMain();
        if (alive(mainWin)) { target = 'main'; if (mainWin.focus) mainWin.focus(); tell(mainWin, { type: 'pad-mode', on: true }); }
        return;
      }
      if (button === 'B') {
        if (target === 'main') {
          tell(mainWin, { type: 'pad-mode', on: false });
          target = 'overlay';
          const w = ovWin(); if (w && w.focus) w.focus();
        } else leave();
        return;
      }
      tell(cur(), { type: 'pad', button });
    },
  };
}
module.exports = { createPadMode };
