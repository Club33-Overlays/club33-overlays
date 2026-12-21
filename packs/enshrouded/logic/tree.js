(function () {
'use strict';
// Skill tree rules (pure): which nodes can be taken or emptied, points used, attribute totals, and placing an
// imported character's points on the tree. Allocation = { nodeId: level }. Layout and links: enshrouded.tools.
const ATTRIBUTES = ['Strength', 'Constitution', 'Dexterity', 'Endurance', 'Intelligence', 'Spirit'];
const cache = new WeakMap();

function graph(tree) {
  if (cache.has(tree)) return cache.get(tree);
  const adj = new Map(tree.nodes.map((n) => [n.id, []]));
  for (const [a, b] of tree.edges) { if (adj.has(a) && adj.has(b)) { adj.get(a).push(b); adj.get(b).push(a); } }
  cache.set(tree, adj);
  return adj;
}
const nodeOf = (tree, id) => tree.nodes.find((n) => n.id === id);
const taken = (alloc, id) => (alloc[id] || 0) > 0;

// The 12 Spark roots on the inner ring are always on (saves never list them, every real save connects back to
// them). Points count as connected when they link back to any root.
const isRoot = (tree, id) => (tree.roots || []).includes(id);
function reachable(tree, alloc) {
  const adj = graph(tree), seen = new Set(), q = [];
  for (const r of tree.roots || []) for (const m of adj.get(r) || []) if (taken(alloc, m) && !isRoot(tree, m) && !seen.has(m)) { seen.add(m); q.push(m); }
  while (q.length) for (const m of adj.get(q.shift()) || []) if (taken(alloc, m) && !isRoot(tree, m) && !seen.has(m)) { seen.add(m); q.push(m); }
  return seen;
}
const openFromStart = (tree, id) => (graph(tree).get(id) || []).some((m) => isRoot(tree, m));

function canAdd(tree, alloc, id) {
  const n = nodeOf(tree, id);
  if (!n || isRoot(tree, id) || (alloc[id] || 0) >= n.maxRank) return false;
  if (taken(alloc, id) || openFromStart(tree, id)) return true;
  return (graph(tree).get(id) || []).some((m) => taken(alloc, m));
}
function canRemove(tree, alloc, id) {
  if (!taken(alloc, id)) return false;
  if (alloc[id] > 1) return true;
  const rest = { ...alloc }; delete rest[id];
  const left = Object.keys(rest).filter((k) => taken(rest, k) && !isRoot(tree, k));
  if (!left.length) return true;
  return reachable(tree, rest).size === left.length;
}
const add = (tree, alloc, id) => (canAdd(tree, alloc, id) ? { ...alloc, [id]: (alloc[id] || 0) + 1 } : alloc);
function remove(tree, alloc, id) {
  if (!canRemove(tree, alloc, id)) return alloc;
  const out = { ...alloc, [id]: alloc[id] - 1 };
  if (!out[id]) delete out[id];
  return out;
}
function pointsUsed(tree, alloc) {
  let p = 0;
  for (const [id, r] of Object.entries(alloc)) { const n = nodeOf(tree, id); if (n && !isRoot(tree, id)) p += r * (n.cost ?? 1); }
  return p;
}
function attributeTotals(tree, alloc) {
  const out = {};
  for (const [id, r] of Object.entries(alloc)) { const n = nodeOf(tree, id); if (n && ATTRIBUTES.includes(n.name)) out[n.name] = (out[n.name] || 0) + r; }
  return out;
}

// Save files list every point by game id, and every node on the tree has its own id (attribute nodes too),
// so each point goes exactly where it is. Spark ids are skipped: the roots are always on.
function placeImported(tree, skills) {
  const bySave = new Map();
  tree.nodes.forEach((n) => (n.saveIds || []).forEach((s) => bySave.set(String(s), n)));
  const alloc = {}, unplaced = [];
  for (const s of skills || []) {
    const n = bySave.get(String(s.id));
    if (!n) { unplaced.push(String(s.id)); continue; }
    if (isRoot(tree, n.id)) continue;
    alloc[n.id] = Math.min(n.maxRank, Math.max(1, s.rank || 1));
  }
  return { alloc, estimated: [], unplaced };
}

const api = { ATTRIBUTES, graph, isRoot, reachable, canAdd, canRemove, add, remove, pointsUsed, attributeTotals, placeImported };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), { tree: api });
})();
