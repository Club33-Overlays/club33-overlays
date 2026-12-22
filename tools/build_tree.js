'use strict';
// Builds packs/enshrouded/data/tree.json from the data the enshrouded.tools skill-tree page draws its tree
// from (tools/input/c33-tree-site.json, saved from https://www.enshrouded.tools/skill-tree): every node's
// game id, type, class, exact position, levels, cost and full effect text, and every link as a pair of game
// ids. Nothing is read off pictures.
// Usage: node tools/build_tree.js
const fs = require('fs');
const path = require('path');

const KIND = { ActiveSkill: 'active', PassiveSkill: 'passive', Attribute: 'attribute', Root: 'root' };
const slug = (s) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const plain = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/%%/g, '%').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const round = (v) => +v.toFixed(2);
// One value as the site shows it: 0.1 -> 10%, 3 (Duration) -> 3s. Reductions are shown as positive numbers.
function fmtVal(v, fmt) {
  const x = Math.abs(v);
  if (fmt === 'Percentage') return `${round(x * 100)}%`;
  if (fmt === 'Duration') return `${round(x)}s`;
  return String(round(x));
}
// A placeholder at every level ("5% / 10% / 15%"), or its one value for a one-level node.
function argText(a, levels) {
  if (!a || a.k === 'input') return `[${(a && a.label) || 'key'}]`;
  const base = +a.base || 0, scale = +a.scale || 0;
  if (levels <= 1 || !scale) return fmtVal(base + scale, a.fmt);
  return Array.from({ length: levels }, (_, l) => fmtVal(base + scale * (l + 1), a.fmt)).join(' / ');
}
// The site's description with its placeholders filled in.
function fillDesc(n) {
  const levels = Math.max(1, n.max || 0);
  let i = 0;
  return plain(String(n.desc || '').replace(/%k/g, () => argText((n.descArgs || [])[i++], levels)));
}
// "<b>%k</b> damage per level" -> "5% damage per level"
function fillPerLevel(n) {
  if (!n.perLevel) return undefined;
  let i = 0;
  return plain(String(n.perLevel).replace(/%k/g, () => { const a = (n.perLevelArgs || [])[i++] || {}; return a.k === 'input' ? `[${a.label}]` : fmtVal(+a.scale || +a.base || 0, a.fmt); }));
}

// Skills that add a plain stat: [stat, index of the site's number for it, condition]. Read by hand from each
// skill's text; the numbers per level come from the site data. A condition ('target', 'backstab', ...) means
// the bonus only counts when that situation is picked on the character sheet.
const EFFECTS = {
  'Mage Apprentice': [['dmg:Wand', 0], ['dmg:Staff', 0]], 'Marksman': [['dmg:Bow', 0]], 'Dagger Mastery': [['dmg:Dagger', 0]],
  "Warrior's Path": [['dmg:OneHanded', 0]], "Barbarian's Path": [['dmg:TwoHandedBlunt', 0]], 'Titan Edge': [['dmg:Greatsword', 0]],
  'Spellslinger': [['dmg:Staff', 0]], 'Wand Mastery': [['dmg:Wand', 0]], 'Vile Concoction': [['dmg:Throwable', 0]], 'Sleight of Hand': [['dmg:Unarmed', 0]],
  'Arsonist': [['dmgType:Fire', 0]], 'Dark Arts': [['dmgType:Shroud', 0]], 'Iceman': [['dmgType:Ice', 0]], 'Thunder': [['dmgType:Shock', 0]],
  'Slasher': [['meleeType:Cutting', 0]], 'Brute': [['meleeType:Blunt', 0]], 'Thrust': [['meleeType:Piercing', 0]], 'Puncture': [['rangedType:Piercing', 0]],
  'Wizard': [['crit:Wand', 0], ['crit:Staff', 0]], 'Sniper': [['crit:Bow', 0]], 'Veteran': [['crit:Melee', 0]],
  'Fatal Precision': [['crit', 0], ['critDmg', 1]],
  'Heavy Plates': [['armorPct:physical', 0]], 'Shiny Plates': [['armorPct:magical', 0]],
  'Ranger': [['attr:Dexterity', 0], ['attr:Endurance', 0], ['staminaRegen', 1]], 'Rebound': [['staminaRegenPct', 0]], 'Mana Currents': [['manaRegen', 0]],
  'Power Parry': [['parryPct', 0]], 'Inner Fires': [['shroudTime', 0]], 'Runner': [['sprintPct', 0]],
  'Shroud Resistance': [['res:Shroud', 0]], 'Fire Resistance': [['res:Fire', 0]], 'Ice Resistance': [['res:Ice', 0]], 'Shock Resistance': [['res:Shock', 0]], 'Snake Eater': [['res:Poison', 0]],
  'Bone to Ash': [['vs:Hollow', 0, 'target']], 'Cull the Herd': [['vs:Wildlife', 0, 'target']], 'Primal Force': [['vs:Vukah', 0, 'target']],
  'Counter Battery': [['vs:Ranged', 0, 'target']], "Eagle's Bane": [['vs:Flying', 0, 'target']],
  'Backstab Mastery': [['backstab', 0, 'backstab']], 'Skill Shot': [['skillshot', 0, 'skillshot']], 'Cutthroat': [['sneak', 0, 'sneak']], 'Opportunity': [['merciless', 0, 'merciless']],
};
const FLAME_SKILLS = { 'Thick Skin': 'Constitution', 'Barbarian': 'Strength', 'Graceful Stride': 'Dexterity', 'Exalted': 'Intelligence', 'Arcane Concentration': 'Spirit', 'Endurance of the Flame': 'Endurance' };
const ATTRS = ['Constitution', 'Strength', 'Dexterity', 'Intelligence', 'Spirit', 'Endurance'];
function effectsOf(s) {
  if (s.type === 'Attribute') {
    if (FLAME_SKILLS[s.name]) return [{ stat: `attr:${FLAME_SKILLS[s.name]}`, flameHalf: true }];
    if (ATTRS.includes(s.name)) return [{ stat: `attr:${s.name}`, per: [1] }];
  }
  const spec = EFFECTS[s.name];
  if (!spec) return undefined;
  const levels = Math.max(1, s.max || 0);
  return spec.map(([stat, i, when]) => {
    const a = (s.descArgs || [])[i] || {};
    const per = Array.from({ length: levels }, (_, l) => +Math.abs((+a.base || 0) + (+a.scale || 0) * (l + 1)).toFixed(4));
    return when ? { stat, per, when } : { stat, per };
  });
}

