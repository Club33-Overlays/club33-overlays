'use strict';
// Adds the public-source data (tools/public/*.json) into the Enshrouded pack data.
// Run after extract_codex.js. Every entry keeps its source URL; nothing comes from game files.
const fs = require('fs');
const path = require('path');

function mergeById(base, extra) {
  const byName = new Map(base.map((x) => [x.name.toLowerCase(), x]));
  const out = [...base];
  for (const e of extra) {
    const hit = byName.get(e.name.toLowerCase());
    if (hit) {   // same node/item already known from the Codex: keep Codex fields, add the new numbers and source
      Object.assign(hit, { ...e, id: hit.id, verified: hit.verified || e.verified, source: [...new Set([...(hit.source || []), ...(e.source || [])])], detail: hit.detail || e.detail, bonuses: { ...(hit.bonuses || {}), ...(e.bonuses || {}) } });
    } else out.push(e);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function mergePublic(dataDir, publicDir) {
  const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
  const skills = mergeById(read(path.join(dataDir, 'skills.json')), read(path.join(publicDir, 'skills_1_0.json')));
  const items = mergeById(read(path.join(dataDir, 'items.json')), read(path.join(publicDir, 'armor_sets_1_0.json')));
  const meta = read(path.join(dataDir, 'meta.json'));
  meta.credits = [
    'Quests, recipes, unlocks, Flame/Altar levels, locations, NPCs, bosses and builds: The Embervale Codex (Jason), from its listed sources.',
    'Skill tree (1.0): allthings.how — every Core, Warrior, Ranger and Mage skill guides.',
    'Craftable armor sets (1.0): allthings.how — craftable armor sets and the Flame level that unlocks each one.',
  ];
  fs.writeFileSync(path.join(dataDir, 'skills.json'), JSON.stringify(skills, null, 2));
  fs.writeFileSync(path.join(dataDir, 'items.json'), JSON.stringify(items, null, 2));
  fs.writeFileSync(path.join(dataDir, 'meta.json'), JSON.stringify(meta, null, 2));
  return { skills: skills.length, items: items.length };
}

if (require.main === module) console.log(mergePublic(path.join(__dirname, '..', 'packs', 'enshrouded', 'data'), path.join(__dirname, 'public')));
module.exports = { mergePublic, mergeById };
