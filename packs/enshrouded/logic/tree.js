(function () {
'use strict';
// Skill tree rules (pure): which nodes can be taken or emptied, points used, attribute totals, and placing an
// imported character's points on the tree. Allocation = { nodeId: rank }.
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

// Nodes with points that connect back to the start. The start itself is open from the beginning: you never
// have to take it, its neighbours are available to everyone (checked against real saves).
function reachable(tree, alloc) {
  const adj = graph(tree), seen = new Set();
  const seeds = openNodes(tree).filter((id) => taken(alloc, id));
  const q = [...seeds]; seeds.forEach((s) => seen.add(s));
  while (q.length) for (const m of adj.get(q.shift()) || []) if (taken(alloc, m) && !seen.has(m)) { seen.add(m); q.push(m); }
  return seen;
}
// Open from the beginning: the start, its neighbours, and the ends of the ring spokes (tree.entries).
function openNodes(tree) { return [tree.start, ...(graph(tree).get(tree.start) || []), ...(tree.entries || [])]; }
const openFromStart = (tree, id) => openNodes(tree).includes(id);

function canAdd(tree, alloc, id) {
  const n = nodeOf(tree, id);
  if (!n || (alloc[id] || 0) >= n.maxRank) return false;
  if (taken(alloc, id) || openFromStart(tree, id)) return true;
  return (graph(tree).get(id) || []).some((m) => taken(alloc, m));
}
function canRemove(tree, alloc, id) {
  if (!taken(alloc, id)) return false;
  if (alloc[id] > 1) return true;
  const rest = { ...alloc }; delete rest[id];
  const left = Object.keys(rest).filter((k) => taken(rest, k));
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
  for (const [id, r] of Object.entries(alloc)) { const n = nodeOf(tree, id); if (n) p += r * (n.cost || 1); }
  return p;
}
function attributeTotals(tree, alloc) {
  const out = {};
  for (const [id, r] of Object.entries(alloc)) { const n = nodeOf(tree, id); if (n && ATTRIBUTES.includes(n.name)) out[n.name] = (out[n.name] || 0) + r; }
  return out;
}

// Shortest path (fewest nodes) from the current group to target, through any nodes.
function pathTo(tree, fromSet, target) {
  const adj = graph(tree), prev = new Map(), q = [...fromSet];
  for (const f of fromSet) prev.set(f, null);
  while (q.length) {
    const c = q.shift();
    if (c === target) { const p = []; let x = c; while (x !== null) { p.push(x); x = prev.get(x); } return p.reverse(); }
    for (const m of adj.get(c) || []) if (!prev.has(m)) { prev.set(m, c); q.push(m); }
  }
  return null;
}

// Save files list skills by id. Named nodes have their own id. Attribute nodes do too, but nothing says
// which "Strength" sits where, so those are placed where they connect your other points to the start
// (then next to what you have), and reported as estimated.
function placeImported(tree, skills) {
  const bySave = new Map();
  tree.nodes.forEach((n) => (n.saveIds || []).forEach((s) => { if (!bySave.has(s)) bySave.set(s, []); bySave.get(s).push(n); }));
  const alloc = {}, unplaced = [], attrLeft = {};
  for (const s of skills || []) {
    const ns = bySave.get(String(s.id));
    if (!ns) { unplaced.push(String(s.id)); continue; }
    if (ns.length === 1) alloc[ns[0].id] = Math.min(ns[0].maxRank, Math.max(1, s.rank || 1));
    else attrLeft[ns[0].name] = (attrLeft[ns[0].name] || 0) + 1;
  }
  const estimated = [];
  const take = (n) => { alloc[n.id] = 1; attrLeft[n.name] -= 1; estimated.push(n.id); };
  const fits = (id) => { const n = nodeOf(tree, id); return n && attrLeft[n.name] > 0 && !taken(alloc, id); };
  const attrFree = (id) => (tree.entries || []).includes(id) && fits(id);   // a spoke end you have a point for
  // 1) connect stranded points through attribute nodes you have points in
  for (let guard = 0; guard < 300; guard++) {
    const reach = reachable(tree, alloc);
    const stranded = Object.keys(alloc).filter((k) => !reach.has(k));
    if (!stranded.length) break;
    let done = false;
    for (const t of stranded) {
      const p = pathTo(tree, new Set([...reach, tree.start, ...(tree.entries || [])].filter((id) => taken(alloc, id) || id === tree.start || attrFree(id))), t);
      if (!p) continue;
      const mid = p.slice(p[0] === tree.start ? 1 : 0, -1).filter((id) => !taken(alloc, id) && id !== tree.start);
      if (mid.length && mid.every(fits)) { mid.forEach((id) => take(nodeOf(tree, id))); done = true; break; }
    }
    if (!done) break;
  }
  // 2) the rest next to what you already have
  for (let guard = 0; guard < 300; guard++) {
    const want = Object.entries(attrLeft).filter(([, c]) => c > 0);
    if (!want.length) break;
    const reach = reachable(tree, alloc);
    const cand = tree.nodes.find((n) => attrLeft[n.name] > 0 && !taken(alloc, n.id) && (openFromStart(tree, n.id) || (graph(tree).get(n.id) || []).some((m) => reach.has(m))));
    if (!cand) break;
    take(cand);
  }
  for (const [name, c] of Object.entries(attrLeft)) for (let i = 0; i < c; i++) unplaced.push(name);
  return { alloc, estimated, unplaced };
}

const api = { ATTRIBUTES, graph, reachable, canAdd, canRemove, add, remove, pointsUsed, attributeTotals, placeImported };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), { tree: api });
})();
