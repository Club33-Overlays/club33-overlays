'use strict';
// Merges missing item IDs into packs/enshrouded/data/gameids.json and builds
// packs/enshrouded/data/itemstats.json from Nicolas Ferreira's MIT-licensed
// Enshrouded Save Editor dataset (data/items.json + data/item-stats.json).
// Usage: node tools/build_itemstats.js <path-to-nicolasferreira-data-dir>
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node tools/build_itemstats.js <nicolasferreira data folder>');
  process.exit(1);
}

const dataDir = path.join(__dirname, '..', 'packs', 'enshrouded', 'data');
const gameidsPath = path.join(dataDir, 'gameids.json');
const itemstatsPath = path.join(dataDir, 'itemstats.json');

const gameids = JSON.parse(fs.readFileSync(gameidsPath, 'utf8'));
const nfItems = JSON.parse(fs.readFileSync(path.join(dir, 'items.json'), 'utf8'));
const nfStats = JSON.parse(fs.readFileSync(path.join(dir, 'item-stats.json'), 'utf8'));

const hexOf = (id) => (Number(id) >>> 0).toString(16).padStart(8, '0');
// Placeholder stacks a fresh character starts with ("First Flameborn Reward Items"); never a real item.
const PLACEHOLDER_IDS = new Set(['72346fbc']);
const round4 = (n) => Math.round(n * 10000) / 10000;

const catIndex = new Map((gameids.cats || []).map((c, i) => [c, i]));
const rarIndex = new Map((gameids.rarities || []).map((r, i) => [r, i]));

// 1. Merge missing item IDs into gameids.json (never overwriting existing Kimikozi entries)
let addedIds = 0;
for (const [idStr, obj] of Object.entries(nfItems)) {
  const hex = hexOf(idStr);
  if (PLACEHOLDER_IDS.has(hex)) continue;
  if (gameids.items[hex]) continue;
  const name = obj.en || obj.pt || obj.debug;
  if (!name) continue;
  let ci = catIndex.get(obj.category);
  if (ci === undefined && obj.category) {
    ci = gameids.cats.length;
    gameids.cats.push(obj.category);
    catIndex.set(obj.category, ci);
  }
  const ri = rarIndex.has(obj.rarity) ? rarIndex.get(obj.rarity) : 0;
  gameids.items[hex] = [name, ci ?? 0, ri];
  addedIds++;
}
gameids.credits = "Item and skill-tree ids from Kimikozi's Enshrouded Save Editor reference data (MIT) and Enshrouded Save Editor by Nicolas Ferreira (MIT). Game data belongs to Keen Games.";
fs.writeFileSync(gameidsPath, JSON.stringify(gameids));

// 2. Build compact English itemstats.json
const NIVEL_DO_ITEM = 2298204525;
const CLASS_CODE = { Warrior: 'W', Ranger: 'R', Mage: 'M' };
const SLOT_MAP = {
  Armour_Head: 'helmet',
  Armour_UpperBody: 'chest',
  Armour_Arms: 'hands',
  Armour_LowerBody: 'legs',
  Armour_Feet: 'boots',
  Armour_Ring: 'ring',
  Shield: 'shield',
  Glider: 'glider',
  HookShot: 'hook',
  Backpack: 'backpack',
  MeleeWeapon: 'weapon:melee',
  MidRangeWeapon: 'weapon:wand',
  RangeWeapon: 'weapon:ranged',
  Tool: 'tool',
  Spell: 'spell',
  Arrow: 'ammo',
  Consumable: 'consumable',
};
const GEAR_SLOTS = new Set([
  'helmet', 'chest', 'hands', 'legs', 'boots', 'ring',
  'shield', 'glider', 'hook', 'backpack',
  'weapon:melee', 'weapon:wand', 'weapon:ranged', 'tool',
]);

const nomes = nfStats.nomes || {};
const tiposDano = nfStats.tiposDano || {};
const usedNames = {};
const refName = (id) => {
  if (id === undefined || id === null || id === '') return null;
  const k = String(id);
  const pair = nomes[k];
  const en = pair ? (pair[1] || pair[0]) : null;
  if (en) usedNames[k] = en;
  return k;
};