function buildTreeFromSite({ site }) {
  const names = {};
  site.nodes.forEach((s) => { names[s.name] = (names[s.name] || 0) + 1; });
  const idOf = new Map();
  const nodes = site.nodes.map((s) => {
    const sid = String(s.id);
    const id = names[s.name] > 1 ? `${slug(s.name)}-${sid}` : slug(s.name);   // repeated names (attributes, Spark) keep their game id
    idOf.set(sid, id);
    return {
      id, name: s.name, kind: KIND[s.type] || 'passive', group: s.cls,
      maxRank: Math.max(1, s.max || 0), cost: s.cost,
      x: s.x, y: s.y,
      text: fillDesc(s), perLevel: fillPerLevel(s), effects: effectsOf(s), textSource: 'enshrouded.tools',
      saveIds: [sid], url: `https://www.enshrouded.tools/skills/${s.slug}`,
    };
  });
  const edges = site.links.map(([a, b]) => [idOf.get(String(a)), idOf.get(String(b))]);
  return {
    source: 'https://www.enshrouded.tools/skill-tree',
    archetypes: archetypeSpots(),
    fetchedAt: site.fetchedAt,
    levelCap: site.levelCap,
    verified: true,
    credits: 'Skill tree layout, links, levels, costs and effect text from enshrouded.tools (fan site; Enshrouded and its assets belong to Keen Games GmbH).',
    edgeMethod: 'Links taken from the site’s own tree data (pairs of game ids), not read off the picture.',
    roots: nodes.filter((n) => n.kind === 'root').map((n) => n.id),
    totalPoints: 212,
    nodes,
    edges,
  };
}

// Where the game writes each archetype's name on the tree: the site's layout data gives an angle (0 = east,
// clockwise, screen y down) and a distance from the centre of the Spark ring (4000, 4000 in node coordinates).
// Read from enshrouded.tools/skill-tree on 2026-12-21.
const ARCHETYPES = [
  ['Survivor', 'Ranger', 225, 1800], ['Beastmaster', 'Ranger', 255, 1700], ['Ranger', 'Ranger', 285, 1850], ['Assassin', 'Ranger', 315, 1900],
  ['Trickster', 'Mage', 345, 1650], ['Wizard', 'Mage', 15, 1900], ['Healer', 'Mage', 45, 1600], ['Battlemage', 'Mage', 75, 1500],
  ['Guardian', 'Warrior', 105, 1750], ['Warrior', 'Warrior', 135, 1850], ['Barbarian', 'Warrior', 165, 2100], ['Athlete', 'Warrior', 195, 1800],
].map(([name, group, degrees, distance]) => ({ name, group, degrees, distance }));
const CENTRE = { x: 4000, y: 4000 };
function archetypeSpots() {
  return ARCHETYPES.map((a) => ({ name: a.name, group: a.group,
    x: Math.round((CENTRE.x + a.distance * Math.cos(a.degrees * Math.PI / 180)) * 10) / 10,
    y: Math.round((CENTRE.y + a.distance * Math.sin(a.degrees * Math.PI / 180)) * 10) / 10 }));
}

if (require.main === module) {
  const IN = path.join(__dirname, 'input');
  const load = (f) => JSON.parse(fs.readFileSync(path.join(IN, f), 'utf8'));
  const tree = buildTreeFromSite({ site: load('c33-tree-site.json') });
  fs.writeFileSync(path.join(__dirname, '..', 'packs', 'enshrouded', 'data', 'tree.json'), JSON.stringify(tree));
  console.log(`tree.json: ${tree.nodes.length} nodes, ${tree.edges.length} links, ${tree.roots.length} roots`);
}
module.exports = { buildTreeFromSite, fillDesc, fillPerLevel, ARCHETYPES, archetypeSpots };
