'use strict';
// Pulls game data out of Jason's Embervale Codex (one JSON block inside the HTML)
// and writes it as pack data files. Every entry keeps its sources and a verified flag.
// Usage: node tools/extract_codex.js <codex.html> <outDir>
const fs = require('fs');
const path = require('path');

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const byName = (a, b) => String(a.name).localeCompare(String(b.name));
const dictToList = (d) => Object.entries(d || {}).map(([name, qty]) => ({ name, qty: Number.isFinite(+qty) ? +qty : null }));
const srcOf = (x) => x.sources || (x.source ? [x.source] : []);
const okStatus = (x) => ['baseline', 'official'].includes(x.status);
const num = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(+v) ? null : +v);

function extractCodex(html) {
  const m = /<script[^>]*id="codex-data"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error('codex-data block not found');
  const d = JSON.parse(m[1]);

  const quests = (d.quests || []).map((q, order) => ({
    id: q.id, order, name: q.name, giver: q.giver || '', region: q.region || '', main: !!q.main,
    steps: Array.isArray(q.steps) ? q.steps : [], reward: q.reward || '', prereq: q.prereq || '',
    url: q.url || '', note: q.note || '', source: srcOf(q), verified: q.status === 'baseline',
  }));
  const recipes = (d.recipes || []).map((r) => ({
    id: r.id, name: r.name, station: r.station || '', yield: num(r.yield_) ?? 1, seconds: num(r.seconds),
    category: r.category || '', note: r.note || '',
    ingredients: (r.ingredients || []).map((i) => ({ name: i.name, qty: num(i.qty) })),
    source: srcOf(r), verified: r.status === 'baseline',
  }));
  const unlocks = (d.unlockRecords || []).map((u) => ({
    id: u.id, name: u.name, category: u.category || '', method: u.method || '', unlock: u.unlock || '',
    confidence: u.confidence || '', url: u.url || '', source: srcOf(u).length ? srcOf(u) : [u.url].filter(Boolean),
    verified: String(u.confidence || '').startsWith('verified 1.0'),
  }));
  const flames = (d.flames || []).map((f) => ({
    level: f.level, altars: f.altars ?? null, ingredients: dictToList(f.ingredients), note: f.note || '',
    source: srcOf(f), verified: f.status === 'baseline',
  }));
  const altars = ((d.upgradeGuide || {}).altar || []).map((a) => ({
    level: a.level, size: a.size ?? null, flame: a.flame ?? null, label: a.label || '',
    ingredients: dictToList(a.ingredients), source: srcOf(a), verified: a.status === 'baseline',
  }));
  const copy = (list) => (list || []).map((x) => ({ ...x, source: srcOf(x), verified: okStatus(x) }));
  const locations = copy(d.locations), survivors = copy(d.survivors), bosses = copy(d.bosses);
  const builds = copy(d.builds);

  // Skills: the Codex's skill list plus the skill-tree nodes named inside builds.
  const skills = copy(d.skills).map((s) => ({ ...s, bonuses: {} }));
  const items = [];
  const seenSkill = new Set(skills.map((s) => s.name)), seenItem = new Set();
  for (const b of d.builds || []) {
    for (const n of b.skills || []) {
      if (!n.n || seenSkill.has(n.n)) continue;
      seenSkill.add(n.n);
      skills.push({ id: `node-${slug(n.n)}`, name: n.n, cost: num(n.cost), detail: n.fx || '', bonuses: {},
        source: srcOf(b), verified: n.v === 'official' });
    }
    for (const g of b.gear || []) {
      if (!g.n || seenItem.has(g.n)) continue;
      seenItem.add(g.n);
      items.push({ id: `item-${slug(g.n)}`, name: g.n, slot: g.slot || '', note: g.note || '', stats: {},
        source: srcOf(b), verified: g.v === 'official' });
    }
  }

  const meta = { ...(d.meta || {}), extractedAt: new Date().toISOString(), sources: d.sources || {} };
  const sorted = (l) => [...l].sort(byName);
  return {
    quests: sorted(quests), recipes: sorted(recipes), unlocks: sorted(unlocks), flames, altars,
    locations: sorted(locations), survivors: sorted(survivors), bosses: sorted(bosses),
    skills: sorted(skills), builds: sorted(builds), items: sorted(items), meta,
  };
}

// skills and items are retired (the skill tree and gear catalog come from enshrouded.tools); quests, recipes, survivors,
// Flame and altar levels are rebuilt on top of the Codex by tools/build_world.js and tools/build_crafting.js (npm run data).
const RETIRED = new Set(['skills', 'items']);
function writeAll(data, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const [k, v] of Object.entries(data)) if (!RETIRED.has(k)) fs.writeFileSync(path.join(outDir, `${k}.json`), JSON.stringify(v, null, 2));
}

if (require.main === module) {
  const [src, out] = process.argv.slice(2);
  if (!src || !out) { console.error('usage: node tools/extract_codex.js <codex.html> <outDir>'); process.exit(2); }
  const data = extractCodex(fs.readFileSync(src, 'utf8'));
  writeAll(data, out);
  for (const [k, v] of Object.entries(data)) if (Array.isArray(v)) console.log(`${k}: ${v.length}`);
}

module.exports = { extractCodex, writeAll };
