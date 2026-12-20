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

function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
function fmtTime(sec) { const s = Math.max(0, Math.floor(sec)); const h2 = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return (h2 ? `${h2}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(r).padStart(2, '0')}`; }
const uid = () => Math.random().toString(36).slice(2, 10);

function updateStatusText(p, version) {
  if (!p) return '';
  if (p.status === 'downloading') return `Downloading ${version || ''}… ${p.pct || 0}%`;
  if (p.status === 'installing') return 'Installing…';
  if (p.status === 'restarting') return 'Restarting with the new version…';
  if (p.status === 'error') return `Update failed: ${p.message || 'unknown error'}`;
  return '';
}
const UPDATE_STATES = ['downloading', 'installing', 'restarting', 'error'];

const api = { h, badge, sourcesText, deepMerge, clear, fmtTime, uid, updateStatusText, UPDATE_STATES };
globalThis.C33 = Object.assign(globalThis.C33 || {}, api);
if (typeof module === 'object' && module.exports) module.exports = api;
})();
