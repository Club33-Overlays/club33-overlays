// Builds packs/enshrouded/data/recipes.json from enshrouded.tools crafting-station pages (text lines from the
// in-browser crawl; input: tools/input/c33-et-world.json). Facts only: name, station, yield, time, tools, water,
// item level and ingredients. Recipes from the old list that the site does not show are kept as they were.
const fs = require('fs');
const path = require('path');

const SITE = 'https://www.enshrouded.tools';
const TIME = /^(Instant|\d+(?:\.\d+)?\s*(?:s|min|h)(?:\s+\d+s)?)(?:,\s*(.*))?$/;
const slug = (s) => String(s).replace(/\+/g, ' plus').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function parseTime(t) {
  if (!t || t === 'Instant') return 0;
  let s = 0;
  const h = /(\d+(?:\.\d+)?)\s*h/.exec(t); if (h) s += +h[1] * 3600;
  const m = /(\d+(?:\.\d+)?)\s*min/.exec(t); if (m) s += +m[1] * 60;
  const x = /(\d+(?:\.\d+)?)s\b/.exec(t); if (x) s += +x[1];
  return Math.round(s);
}

function parseStation(page) {
  const L = page.lines || [];
  const station = L[2];
  const out = { station, recipes: [] };
  const ai = L.indexOf('NPC crafter');
  if (ai >= 0 && L[4] && !/^(Crafting station|with)$/.test(L[4])) out.crafter = L[4];
  const start = L.indexOf('recipes') + 1;
  let cat = '';
  let cur = null;
  for (let i = start; i < L.length; i++) {
    const t = L[i];
    if (/^Unlocked at the /.test(t)) break; // recipes made at other crafters once this station stands nearby
    if (cur && L[i + 1] === 'x' && /^\d+$/.test(L[i + 2] || '')) { cur.ingredients.push({ name: t.replace(/ or /g, ' OR '), qty: +L[i + 2] }); i += 2; continue; }
    const lv = /^Lv (\d+)$/.exec(t);
    if (lv && cur) { cur.level = +lv[1]; continue; }
    const tm = TIME.exec(L[i + 1] || '');
    if (tm && t !== 'x') {
      const ym = /^(.*?) x(\d+)$/.exec(t);
      cur = { name: ym ? ym[1] : t, station, yield: ym ? +ym[2] : 1, seconds: parseTime(tm[1]), category: cat };
      const extra = tm[2] || '';
      const needs = /needs (.+?)(?:,|$)/.exec(extra);
      if (needs) cur.needs = needs[1].replace(/Plants and Seedlings/g, 'Plants\u0000Seedlings').split(/\s+and\s+/).map((x) => x.replace('\u0000', ' and ').trim()).filter(Boolean);
      const water = /(\d+) water charges?/.exec(extra);
      if (water) cur.water = +water[1];
      cur.ingredients = [];
      out.recipes.push(cur);
      i += 1; continue;
    }
    if (/^\d+$/.test(L[i + 1] || '') && L[i + 2] !== 'x') { cat = t; cur = null; i += 1; }
  }
  // The site draws the "+" of upgraded potions as an icon; such a recipe uses the plain potion as an ingredient.
  for (const r of out.recipes) if (r.ingredients.some((g) => g.name === r.name)) r.name = `${r.name} +`;
  // keep the key order stable: ingredients last
  out.recipes = out.recipes.map(({ ingredients, ...r }) => ({ ...r, ingredients }));
  return out;
}

function buildRecipes(pages, old = []) {
  const out = [];
  const seen = new Set();
  const key = (r) => `${String(r.station).toLowerCase()}|${String(r.name).toLowerCase()}`;
  const oldBy = new Map(old.map((r) => [key(r), r]));
  for (const p of pages) {
    if (!/\/crafting\/[^/]+$/.test(p.url)) continue;
    const s = parseStation(p);
    const count = {};
    for (const r of s.recipes) count[key(r)] = (count[key(r)] || 0) + 1;
    for (const r of s.recipes) {
      const many = count[key(r)] > 1;
      const k = many ? `${key(r)}|${r.level || 0}` : key(r);
      if (seen.has(k)) continue;
      seen.add(k); seen.add(key(r));
      const prev = many ? null : oldBy.get(k);
      out.push({ id: prev ? prev.id : `et-${slug(r.station)}-${slug(r.name)}${many ? `-lv${r.level || 0}` : ''}`, ...r, url: `${SITE}/crafting/${p.url.split('/').pop()}`, source: ['enshrouded.tools'], verified: true });
    }
  }
  for (const r of old) if (!seen.has(key(r))) out.push(r);
  return out;
}

if (require.main === module) {
  const file = path.join(__dirname, '..', 'packs', 'enshrouded', 'data', 'recipes.json');
  const pages = JSON.parse(fs.readFileSync(path.join(__dirname, 'input', 'c33-et-world.json'), 'utf8')).items;
  const out = buildRecipes(pages, JSON.parse(fs.readFileSync(file, 'utf8')));
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log(`recipes.json: ${out.length} (${out.filter((r) => r.verified).length} from enshrouded.tools)`);
}
module.exports = { parseStation, buildRecipes, parseTime };
