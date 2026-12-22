import { describe, it, expect } from 'vitest';
const F = require('../../packs/enshrouded/logic/gearfilter.js');
const gear = require('../../packs/enshrouded/data/gear.json').items;

describe('gear filters', () => {
  const staff = { name: 'Fire Staff', category: 'Weapons', type: 'Staff', cls: 'Mage', rarity: 'Rare', weapon: { damageTypes: { Fire: 1 } },
    base: { 'Mana Regeneration': 3, 'Damage against Melee enemies %': 10 }, perksByRarity: [{ rarity: 'Common', name: 'Fire Damage %', value: 10 }, { rarity: 'Rare', name: 'Health Leech %', value: 3 }] };
  it('reads every effect an item can have: element, its stats and its perks, without the % sign', () => {
    expect(F.effectsOf(staff).sort()).toEqual(['Damage against Melee enemies', 'Element: Fire', 'Fire Damage', 'Health Leech', 'Mana Regeneration']);
  });
  it('groups effects so the list is easy to read', () => {
    expect(F.groupOf('Element: Fire')).toBe('Element');
    expect(F.groupOf('Damage against Melee enemies')).toBe('Damage against');
    expect(F.groupOf('Fire Damage')).toBe('Damage');
    expect(F.groupOf('Health Leech')).toBe('Leech and regeneration');
    expect(F.groupOf('Frost Resistance')).toBe('Defence');
    expect(F.groupOf('Health')).toBe('Health, mana, stamina');
  });
  it('types come per category (Weapons ▸ Staff, Armor ▸ Head, Rings, Shields, Tools ▸ Backpacks)', () => {
    const f = F.facets(gear, {});
    const w = f.types.find((t) => t.category === 'Weapons');
    expect(w.types.map((t) => t.type)).toEqual(expect.arrayContaining(['Staff', 'Bow', 'Two-Handed Axe', 'One-Handed Axe', 'Wand', 'Daggers']));
    expect(f.types.find((t) => t.category === 'Armor').types.map((t) => t.type)).toEqual(expect.arrayContaining(['Head', 'Chest', 'Hands', 'Legs', 'Feet']));
    expect(f.types.map((t) => t.category)).toEqual(expect.arrayContaining(['Rings', 'Shields', 'Tools and gear']));
  });
  it('filters by type, then by effects (all must be there), class and rarity', () => {
    const staves = F.filter(gear, { type: 'Weapons|Staff' });
    expect(staves.length).toBeGreaterThan(20);
    expect(staves.every((g) => g.type === 'Staff')).toBe(true);
    const fire = F.filter(gear, { type: 'Weapons|Staff', effects: ['Fire Damage'] });
    expect(fire.length).toBeGreaterThan(0);
    expect(fire.length).toBeLessThan(staves.length);
    expect(fire.every((g) => F.effectsOf(g).includes('Fire Damage'))).toBe(true);
    const both = F.filter(gear, { effects: ['Fire Damage', 'Health Leech'] });
    expect(both.every((g) => F.effectsOf(g).includes('Fire Damage') && F.effectsOf(g).includes('Health Leech'))).toBe(true);
    expect(F.filter(gear, { category: 'Rings', effects: ['Health'] }).every((g) => g.category === 'Rings')).toBe(true);
    expect(F.filter(gear, { cls: 'Mage', rarity: 'Legendary' }).every((g) => g.cls === 'Mage' && g.rarity === 'Legendary')).toBe(true);
  });
  it('only offers effects the chosen type can have, with how many items have each', () => {
    const rings = F.facets(gear, { type: 'Rings|Ring' }).effects;
    expect(rings.find((e) => e.name === 'Health').count).toBeGreaterThan(0);
    expect(rings.find((e) => e.name === 'Element: Fire')).toBeUndefined();
    const daggers = F.facets(gear, { type: 'Weapons|Daggers' }).effects.map((e) => e.name);
    expect(daggers).toContain('Element: Piercing');   // bows have none: the arrow decides
  });
});
