(function () {
'use strict';
// Everything the active character is working toward: pinned recipes + upgrade plans, merged.
const L = typeof require === 'function' ? { ...require('./recipes.js'), ...require('./upgrades.js') } : globalThis.C33E;

function levelsFor(data, itemId) {
  if (itemId === 'flame') return data.flames || [];
  if (itemId === 'altar') return data.altars || [];
  const it = (data.items || []).find((i) => i.id === itemId);
  return (it && it.upgradeLevels) || [];
}

function allNeeds(data, progress) {
  const p = progress || {}, have = p.have || {};
  const lists = [];
  for (const pin of ((p.recipes || {}).pinned || [])) {
    const r = (data.recipes || []).find((x) => x.id === pin.id);
    if (r) lists.push(L.stillNeeded(r, pin.crafts, have));
  }
  for (const u of p.upgrades || []) {
    try {
      const cost = L.upgradeCost(levelsFor(data, u.itemId), +u.from, +u.to);
      lists.push(L.stillNeeded({ ingredients: cost }, 1, have));
    } catch { /* plan no longer valid: skip it */ }
  }
  return L.mergeNeeds(lists);
}

const api = { allNeeds, levelsFor };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), api);
})();
