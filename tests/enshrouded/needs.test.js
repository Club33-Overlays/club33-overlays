import { describe, it, expect } from 'vitest';
const { allNeeds } = require('../../packs/enshrouded/logic/needs.js');
const data = {
  recipes: [{ id: 'r1', name: 'Wood Acid', ingredients: [{ name: 'Resin', qty: 2 }] }],
  flames: [{ level: 2, ingredients: [{ name: 'Resin', qty: 5 }] }, { level: 3, ingredients: [{ name: 'Shroud Core', qty: 2 }] }],
  altars: [], items: [],
};
describe('allNeeds', () => {
  it('merges pinned recipes and upgrade plans with what you have', () => {
    const p = { recipes: { pinned: [{ id: 'r1', crafts: 2 }] }, upgrades: [{ itemId: 'flame', from: 1, to: 3 }], have: { Resin: 4 } };
    expect(allNeeds(data, p)).toEqual([
      { name: 'Resin', need: 9, have: 4, missing: 5, unknownQty: false },
      { name: 'Shroud Core', need: 2, have: 0, missing: 2, unknownQty: false },
    ]);
  });
  it('ignores pins that no longer exist and bad upgrade plans', () => {
    expect(allNeeds(data, { recipes: { pinned: [{ id: 'gone', crafts: 1 }] }, upgrades: [{ itemId: 'flame', from: 1, to: 9 }] })).toEqual([]);
  });
});

describe('player-entered item upgrade levels (finding 8)', () => {
  it('uses progress.itemUpgrades for an owned item', () => {
    const p = { itemUpgrades: { 'item-x': [{ level: 2, ingredients: [{ name: 'Iron Bars', qty: 4 }] }, { level: 3, ingredients: [{ name: 'Iron Bars', qty: 6 }] }] }, upgrades: [{ itemId: 'item-x', from: 1, to: 3 }] };
    expect(allNeeds({ ...data, items: [{ id: 'item-x', name: 'Sword' }] }, p)).toEqual([{ name: 'Iron Bars', need: 10, have: 0, missing: 10, unknownQty: false }]);
  });
});
