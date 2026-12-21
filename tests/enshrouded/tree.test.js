import { describe, it, expect } from 'vitest';
const T = require('../../packs/enshrouded/logic/tree.js');

// Small tree, two always-on roots:   R1 - a - b - c          (a has 3 levels; c costs 2)
//                                          \
//                                           STR1 - d
//                                     R2 - STR2 - e
const tiny = {
  roots: ['R1', 'R2'],
  nodes: [
    { id: 'R1', name: 'Spark', kind: 'root', maxRank: 1, cost: 0, saveIds: ['1'] },
    { id: 'R2', name: 'Spark', kind: 'root', maxRank: 1, cost: 0, saveIds: ['2'] },
    { id: 'a', name: 'A', kind: 'passive', maxRank: 3, cost: 1, saveIds: ['101'] },
    { id: 'b', name: 'B', kind: 'passive', maxRank: 1, cost: 1, saveIds: ['102'] },
    { id: 'c', name: 'C', kind: 'active', maxRank: 1, cost: 2, saveIds: ['103'] },
    { id: 'd', name: 'D', kind: 'passive', maxRank: 1, cost: 1, saveIds: ['104'] },
    { id: 'e', name: 'E', kind: 'passive', maxRank: 1, cost: 1, saveIds: ['105'] },
    { id: 'str1', name: 'Strength', kind: 'attribute', maxRank: 1, cost: 1, saveIds: ['201'] },
    { id: 'str2', name: 'Strength', kind: 'attribute', maxRank: 1, cost: 1, saveIds: ['202'] },
  ],
  edges: [['R1', 'a'], ['a', 'b'], ['b', 'c'], ['a', 'str1'], ['str1', 'd'], ['R2', 'str2'], ['str2', 'e']],
};

describe('taking and removing points', () => {
  it('the Spark roots are always on: their neighbours are open, the roots themselves take no points', () => {
    expect(T.canAdd(tiny, {}, 'R1')).toBe(false);
    expect(T.canAdd(tiny, {}, 'a')).toBe(true);
    expect(T.canAdd(tiny, {}, 'str2')).toBe(true);
    expect(T.canAdd(tiny, {}, 'b')).toBe(false);
    expect(T.canAdd(tiny, { a: 1 }, 'b')).toBe(true);
  });
  it('points connect back through any root', () => {
    expect([...T.reachable(tiny, { a: 1, b: 1, str2: 1, e: 1 })].sort()).toEqual(['a', 'b', 'e', 'str2']);
    expect(T.canRemove(tiny, { a: 1, b: 1 }, 'a')).toBe(false);
  });
  it('levels stop at the node maximum', () => {
    expect(T.canAdd(tiny, { a: 3 }, 'a')).toBe(false);
    expect(T.add(tiny, { a: 1 }, 'a')).toEqual({ a: 2 });
  });
  it('a node can only be emptied if everything else stays connected', () => {
    expect(T.canRemove(tiny, { a: 1, b: 1 }, 'b')).toBe(true);
    expect(T.canRemove(tiny, { a: 2, b: 1 }, 'a')).toBe(true);   // just a level off
    expect(T.remove(tiny, { a: 1, b: 1 }, 'b')).toEqual({ a: 1 });
  });
  it('counts points by level and cost; roots cost nothing', () => {
    expect(T.pointsUsed(tiny, { a: 2, b: 1, c: 1 })).toBe(2 + 1 + 2);
    expect(T.pointsUsed(tiny, { R1: 1 })).toBe(0);
  });
  it('the start points are the roots', () => {
    expect(T.isRoot(tiny, 'R2')).toBe(true);
    expect(T.isRoot(tiny, 'a')).toBe(false);
  });
});

describe('placing an imported character on the tree', () => {
  it('every point goes exactly where its game id is: nothing is estimated', () => {
    const r = T.placeImported(tiny, [{ id: '101', rank: 2 }, { id: '201', rank: 1 }, { id: '104', rank: 1 }]);
    expect(r.alloc).toEqual({ a: 2, str1: 1, d: 1 });
    expect(r.estimated).toEqual([]);
    expect(r.unplaced).toEqual([]);
  });
  it('ids that are not on the tree are reported, not dropped silently; Spark ids are ignored (always on)', () => {
    const r = T.placeImported(tiny, [{ id: '1', rank: 1 }, { id: '999', rank: 1 }]);
    expect(r.alloc).toEqual({});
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
    expect(r.estimated).toEqual([]);
    expect(Object.keys(r.alloc).length).toBe(30);
    expect(T.reachable(tree, r.alloc).size).toBe(30);
  });
});

describe('the real tree', () => {
  const tree = require('../../packs/enshrouded/data/tree.json');
  it('loads, and every node is reachable from the Spark roots', () => {
    expect(tree.roots.length).toBe(12);
    const all = Object.fromEntries(tree.nodes.filter((n) => n.kind !== 'root').map((n) => [n.id, 1]));
    expect(T.reachable(tree, all).size).toBe(Object.keys(all).length);
  });
  it('attribute totals: each attribute node gives +1 of its attribute', () => {
    const str = tree.nodes.filter((n) => n.name === 'Strength').slice(0, 3);
    const alloc = Object.fromEntries(str.map((n) => [n.id, 1]));
    expect(T.attributeTotals(tree, alloc)).toMatchObject({ Strength: 3 });
  });
});
