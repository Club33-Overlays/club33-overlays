'use strict';
// Finds game packs: every folder in packs/ with a valid pack.json. Bad packs are skipped, never fatal.
const fs = require('fs');
const path = require('path');

function loadPacks(dir, log = () => {}) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, name, 'pack.json');
    if (!fs.existsSync(file)) continue;
    try {
      const p = JSON.parse(fs.readFileSync(file, 'utf8'));
      const missing = ['id', 'name', 'version'].filter((k) => !p[k]);
      if (!Array.isArray(p.panels)) missing.push('panels');
      if (!Array.isArray(p.tools)) missing.push('tools');
      if (missing.length) { log(`pack ${name} skipped: missing ${missing.join(', ')}`); continue; }
      out.push({ ...p, dir: path.join(dir, name) });
    } catch (e) {
      log(`pack ${name} skipped: ${e.message}`);
    }
  }
  return out;
}
module.exports = { loadPacks };
