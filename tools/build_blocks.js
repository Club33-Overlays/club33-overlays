'use strict';
// Builds packs/enshrouded/data/blocks.json: the public 1.0 block list (tools/public/building_blocks_1_0.json)
// + each block's save id from Kimikozi's item DB, so imports can tick the blocks a character has found.
// The game's own internal name says "_REWARD" (found in the world) or "_CRAFTING"; that wins over the wikis.
// Usage: node tools/build_blocks.js <folder with itemdb2.json>
const fs = require('fs');
const path = require('path');
const db = JSON.parse(fs.readFileSync(path.join(process.argv[2], 'itemdb2.json'), 'utf8'));
const pub = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'building_blocks_1_0.json'), 'utf8'));
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const byName = new Map();
for (const [hex, row] of Object.entries(db.items)) {
  if (!/^_?Block_|Overgrowth|Ivy|Rose|Wisteria|Mycelium/i.test(row[7] || '')) continue;
  const k = norm(row[0]);
  if (!byName.has(k)) byName.set(k, []);
  byName.get(k).push({ hex, internal: row[7] });
}
let matched = 0; const disagree = [];
const blocks = pub.blocks.map((b, i) => {
  const hits = byName.get(norm(b.name)) || byName.get(norm(`${b.name} Block`)) || [];
  const out = { id: `block-${norm(b.name)}`, ...b, gameIds: hits.map((h) => h.hex), verified: false };
  if (hits.length) matched++;
  const game = hits.some((h) => /_REWARD/i.test(h.internal)) ? 'find' : hits.some((h) => /_CRAFTING/i.test(h.internal)) ? 'material' : null;
  if (game && b.unlock !== 'unknown' && game !== b.unlock) { disagree.push(`${b.name}: wiki ${b.unlock}, game ${game}`); out.note = `Wikis say it unlocks from ${b.where}; the game's own data marks it as found in the world. Unverified.`; out.unlock = game; }
  if (game && b.unlock === 'unknown') out.unlock = game;
  if (game) out.gameSays = game;
  return out;
});
fs.writeFileSync(path.join(__dirname, '..', 'packs', 'enshrouded', 'data', 'blocks.json'), JSON.stringify({ meta: pub.meta, blocks }, null, 1));
console.log(`blocks ${blocks.length}, with save id ${matched}`);
if (disagree.length) console.log('wiki vs game:', disagree.join('; '));
console.log('no save id:', blocks.filter((b) => !b.gameIds.length).map((b) => b.name).join(', '));
