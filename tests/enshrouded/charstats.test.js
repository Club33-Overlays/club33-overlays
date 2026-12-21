import { describe, it, expect } from 'vitest';
const C = require('../../packs/enshrouded/logic/charstats.js');

// A tiny tree with the effects the sheet reads.
const tree = {
  roots: [],
  nodes: [
    { id: 'con', name: 'Constitution', kind: 'attribute', maxRank: 1, cost: 1, effects: [{ stat: 'attr:Constitution', per: [1] }] },
    { id: 'con2', name: 'Constitution', kind: 'attribute', maxRank: 1, cost: 1, effects: [{ stat: 'attr:Constitution', per: [1] }] },
    { id: 'str', name: 'Strength', kind: 'attribute', maxRank: 1, cost: 1, effects: [{ stat: 'attr:Strength', per: [1] }] },
    { id: 'thick', name: 'Thick Skin', kind: 'attribute', maxRank: 1, cost: 5, effects: [{ stat: 'attr:Constitution', flameHalf: true }] },
    { id: 'titan', name: 'Titan Edge', kind: 'passive', maxRank: 3, cost: 1, effects: [{ stat: 'dmg:Greatsword', per: [0.05, 0.1, 0.15] }] },
    { id: 'slash', name: 'Slasher', kind: 'passive', maxRank: 3, cost: 1, effects: [{ stat: 'meleeType:Cutting', per: [0.1, 0.2, 0.3] }] },
    { id: 'fatal', name: 'Fatal Precision', kind: 'passive', maxRank: 3, cost: 1, effects: [{ stat: 'crit', per: [0.01, 0.02, 0.03] }, { stat: 'critDmg', per: [0.05, 0.1, 0.15] }] },
    { id: 'heavyp', name: 'Heavy Plates', kind: 'passive', maxRank: 3, cost: 1, effects: [{ stat: 'armorPct:physical', per: [0.04, 0.08, 0.12] }] },
    { id: 'bone', name: 'Bone to Ash', kind: 'passive', maxRank: 3, cost: 1, effects: [{ stat: 'vs:Hollow', per: [0.05, 0.1, 0.15], when: 'target' }] },
  ],
  edges: [],
};
const greatsword = { slug: 'gs', name: 'Test Greatsword', category: 'Weapons', type: 'Two-Handed Greatsword', rarity: 'Legendary', level: [1, 55],
  weapon: { damageTypes: { Cutting: 0.5, Shroud: 0.5 }, multiplier: 1.5, speed: 0.77, parry: 0.7 }, base: {}, perksByRarity: [
    { rarity: 'Common', name: 'Cutting Damage %', value: 10 }, { rarity: 'Uncommon', name: 'Critical Strike Chance %', value: 7 }] };
const chest = { slug: 'ch', name: 'Test Chest', category: 'Armor', type: 'Chest', rarity: 'Rare', level: [46, 46], base: { Health: 100 },
  armorByRarity: { Rare: { physical: [80, 80], magical: [40, 40] } }, perksByRarity: [{ rarity: 'Rare', name: 'Titan Edge', value: 1, skill: true }] };
const damage = { curve: { 1: 0.1148, 46: 0.856, 55: 1 }, weapons: { gs: { type: 'Two-Handed Greatsword', from: [1, 16], to: [55, 138] } } };
const hollow = { name: 'Hollow', faction: 'Hollow', taken: { Cutting: 1, Shroud: 0.5, Blunt: 1.5 } };

describe('attributes and vitals', () => {
  it('counts attribute nodes, the Flame (level − 1 to each) and Flame skills', () => {
    const s = C.sheet({ tree, alloc: { con: 1, con2: 1, str: 1, thick: 1 }, flame: 9 });
    expect(s.attributes.Constitution).toEqual({ total: 2 + 8 + 5, tree: 2, flame: 8, flameSkill: 5 });
    expect(s.attributes.Strength.total).toBe(1 + 8);
    expect(s.attributes.Dexterity.total).toBe(8);
  });
  it('Health, Mana and Stamina: 100 base plus 50 / 20 / 10 per point, plus gear', () => {
    const s = C.sheet({ tree, alloc: { con: 1 }, flame: 1, worn: [{ slot: 'chest', item: chest, rarity: 'Rare', level: 46 }] });
    expect(s.vitals.health.value).toBe(100 + 50 + 100);
    expect(s.vitals.mana.value).toBe(100);
    expect(s.vitals.stamina.value).toBe(100);
  });
  it('armor from gear, raised by Heavy Plates; blocks 1 per point up to 60% of a hit', () => {
    const s = C.sheet({ tree, alloc: { heavyp: 2 }, flame: 1, worn: [{ slot: 'chest', item: chest, rarity: 'Rare', level: 46 }] });
    expect(s.armor.physical).toBe(Math.round(80 * 1.08));
    expect(s.armor.magical).toBe(40);
    expect(C.blocked(s.armor.physical, 100)).toBe(60);
    expect(C.blocked(s.armor.physical, 1000)).toBe(86);
  });
});

