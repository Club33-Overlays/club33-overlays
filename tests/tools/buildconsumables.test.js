import { describe, it, expect } from 'vitest';
const path = require('path');
const fs = require('fs');
const { parseItem, buildConsumables } = require('../../tools/build_consumables.js');

const pages = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'pages', 'et-items-sample.json'), 'utf8')).items;
const page = (end) => pages.find((p) => p.url.endsWith(end));

describe('build_consumables: food, potions, gems, spells and arrows from enshrouded.tools item pages', () => {
  it('reads food: type, duration, buffs, recipe and what unlocks it', () => {
    const f = parseItem(page('/items/beef-stew'));
    expect(f).toMatchObject({ id: 'beef-stew', name: 'Beef Stew', kind: 'food', rarity: 'Uncommon', foodType: 'Meat', duration: '50 min' });
    expect(f.stats).toEqual([{ stat: 'Health Regeneration', value: '12' }, { stat: 'Health', value: '240' }, { stat: 'Frost Resistance', value: '2' }]);
    expect(f.recipe).toEqual({ station: 'Kitchen', needs: ['Cooking Station'], seconds: 360, makes: 5,
      ingredients: [{ name: 'Eggs', qty: 2 }, { name: 'Raw Fatty Meat', qty: 3 }, { name: 'Tomato', qty: 4 }, { name: 'Frizzy Goat Milk', qty: 3 }] });
    expect(f.unlock).toBe('start the quest Cooking Warm Food or rescue Emily Fray the Farmer and pick up Raw Fatty Meat');
  });
  it('reads a gem: item level range, effect numbers, where to find it', () => {
    const g = parseItem(page('/items/gem-of-burning'));
    expect(g).toMatchObject({ kind: 'gem', rarity: 'Common', itemLevel: '1 to 105' });
    expect(g.stats).toEqual([{ stat: 'Debuff Duration', value: '3s' }, { stat: 'Fire Damage per Second', value: '6' }, { stat: 'Cooldown Duration', value: '5s' }]);
    expect(g.found).toEqual({ places: 1, firstPlace: 'Moth\'s Grove' });
    expect(g.fishing).toBe(true);
  });
  it('reads a spell: class, damage type, multiplier, mana, chests and drops', () => {
    const s = parseItem(page('/items/fireball-iii'));
    expect(s).toMatchObject({ kind: 'spell', forClass: 'Mage', itemLevel: '30', damageType: 'Fire' });
    expect(s.stats).toEqual([{ stat: 'Damage multiplier', value: 'x1.08' }, { stat: 'Mana Cost', value: '157' }, { stat: 'Charge Time', value: '2.5s' }, { stat: 'Radius', value: '440' }]);
    expect(s.chests).toBe(230);
    expect(s.droppedBy).toEqual(['Scavenger Hound']);
    expect(s.recipe).toMatchObject({ station: 'Alchemist', needs: ['Laboratory'], seconds: 0, makes: 20 });
  });
  it('reads a potion with water charges and where it is sold or made', () => {
    const p = parseItem(page('/items/health-potion'));
    expect(p).toMatchObject({ kind: 'potion', rarity: 'Common' });
    expect(p.recipe).toMatchObject({ station: 'Alchemist', water: 1, ingredients: [{ name: 'Penny Bun', qty: 1 }, { name: 'Purple Berries', qty: 1 }] });
    expect(p.found.places).toBe(8);
    expect(p.chests).toBe(567);
  });
  it('lists the upgrade slots of Eternal spells (named stats with no number) apart from the numbers', () => {
    const p = { url: 'https://www.enshrouded.tools/items/eternal-fireball-i', lines: ['Items', '/', 'Arrows and spells', '/', 'Eternal Fireball I', 'Eternal Fireball I', 'Rare', 'Spells', 'Mage',
      'Item level', '15', 'Mana Cost', '95', 'Charge Time', 'Mana Cost', 'Magical Critical Strike Chance', 'Eternal Fireball I', 'Rare'] };
    const s = parseItem(p);
    expect(s.stats).toEqual([{ stat: 'Mana Cost', value: '95' }]);
    expect(s.perks).toEqual(['Charge Time', 'Mana Cost', 'Magical Critical Strike Chance']);
  });
  it('copies no prose: no About or in-game text', () => {
    const all = JSON.stringify(pages.map(parseItem));
    expect(all).not.toMatch(/burning hot, meaty stew|Each 360-second craft|Filled with vitalizing/);
  });
  it('builds the data file with source and verified on every entry', () => {
    const out = buildConsumables(pages);
    expect(out.items).toHaveLength(4);
    for (const x of out.items) { expect(x.source).toEqual(['enshrouded.tools']); expect(x.verified).toBe(true); expect(x.url).toMatch(/^https:\/\/www\.enshrouded\.tools\/items\//); }
  });
});
