'use strict';
// Builds packs/enshrouded/data/gameids.json (save id → name) from Kimikozi's MIT reference data
// (itemdb2.json + progress.json, https://codeberg.org/Kimikozi/enshrouded-save-editor).
// Usage: node tools/build_gameids.js <folder with itemdb2.json and progress.json>
const fs = require('fs');
const path = require('path');
const dir = process.argv[2];
if (!dir) { console.error('usage: node tools/build_gameids.js <reference folder>'); process.exit(1); }
const db = JSON.parse(fs.readFileSync(path.join(dir, 'itemdb2.json'), 'utf8'));
const tree = JSON.parse(fs.readFileSync(path.join(dir, 'progress.json'), 'utf8'));
const items = {};
for (const [hex, row] of Object.entries(db.items)) if (Array.isArray(row) && typeof row[0] === 'string' && row[0]) items[hex.toLowerCase()] = [row[0], row[1], row[2]];   // name, category index, rarity index (0 Common … 4 Legendary)
const skills = {};
for (const n of tree.nodes) if (n && n.n) skills[String(n.id)] = [n.n, n.max || 0, n.d || ''];
const out = {
  credits: 'Item and skill-tree ids from Kimikozi\'s Enshrouded Save Editor reference data (MIT). Game data belongs to Keen Games.',
  cats: db.cats, rarities: db.rars, items, skills,
};
fs.writeFileSync(path.join(__dirname, '..', 'packs', 'enshrouded', 'data', 'gameids.json'), JSON.stringify(out));
console.log(`items ${Object.keys(items).length}, skills ${Object.keys(skills).length}`);
