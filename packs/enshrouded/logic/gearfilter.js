(function () {
'use strict';
// Gear filters: type (category ▸ type), effects (element, stats, perks), class and rarity, for every kind of gear.
const clean = (s) => String(s || '').replace(/\s*%\s*$/, '').trim();

function effectsOf(item) {
  const out = new Set();
  for (const t of Object.keys((item.weapon && item.weapon.damageTypes) || {})) out.add(`Element: ${t}`);
  for (const k of Object.keys(item.base || {})) out.add(clean(k));
  for (const p of item.perksByRarity || []) if (p && p.name) out.add(clean(p.name));
  return [...out];
}

function groupOf(name) {
  const n = String(name);
  if (/^Element:/.test(n)) return 'Element';
  if (/damage against/i.test(n)) return 'Damage against';
  if (/leech|regeneration/i.test(n)) return 'Leech and regeneration';
  if (/damage|critical|backstab|overcharge|multishot|draw speed|arrow speed/i.test(n)) return 'Damage';
  if (/armor|resistance|block|parry|deflection|mitigation/i.test(n)) return 'Defence';
  if (/^(health|mana|stamina)$/i.test(n)) return 'Health, mana, stamina';
  return 'Other';
}
const GROUPS = ['Element', 'Damage', 'Damage against', 'Defence', 'Health, mana, stamina', 'Leech and regeneration', 'Other'];
const typeKey = (g) => `${g.category}|${g.type || g.category}`;
const usable = (g) => g.variant !== 'outdated';

// f: { type: 'Weapons|Staff', category, effects: [], cls, rarity, q }
function filter(items, f = {}) {
  const want = f.effects || [];
  const q = String(f.q || '').trim().toLowerCase();
  return (items || []).filter((g) => usable(g)
    && (!f.type || typeKey(g) === f.type) && (!f.category || g.category === f.category)
    && (!f.cls || g.cls === f.cls) && (!f.rarity || g.rarity === f.rarity)
    && (!q || g.name.toLowerCase().includes(q) || String(g.set || '').toLowerCase().includes(q))
    && (!want.length || (() => { const e = effectsOf(g); return want.every((w) => e.includes(w)); })()));
}

// What can be chosen: every type per category, and the effects the items matching the other filters have (with counts).
function facets(items, f = {}) {
  const types = new Map();
  for (const g of (items || []).filter(usable)) {
    if (!types.has(g.category)) types.set(g.category, new Map());
    const m = types.get(g.category); const t = g.type || g.category;
    m.set(t, (m.get(t) || 0) + 1);
  }
  const counts = new Map();
  for (const g of filter(items, { ...f, effects: [] })) for (const e of effectsOf(g)) counts.set(e, (counts.get(e) || 0) + 1);
  const effects = [...counts].map(([name, count]) => ({ name, count, group: groupOf(name) }))
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.name.localeCompare(b.name));
  return {
    types: [...types].sort((a, b) => a[0].localeCompare(b[0])).map(([category, m]) => ({ category, types: [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([type, count]) => ({ type, count, key: `${category}|${type}` })) })),
    effects,
    classes: [...new Set((items || []).map((g) => g.cls).filter(Boolean))].sort(),
  };
}

const api = { effectsOf, groupOf, GROUPS, filter, facets, typeKey };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33E = globalThis.C33E || {}).gearfilter = api;
})();
