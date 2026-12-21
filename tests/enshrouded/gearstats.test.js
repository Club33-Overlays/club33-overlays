import { describe, it, expect } from 'vitest';
const G = require('../../packs/enshrouded/logic/gearstats.js');

const chest = {
  slug: 'radiant-paladin-chestplate', name: 'Radiant Paladin Chestplate', category: 'Armor', type: 'Chest', cls: 'Warrior', level: [30, 55],
  base: { Health: 300, Stamina: 30, 'Frost Resistance': 4 },
  armorByRarity: { Common: { physical: [78, 138], magical: [39, 69] }, Legendary: { physical: [88, 148], magical: [44, 74] } },
  perksByRarity: [
    { rarity: 'Common', name: 'Cutting Armor' },
    { rarity: 'Uncommon', name: 'Health', value: 100 },
    { rarity: 'Rare', name: 'Blood Rage', value: 1, skill: true },
    { rarity: 'Epic', name: 'Piercing Armor' },
    { rarity: 'Legendary', name: 'Veteran', value: 1, skill: true },
  ],
  url: 'https://www.enshrouded.tools/items/radiant-paladin-chestplate',
};
const ring = { slug: 'alchemists-ring', name: "Alchemist's Ring", category: 'Rings', type: 'Ring', level: [2, 2], base: { Health: 15, 'Health Regeneration': 3 },
  perksByRarity: [{ rarity: 'Common', name: 'Health', value: 20 }] };
const axe = { slug: 'abyssal-wing-axe', name: 'Abyssal Wing Axe', category: 'Weapons', type: 'Two-Handed Axe', level: [1, 55],
  weapon: { damageTypes: { Cutting: 0.5, Shroud: 0.5 }, multiplier: 1.5, speed: 0.77, parry: 0.55 }, perksByRarity: [] };

describe('one item at a rarity and level', () => {
  it('armor scales along the item level range (in-between levels estimated)', () => {
    const lo = G.itemStatsAt(chest, { rarity: 'Legendary', level: 30 });
    const hi = G.itemStatsAt(chest, { rarity: 'Legendary', level: 55 });
    const mid = G.itemStatsAt(chest, { rarity: 'Legendary', level: 42 });
    expect([lo.stats['Physical Armor'], hi.stats['Physical Armor']]).toEqual([88, 148]);
    expect(mid.stats['Physical Armor']).toBeCloseTo(88 + (148 - 88) * 12 / 25, 0);
    expect(mid.estimated).toContain('Physical Armor');
    expect(lo.estimated).not.toContain('Physical Armor');
  });
  it('a rarity bonus counts for that rarity and every higher one', () => {
    const rare = G.itemStatsAt(chest, { rarity: 'Rare', level: 55 });
    expect(rare.stats.Health).toBe(400);              // 300 base + Uncommon +100
    expect(rare.skillRanks).toEqual({ 'Blood Rage': 1 });
    expect(rare.perks).toEqual(['Cutting Armor']);     // named perks without a number
    const leg = G.itemStatsAt(chest, { rarity: 'Legendary', level: 55 });
    expect(leg.skillRanks).toEqual({ 'Blood Rage': 1, Veteran: 1 });
    expect(leg.perks).toEqual(['Cutting Armor', 'Piercing Armor']);
  });
  it('without a level it uses the top of the range and says so', () => {
    const r = G.itemStatsAt(chest, { rarity: 'Common' });
    expect(r.stats['Physical Armor']).toBe(138);
    expect(r.estimated).toContain('level');
  });
  it('weapons: damage mix, multiplier, speed and parry', () => {
    const r = G.itemStatsAt(axe, { rarity: 'Rare', level: 40 });
    expect(r.weapon).toEqual({ damageTypes: { Cutting: 0.5, Shroud: 0.5 }, multiplier: 1.5, speed: 0.77, parry: 0.55 });
  });
});

describe('your character with gear on', () => {
  const worn = [{ slot: 'chest', item: chest, rarity: 'Legendary', level: 55 }, { slot: 'ring 1', item: ring, rarity: 'Common', level: 2 }];
  it('adds up every piece', () => {
    const t = G.characterTotals(worn);
    expect(t.stats.Health).toBe(300 + 100 + 15 + 20);
    expect(t.stats['Physical Armor']).toBe(148);
    expect(t.skillRanks).toEqual({ 'Blood Rage': 1, Veteran: 1 });
  });
  it('swapping one piece shows every stat that changes, before and after', () => {
    const rows = G.swapDelta(worn, 'chest', { item: chest, rarity: 'Common', level: 55 });
    const health = rows.find((r) => r.stat === 'Health');
    expect(health).toMatchObject({ before: 435, after: 335, change: -100 });
    const veteran = rows.find((r) => r.stat === 'Veteran (skill)');
    expect(veteran).toMatchObject({ before: 1, after: 0, change: -1 });
    expect(rows.find((r) => r.stat === 'Stamina')).toBeUndefined();   // unchanged stats are left out
  });
  it('putting something into an empty slot works too', () => {
    const rows = G.swapDelta([], 'ring 2', { item: ring, rarity: 'Common', level: 2 });
    expect(rows.find((r) => r.stat === 'Health')).toMatchObject({ before: 0, after: 35, change: 35 });
  });
});

describe('finding the item for a piece you are wearing', () => {
  const gear = [
    { ...ring, slug: 'commanders-ring', name: "Commander's Ring", level: [19, 19], variant: null },
    { ...chest, slug: 'hawk-boots-crafted-level-16', name: 'Hawk Boots', variant: 'crafted', level: [16, 16] },
    { ...chest, slug: 'hawk-boots-crafted-level-21', name: 'Hawk Boots', variant: 'crafted', level: [21, 21] },
  ];
  it('matches by name, and by level when there are several versions', () => {
    expect(G.matchItem(gear, "Commander's Ring").slug).toBe('commanders-ring');
    expect(G.matchItem(gear, 'Hawk Boots', 21).slug).toBe('hawk-boots-crafted-level-21');
    expect(G.matchItem(gear, 'Hawk Boots', 17).slug).toBe('hawk-boots-crafted-level-16');
    expect(G.matchItem(gear, 'Nothing Like It')).toBeNull();
  });
});
