(function () {
'use strict';
// What you still need for a recipe (or any ingredient list) given crafts wanted and what you have.
// Unknown quantities count as 1 and are flagged so the UI can mark them.
function stillNeeded(recipe, crafts = 1, have = {}) {
  const n = Math.max(1, Math.floor(+crafts || 1));
  return (recipe.ingredients || []).map((i) => {
    const unknownQty = !Number.isFinite(i.qty);
    const need = (unknownQty ? 1 : i.qty) * n;
    const got = Math.max(0, +have[i.name] || 0);
    return { name: i.name, need, have: got, missing: Math.max(0, need - got), unknownQty };
  });
}

// Combine several still-needed lists; "have" is shared, so it is counted once.
function mergeNeeds(lists) {
  const map = new Map();
  for (const list of lists) for (const x of list) {
    const cur = map.get(x.name);
    if (!cur) map.set(x.name, { ...x });
    else { cur.need += x.need; cur.unknownQty = cur.unknownQty || x.unknownQty; }
  }
  for (const x of map.values()) x.missing = Math.max(0, x.need - x.have);
  return [...map.values()];
}

const api = { stillNeeded, mergeNeeds };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), api);
})();
