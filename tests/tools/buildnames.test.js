import { describe, it, expect } from 'vitest';
const { buildNames } = require('../../tools/build_names.js');

describe('build_names: gem, food and spell names from enshrouded.tools page titles', () => {
  const out = buildNames({ items: [
    { category: 'Weapon gems', name: 'Gem of Bleeding location', path: '/items/gem-of-bleeding' },
    { category: 'Weapon gems', name: 'Gem of Burning', path: '/items/gem-of-burning' },
    { category: 'Food and potions', name: 'Strawberry Milkshake', path: '/items/strawberry-milkshake' },
    { category: 'Arrows and spells', name: 'Eternal Fireball III', path: '/items/eternal-fireball-iii' },
    { category: 'Food and potions', name: 'Strawberry Milkshake', path: '/items/strawberry-milkshake' },
  ] });
  it('groups names by kind, drops page-title suffixes and duplicates, keeps a link', () => {
    expect(out.gems.map((x) => x.name)).toEqual(['Gem of Bleeding', 'Gem of Burning']);
    expect(out.food).toEqual([{ name: 'Strawberry Milkshake', url: 'https://www.enshrouded.tools/items/strawberry-milkshake' }]);
    expect(out.spells[0].name).toBe('Eternal Fireball III');
    expect(out.verified).toBe(true);
  });
});
