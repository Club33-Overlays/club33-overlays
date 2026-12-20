(function () {
'use strict';
// Total materials to go from level `from` to level `to` (sum of levels from+1..to).
function upgradeCost(levels, from, to) {
  if (!(to >= from)) throw new Error('target level must be at or above current level');
  const sum = new Map();
  for (let l = from + 1; l <= to; l++) {
    const lv = levels.find((x) => x.level === l);
    if (!lv) throw new Error(`no data for level ${l}`);
    for (const i of lv.ingredients || []) sum.set(i.name, (sum.get(i.name) || 0) + (Number.isFinite(i.qty) ? i.qty : 1));
  }
  return [...sum].map(([name, qty]) => ({ name, qty }));
}
const api = { upgradeCost };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), api);
})();
