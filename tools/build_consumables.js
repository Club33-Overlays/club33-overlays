// Builds packs/enshrouded/data/consumables.json: food, potions, weapon gems, spells, arrows and fishing bait from
// enshrouded.tools item pages (input: tools/input/c33-et-items.json, text lines from the in-browser crawl).
// Facts only (numbers, names, recipe, unlock, where found); the site's write-ups and the in-game text are not copied.
const fs = require('fs');
const path = require('path');
const { parseTime } = require('./build_crafting.js');

const SITE = 'https://www.enshrouded.tools';
const KIND = { 'Weapon gem': 'gem', Spells: 'spell', Arrows: 'arrow', 'Fishing bait': 'bait' };
const CLASSES = new Set(['Mage', 'Ranger', 'Warrior', 'Healer', 'Assassin', 'Battlemage', 'Barbarian', 'Athlete', 'Survivor', 'Trickster', 'Wizard', 'Beastmaster', 'Tank']);
const WORD_VALUE = new Set(['Food type', 'Damage type']);
const isValue = (t) => /^[-+]?\d[\d,.]*\s*(%|s|min|m)?$/.test(t) || /^\d+ to \d+$/.test(t) || t === 'x';
const SECTIONS = new Set(['Category', 'About', 'In-game text', 'Where to get it', 'Where to find it', 'How to craft', 'Found in chests', 'Dropped by', 'Caught while fishing', 'Used in', 'Sold by']);

function parseItem(page) {
  const L = page.lines || [];
  const name = L[5];
  const type = L[7];
  const item = { id: String(page.url).split('/').pop(), name, rarity: L[6], kind: KIND[type] || 'food', stats: [] };
  const end = L.indexOf(name, 8);
  for (let i = 8; i < (end < 0 ? L.length : end); i++) {
    const k = L[i];
    if (CLASSES.has(k) && !isValue(L[i + 1] || '')) { item.forClass = k; continue; }
    let v;
    if (WORD_VALUE.has(k)) v = L[++i];
    else { const parts = []; while (i + 1 < end && isValue(L[i + 1])) parts.push(L[++i]); v = parts.join('').replace(/^x(?=\d)/, 'x'); }
    if (k === 'Food type') item.foodType = v;
    else if (k === 'Duration') item.duration = v;
    else if (k === 'Item level') item.itemLevel = v;
    else if (k === 'Damage type') item.damageType = v;
    else if (v) item.stats.push({ stat: k, value: v });
    else (item.perks = item.perks || []).push(k);
  }
  if (type === 'Food and potion' && !item.foodType) item.kind = 'potion';

  const fi = L.indexOf('Where to find it');
  if (fi >= 0) {
    const m = /^(\d[\d,]*) in Embervale$/.exec(L[fi + 1] || '');
    const at = L.findIndex((x, i) => i > fi && /^At /.test(x));
    item.found = { places: m ? +m[1].replace(/,/g, '') : 1 };
    if (at > 0 && at < fi + 6) item.found.firstPlace = L[at].slice(3);
  }
  if (L.includes('Caught while fishing')) item.fishing = true;
  const ci = L.indexOf('Found in chests');
  if (ci >= 0) { const m = /^(\d[\d,]*) chests can roll it$/.exec(L[ci + 1] || ''); if (m) item.chests = +m[1].replace(/,/g, ''); }
  const di = L.indexOf('Dropped by');
  if (di >= 0) { const n = +L[di + 1] || 0; item.droppedBy = []; for (let k = 0; k < n; k++) item.droppedBy.push(L[di + 2 + k * 2]); }
  const gi = L.indexOf('Where to get it');
  if (gi >= 0) { item.from = []; for (let i = gi + 1; i < L.length && !SECTIONS.has(L[i]) && item.from.length < 6; i++) item.from.push(L[i]); }

  const ri = L.indexOf('How to craft');
  if (ri >= 0) {
    const r = { station: L[ri + 1] };
    let i = ri + 2;
    for (; i < L.length; i++) {
      const t = L[i];
      const needs = /^Needs (.+)$/.exec(t);
      const water = /^(\d+) water charges?$/.exec(t);
      if (needs) r.needs = needs[1].replace(/Plants and Seedlings/g, 'Plants\u0000Seedlings').split(/\s+and\s+/).map((x) => x.replace('\u0000', ' and '));
      else if (water) r.water = +water[1];
      else if (/^(Instant|\d+(?:\.\d+)?\s*(?:s|min|h)(?:\s+\d+s)?)$/.test(t)) { r.seconds = parseTime(t); i++; break; }
      else break;
    }
    r.ingredients = [];
    for (; i + 1 < L.length && /^x\d+$/.test(L[i + 1]); i += 2) r.ingredients.push({ name: L[i].replace(/ or /g, ' OR '), qty: +L[i + 1].slice(1) });
    if (L[i] === 'Makes') { const m = /^(\d+) x$/.exec(L[i + 1] || ''); r.makes = m ? +m[1] : 1; }
    item.recipe = r;
  }
  const ui = L.indexOf('Unlocks once you');
  if (ui >= 0) {
    const parts = [];
    for (let i = ui + 1; i < L.length && L[i] !== '.'; i++) parts.push(L[i]);
    item.unlock = parts.join(' ').replace(/\s+/g, ' ').trim();
  }
  if (!item.stats.length) delete item.stats;
  return item;
}

function buildConsumables(pages) {
  const items = pages.filter((p) => /\/items\/[^/]+$/.test(p.url) && p.lines && p.lines.length > 8)
    .map((p) => ({ ...parseItem(p), url: `${SITE}/items/${p.url.split('/').pop()}`, source: ['enshrouded.tools'], verified: true }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { source: SITE, note: 'Facts from enshrouded.tools item pages: numbers, recipe, unlock and where found.', items };
}

if (require.main === module) {
  const pages = JSON.parse(fs.readFileSync(path.join(__dirname, 'input', 'c33-et-items.json'), 'utf8')).items;
  const out = buildConsumables(pages);
  fs.writeFileSync(path.join(__dirname, '..', 'packs', 'enshrouded', 'data', 'consumables.json'), JSON.stringify(out, null, 1));
  const c = {}; for (const x of out.items) c[x.kind] = (c[x.kind] || 0) + 1;
  console.log(`consumables.json: ${out.items.length}`, JSON.stringify(c));
}
module.exports = { parseItem, buildConsumables };