describe('the weapon in hand', () => {
  const held = { item: greatsword, rarity: 'Legendary', level: 46 };
  it('shown damage is the game number for that item level', () => {
    const s = C.sheet({ tree, alloc: {}, flame: 1, held, damage });
    expect(s.weapon.shown).toEqual({ value: 118, exact: true });
  });
  it('adds attribute, skill and gear % bonuses per damage type, then crit', () => {
    const s = C.sheet({ tree, alloc: { str: 1, titan: 3, slash: 1, fatal: 3 }, flame: 1, held, damage,
      worn: [{ slot: 'chest', item: chest, rarity: 'Rare', level: 46 }] });
    // Strength 1 = +5% melee; Titan Edge 3 (+ chest +1 = level 4, beyond the tree max) — the tree gives 15%, the 4th level extrapolates to 20%
    const general = 0.05 + 0.2;
    const cut = 118 * 0.5 * (1 + general + 0.1 + 0.1);   // + Slasher 10% + weapon's Cutting Damage 10%
    const shroud = 118 * 0.5 * (1 + general);
    expect(s.weapon.hit.byType.Cutting).toBeCloseTo(cut, 5);
    expect(s.weapon.hit.byType.Shroud).toBeCloseTo(shroud, 5);
    expect(s.weapon.hit.total).toBeCloseTo(cut + shroud, 5);
    expect(s.weapon.crit.chance).toBeCloseTo(0.10 + 0.03 + 0.07, 5);
    expect(s.weapon.crit.multiplier).toBeCloseTo(1 + 0.8 + 0.15, 5);
    const expected = (cut + shroud) * (1 + s.weapon.crit.chance * (s.weapon.crit.multiplier - 1));
    expect(s.weapon.expected).toBeCloseTo(expected, 5);
    expect(s.weapon.dps).toBeCloseTo(expected / 0.77, 5);
    expect(s.notes.join(' ')).toMatch(/Titan Edge.*beyond/);
  });
  it('against an enemy: each damage type times what the enemy takes; faction skills count only then', () => {
    const s = C.sheet({ tree, alloc: { bone: 3 }, flame: 1, held, damage, target: hollow });
    const cut = 59 * 1 * (1 + 0.15 + 0.1), shroud = 59 * 0.5 * 1.15;   // the greatsword's own +10% Cutting counts too
    expect(s.weapon.vsTarget.total).toBeCloseTo(cut + shroud, 5);
    const none = C.sheet({ tree, alloc: { bone: 3 }, flame: 1, held, damage });
    expect(none.weapon.hit.total).toBeCloseTo(118 + 59 * 0.1, 5);   // no target: Bone to Ash doesn't count
  });
  it('a weapon wikily lacks takes its type’s range when the whole type shares one, marked estimated', () => {
    const s = C.sheet({ tree, alloc: {}, flame: 1, held: { item: { ...greatsword, slug: 'other' }, rarity: 'Legendary', level: 46 }, damage });
    expect(s.weapon.shown).toEqual({ value: 118, exact: false });
    expect(s.notes.join(' ')).toMatch(/Two-Handed Greatsword/);
  });
  it('a weapon with no published damage still shows its multiplier, speed and split, and says so', () => {
    const odd = { ...greatsword, slug: 'unknown', type: 'Throwable' };
    const s = C.sheet({ tree, alloc: {}, flame: 1, held: { item: odd, rarity: 'Legendary', level: 46 }, damage });
    expect(s.weapon.shown).toBeNull();
    expect(s.weapon.speed).toBe(0.77);
    expect(s.notes.join(' ')).toMatch(/no published damage/i);
  });
});

describe('food buffs', () => {
  const stew = { name: 'Beef Stew', kind: 'food', duration: '50 min', stats: [{ stat: 'Health', value: '240' }, { stat: 'Health Regeneration', value: '12' }, { stat: 'Frost Resistance', value: '2' }] };
  const fish = { name: 'Fish Tacos', kind: 'food', duration: '30 min', stats: [{ stat: 'Melee Damage', value: '12%' }, { stat: 'Stamina', value: '60' }, { stat: 'Damage against Hollow', value: '10%' }] };
  const potion = { name: 'Health Potion', kind: 'potion', stats: [{ stat: 'Health', value: '200' }] };
  it('adds Health, Mana and Stamina from up to three foods; potions are instant and do not count', () => {
    const s = C.sheet({ tree, alloc: {}, flame: 1, food: [stew, fish, potion] });
    expect(s.vitals.health.value).toBe(100 + 240);
    expect(s.vitals.stamina.value).toBe(100 + 60);
    expect(s.food.used.map((f) => f.name)).toEqual(['Beef Stew', 'Fish Tacos']);
    expect(s.food.other).toContainEqual({ stat: 'Health Regeneration', value: 12 });
    expect(s.food.other).toContainEqual({ stat: 'Frost Resistance', value: 2 });
  });
  it('food damage bonuses reach the weapon, and "against" bonuses count only on that enemy', () => {
    const plain = C.sheet({ tree, alloc: {}, flame: 1, held: { item: greatsword, rarity: 'Legendary', level: 55 }, damage, target: hollow });
    const fed = C.sheet({ tree, alloc: {}, flame: 1, held: { item: greatsword, rarity: 'Legendary', level: 55 }, damage, target: hollow, food: [fish] });
    expect(fed.weapon.bonus.general - plain.weapon.bonus.general).toBeCloseTo(0.12, 6);
    expect(fed.weapon.vsTarget.total).toBeGreaterThan(fed.weapon.hit.total * (plain.weapon.vsTarget.total / plain.weapon.hit.total));
  });
  it('only three foods at once, like the game', () => {
    const s = C.sheet({ tree, alloc: {}, flame: 1, food: [stew, fish, { ...stew, name: 'A' }, { ...stew, name: 'B' }] });
    expect(s.food.used).toHaveLength(3);
    expect(s.notes.join(' ')).toMatch(/three food/);
  });
});
