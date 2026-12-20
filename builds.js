'use strict';
// Build totals are plain sums of the bonuses listed on nodes and gear (no hidden formulas).
function buildTotals(build) {
  const t = {};
  const add = (obj) => { for (const [k, v] of Object.entries(obj || {})) if (Number.isFinite(+v)) t[k] = (t[k] || 0) + +v; };
  for (const n of build.nodes || []) add(n.bonuses);
  for (const g of build.gear || []) add(g.stats);
  return t;
}

const PREFIX = 'C33E1:';
const b64u = (s) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

function encodeBuild(build) { return PREFIX + b64u(JSON.stringify(build)); }
function decodeBuild(code) {
  const c = String(code || '').trim();
  if (!c.startsWith(PREFIX) || !/^[A-Za-z0-9_-]+$/.test(c.slice(PREFIX.length))) throw new Error('not a Club 33 build code');
  try {
    const b = JSON.parse(unb64u(c.slice(PREFIX.length)));
    if (!b || typeof b !== 'object') throw new Error();
    return b;
  } catch { throw new Error('not a Club 33 build code'); }
}
module.exports = { buildTotals, encodeBuild, decodeBuild };
