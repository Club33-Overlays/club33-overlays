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
      text: fillDesc(s), perLevel: fillPerLevel(s), textSource: 'enshrouded.tools',
      saveIds: [sid], url: `https://www.enshrouded.tools/skills/${s.slug}`,
    };
  });
  const edges = site.links.map(([a, b]) => [idOf.get(String(a)), idOf.get(String(b))]);
  return {
    source: 'https://www.enshrouded.tools/skill-tree',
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

if (require.main === module) {
  const IN = path.join(__dirname, 'input');
  const load = (f) => JSON.parse(fs.readFileSync(path.join(IN, f), 'utf8'));
  const tree = buildTreeFromSite({ site: load('c33-tree-site.json') });
  fs.writeFileSync(path.join(__dirname, '..', 'packs', 'enshrouded', 'data', 'tree.json'), JSON.stringify(tree));
  console.log(`tree.json: ${tree.nodes.length} nodes, ${tree.edges.length} links, ${tree.roots.length} roots`);
}
module.exports = { buildTreeFromSite, fillDesc, fillPerLevel };
