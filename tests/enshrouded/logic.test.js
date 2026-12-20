import { describe, it, expect } from 'vitest';
const { stillNeeded, mergeNeeds } = require('../../packs/enshrouded/logic/recipes.js');
const { upgradeCost } = require('../../packs/enshrouded/logic/upgrades.js');
const { compareItems } = require('../../packs/enshrouded/logic/compare.js');
const { buildTotals, encodeBuild, decodeBuild } = require('../../packs/enshrouded/logic/builds.js');
const { buildIndex, search } = require('../../packs/enshrouded/logic/search.js');
const altars = require('../../packs/enshrouded/data/altars.json');

const acid = { id: 'r-1', name: 'Wood Acid', ingredients: [{ name: 'Any wood', qty: 15 }, { name: 'Any dirt', qty: 3 }] };

describe('stillNeeded', () => {
  it('multiplies by crafts and subtracts what you have', () => {
    expect(stillNeeded(acid, 3, { 'Any wood': 20 })).toEqual([
      { name: 'Any wood', need: 45, have: 20, missing: 25, unknownQty: false },
      { name: 'Any dirt', need: 9, have: 0, missing: 9, unknownQty: false },
    ]);
  });
  it('treats missing qty as 1 and flags it', () => {
    const r = stillNeeded({ ingredients: [{ name: 'Goo', qty: null }] }, 2, {});
    expect(r[0]).toEqual({ name: 'Goo', need: 2, have: 0, missing: 2, unknownQty: true });
  });
  it('never reports negative missing', () => {
    expect(stillNeeded(acid, 1, { 'Any dirt': 50 })[1].missing).toBe(0);
  });
});

describe('mergeNeeds', () => {
  it('sums the same material across lists', () => {
    const a = stillNeeded(acid, 1, { 'Any wood': 5 });
    const b = stillNeeded({ ingredients: [{ name: 'Any wood', qty: 10 }] }, 1, { 'Any wood': 5 });
    const m = mergeNeeds([a, b]);
    expect(m.find((x) => x.name === 'Any wood')).toEqual({ name: 'Any wood', need: 25, have: 5, missing: 20, unknownQty: false });
  });
});

describe('upgradeCost', () => {
  it('sums levels from+1..to using real altar data', () => {
    expect(upgradeCost(altars, 1, 3)).toEqual([{ name: 'Shroud Core', qty: 6 }]);
  });
  it('rejects going down or missing levels', () => {
    expect(() => upgradeCost(altars, 3, 1)).toThrow();
    expect(() => upgradeCost(altars, 1, 9)).toThrow();
  });
});

describe('compareItems', () => {
  it('diffs the union of stats and treats weight as lower-is-better', () => {
    const r = compareItems({ stats: { damage: 10, weight: 5 } }, { stats: { damage: 12, armor: 3, weight: 7 } });
    expect(r).toEqual([
      { stat: 'armor', a: 0, b: 3, diff: 3, better: 'b' },
      { stat: 'damage', a: 10, b: 12, diff: 2, better: 'b' },
      { stat: 'weight', a: 5, b: 7, diff: 2, better: 'a' },
    ]);
  });
  it('marks equal stats same', () => {
    expect(compareItems({ stats: { x: 1 } }, { stats: { x: 1 } })[0].better).toBe('same');
  });
});

describe('builds', () => {
  const build = { name: 'Mage', nodes: [{ bonuses: { mana: 10 } }, { bonuses: { mana: 5, dmg: 3 } }], gear: [{ stats: { dmg: 2 } }, {}] };
  it('totals listed bonuses', () => {
    expect(buildTotals(build)).toEqual({ mana: 15, dmg: 5 });
  });
  it('round-trips a share code', () => {
    const code = encodeBuild(build);
    expect(code.startsWith('C33E1:')).toBe(true);
    expect(decodeBuild(code)).toEqual(build);
  });
  it('rejects bad codes', () => {
    expect(() => decodeBuild('hello')).toThrow('not a Club 33 build code');
    expect(() => decodeBuild('C33E1:@@@')).toThrow('not a Club 33 build code');
  });
});

describe('search', () => {
  const index = buildIndex({
    recipes: [{ id: 'r1', name: 'Hardwood Acid' }, { id: 'r2', name: 'Wood Acid' }],
    quests: [{ id: 'q1', name: 'The Woodcutter' }], items: [], locations: [], unlocks: [],
  });
  it('ranks prefix matches above substring matches, case-insensitive', () => {
    const r = search(index, 'WOOD');
    expect(r.map((x) => x.name)).toEqual(['Wood Acid', 'The Woodcutter', 'Hardwood Acid']);
    expect(r[0]).toMatchObject({ kind: 'recipe', id: 'r2' });
  });
  it('returns nothing for blank queries and respects limit', () => {
    expect(search(index, '  ')).toEqual([]);
    expect(search(index, 'a', 1)).toHaveLength(1);
  });
});

describe('review fixes: logic', () => {
  it('build totals leave out item level (it is not a bonus)', () => {
    expect(buildTotals({ nodes: [], gear: [{ stats: { 'item level': 45, 'physical armor': 559 } }] })).toEqual({ 'physical armor': 559 });
  });
});