const damageTypes = {};
for (const [k, textId] of Object.entries(tiposDano)) {
  const pair = nomes[String(textId)];
  damageTypes[k] = pair ? (pair[1] || pair[0]) : k;
}

const packLine = (l) => {
  const tid = refName(l.t);
  const arr = [tid, l.v, l.f || 'n'];
  if (l.s) arr.push(1);
  return arr;
};

const items = {};
let statCount = 0;

for (const [idStr, meta] of Object.entries(nfItems)) {
  const stat = (nfStats.itens || {})[idStr];
  const mappedSlot = SLOT_MAP[meta.slot] || null;
  if (!stat && !GEAR_SLOTS.has(mappedSlot)) continue;

  const hex = hexOf(idStr);
  if (PLACEHOLDER_IDS.has(hex)) continue;
  const entry = {};
  if (mappedSlot) entry.s = mappedSlot;
  if (CLASS_CODE[meta.class]) entry.c = CLASS_CODE[meta.class];
  if (rarIndex.has(meta.rarity)) entry.r = rarIndex.get(meta.rarity);
  if (meta.minLevel || meta.maxLevel) entry.lv = [meta.minLevel || 0, meta.maxLevel || 0];

  if (stat) {
    statCount++;
    if (stat.r && (stat.r.physical || stat.r.magical)) {
      entry.ar = [round4(stat.r.physical || 0), round4(stat.r.magical || 0)];
    }
    if (stat.d) {
      const dist = {};
      for (const [dk, dv] of Object.entries(stat.d.dist || {})) {
        if (dv > 0 && dv <= 1 && tiposDano[dk]) dist[dk] = round4(dv);
      }
      entry.dm = {
        m: round4(stat.d.mod ?? 1),
        v: round4(stat.d.vel ?? 1),
        ...(Object.keys(dist).length ? { d: dist } : {}),
      };
    }
    const baseAttrs = (stat.a || []).filter((l) => l.t !== NIVEL_DO_ITEM && !l.e);
    if (baseAttrs.length) entry.a = baseAttrs.map(packLine);
    if (Array.isArray(stat.p) && stat.p.length) {
      const steps = stat.p.map((step) => {
        if (!step) return null;
        const out = {};
        const lines = (step.v || []).filter((l) => !l.e);
        if (lines.length) out.v = lines.map(packLine);
        if (step.ra) {
          const fr = Object.values(step.ra)[0] || 0;
          if (fr) out.ra = [round4(fr), refName(step.rn)];
        }
        if (step.rd) {
          const dk = Object.keys(step.rd)[0];
          const fr = step.rd[dk] || 0;
          if (fr) out.rd = [round4(fr), dk, refName(step.rn ?? tiposDano[dk])];
        }
        return Object.keys(out).length ? out : null;
      });
      if (steps.some(Boolean)) entry.p = steps;
    }
  }

  items[hex] = entry;
}

const b = nfStats.balanceamento || {};
const out = {
  source: 'Enshrouded Save Editor by Nicolas Ferreira (MIT)',
  verified: false,
  credits: 'Item metadata and per-upgrade stats from Enshrouded Save Editor by Nicolas Ferreira (MIT). Game data belongs to Keen Games.',
  balancing: {
    armorOffset: b.armorSetup ? b.armorSetup.offset : 23,
    armorGradient: b.armorSetup ? b.armorSetup.gradient : 15,
    weaponSeed: b.genericWeaponSeed ?? 10,
    weaponCreep: round4(b.powerCreepWeapon ?? 0.15),
    levelCap: b.itemLevelCap ?? 55,
  },
  damageTypes,
  names: usedNames,
  items,
};

fs.writeFileSync(itemstatsPath, JSON.stringify(out));
console.log(`gameids: +${addedIds} items (total ${Object.keys(gameids.items).length})`);
console.log(`itemstats: ${Object.keys(items).length} items (${statCount} with stats), ${Object.keys(usedNames).length} stat names`);
console.log(`sizes: gameids=${fs.statSync(gameidsPath).size}B, itemstats=${fs.statSync(itemstatsPath).size}B`);
