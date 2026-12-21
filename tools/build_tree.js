'use strict';
// Builds packs/enshrouded/data/tree.json: the full skill tree from enshrouded.tools (primary source, game build
// 25988036): node names, kinds, ranks, costs, positions and effect text read from its skill-tree page, and
// connections read from the drawn tree (canvas line sampling, see tools/input/c33-tree-lines*.json).
// Save-file ids come from gameids.json (MIT save-editor tables) so imports can place your points.
// Usage: node tools/build_tree.js
const fs = require('fs');
const path = require('path');

const ATTRIBUTES = new Set(['Strength', 'Constitution', 'Dexterity', 'Endurance', 'Intelligence', 'Spirit']);
// Renamed in the current game build (old save-editor name -> enshrouded.tools name).
const RENAMED = { Ricochets: 'Shrapnel Blast', 'Chain Reaction': 'Echoing Explosives', 'Shroud Filter': 'Shroud Mitigation' };
const LINE_SCORE = 0.75;
const RAD = { active: 77, passive: 45, attribute: 25 };

function parseMeta(meta) {
  const kind = /^active/i.test(meta) ? 'active' : 'passive';
  const lv = /(\d+) levels?/i.exec(meta);
  const pt = /(\d+) points?/i.exec(meta);
  return { kind, maxRank: lv ? +lv[1] : 1, cost: pt ? +pt[1] : 1 };
}
const slug = (s) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const norm = (s) => s.replace(/’/g, "'");

// A straight line from a to b that passes over another node is that node's two lines, not a direct one.
function passesThrough(nodes, i, j) {
  const a = nodes[i], b = nodes[j];
  const D = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / D, uy = (b.y - a.y) / D;
  return nodes.some((c, k) => {
    if (k === i || k === j) return false;
    const t = (c.x - a.x) * ux + (c.y - a.y) * uy;
    if (t <= 0 || t >= D) return false;
    return Math.abs(-(c.x - a.x) * uy + (c.y - a.y) * ux) < RAD[c.kind] * 0.9;
  });
}

function buildTree({ nodes: nodeFile, skills: skillFile, lines, extraLines, groups, entries, gameids }) {
  const groupOf = {}; for (const [g, list] of Object.entries((groups && groups.groups) || {})) for (const nm of list.split('|')) groupOf[norm(nm)] = g;
  const text = Object.fromEntries(skillFile.skills.map((s) => [norm(s.name), s]));
  const raw = nodeFile.nodes;
  // ids: name slug, numbered for repeated names (attribute nodes) in a stable order (top to bottom, left to right)
  const order = raw.map((n, i) => i).sort((p, q) => raw[p].y - raw[q].y || raw[p].x - raw[q].x);
  const seen = {}; const ids = [];
  for (const i of order) { const s = slug(raw[i].name); seen[s] = (seen[s] || 0) + 1; ids[i] = seen[s] > 1 || raw.filter((n) => slug(n.name) === s).length > 1 ? `${s}-${seen[s]}` : s; }

  const saveByName = {}; const hidden = [];
  for (const [sid, v] of Object.entries(gameids.skills)) {
    const name = norm(RENAMED[v[0]] || v[0]);
    if (name === 'Spark') { hidden.push({ saveId: sid, name: 'Spark', text: v[2], note: 'Granted by Flame levels, not drawn on the tree' }); continue; }
    (saveByName[name] = saveByName[name] || []).push(sid);
  }

  const nodes = raw.map((n, i) => {
    const name = norm(n.name);
    const t = text[name];
    const meta = t ? parseMeta(t.meta) : { kind: 'attribute', maxRank: n.max, cost: 1 };
    const kind = n.kind;   // by drawn size: active (large), passive (medium), attribute (small)
    const save = saveByName[name] || [];
    const attrText = save.length ? gameids.skills[save[0]][2].replace(/\s+/g, ' ').trim() : '';
    return {
      id: ids[i], name, kind, group: groupOf[name] || null, maxRank: n.max, cost: meta.cost, x: n.x, y: n.y,
      text: t ? t.text.split('\n\n')[0] : attrText, detail: t ? t.text : attrText,
      textSource: t ? 'enshrouded.tools' : 'save-editor (unverified)',
      saveIds: [...save].sort(),
    };
  });

  const byName = (nm) => nodes.findIndex((n) => n.name === nm);
  const edges = new Map();
  const add = (i, j, how) => { const k = [ids[i], ids[j]].sort().join('|'); if (!edges.has(k)) edges.set(k, { a: ids[i], b: ids[j], how }); };
  for (const [k, v] of Object.entries(lines.scores)) {
    if (v < LINE_SCORE) continue;
    const [i, j] = k.split('-').map(Number);
    if (!passesThrough(raw, i, j)) add(i, j, 'line');
  }
  for (const [p, q, v] of extraLines.pairs) {
    const i = byName(p), j = byName(q);
    if (i < 0 || j < 0) throw new Error(`unknown node in extra lines: ${p} / ${q}`);
    add(i, j, v === 'touching' ? 'touching' : 'line');
  }
  const start = nodes[byName('Airborne Architect')].id;
  // Ends of the 12 ring spokes: the nearest node to each spoke end read from the drawn tree.
  const entryIds = ((entries && entries.points) || []).map(([x, y]) => nodes.reduce((best, n) => (Math.hypot(n.x - x, n.y - y) < Math.hypot(best.x - x, best.y - y) ? n : best)).id);
  return {
    source: 'https://www.enshrouded.tools/skill-tree',
    gameBuild: nodeFile.gameBuildStated,
    captured: nodeFile.captured,
    verified: true,
    credits: 'Skill tree layout, ranks, costs and effect text from enshrouded.tools (fan site; Enshrouded and its assets belong to Keen Games GmbH). Save ids from MIT save-editor tables.',
    edgeMethod: 'Connections read from the drawn tree on enshrouded.tools (canvas line sampling); lines through another node removed. "touching" = nodes drawn touching (unverified).',
    start,
    entries: entryIds,
    totalPoints: 212,
    nodes,
    edges: [...edges.values()].map((e) => (e.how === 'touching' ? [e.a, e.b, 'touching'] : [e.a, e.b])),
    hidden,
  };
}

if (require.main === module) {
  const IN = path.join(__dirname, 'input');
  const load = (f) => JSON.parse(fs.readFileSync(path.join(IN, f), 'utf8'));
  const data = path.join(__dirname, '..', 'packs', 'enshrouded', 'data');
  const tree = buildTree({ nodes: load('c33-tree-nodes.json'), skills: load('c33-tree-skills.json'), lines: load('c33-tree-lines.json'),
    extraLines: load('c33-tree-lines-extra.json'), groups: load('c33-tree-groups.json'), entries: load('c33-tree-entries.json'), gameids: JSON.parse(fs.readFileSync(path.join(data, 'gameids.json'), 'utf8')) });
  fs.writeFileSync(path.join(data, 'tree.json'), JSON.stringify(tree));
  console.log(`tree.json: ${tree.nodes.length} nodes, ${tree.edges.length} connections, ${tree.hidden.length} hidden`);
}
module.exports = { buildTree, parseMeta };
