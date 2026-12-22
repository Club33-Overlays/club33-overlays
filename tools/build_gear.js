'use strict';
// Builds packs/enshrouded/data/gear.json: every weapon, armor piece, shield and ring from enshrouded.tools (primary
// source), read from its item pages (tools/input/c33-gear-pages.json: page text in reading order).
// Usage: node tools/build_gear.js
const fs = require('fs');
const path = require('path');

const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const STOP = new Set(['How to craft', 'Found in chests', 'Other versions', 'About', 'In-game text', 'Category', 'Set', 'Block', 'Armor by rarity',
  'Perks', 'Bonus per rarity', 'Drops as', 'Where to find', 'Dropped by', 'Sold by', 'Used in', 'Upgrades', 'Upgrade costs']);
const DAMAGE = /^(Cutting|Piercing|Blunt|Fire|Ice|Frost|Shock|Lightning|Shroud|Poison|Magic|Physical|Healing|Nature)( \d+(?:\.\d+)?%)?$/;
const VALUE = /^[x+-]?\d+(?:\.\d+)?(?:%|s| ?min|m)?(?: to \d+(?:\.\d+)?)?$/;
const num = (s) => { const m = /-?\d+(?:\.\d+)?/.exec(String(s).replace(/^\+/, '')); return m ? +m[0] : null; };
const range = (s) => { const m = /(\d+(?:\.\d+)?)(?: to (\d+(?:\.\d+)?))?/.exec(s); return m ? [+m[1], m[2] ? +m[2] : +m[1]] : null; };
const isSentence = (s) => { const w = s.split(/\s+/); return w.length >= 4 && w.filter((x) => /^[a-z]/.test(x)).length / w.length >= 0.3; };

// Rarity bonuses / perks: [rarity] name [+value] [description] ...
function readPerks(L, from, fallbackRarity, skillNames) {
  const out = []; let rarity = fallbackRarity, last = null;
  for (let i = from; i < L.length && i < from + 80; i++) {
    const t = L[i];
    if (STOP.has(t)) break;
    if (/^(Item level|Upgrade tiers|Tier \d+|Level \d+)$/.test(t)) break;   // upgrade tables follow the perk list
    if (RARITIES.includes(t)) { rarity = t; last = null; continue; }
    // tool pages print the sign and the number as separate lines: "+", "12"
    if ((t === '+' || t === '-') && last && VALUE.test(L[i + 1] || '')) { const v = L[++i]; last.value = (last.value || 0) + (t === '-' ? -1 : 1) * num(v); if (/%$/.test(v)) last.unit = '%'; continue; }
    if (VALUE.test(t) && last) { last.value = (last.value || 0) + num(t); if (/%$/.test(t)) last.unit = '%'; continue; }
    if (isSentence(t)) { if (last && /skill level/i.test(t)) last.skill = true; continue; }
    last = { rarity, name: t };
    if (skillNames.has(t)) last.skill = true;
    out.push(last);
  }
  // skill perks give ranks; a skill perk without a number is +1
  for (const p of out) {
    if (p.skill && p.value == null) p.value = 1;
    if (p.unit === '%') { p.name = `${p.name} %`; delete p.unit; }
  }
  return out.map((p) => { const o = { rarity: p.rarity, name: p.name }; if (p.value != null) o.value = p.value; if (p.skill) o.skill = true; return o; });
}

