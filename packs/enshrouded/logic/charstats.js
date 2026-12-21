(function () {
'use strict';
// Character sheet (pure): attributes, Health/Mana/Stamina, armor, and the weapon in hand's damage — from the
// skill tree, the Flame level and the gear worn. Rules and numbers:
//   enshrouded.tools /attributes (1.0): 100 base Health/Mana/Stamina; +50 / +20 / +10 per Constitution / Spirit /
//     Endurance; +5% melee / bow-and-dagger / magic damage per Strength / Dexterity / Intelligence; Flame level L
//     adds L−1 to all six; base crit 10%, crits +80%; armor takes 1 damage per point off a hit, at most 60%.
//   wikily.gg: the damage number the game shows on a weapon at each item level (damage.json).
//   Bonuses of the same hit add up before they multiply the shown damage — community testing, not official.
// Everything not fixed by a published number is listed in `notes`.
const G = typeof require === 'function' ? require('./gearstats.js') : globalThis.C33E.gearstats;

const ATTRS = ['Constitution', 'Strength', 'Dexterity', 'Intelligence', 'Spirit', 'Endurance'];
const TYPES = ['Cutting', 'Piercing', 'Blunt', 'Poison', 'Fire', 'Ice', 'Shroud', 'Shock'];

// What each weapon type counts as, for bonuses that name a group of weapons.
const WEAPON = {
  'One-Handed Sword': { kind: 'melee', scopes: ['Melee', 'OneHanded'] },
  'One-Handed Axe': { kind: 'melee', scopes: ['Melee', 'OneHanded'] },
  'One-Handed Club': { kind: 'melee', scopes: ['Melee', 'OneHanded'] },
  'Two-Handed Greatsword': { kind: 'melee', scopes: ['Melee', 'TwoHanded', 'Greatsword'] },
  'Two-Handed Axe': { kind: 'melee', scopes: ['Melee', 'TwoHanded', 'TwoHandedBlunt'] },
  'Two-Handed Club': { kind: 'melee', scopes: ['Melee', 'TwoHanded', 'TwoHandedBlunt'] },
  'Two-Handed Hammer': { kind: 'melee', scopes: ['Melee', 'TwoHanded', 'TwoHandedBlunt'] },
  'Daggers': { kind: 'dex-melee', scopes: ['Melee', 'Dagger'] },
  'Bow': { kind: 'ranged', scopes: ['Ranged', 'Bow'] },
  'Wand': { kind: 'magic', scopes: ['Magic', 'Wand'] },
  'Staff': { kind: 'magic', scopes: ['Magic', 'Staff'] },
  'Throwable': { kind: 'other', scopes: ['Throwable'] },
};
const ATTR_FOR = { melee: 'Strength', 'dex-melee': 'Dexterity', ranged: 'Dexterity', magic: 'Intelligence' };

// Gear perk and stat names → sheet stats. Percent values on gear are whole numbers (10 = 10%).
function gearStat(name) {
  const n = name.replace(/\s*%$/, '');
  const pct = /%$/.test(name);
  let m;
  const direct = { Health: 'health', Mana: 'mana', Stamina: 'stamina', 'Health Regeneration': 'healthRegen', 'Mana Regeneration': 'manaRegen', 'Stamina Regeneration': 'staminaRegen',
    'Critical Strike Chance': 'crit', 'Critical Strike Damage': 'critDmg', 'Melee Critical Strike Chance': 'crit:Melee', 'Ranged Critical Strike Chance': 'crit:Ranged',
    'Magical Critical Strike Chance': 'crit:Magic', 'Melee Damage': 'dmg:Melee', 'Ranged Damage': 'dmg:Ranged', 'Magic Damage': 'dmg:Magic', 'Wand Damage': 'dmg:Wand',
    'Staff Damage': 'dmg:Staff', 'Bow Damage': 'dmg:Bow', 'Dagger Damage': 'dmg:Dagger', 'One-Handed Melee Damage': 'dmg:OneHanded', 'Two-Handed Melee Damage': 'dmg:TwoHanded',
    'Greatsword Damage': 'dmg:Greatsword', 'Unarmed Melee Damage': 'dmg:Unarmed', 'Backstab Damage': 'backstab', 'Merciless Attack Damage': 'merciless',
    'Sneak Attack Damage': 'sneak', 'Skillshot Damage': 'skillshot', 'Physical Armor': 'armor:physical', 'Magical Armor': 'armor:magical' };
  if (direct[n]) return { stat: direct[n], pct };
  if ((m = /^(Cutting|Piercing|Blunt|Poison|Fire|Ice|Shroud|Shock) Damage$/.exec(n))) return { stat: `dmgType:${m[1]}`, pct };
  if ((m = /^All (Blunt|Cut|Cutting|Piercing) Damage$/.exec(n))) return { stat: `dmgType:${m[1] === 'Cut' ? 'Cutting' : m[1]}`, pct };
  if ((m = /^All Magic (Fire|Ice|Shock|Shroud|Poison) Damage$/.exec(n))) return { stat: `magicType:${m[1]}`, pct };
  if ((m = /^Damage against (.+?)(?: enemies)?$/.exec(n))) return { stat: `vs:${m[1] === 'Magical' ? 'Magic' : m[1]}`, pct };
  if ((m = /^(Cutting|Piercing|Blunt|Poison|Fire|Ice|Shroud|Shock) Resistance$/.exec(n))) return { stat: `res:${m[1]}`, pct };
  return null;
}

// A skill's value at a level; past the tree's own maximum (gear can raise a skill further) it continues the
// per-level step — an assumption, listed in notes.
function skillValue(per, level) {
  if (level <= per.length) return per[level - 1];
  const step = per.length > 1 ? per[1] - per[0] : per[0];
  return per[per.length - 1] + step * (level - per.length);
}

function flameSkillPoints(flame) { return Math.min(5, Math.floor((flame + 1) / 2)); }

function weaponShown(item, level, damage, notes) {
  if (!damage) return null;
  const own = damage.weapons && damage.weapons[item.slug] || damage.weapons && damage.weapons[(item.slug || '').replace(/-(crafted|drop)$/, '')];
  const curveAt = (top, L) => {
    const known = Object.keys(damage.curve).map(Number).sort((a, b) => a - b);
    if (damage.curve[L] != null) return { value: Math.round(top * damage.curve[L]), exact: true };
    const lo = known.filter((k) => k < L).pop(), hi = known.find((k) => k > L);
    const c = lo == null ? damage.curve[hi] : hi == null ? damage.curve[lo] : damage.curve[lo] + ((damage.curve[hi] - damage.curve[lo]) * (L - lo)) / (hi - lo);
    return { value: Math.round(top * c), exact: false };
  };
  if (own && own.exact && own.exact[level] != null) return { value: own.exact[level], exact: true };
  if (own && own.to) return curveAt(own.to[1], level);
  const tops = new Set(Object.values(damage.weapons || {}).filter((w) => w.type === item.type && w.to).map((w) => w.to[1]));
  if (tops.size === 1) {
    notes.push(`${item.name}: damage taken from its type (${item.type}), which has one published range.`);
    return { ...curveAt([...tops][0], level), exact: false };
  }
  notes.push(`${item.name}: no published damage for this weapon yet, so its hit isn't shown.`);
  return null;
}

// Food: the game keeps three food buffs at once. Max Health/Mana/Stamina and weapon-group damage count on the sheet;
// the rest (regeneration, resistances, Shroud time, oxygen) is listed. Potions are instant and are left out.
const FOOD_DMG = { 'Melee Damage': 'dmg:Melee', 'Ranged Damage': 'dmg:Ranged', 'Dagger Damage': 'dmg:Dagger', 'Magic Damage': 'dmg:Magic' };
function foodBuffs(food) {
  const eaten = (food || []).filter((f) => f && f.kind === 'food' && f.duration);
  const used = eaten.slice(0, 3);
  const out = { used, vitals: { health: 0, mana: 0, stamina: 0 }, gear: {}, other: [], tooMany: eaten.length > 3 };
  const other = {};
  for (const f of used) for (const st of f.stats || []) {
    const pct = /%$/.test(st.value), v = parseFloat(String(st.value).replace(/[^\d.-]/g, ''));
    if (!Number.isFinite(v)) continue;
    const vit = { Health: 'health', Mana: 'mana', Stamina: 'stamina' }[st.stat];
    const vs = /^Damage against (.+)$/.exec(st.stat);
    if (vit && !pct) out.vitals[vit] += v;
    else if (FOOD_DMG[st.stat] && pct) out.gear[FOOD_DMG[st.stat]] = (out.gear[FOOD_DMG[st.stat]] || 0) + v / 100;
    else if (vs && pct) for (const fac of vs[1].split(/\s+and\s+/)) out.gear[`vs:${fac.replace(/s$/, '')}`] = (out.gear[`vs:${fac.replace(/s$/, '')}`] || 0) + v / 100;
    else other[st.stat] = (other[st.stat] || 0) + v;
  }
  out.other = Object.entries(other).map(([stat, value]) => ({ stat, value }));
  return out;
}

function sheet({ tree, alloc = {}, flame = 1, worn = [], held = null, damage = null, target = null, scale = {}, food = [] }) {
  const notes = [];
  const fb = foodBuffs(food);
  if (fb.tooMany) notes.push('Only three food buffs count at once, like in the game: the first three are used.');
  // Gear first: its skill levels add to the tree's.
  const gearAll = G.characterTotals([...(worn || []), ...(held ? [{ slot: 'held', ...held }] : [])]);
  const gear = {};
  for (const [k, v] of Object.entries(gearAll.stats)) { const g = gearStat(k); if (g) gear[g.stat] = (gear[g.stat] || 0) + (g.pct ? v / 100 : v); }
  for (const [k, v] of Object.entries(fb.gear)) gear[k] = (gear[k] || 0) + v;
  const bonus = {};
  const add = (k, v) => { bonus[k] = (bonus[k] || 0) + v; };
  const attrs = Object.fromEntries(ATTRS.map((a) => [a, { total: 0, tree: 0, flame: Math.max(0, flame - 1), flameSkill: 0 }]));
  const byName = {};
  for (const n of tree.nodes) if (alloc[n.id]) byName[n.name] = Math.max(byName[n.name] || 0, 1);
  const levels = {};
  for (const n of tree.nodes) {
    const r = alloc[n.id] || 0;
    if (!r || !n.effects) continue;
    for (const e of n.effects) {
      if (e.flameHalf) { attrs[e.stat.slice(5)].flameSkill += flameSkillPoints(flame); continue; }
      if (n.kind === 'attribute') { attrs[e.stat.slice(5)].tree += r; continue; }
      levels[n.name] = { node: n, level: r };
    }
  }
  for (const [name, extra] of Object.entries(gearAll.skillRanks)) {
    const n = tree.nodes.find((x) => x.name === name && x.effects);
    if (!n) continue;
    const cur = levels[name] || { node: n, level: 0 };
    levels[name] = { node: n, level: cur.level + extra };
  }
  for (const { node, level } of Object.values(levels)) {
    if (level > node.maxRank) notes.push(`${node.name} at level ${level} (gear adds levels beyond the tree's ${node.maxRank}): the extra levels continue the per-level step — not confirmed.`);
    for (const e of node.effects) {
      const v = skillValue(e.per, level);
      if (e.stat.startsWith('attr:')) attrs[e.stat.slice(5)].tree += v; else add(e.when ? `${e.when}|${e.stat}` : e.stat, v);
    }
  }
  for (const a of ATTRS) attrs[a].total = attrs[a].tree + attrs[a].flame + attrs[a].flameSkill;
  if (flame < 9 && Object.values(attrs).some((a) => a.flameSkill)) notes.push('Flame skills below Flame 9: one point per two Flame levels is our reading; the site confirms 5 at Flame 9.');

  const sc = (k) => scale[k] || 1;
  const vitals = {
    health: { value: Math.round((100 + 50 * attrs.Constitution.total + (gear.health || 0) + fb.vitals.health) * sc('health')) },
    mana: { value: Math.round((100 + 20 * attrs.Spirit.total + (gear.mana || 0) + fb.vitals.mana) * sc('mana')) },
    stamina: { value: Math.round((100 + 10 * attrs.Endurance.total + (gear.stamina || 0) + fb.vitals.stamina) * sc('stamina')) },
  };
  const armor = {
    physical: Math.round((gear['armor:physical'] || 0) * (1 + (bonus['armorPct:physical'] || 0))),
    magical: Math.round((gear['armor:magical'] || 0) * (1 + (bonus['armorPct:magical'] || 0))),
  };
  const all = (k) => (bonus[k] || 0) + (gear[k] || 0);

  let weapon = null;
  if (held && held.item && held.item.weapon) {
    const it = held.item, w = it.weapon, info = WEAPON[it.type] || { kind: 'other', scopes: [] };
    const level = Number.isFinite(held.level) ? held.level : (it.level || [1, 1])[1];
    const shown = weaponShown(it, level, damage, notes);
    const attr = ATTR_FOR[info.kind];
    let general = (attr ? attrs[attr].total * 0.05 : 0);
    for (const s of info.scopes) general += all(`dmg:${s}`);
    const split = w.damageTypes && Object.keys(w.damageTypes).length ? w.damageTypes : { Cutting: 1 };
    const typeBonus = (t) => all(`dmgType:${t}`) + (info.kind === 'melee' || info.kind === 'dex-melee' ? all(`meleeType:${t}`) : 0)
      + (info.kind === 'ranged' ? all(`rangedType:${t}`) : 0) + (info.kind === 'magic' ? all(`magicType:${t}`) : 0);
    const hitBy = (vs) => {
      if (!shown) return null;
      const byType = {};
      let total = 0;
      for (const [t, share] of Object.entries(split)) {
        let mult = 1 + general + typeBonus(t);
        if (vs) {
          for (const k of Object.keys(bonus)) if (k.startsWith('target|vs:') && vs.faction && vs.faction.toLowerCase().includes(k.slice(10).toLowerCase())) mult += bonus[k];
          for (const k of Object.keys(gear)) if (k.startsWith('vs:') && vs.faction && vs.faction.toLowerCase().includes(k.slice(3).toLowerCase())) mult += gear[k];
        }
        const v = shown.value * share * mult * (vs ? (vs.taken[t] ?? 1) : 1);
        byType[t] = v; total += v;
      }
      return { byType, total };
    };
    const critChance = 0.10 + all('crit') + info.scopes.reduce((s, x) => s + all(`crit:${x}`), 0)
      + (info.kind === 'magic' ? all('crit:Magic') * 0 : 0);
    const critMult = 1 + 0.8 + all('critDmg');
    const hit = hitBy(null);
    const expected = hit ? hit.total * (1 + Math.min(1, critChance) * (critMult - 1)) : null;
    weapon = {
      name: it.name, type: it.type, level, shown, split, multiplier: w.multiplier, speed: w.speed, parry: w.parry,
      bonus: { general, byType: Object.fromEntries(Object.keys(split).map((t) => [t, typeBonus(t)])) },
      hit, crit: { chance: critChance, multiplier: critMult }, expected,
      dps: expected != null && w.speed ? expected / w.speed : null,
      vsTarget: target ? hitBy(target) : null,
    };
    if (shown && !shown.exact) notes.push(`${it.name} at item level ${level}: shown damage between published levels is interpolated.`);
  }
  const conditional = Object.entries(bonus).filter(([k]) => k.includes('|')).map(([k, v]) => ({ when: k.split('|')[0], stat: k.split('|')[1], value: v }));
  for (const k of ['backstab', 'merciless', 'sneak', 'skillshot']) if (gear[k]) conditional.push({ when: k, stat: k, value: gear[k] });
  return { attributes: attrs, vitals, armor, weapon, gear, bonus, conditional, perks: gearAll.perks, food: { used: fb.used, other: fb.other }, notes };
}

const blocked = (armor, hit) => Math.min(armor, Math.floor(hit * 0.6));

const shownDamage = (item, level, damage) => weaponShown(item, level, damage, []);
const api = { foodBuffs, sheet, blocked, shownDamage, gearStat, WEAPON, ATTRS, TYPES, flameSkillPoints };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), { charstats: api });
})();
