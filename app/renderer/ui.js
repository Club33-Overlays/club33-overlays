(function () {
'use strict';
// Tiny DOM helpers shared by every page: h() builds elements, badge() marks unverified data.
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'checked' || k === 'value' || k === 'selected' || k === 'disabled') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === undefined || kid === null || kid === false || kid === '') continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

function sourcesText(x) {
  const s = Array.isArray(x.source) ? x.source : x.source ? [x.source] : [];
  return s.length ? `Sources: ${s.join(', ')}` : 'No source recorded';
}
function badge(x) {
  if (x && x.verified === true) return null;
  return h('span', { class: 'unverified', title: `Not confirmed for the current game version. ${sourcesText(x || {})}` }, 'unverified');
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function deepMerge(base, patch) {
  if (!isObj(base) || !isObj(patch)) return patch;
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) out[k] = isObj(v) && isObj(base[k]) ? deepMerge(base[k], v) : v;
  return out;
}

// Empties an element and returns it. Its append() then skips empty slots (null, undefined, false), so a section
// that has nothing to show never prints "null" on the page.
// Pages re-render on each key press; remember which text box had the cursor so the new one gets it back.
const focusKey = (n) => `${n.tagName}|${n.type || ''}|${n.className || ''}|${n.placeholder || ''}|${n.name || ''}`;
function restoreFocus(el) {
  const f = el.__c33Focus;
  if (!f) return;
  const hit = [...el.querySelectorAll('input,textarea')].find((n) => focusKey(n) === f.key);
  if (!hit) return;
  el.__c33Focus = null;
  hit.focus();
  try { if (f.start != null) hit.setSelectionRange(f.start, f.end); } catch (e) { /* number inputs have no selection */ }
}
function clear(el) {
  const a = el.ownerDocument && el.ownerDocument.activeElement;
  el.__c33Focus = a && a !== el && el.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|button|submit)$/.test(a.type)
    ? { key: focusKey(a), start: (() => { try { return a.selectionStart; } catch (e) { return null; } })(), end: (() => { try { return a.selectionEnd; } catch (e) { return null; } })() } : null;
  while (el.firstChild) el.removeChild(el.firstChild);
  if (!el.__c33SafeAppend) {
    const raw = el.append.bind(el);
    el.append = (...kids) => { raw(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false)); restoreFocus(el); };
    el.__c33SafeAppend = true;
  }
  return el;
}
function fmtTime(sec) { const s = Math.max(0, Math.floor(sec)); const h2 = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return (h2 ? `${h2}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(r).padStart(2, '0')}`; }
const uid = () => Math.random().toString(36).slice(2, 10);

function updateStatusText(p, version) {
  if (!p) return '';
  const v = version || p.version || '';
  if (p.status === 'downloading') return `Downloading update ${v}… ${p.pct || 0}%`;
  if (p.status === 'ready') return `Update ${v} is ready`;
  if (p.status === 'restarting') return `Restarting with ${v}…`;
  if (p.status === 'error') return `Update problem: ${p.message || 'unknown error'}`;
  return '';
}
const UPDATE_STATES = ['downloading', 'ready', 'restarting', 'failed', 'failure-dismissed', 'error'];
// Folds a live update event into the page's copy of the update status {status, version, pct, failure}.
function applyUpdateEvent(cur, ev) {
  const u = { status: 'idle', version: null, pct: null, failure: null, ...(cur || {}) };
  if (ev.status === 'failed') return { ...u, failure: ev.failure || u.failure };
  if (ev.status === 'failure-dismissed') return { ...u, failure: null };
  if (ev.status === 'error') return { ...u, status: u.status === 'downloading' ? 'idle' : u.status };
  return { ...u, status: ev.status, version: ev.version || u.version, pct: ev.pct != null ? ev.pct : u.pct };
}

const api = { h, badge, sourcesText, deepMerge, clear, fmtTime, uid, updateStatusText, UPDATE_STATES, applyUpdateEvent };
globalThis.C33 = Object.assign(globalThis.C33 || {}, api);
if (typeof module === 'object' && module.exports) module.exports = api;
})();
