(function () {
'use strict';
// Gear stats (pure). Items come from gear.json (enshrouded.tools item pages). An item's stats at a rarity and
// level; your totals with gear on; what changes if you swap one piece. Anything worked out between the
// numbers enshrouded.tools prints (armor between the two ends of an item's level range) is listed in
// `estimated`, so the screen can mark it.
const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const rIdx = (r) => Math.max(0, RARITIES.indexOf(r));

function lerp([a, b], lo, hi, level) {
  if (hi <= lo) return b;
  const t = Math.min(1, Math.max(0, (level - lo) / (hi - lo)));
  return Math.round(a + (b - a) * t);
}

// Armor table for this rarity: the exact one, else the nearest lower rarity listed, else the first listed.
function armorFor(item, rarity) {
  const t = item.armorByRarity || {};
  for (let i = rIdx(rarity); i >= 0; i--) if (t[RARITIES[i]]) return t[RARITIES[i]];
  const first = Object.values(t)[0];
  return first || null;
}

function itemStatsAt(item, { rarity = 'Common', level } = {}) {
  const [lo, hi] = item.level || [1, 1];
  const estimated = [];
  let lv = level;
  if (!Number.isFinite(lv)) { lv = hi; if (hi !== lo) estimated.push('level'); }
  const stats = { ...(item.base || {}) };
  const a = armorFor(item, rarity);
  if (a) {
    for (const [key, label] of [['physical', 'Physical Armor'], ['magical', 'Magical Armor']]) {
      if (!a[key]) continue;
      stats[label] = lerp(a[key], lo, hi, lv);
      if (hi !== lo && lv !== lo && lv !== hi) estimated.push(label);
    }
  }
  const perks = [], skillRanks = {};
  for (const p of item.perksByRarity || []) {
    if (rIdx(p.rarity) > rIdx(rarity)) continue;
    if (p.skill) skillRanks[p.name] = (skillRanks[p.name] || 0) + (p.value || 1);
    else if (Number.isFinite(p.value)) stats[p.name] = (stats[p.name] || 0) + p.value;
    else perks.push(p.name);
  }
  return { stats, perks, skillRanks, weapon: item.weapon || null, estimated };
}

function characterTotals(worn) {
  const stats = {}, skillRanks = {}, perks = [], estimated = [];
  for (const w of worn || []) {
    if (!w || !w.item) continue;
    const s = itemStatsAt(w.item, w);
    for (const [k, v] of Object.entries(s.stats)) if (typeof v === 'number') stats[k] = (stats[k] || 0) + v;
    for (const [k, v] of Object.entries(s.skillRanks)) skillRanks[k] = (skillRanks[k] || 0) + v;
    perks.push(...s.perks.map((p) => `${p} (${w.item.name})`));
    estimated.push(...s.estimated.map((e) => `${w.item.name}: ${e}`));
  }
  return { stats, skillRanks, perks, estimated };
}

// Rows for every stat or skill rank that changes when `slot` holds `next` instead.
function swapDelta(worn, slot, next) {
  const before = characterTotals(worn);
  const after = characterTotals([...(worn || []).filter((w) => w.slot !== slot), { slot, ...next }]);
  const rows = [];
  const keys = new Set([...Object.keys(before.stats), ...Object.keys(after.stats)]);
  for (const k of keys) { const b = before.stats[k] || 0, a = after.stats[k] || 0; if (a !== b) rows.push({ stat: k, before: b, after: a, change: a - b }); }
  const sk = new Set([...Object.keys(before.skillRanks), ...Object.keys(after.skillRanks)]);
  for (const k of sk) { const b = before.skillRanks[k] || 0, a = after.skillRanks[k] || 0; if (a !== b) rows.push({ stat: `${k} (skill)`, before: b, after: a, change: a - b }); }
  return rows.sort((x, y) => x.stat.localeCompare(y.stat));
}

const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, "'").trim();
// The gear entry for a worn piece: by name; when there are several versions, the one nearest the level.
function matchItem(gear, name, level) {
  const named = (gear || []).filter((g) => norm(g.name) === norm(name));
  if (!named.length) return null;
  // the site keeps old copies of some items ("…-outdated"); your save holds the current one
  const current = named.filter((g) => g.variant !== 'outdated');
  const all = current.length ? current : named;
  if (all.length === 1 || !Number.isFinite(level)) return all[0];
  return all.reduce((best, g) => {
    const d = (x) => Math.min(...(x.level || [0]).map((l) => Math.abs(l - level)));
    const below = (x) => (x.level || [0])[0] <= level;
    if (below(g) !== below(best)) return below(g) ? g : best;
    return d(g) < d(best) ? g : best;
  });
}

const api = { RARITIES, itemStatsAt, characterTotals, swapDelta, matchItem };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), { gearstats: api });
})();
