(function () {
'use strict';
// Pure logic for "Your Gear" summary and character-local upgrade recommendations (Phase 1).
// Works in Node (CommonJS) and browser (globalThis.C33E).

const ARCHETYPES = [
  { id: 'auto', label: 'Auto (from skills)' },
  { id: 'warrior', label: 'Warrior / Tank' },
  { id: 'ranger', label: 'Ranger / Assassin' },
  { id: 'mage', label: 'Mage / Healer' },
  { id: 'balanced', label: 'Balanced / Hybrid' },
];

const RARITY_BONUS = { Common: 0, Uncommon: 4, Rare: 9, Epic: 15, Legendary: 22 };
const CLASS_MAP = { W: 'warrior', R: 'ranger', M: 'mage' };
const REAL_EQUIP_SLOTS = new Set(['helmet', 'chest', 'hands', 'legs', 'boots', 'ring 1', 'ring 2', 'shield', 'hook', 'glider', 'backpack']);
const WEAPON_SLOTS = new Set(['weapon:melee', 'weapon:wand', 'weapon:ranged']);
const ACTION_BAR_GEAR_SLOTS = new Set(['weapon:melee', 'weapon:wand', 'weapon:ranged', 'tool']);

const SKILL_KEYWORDS = {
  warrior: /warrior|tank|barbarian|athlete|constitution|strength|brute|merciless|heavy|tower|nemesis|titan|veteran|earth aura|counterstrike|evasion attack|jump attack|battle heal|swift blades|melee|blunt|cutting|shield|parry|block/i,
  ranger: /ranger|assassin|beastmaster|survivor|dexterity|marksman|sharpshooter|multishot|bee sting|sniper|silent stride|backstab|sneak|dagger|bow|arrow|eagle eye|shell shock|ricochet|pierc|stamina/i,
  mage: /wizard|healer|trickster|battlemage|intelligence|spirit|mana|blink|water aura|radiant aura|sun aura|necromancer|chain hit|mass destruction|wand|staff|magic|fire|ice|lightning|shroud|life burst|heal/i,
};

const STAT_KEYWORDS = {
  warrior: /health|strength|constitution|melee|blunt|cutting|slash|block|parry|physical|endurance|stamina|armor/i,
  ranger: /dexterity|stamina|bow|arrow|dagger|ranged|pierc|critical|backstab|sneak|stealth|sprint|glider/i,
  mage: /intelligence|spirit|mana|magic|wand|staff|fire|ice|lightning|shroud|heal|spell/i,
};

function normalizeSlot(slot) {
  if (!slot) return null;
  if (slot === 'ring 1' || slot === 'ring 2') return 'ring';
  return slot;
}

function inferArchetype(skills, skillsData) {
  const counts = { warrior: 0, ranger: 0, mage: 0 };
  const byName = new Map((skillsData || []).map((s) => [String(s.name || '').toLowerCase(), s]));
  for (const s of skills || []) {
    const rank = Math.max(1, Number(s.rank) || 1);
    const name = String(s.name || '');
    const appSkill = byName.get(name.toLowerCase());
    const hay = [name, (appSkill && (appSkill.group || appSkill.tree)) || '', (appSkill && appSkill.branch) || '', s.detail || ''].join(' ');
    if (SKILL_KEYWORDS.warrior.test(hay)) counts.warrior += rank;
    if (SKILL_KEYWORDS.ranger.test(hay)) counts.ranger += rank;
    if (SKILL_KEYWORDS.mage.test(hay)) counts.mage += rank;
  }
  const total = counts.warrior + counts.ranger + counts.mage;
  if (!total) {
    return { archetype: 'balanced', counts, reason: 'Auto (Balanced — no learned skills in save yet)' };
  }
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  const labelOf = (id) => (ARCHETYPES.find((a) => a.id === id) || {}).label || id;
  if (top[1] === second[1] || top[1] < total * 0.42) {
    return {
      archetype: 'balanced',
      counts,
      reason: 'Auto (Balanced — mixed skills: ' + counts.warrior + 'W / ' + counts.ranger + 'R / ' + counts.mage + 'M)',
    };
  }
  return {
    archetype: top[0],
    counts,
    reason: 'Auto (' + labelOf(top[0]) + ' — ' + top[1] + ' matching skill pts)',
  };
}

function lookupMeta(item, itemstats) {
  if (!item || !itemstats || !itemstats.items) return null;
  const id = String(item.id || '').toLowerCase();
  return itemstats.items[id] || null;
}

function computeItemStats(item, itemstats, opts = {}) {
  const meta = lookupMeta(item, itemstats);
  const b = (itemstats && itemstats.balancing) || { armorOffset: 23, armorGradient: 15, weaponSeed: 10, weaponCreep: 0.15, levelCap: 55 };
  const names = (itemstats && itemstats.names) || {};
  const dmgNames = (itemstats && itemstats.damageTypes) || {};

  const applied = item && item.upgrades ? Number(item.upgrades.applied) || 0 : 0;
  const unlocked = item && item.upgrades ? Number(item.upgrades.unlocked) || 0 : 0;
  const baseLevel = (item && item.level) || (meta && meta.lv && meta.lv[0]) || 0;
  const extraLevels = opts.atMaxUpgrades && unlocked > applied ? (unlocked - applied) : 0;
  const effectiveLevel = baseLevel ? baseLevel + extraLevels : 0;
  const activeUpgrades = opts.atMaxUpgrades ? Math.max(applied, unlocked) : applied;

  const slot = (meta && meta.s) || normalizeSlot(item && item.slot) || null;
  const itemClass = meta && meta.c ? (CLASS_MAP[meta.c] || null) : null;

  let physicalArmor = 0;
  let magicalArmor = 0;
  let weaponDamage = 0;
  const damageBreakdown = {};
  const attributes = [];

  if (meta) {
    if (meta.ar && effectiveLevel > 0) {
      const baseArmor = b.armorOffset + b.armorGradient * effectiveLevel;
      physicalArmor = Math.round(baseArmor * (meta.ar[0] || 0));
      magicalArmor = Math.round(baseArmor * (meta.ar[1] || 0));
    }

    let rawWeaponBase = 0;
    if (meta.dm && effectiveLevel > 0) {
      rawWeaponBase = b.weaponSeed * (meta.dm.m ?? 1) * (meta.dm.v ?? 1) * (1 + b.weaponCreep * effectiveLevel);
      const dist = meta.dm.d || {};
      const keys = Object.keys(dist);
      if (keys.length) {
        for (const k of keys) {
          const val = Math.round(rawWeaponBase * dist[k]);
          damageBreakdown[dmgNames[k] || k] = (damageBreakdown[dmgNames[k] || k] || 0) + val;
          weaponDamage += val;
        }
      } else {
        weaponDamage = Math.round(rawWeaponBase);
      }
    }

    const pushAttr = (line) => {
      if (!Array.isArray(line)) return;
      const [tid, val, fmt, signed] = line;
      attributes.push({ id: String(tid), name: names[String(tid)] || ('#' + tid), value: Number(val) || 0, format: fmt || 'n', signed: !!signed });
    };

    for (const line of meta.a || []) pushAttr(line);

    const steps = meta.p || [];
    for (let i = 0; i < Math.min(activeUpgrades, steps.length); i++) {
      const step = steps[i];
      if (!step) continue;
      for (const line of step.v || []) pushAttr(line);
      if (step.ra && effectiveLevel > 0) {
        const stepLevel = Math.max(1, (baseLevel - applied) + 1 + i);
        const stepBase = b.armorOffset + b.armorGradient * stepLevel;
        const bonus = Math.round(stepBase * (step.ra[0] || 0));
        const rName = names[String(step.ra[1])] || 'Resistance';
        if (/magic|fire|ice|lightning|shroud|poison/i.test(rName)) magicalArmor += bonus;
        else physicalArmor += bonus;
        attributes.push({ id: String(step.ra[1] || 'ra'), name: rName, value: bonus, format: 'n', signed: true });
      }
      if (step.rd && rawWeaponBase > 0) {
        const bonus = Math.round(rawWeaponBase * (step.rd[0] || 0) * 10) / 10;
        weaponDamage = Math.round((weaponDamage + bonus) * 10) / 10;
        const dName = names[String(step.rd[2])] || dmgNames[step.rd[1]] || step.rd[1];
        damageBreakdown[dName] = Math.round(((damageBreakdown[dName] || 0) + bonus) * 10) / 10;
      }
    }
  }

  return {
    hasMeta: !!meta,
    slot,
    itemClass,
    effectiveLevel,
    applied,
    unlocked,
    physicalArmor,
    magicalArmor,
    totalArmor: physicalArmor + magicalArmor,
    weaponDamage: Math.round(weaponDamage * 10) / 10,
    damageBreakdown,
    attributes,
  };
}

function scoreStats(item, stats, archetype) {
  const arch = archetype || 'balanced';
  const weights = {
    warrior: { phys: 1.35, mag: 0.75, melee: 1.18, wand: 0.82, ranged: 0.85 },
    ranger: { phys: 1.0, mag: 0.95, melee: 0.95, wand: 0.82, ranged: 1.18 },
    mage: { phys: 0.75, mag: 1.35, melee: 0.82, wand: 1.18, ranged: 0.85 },
    balanced: { phys: 1.0, mag: 1.0, melee: 1.0, wand: 1.0, ranged: 1.0 },
  }[arch] || { phys: 1.0, mag: 1.0, melee: 1.0, wand: 1.0, ranged: 1.0 };

  const armorScore = stats.physicalArmor * weights.phys + stats.magicalArmor * weights.mag;

  let dmgMult = 1.0;
  if (stats.slot === 'weapon:melee') dmgMult = weights.melee;
  else if (stats.slot === 'weapon:wand') dmgMult = weights.wand;
  else if (stats.slot === 'weapon:ranged') dmgMult = weights.ranged;
  const damageScore = stats.weaponDamage * 2.2 * dmgMult;

  let attrScore = 0;
  const kw = STAT_KEYWORDS[arch];
  for (const a of stats.attributes) {
    if (!a.value || a.value <= 0) continue;
    let pts = 0;
    if (a.format === '%') pts = a.value * 1.4;
    else if (a.format === 's' || a.format === 'ms') pts = Math.min(20, (a.value / 1000) * 0.15);
    else if (/health|mana|stamina|durability/i.test(a.name)) pts = a.value * 0.18;
    else if (/slots/i.test(a.name)) pts = a.value * 4;
    else if (/speed|range/i.test(a.name)) pts = a.value * 0.8;
    else pts = Math.min(35, a.value * 3.5);

    if (kw && kw.test(a.name)) pts *= 1.5;
    attrScore += pts;
  }

  let classBonus = 0;
  if (arch !== 'balanced' && stats.itemClass) {
    classBonus = stats.itemClass === arch ? 18 : -4;
  }

  const rarityBonus = RARITY_BONUS[item && item.rarity] || 0;
  const levelBonus = (stats.effectiveLevel || 0) * 1.2;
  const gemBonus = item && item.gem ? 8 + (Number(item.gem.level) || 0) * 1.5 : 0;

  const total = Math.round((armorScore + damageScore + attrScore + classBonus + rarityBonus + levelBonus + gemBonus) * 10) / 10;
  return {
    total,
    breakdown: {
      armor: Math.round(armorScore * 10) / 10,
      damage: Math.round(damageScore * 10) / 10,
      attributes: Math.round(attrScore * 10) / 10,
      classBonus,
      rarityBonus,
      levelBonus: Math.round(levelBonus * 10) / 10,
      gemBonus,
    },
  };
}

function scoreItem(item, itemstats, archetype) {
  const currentStats = computeItemStats(item, itemstats, { atMaxUpgrades: false });
  const maxStats = computeItemStats(item, itemstats, { atMaxUpgrades: true });
  const current = scoreStats(item, currentStats, archetype);
  const max = scoreStats(item, maxStats, archetype);
  return {
    currentScore: current.total,
    maxPotentialScore: max.total,
    currentStats,
    maxStats,
    breakdown: current.breakdown,
  };
}

function formatComparisonReason(cand, curr, candStats, currStats, archetype, atMax) {
  const parts = [];
  if (curr) {
    const dArmor = Math.round(candStats.totalArmor - currStats.totalArmor);
    const dDmg = Math.round((candStats.weaponDamage - currStats.weaponDamage) * 10) / 10;
    if (dDmg >= 1) parts.push('+' + dDmg + ' dmg');
    if (dArmor >= 2) parts.push('+' + dArmor + ' armor');
    if (candStats.effectiveLevel > currStats.effectiveLevel) {
      parts.push('Lv ' + candStats.effectiveLevel + ' vs Lv ' + currStats.effectiveLevel);
    }
    if (archetype !== 'balanced' && candStats.itemClass === archetype && currStats.itemClass !== archetype) {
      parts.push('matches ' + archetype + ' build');
    }
  } else {
    if (candStats.weaponDamage > 0) parts.push(candStats.weaponDamage + ' dmg');
    if (candStats.totalArmor > 0) parts.push(candStats.totalArmor + ' armor');
    parts.push('fills empty slot');
  }
  if (!parts.length) {
    parts.push(atMax ? 'stronger stats once upgraded' : 'stronger overall stats for this playstyle');
  }
  if (atMax && cand.upgrades) {
    return 'At ' + cand.upgrades.unlocked + '/' + cand.upgrades.unlocked + ' upgrades: ' + parts.join(', ');
  }
  return parts.join(' · ');
}

function enrichItem(item, itemstats, archetype) {
  const scored = scoreItem(item, itemstats, archetype);
  const applied = scored.currentStats.applied;
  const unlocked = scored.currentStats.unlocked;
  return {
    ...item,
    normSlot: scored.currentStats.slot,
    itemClass: scored.currentStats.itemClass,
    stats: scored.currentStats,
    maxStats: scored.maxStats,
    score: scored.currentScore,
    maxScore: scored.maxPotentialScore,
    missingUpgrades: Math.max(0, unlocked - applied),
  };
}

function recommendGear(character, data, opts = {}) {
  const c = character || {};
  const itemstats = (data && data.itemstats) || null;
  // the skill tree (enshrouded.tools); its nodes carry their area (Warrior, Ranger, Mage, Neutral)
  const skillsData = (data && data.tree && data.tree.nodes) || (data && data.skills) || [];
  const requestedArchetype = opts.archetype || 'auto';

  let archetype = requestedArchetype;
  let archetypeReason = '';
  if (requestedArchetype === 'auto') {
    const inf = inferArchetype(c.skills || [], skillsData);
    archetype = inf.archetype;
    archetypeReason = inf.reason;
  } else {
    const found = ARCHETYPES.find((a) => a.id === requestedArchetype);
    archetype = found ? found.id : 'balanced';
    archetypeReason = 'Selected: ' + (found ? found.label : 'Balanced / Hybrid');
  }

  const equipped = (c.equipped || [])
    .filter((e) => REAL_EQUIP_SLOTS.has(e.slot) || (typeof e.pos === 'number' && e.pos >= 5))
    .map((e) => enrichItem(e, itemstats, archetype));

  const carried = (c.items || []).map((i) => enrichItem(i, itemstats, archetype));

  const actionBar = carried
    .filter((i) => (i.bar === 1 || i.bar === 2) && ACTION_BAR_GEAR_SLOTS.has(i.normSlot) && (i.count || 1) === 1 && (i.level || i.upgrades || i.normSlot === 'tool'))
    .sort((a, b) => (a.bar - b.bar) || (a.barSlot - b.barSlot));

  const actionBarWeapons = actionBar.filter((i) => WEAPON_SLOTS.has(i.normSlot));

  const backpackGear = carried
    .filter((i) => i.section === 'backpack' && i.normSlot && i.normSlot !== 'consumable' && i.normSlot !== 'ammo' && i.normSlot !== 'spell')
    .map((i) => ({ ...i, source: 'backpack', location: 'Backpack' }));

  const storage = opts.storage || (data && data.worldStorage) || null;
  const chestLabels = opts.chestLabels || {};
  const storageGear = [];
  if (storage && Array.isArray(storage.chests)) {
    for (const ch of storage.chests) {
      const chLabel = (chestLabels[ch.id] && String(chestLabels[ch.id]).trim()) || ch.label || ch.type || 'Storage Chest';
      for (const it of ch.items || []) {
        const enriched = enrichItem(it, itemstats, archetype);
        if (!enriched.normSlot || enriched.normSlot === 'consumable' || enriched.normSlot === 'ammo' || enriched.normSlot === 'spell') continue;
        if ((enriched.count || 1) > 1 && WEAPON_SLOTS.has(enriched.normSlot)) continue;
        storageGear.push({
          ...enriched,
          source: 'storage',
          chestId: ch.id,
          chestLabel: chLabel,
          chestBase: ch.base || null,
          isMagic: !!ch.isMagic,
          location: 'In ' + chLabel,
        });
      }
    }
  }
  const allCandidates = [...backpackGear, ...storageGear];

  const suggestions = [];
  const replacedSlots = new Set();

  // 1. Compare backpack armor/utility pieces against equipped slots
  const singleSlots = ['helmet', 'chest', 'hands', 'legs', 'boots', 'shield', 'glider', 'hook', 'backpack'];
  for (const slot of singleSlots) {
    const curr = equipped.find((e) => e.slot === slot) || null;
    const cands = allCandidates.filter((i) => i.normSlot === slot);
    if (!cands.length) continue;

    const bestNow = [...cands].sort((a, b) => b.score - a.score)[0];
    if (!curr || bestNow.score > curr.score + 1.5) {
      replacedSlots.add(slot);
      suggestions.push({
        kind: 'equip-now',
        slot,
        source: bestNow.source || 'backpack',
        location: bestNow.location || 'Backpack',
        candidate: bestNow,
        current: curr,
        delta: Math.round((bestNow.score - (curr ? curr.score : 0)) * 10) / 10,
        reason: formatComparisonReason(bestNow, curr, bestNow.stats, curr ? curr.stats : null, archetype, false),
      });
      continue;
    }

    const bestPot = [...cands].filter((i) => i.missingUpgrades > 0).sort((a, b) => b.maxScore - a.maxScore)[0];
    if (bestPot && bestPot.maxScore > curr.maxScore + 2.5) {
      suggestions.push({
        kind: 'upgrade-candidate',
        slot,
        source: bestPot.source || 'backpack',
        location: bestPot.location || 'Backpack',
        candidate: bestPot,
        current: curr,
        delta: Math.round((bestPot.maxScore - curr.maxScore) * 10) / 10,
        reason: formatComparisonReason(bestPot, curr, bestPot.maxStats, curr.maxStats, archetype, true),
      });
    }
  }

  // 2. Compare backpack rings against the weaker of ring 1 / ring 2
  const ringCands = allCandidates.filter((i) => i.normSlot === 'ring');
  if (ringCands.length) {
    const r1 = equipped.find((e) => e.slot === 'ring 1') || null;
    const r2 = equipped.find((e) => e.slot === 'ring 2') || null;
    const targetSlot = !r1 ? 'ring 1' : !r2 ? 'ring 2' : (r1.score <= r2.score ? 'ring 1' : 'ring 2');
    const curr = targetSlot === 'ring 1' ? r1 : r2;
    const bestNow = [...ringCands].sort((a, b) => b.score - a.score)[0];
    if (!curr || bestNow.score > curr.score + 1.5) {
      replacedSlots.add(targetSlot);
      suggestions.push({
        kind: 'equip-now',
        slot: targetSlot,
        source: bestNow.source || 'backpack',
        location: bestNow.location || 'Backpack',
        candidate: bestNow,
        current: curr,
        delta: Math.round((bestNow.score - (curr ? curr.score : 0)) * 10) / 10,
        reason: formatComparisonReason(bestNow, curr, bestNow.stats, curr ? curr.stats : null, archetype, false),
      });
    } else {
      const bestPot = [...ringCands].filter((i) => i.missingUpgrades > 0).sort((a, b) => b.maxScore - a.maxScore)[0];
      if (bestPot && bestPot.maxScore > curr.maxScore + 2.5) {
        suggestions.push({
          kind: 'upgrade-candidate',
          slot: targetSlot,
          candidate: bestPot,
          current: curr,
          delta: Math.round((bestPot.maxScore - curr.maxScore) * 10) / 10,
          reason: formatComparisonReason(bestPot, curr, bestPot.maxStats, curr.maxStats, archetype, true),
        });
      }
    }
  }

  // 3. Compare backpack weapons against active Action Bar weapons
  const weaponLabels = { 'weapon:melee': 'Melee weapon', 'weapon:wand': 'Wand / Staff', 'weapon:ranged': 'Ranged weapon' };
  for (const wSlot of ['weapon:melee', 'weapon:wand', 'weapon:ranged']) {
    const cands = allCandidates.filter((i) => i.normSlot === wSlot);
    if (!cands.length) continue;
    const sameType = actionBarWeapons.filter((w) => w.normSlot === wSlot);
    const curr = sameType.length
      ? [...sameType].sort((a, b) => b.score - a.score)[0]
      : (actionBarWeapons.length ? [...actionBarWeapons].sort((a, b) => a.score - b.score)[0] : null);
    const bestNow = [...cands].sort((a, b) => b.score - a.score)[0];
    if (!curr || bestNow.score > curr.score + 2) {
      suggestions.push({
        kind: 'equip-now',
        slot: weaponLabels[wSlot],
        source: bestNow.source || 'backpack',
        location: bestNow.location || 'Backpack',
        candidate: bestNow,
        current: curr,
        delta: Math.round((bestNow.score - (curr ? curr.score : 0)) * 10) / 10,
        reason: formatComparisonReason(bestNow, curr, bestNow.stats, curr ? curr.stats : null, archetype, false),
      });
    } else {
      const bestPot = [...cands].filter((i) => i.missingUpgrades > 0).sort((a, b) => b.maxScore - a.maxScore)[0];
      if (bestPot && bestPot.maxScore > curr.maxScore + 3) {
        suggestions.push({
          kind: 'upgrade-candidate',
          slot: weaponLabels[wSlot],
          source: bestPot.source || 'backpack',
          location: bestPot.location || 'Backpack',
          candidate: bestPot,
          current: curr,
          delta: Math.round((bestPot.maxScore - curr.maxScore) * 10) / 10,
          reason: formatComparisonReason(bestPot, curr, bestPot.maxStats, curr.maxStats, archetype, true),
        });
      }
    }
  }

  // 4. Suggest upgrading currently equipped gear / action-bar weapons with open upgrade slots
  const upgradeable = [...equipped, ...actionBarWeapons]
    .filter((i) => i.missingUpgrades > 0 && !replacedSlots.has(i.slot))
    .sort((a, b) => (b.maxScore - b.score) - (a.maxScore - a.score));

  for (const item of upgradeable.slice(0, 4)) {
    const dArmor = Math.round(item.maxStats.totalArmor - item.stats.totalArmor);
    const dDmg = Math.round((item.maxStats.weaponDamage - item.stats.weaponDamage) * 10) / 10;
    const gains = [];
    if (dDmg >= 1) gains.push('+' + dDmg + ' dmg');
    if (dArmor >= 1) gains.push('+' + dArmor + ' armor');
    gains.push(item.missingUpgrades + ' upgrade' + (item.missingUpgrades === 1 ? '' : 's') + ' open');
    suggestions.push({
      kind: 'upgrade-equipped',
      source: 'equipped',
      location: 'Equipped',
      slot: item.slot || weaponLabels[item.normSlot] || 'Action Bar',
      candidate: item,
      current: item,
      delta: Math.round((item.maxScore - item.score) * 10) / 10,
      reason: 'Currently ' + item.stats.applied + '/' + item.stats.unlocked + ' — upgrading adds ' + gains.join(' · '),
    });
  }

  const kindOrder = { 'equip-now': 0, 'upgrade-candidate': 1, 'upgrade-equipped': 2 };
  suggestions.sort((a, b) => (kindOrder[a.kind] - kindOrder[b.kind]) || (b.delta - a.delta));

  return {
    archetype,
    requestedArchetype,
    archetypeReason,
    yourGear: { equipped, actionBar },
    suggestions,
    storageSummary: storage ? {
      chestCount: (storage.chests || []).length,
      gearCount: storageGear.length,
      totalItems: storage.totalItems || 0,
      bases: storage.bases || [],
      savedAt: storage.savedAt || null,
    } : null,
  };
}

const api = { ARCHETYPES, inferArchetype, computeItemStats, scoreItem, recommendGear };
globalThis.C33E = Object.assign(globalThis.C33E || {}, api);
if (typeof module === 'object' && module.exports) module.exports = api;
})();
