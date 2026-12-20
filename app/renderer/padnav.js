(function () {
'use strict';
// Controller navigation inside a page: a highlight moves through the clickable controls with the
// D-pad; A presses the highlighted one. Works across re-renders by remembering the position.
const SEL = 'button, a[href], input, select, textarea, summary, [data-pad]';

function shown(el) {
  if (el.disabled || el.closest('[hidden]')) return false;
  const view = el.ownerDocument.defaultView;
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    const cs = view.getComputedStyle(n);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
  }
  return true;
}

function createPadNav(root) {
  let active = false, index = 0, el = null;
  const list = () => [...root.querySelectorAll(SEL)].filter(shown);
  const mark = () => {
    for (const old of root.querySelectorAll('.pad-focus')) if (old !== el) old.classList.remove('pad-focus');
    if (!active || !el) return;
    el.classList.add('pad-focus');
    if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  };
  const sync = () => {
    const items = list();
    if (!items.length) { el = null; index = 0; return items; }
    const at = el && el.isConnected ? items.indexOf(el) : -1;
    if (at >= 0) index = at; else { index = Math.min(index, items.length - 1); el = items[index]; }
    return items;
  };
  const obs = typeof MutationObserver === 'function'
    ? new MutationObserver(() => { if (active && !(el && el.isConnected)) { sync(); mark(); } }) : null;

  function press(button) {
    if (!active) return;
    const items = sync();
    if (!items.length) return;
    if (['DPAD_DOWN', 'DPAD_RIGHT'].includes(button)) { index = (index + 1) % items.length; el = items[index]; }
    else if (['DPAD_UP', 'DPAD_LEFT'].includes(button)) { index = (index - 1 + items.length) % items.length; el = items[index]; }
    else if (button === 'A') activate(el);
    mark();
  }

  function activate(target) {
    if (!target) return;
    if (target.tagName === 'SELECT') {
      if (!target.options.length) return;
      target.selectedIndex = (target.selectedIndex + 1) % target.options.length;
      target.dispatchEvent(new target.ownerDocument.defaultView.Event('change', { bubbles: true }));
    } else if (target.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes(target.type)) {
      target.focus();   // text boxes: let the on-screen keyboard (Steam/Windows) take over
    } else target.click();
  }

  return {
    press,
    setActive(on) {
      active = !!on;
      if (obs) { if (active) obs.observe(root, { childList: true, subtree: true }); else obs.disconnect(); }
      if (active) sync(); else el = null;
      mark();
    },
    get active() { return active; },
  };
}

const api = { createPadNav };
globalThis.C33 = Object.assign(globalThis.C33 || {}, api);
if (typeof module === 'object' && module.exports) module.exports = api;
})();
