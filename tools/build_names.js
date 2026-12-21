// Builds packs/enshrouded/data/names.json: gem, food/potion and arrow/spell names from enshrouded.tools page
// titles, so imported guide pages can be matched against them. Input: tools/input/c33-item-names.json.
const fs = require('fs');
const path = require('path');

const KIND = { 'Weapon gems': 'gems', 'Food and potions': 'food', 'Arrows and spells': 'spells' };
const clean = (n) => String(n || '').replace(/\s+(location|recipe|stats)$/i, '').trim();

function buildNames(input) {
  const out = { source: 'https://www.enshrouded.tools', verified: true, note: 'Names from enshrouded.tools item pages.', gems: [], food: [], spells: [] };
  const seen = new Set();
  for (const it of input.items || []) {
    const kind = KIND[it.category]; const name = clean(it.name);
    if (!kind || !name || seen.has(`${kind}|${name}`)) continue;
    seen.add(`${kind}|${name}`);
    out[kind].push({ name, url: `https://www.enshrouded.tools${it.path}` });
  }
  for (const k of ['gems', 'food', 'spells']) out[k].sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

if (require.main === module) {
  const input = JSON.parse(fs.readFileSync(path.join(__dirname, 'input', 'c33-item-names.json'), 'utf8'));
  const out = buildNames(input);
  fs.writeFileSync(path.join(__dirname, '..', 'packs', 'enshrouded', 'data', 'names.json'), JSON.stringify(out));
  console.log(`names.json: ${out.gems.length} gems, ${out.food.length} food and potions, ${out.spells.length} arrows and spells`);
}
module.exports = { buildNames };
