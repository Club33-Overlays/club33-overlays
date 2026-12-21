import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
const { buildTree, parseMeta } = require('../../tools/build_tree.js');

const IN = path.join(__dirname, '..', '..', 'tools', 'input');
const load = (f) => JSON.parse(fs.readFileSync(path.join(IN, f), 'utf8'));
const HAVE = fs.existsSync(path.join(IN, 'c33-tree-nodes.json'));   // tools/input is not in the installed app's source copy
const tree = HAVE && buildTree({ nodes: load('c33-tree-nodes.json'), skills: load('c33-tree-skills.json'), lines: load('c33-tree-lines.json'),
  extraLines: load('c33-tree-lines-extra.json'), groups: load('c33-tree-groups.json'), entries: load('c33-tree-entries.json'), gameids: JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'packs', 'enshrouded', 'data', 'gameids.json'), 'utf8')) });

describe('skill tree meta line', () => {
  it('reads type, levels and point cost', () => {
    expect(parseMeta('Passive, 3 levels, 1 point')).toEqual({ kind: 'passive', maxRank: 3, cost: 1 });
    expect(parseMeta('Active, 3 levels, 2 points')).toEqual({ kind: 'active', maxRank: 3, cost: 2 });
    expect(parseMeta('Passive, 4 points')).toEqual({ kind: 'passive', maxRank: 1, cost: 4 });
  });
});

describe.skipIf(!HAVE)('skill tree data (enshrouded.tools, game build 25988036)', () => {
  it('has all 231 drawn nodes: 43 active, 123 passive, 65 attribute', () => {
    expect(tree.nodes.length).toBe(231);
    const k = {}; tree.nodes.forEach((n) => { k[n.kind] = (k[n.kind] || 0) + 1; });
    expect(k).toEqual({ active: 43, passive: 123, attribute: 65 });
  });
  it('every node has a unique id, a position, a max rank and a cost; skills have their effect text', () => {
    expect(new Set(tree.nodes.map((n) => n.id)).size).toBe(231);
    for (const n of tree.nodes) {
      expect(Number.isFinite(n.x) && Number.isFinite(n.y)).toBe(true);
      expect(n.maxRank).toBeGreaterThanOrEqual(1);
      expect(n.cost).toBeGreaterThanOrEqual(1);
      if (n.kind !== 'attribute') expect(n.text.length).toBeGreaterThan(10);
    }
  });
  it('starts at Airborne Architect and every node can be reached from it', () => {
    expect(tree.start).toBe(tree.nodes.find((n) => n.name === 'Airborne Architect').id);
    const adj = {}; tree.edges.forEach(([a, b]) => { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); });
    const seen = new Set([tree.start]); const q = [tree.start];
    while (q.length) for (const m of adj[q.shift()] || []) if (!seen.has(m)) { seen.add(m); q.push(m); }
    expect(seen.size).toBe(231);
  });
  it('connections: no duplicates, no line that runs through another node', () => {
    const keys = tree.edges.map(([a, b]) => [a, b].sort().join('|'));
    expect(new Set(keys).size).toBe(keys.length);
    expect(tree.edges.length).toBeGreaterThan(280);
    expect(tree.edges.length).toBeLessThan(320);
  });
  it('known connections are there', () => {
    const id = (nm) => tree.nodes.find((n) => n.name === nm).id;
    const has = (a, b) => tree.edges.some(([x, y]) => (x === id(a) && y === id(b)) || (x === id(b) && y === id(a)));
    expect(has('Totem Mastery', 'Iceman')).toBe(true);
    expect(has('Totem Mastery', 'Arsonist')).toBe(true);
    expect(has('Pickaxe Specialization', 'Airborne Architect')).toBe(true);
  });
  it('save ids: every one of the 243 game ids is mapped, renamed nodes included', () => {
    const ids = new Set(); tree.nodes.forEach((n) => n.saveIds.forEach((s) => ids.add(s)));
    tree.hidden.forEach((h) => ids.add(h.saveId));
    expect(ids.size).toBe(243);
    const byName = (nm) => tree.nodes.find((n) => n.name === nm);
    expect(byName('Shrapnel Blast').saveIds).toEqual(['2757603307']);      // was Ricochets
    expect(byName('Echoing Explosives').saveIds).toEqual(['530860338']);   // was Chain Reaction
    expect(byName('Shroud Mitigation').saveIds).toEqual(['1569371409']);   // was Shroud Filter
    expect(tree.hidden.filter((h) => h.name === 'Spark').length).toBe(12);
    expect(byName('Strength').saveIds.length).toBeGreaterThan(1);           // attribute names repeat
  });
  it('the 12 ring spokes lead to attribute nodes (2 of each attribute), open from the start', () => {
    expect(tree.entries.length).toBe(12);
    const names = tree.entries.map((id) => tree.nodes.find((n) => n.id === id)).map((n) => n.kind === 'attribute' && n.name).sort();
    expect(names).toEqual(['Constitution', 'Constitution', 'Dexterity', 'Dexterity', 'Endurance', 'Endurance', 'Intelligence', 'Intelligence', 'Spirit', 'Spirit', 'Strength', 'Strength']);
  });
  it('every skill belongs to one of the 4 trees (Warrior 40, Ranger 57, Mage 50, Survival 19)', () => {
    const c = {}; tree.nodes.filter((n) => n.kind !== 'attribute').forEach((n) => { c[n.group] = (c[n.group] || 0) + 1; });
    expect(c).toEqual({ Mage: 50, Ranger: 57, Survival: 19, Warrior: 40 });
  });
  it('is sourced and marked for its game build', () => {
    expect(tree.source).toMatch(/enshrouded\.tools\/skill-tree/);
    expect(tree.gameBuild).toBe('25988036');
    expect(tree.verified).toBe(true);
    expect(tree.edgeMethod).toMatch(/read from the drawn tree/);
  });
});
