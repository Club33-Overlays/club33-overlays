import { describe, it, expect } from 'vitest';
const T = require('../../packs/enshrouded/logic/tree.js');

// Small tree (entries: none):  S - a - b - c        S = start
//                  \          (a has 3 ranks, cost 1; c costs 2)
//                   STR1 - d
//              S - STR2 - e
const tiny = {
  start: 'S',
  nodes: [
    { id: 'S', name: 'Start', kind: 'active', maxRank: 1, cost: 1, saveIds: ['100'] },
    { id: 'a', name: 'A', kind: 'passive', maxRank: 3, cost: 1, saveIds: ['101'] },
    { id: 'b', name: 'B', kind: 'passive', maxRank: 1, cost: 1, saveIds: ['102'] },
    { id: 'c', name: 'C', kind: 'active', maxRank: 1, cost: 2, saveIds: ['103'] },
    { id: 'd', name: 'D', kind: 'passive', maxRank: 1, cost: 1, saveIds: ['104'] },
    { id: 'e', name: 'E', kind: 'passive', maxRank: 1, cost: 1, saveIds: ['105'] },
    { id: 'str1', name: 'Strength', kind: 'attribute', maxRank: 1, cost: 1, saveIds: ['201', '202'] },
    { id: 'str2', name: 'Strength', kind: 'attribute', maxRank: 1, cost: 1, saveIds: ['201', '202'] },
  ],
  edges: [['S', 'a'], ['a', 'b'], ['b', 'c'], ['a', 'str1'], ['str1', 'd'], ['S', 'str2'], ['str2', 'e']],
};

describe('taking and removing points', () => {
  it('the start and its neighbours are open from the beginning (you never have to take the start); others need a taken neighbour', () => {
    expect(T.canAdd(tiny, {}, 'S')).toBe(true);
    expect(T.canAdd(tiny, {}, 'a')).toBe(true);
    expect(T.canAdd(tiny, {}, 'b')).toBe(false);
    expect(T.canAdd(tiny, { a: 1 }, 'b')).toBe(true);
  });
  it('points next to the start count as connected without the start itself', () => {
    expect([...T.reachable(tiny, { a: 1, b: 1 })].sort()).toEqual(['a', 'b']);
    expect(T.canRemove(tiny, { a: 1, b: 1 }, 'a')).toBe(false);
  });
  it('ranks stop at the node maximum', () => {
    expect(T.canAdd(tiny, { S: 1, a: 3 }, 'a')).toBe(false);
    expect(T.add(tiny, { S: 1, a: 1 }, 'a')).toEqual({ S: 1, a: 2 });
  });
  it('a node can only be emptied if everything else stays connected to the start', () => {
    const alloc = { S: 1, a: 1, b: 1 };
    expect(T.canRemove(tiny, alloc, 'a')).toBe(false);
    expect(T.canRemove(tiny, alloc, 'b')).toBe(true);
    expect(T.canRemove(tiny, { S: 1, a: 2, b: 1 }, 'a')).toBe(true);   // just a rank off
    expect(T.remove(tiny, { S: 1, a: 1, b: 1 }, 'b')).toEqual({ S: 1, a: 1 });
  });
  it('counts points by rank and cost', () => {
    expect(T.pointsUsed(tiny, { S: 1, a: 2, b: 1, c: 1 })).toBe(1 + 2 + 1 + 2);
  });
});

describe('placing an imported character on the tree', () => {
  it('named nodes go straight to their place; repeated attribute nodes are placed where they connect the rest', () => {
    const r = T.placeImported(tiny, [{ id: '101', rank: 1 }, { id: '104', rank: 1 }, { id: '201', rank: 1 }]);
    expect(r.alloc).toEqual({ a: 1, d: 1, str1: 1 });   // str1 (not str2) links d back to the start
    expect(r.estimated).toEqual(['str1']);
    expect(r.unplaced).toEqual([]);
  });
  it('a leftover attribute point goes next to what you already have', () => {
    const r = T.placeImported(tiny, [{ id: '202', rank: 1 }]);
    expect(Object.keys(r.alloc).sort()).toEqual(['str2']);
  });
  it('ids that are not on the tree are reported, not dropped silently', () => {
    const r = T.placeImported(tiny, [{ id: '100', rank: 1 }, { id: '999', rank: 1 }]);
    expect(r.unplaced).toEqual(['999']);
  });
});

describe('a real save (Avaline, level 15)', () => {
  const fs = require('fs'), path = require('path');
  const FIX = path.join(__dirname, '..', 'fixtures', 'saves', 'avaline.json');
  it.skipIf(!fs.existsSync(FIX))('every point she has connects back to the start', () => {
    const { parseCharacter } = require('../../packs/enshrouded/logic/savechar.js');
    const j = JSON.parse(fs.readFileSync(FIX, 'utf8'));
    const b = Object.fromEntries(['characterData', 'playerCharacter', 'playerKnowledge'].map((k) => [k, new Uint8Array(Buffer.from(j[k], 'base64'))]));
    const c = parseCharacter(b, require('../../packs/enshrouded/data/gameids.json'));
    const tree = require('../../packs/enshrouded/data/tree.json');
    const r = T.placeImported(tree, c.skills);
    expect(r.unplaced).toEqual([]);
    expect(T.reachable(tree, r.alloc).size).toBe(Object.keys(r.alloc).length);
  });
});

describe('the real tree', () => {
  const tree = require('../../packs/enshrouded/data/tree.json');
  it('loads, and every node is reachable from the start', () => {
    const adj = T.graph(tree);
    expect(adj.get(tree.start).length).toBeGreaterThan(0);
    expect(T.reachable(tree, Object.fromEntries(tree.nodes.map((n) => [n.id, 1]))).size).toBe(tree.nodes.length);
  });
  it('attribute totals: each attribute node gives +1 of its attribute', () => {
    const str = tree.nodes.filter((n) => n.name === 'Strength').slice(0, 3);
    const alloc = Object.fromEntries(str.map((n) => [n.id, 1]));
    expect(T.attributeTotals(tree, alloc)).toMatchObject({ Strength: 3 });
  });
});
