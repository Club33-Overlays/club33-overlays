(function () {
'use strict';
const LOWER_IS_BETTER = new Set(['weight', 'durabilityLoss']);
// Side-by-side stat comparison over the union of both items' stats (missing = 0).
function compareItems(a, b) {
  const sa = (a && a.stats) || {}, sb = (b && b.stats) || {};
  const keys = [...new Set([...Object.keys(sa), ...Object.keys(sb)])].sort();
  return keys.map((stat) => {
    const va = +sa[stat] || 0, vb = +sb[stat] || 0;
    let better = 'same';
    if (va !== vb) better = (vb > va) !== LOWER_IS_BETTER.has(stat) ? 'b' : 'a';
    return { stat, a: va, b: vb, diff: Math.abs(vb - va), better };
  });
}
const api = { compareItems, LOWER_IS_BETTER };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), api);
})();
