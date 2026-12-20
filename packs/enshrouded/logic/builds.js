(function () {
'use strict';
// Build totals are plain sums of the bonuses listed on nodes and gear (no hidden formulas).
function buildTotals(build) {
  const t = {};
  const NOT_BONUSES = new Set(['item level']);
  const add = (obj) => { for (const [k, v] of Object.entries(obj || {})) if (!NOT_BONUSES.has(k) && Number.isFinite(+v)) t[k] = (t[k] || 0) + +v; };
  for (const n of build.nodes || []) if (n) add(n.bonuses);
  for (const g of build.gear || []) if (g) add(g.stats);
  return t;
}

// Share codes work in Node and in the browser (no Buffer dependency).
const PREFIX = 'C33E1:';
function b64u(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

function encodeBuild(build) { return PREFIX + b64u(JSON.stringify(build)); }
function decodeBuild(code) {
  const c = String(code || '').trim();
  if (!c.startsWith(PREFIX) || !/^[A-Za-z0-9_-]+$/.test(c.slice(PREFIX.length))) throw new Error('not a Club 33 build code');
  try {
    const b = JSON.parse(unb64u(c.slice(PREFIX.length)));
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Error('shape');
    return b;
  } catch { throw new Error('not a Club 33 build code'); }
}
const api = { buildTotals, encodeBuild, decodeBuild };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), api);
})();