function parsePage(page, tree) {
  const L = page.lines;
  const skillNames = new Set(tree.nodes.filter((n) => n.kind !== 'attribute').map((n) => n.name));
  const full = L[4], name = L[5];
  const vm = /\((crafted|drop)(?:, level \d+)?\)/i.exec(full);
  const slug = page.url.split('/').pop();
  const item = { slug, name, variant: vm ? vm[1].toLowerCase() : /-outdated$/.test(slug) ? 'outdated' : null, category: L[2], rarity: L[6], type: L[7], cls: null,
    level: [0, 0], base: {}, url: page.url };
  let i = 8;
  if (['Warrior', 'Ranger', 'Mage'].includes(L[8])) { item.cls = L[8]; i = 9; }
  let topArmor = null;
  for (; i < L.length; i++) {
    const t = L[i];
    if (t === 'Drops as' || t === name) break;
    const v = L[i + 1];
    if (t === 'Item level') { item.level = range(v); i++; continue; }
    if (t === 'Damage type') {
      const dmg = {}; let j = i + 1;
      while (j < L.length && DAMAGE.test(L[j])) { const m = DAMAGE.exec(L[j]); dmg[m[1]] = m[2] ? num(m[2]) / 100 : 1; j++; }
      (item.weapon = item.weapon || {}).damageTypes = dmg; i = j - 1; continue;
    }
    if (v !== undefined && VALUE.test(v)) {
      if (t === 'Damage multiplier') (item.weapon = item.weapon || {}).multiplier = num(v);
      else if (t === 'Attack Speed') (item.weapon = item.weapon || {}).speed = num(v);
      else if (t === 'Parry Power') (item.weapon = item.weapon || {}).parry = num(v);
      else if (t === 'Physical armor') (topArmor = topArmor || {}).physical = range(v);
      else if (t === 'Magical armor') (topArmor = topArmor || {}).magical = range(v);
      else item.base[/%$/.test(v) ? `${t} %` : t] = num(v);
      i++;
    }
    // a line with no value here is a perk name; the perk sections below say which rarity gives it
  }
  if (item.weapon) item.weapon = { damageTypes: {}, multiplier: 1, speed: null, parry: null, ...item.weapon };
  const at = (h) => L.indexOf(h);
  if (at('Set') >= 0) item.set = L[at('Set') + 1];
  if (at('Block') >= 0) item.block = num(L[at('Block') + 1]);
  if (at('Armor by rarity') >= 0) {
    item.armorByRarity = {};
    let r = null;
    for (let j = at('Armor by rarity') + 1; j < L.length && !STOP.has(L[j]); j++) {
      if (RARITIES.includes(L[j])) { r = L[j]; item.armorByRarity[r] = {}; continue; }
      const m = /^(Physical|Magical)(?: (.*))?$/.exec(L[j]);
      if (!m || !r) continue;
      const val = m[2] || L[j + 1];
      if (!m[2]) j++;
      item.armorByRarity[r][m[1].toLowerCase()] = range(val);
    }
  } else if (topArmor) item.armorByRarity = { [item.rarity]: topArmor };
  if (at('Bonus per rarity') >= 0) item.perksByRarity = readPerks(L, at('Bonus per rarity') + 1, item.rarity, skillNames);
  else if (at('Perks') >= 0) item.perksByRarity = readPerks(L, at('Perks') + 1, item.rarity, skillNames);
  else item.perksByRarity = [];
  if (at('In-game text') >= 0) item.inGameText = L[at('In-game text') + 1];
  // Fixed spots in the world: "One in Embervale" / "3 in Embervale", then "At X" or "About 80 m east of X", each with a depth note.
  if (at('Where to find it') >= 0) {
    const i0 = at('Where to find it');
    const cm = /^(One|\d+) in Embervale$/.exec(L[i0 + 1] || '');
    const found = { count: cm ? (cm[1] === 'One' ? 1 : num(cm[1])) : 0, spots: [] };
    for (let j = i0 + 1; j < L.length && !STOP.has(L[j]) && !['Perks', 'How to craft', 'Bonus per rarity', 'Found in chests', 'Dropped by', 'Caught while fishing'].includes(L[j]); j++) {
      if (/^(At |About \d)/.test(L[j])) {
        const next = L[j + 1] || '';
        const note = /^(In a|Inside|On|Under)/.test(next) ? next.split('.')[0].replace(/^./, (c) => c.toLowerCase()) : null;
        found.spots.push(note ? { where: L[j], note } : { where: L[j] });
      }
    }
    if (found.count || found.spots.length) item.found = found;
  }
  // Where it can drop: "347 chests can roll it" then "120 gold, 227 silver; 195 in the Veilwater Basin, …; 13 inside the Hollow Halls."
  if (at('Found in chests') >= 0) {
    const n = /^(\d[\d,]*) chests? can roll it$/.exec(L[at('Found in chests') + 1] || '');
    const line = L[at('Found in chests') + 2] || '';
    const ch = { total: n ? num(n[1].replace(/,/g, '')) : 0 };
    for (const m of line.matchAll(/(\d[\d,]*) (gold|silver|wooden)\b/g)) ch[m[2]] = num(m[1].replace(/,/g, ''));
    for (const m of line.matchAll(/(\d[\d,]*) in (?:the )?([^,;.]+)/g)) (ch.regions = ch.regions || {})[m[2].trim()] = num(m[1].replace(/,/g, ''));
    const hh = /(\d[\d,]*) inside the Hollow Halls/.exec(line); if (hh) ch.hollowHalls = num(hh[1].replace(/,/g, ''));
    if (ch.total) item.chests = ch;
  }
  if (at('Dropped by') >= 0) {
    item.droppedBy = [];
    for (let j = at('Dropped by') + 2; j + 1 < L.length && !STOP.has(L[j]) && !['Perks', 'How to craft', 'Bonus per rarity', 'Found in'].includes(L[j]); j += 2) item.droppedBy.push({ name: L[j], kind: L[j + 1] });
  }
  if (at('How to craft') >= 0) {
    let j = at('How to craft') + 1;
    const craft = { at: L[j++], materials: [] };
    if (/^Needs /.test(L[j] || '')) craft.needs = L[j++].replace(/^Needs /, '');
    if (/^(Instant|\d+(\.\d+)?\s*s|\d+m)/.test(L[j] || '')) j++;
    for (; j + 1 < L.length && /^x\d+$/.test(L[j + 1]); j += 2) craft.materials.push([L[j], +L[j + 1].slice(1)]);
    item.craft = craft;
  }
  // clothes with no stats at all (outfits): kept for completeness, hidden from comparisons
  if (!item.level[1] && !Object.keys(item.base).length && !item.armorByRarity && !item.perksByRarity.length && !item.weapon) item.cosmetic = true;
  return item;
}

function buildGear(pages, tree) {
  return {
    source: 'https://www.enshrouded.tools/items',
    credits: 'Weapons, armor, shields, rings, tools and gear from enshrouded.tools item pages (fan site; Enshrouded and its assets belong to Keen Games GmbH).',
    note: 'Armor between the two ends of an item level range is worked out in the app and marked estimated.',
    items: pages.map((p) => parsePage(p, tree)),
  };
}

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const pages = JSON.parse(fs.readFileSync(path.join(__dirname, 'input', 'c33-gear-pages.json'), 'utf8'));
  const tree = JSON.parse(fs.readFileSync(path.join(root, 'packs', 'enshrouded', 'data', 'tree.json'), 'utf8'));
  // tools and gear (backpacks, gliders, grappling hooks, picks, axes …) come from a second capture
  const toolsFile = path.join(__dirname, 'input', 'c33-tools-pages.json');
  const tools = fs.existsSync(toolsFile) ? JSON.parse(fs.readFileSync(toolsFile, 'utf8')).items : [];
  const g = buildGear([...pages.items, ...tools], tree);
  g.captured = pages.captured;
  fs.writeFileSync(path.join(root, 'packs', 'enshrouded', 'data', 'gear.json'), JSON.stringify(g));
  console.log(`gear.json: ${g.items.length} items`);
}
module.exports = { buildGear, parsePage };
