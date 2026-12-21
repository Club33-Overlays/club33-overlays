import { describe, it, expect } from 'vitest';
const { parseStation, buildRecipes, parseTime } = require('../../tools/build_crafting.js');

const kitchen = { url: 'https://www.enshrouded.tools/crafting/kitchen', lines: ['Crafting', '/', 'Kitchen', 'Kitchen', 'Crafting station', 'with', '2', 'recipes', '.', 'How to build it', '.',
  'Food and potions', '2',
  'Vegetable Soup x5', '4 min, needs Cooking Station and Almanac of Plants and Seedlings, 5 water charges', 'Forest Beet', 'x', '3', 'Salt', 'x', '1',
  'Popcorn x5', '90s, needs Cooking Station', 'Corncob', 'x', '5', 'Honey', 'x', '1',
  '1', 'Unlocked at the Farmer', '1', 'Grilled Thing', 'Instant', 'Salt', 'x', '1'] };
const smith = { url: 'https://www.enshrouded.tools/crafting/blacksmith', lines: ['Crafting', '/', 'Blacksmith', 'Blacksmith', 'Oswald Anders', '(assistant', 'Rochelle Anders', ')', ', an', 'NPC crafter', 'with', '2', 'recipes', '.',
  'Armor', '1', 'Sort', 'Level', 'Physical armor', 'Magical armor', 'Name',
  'Crestflame boots', 'Instant', 'Sparkling Dust', 'x', '1', 'Celestium Bars', 'x', '2', 'Lv 45',
  'Materials', '1', 'Nails x2', 'Instant, needs Forge', 'Metal Scraps', 'x', '1'] };

describe('build_crafting: recipes from enshrouded.tools station pages', () => {
  it('reads times', () => {
    expect(parseTime('Instant')).toBe(0);
    expect(parseTime('90s')).toBe(90);
    expect(parseTime('4 min')).toBe(240);
    expect(parseTime('1 min 30s')).toBe(90);
  });
  it('reads a crafting station: yield, time, tools needed, water, ingredients, category', () => {
    const s = parseStation(kitchen);
    expect(s.station).toBe('Kitchen');
    expect(s.recipes).toHaveLength(2);
    expect(s.recipes[0]).toEqual({ name: 'Vegetable Soup', station: 'Kitchen', yield: 5, seconds: 240, category: 'Food and potions',
      needs: ['Cooking Station', 'Almanac of Plants and Seedlings'], water: 5, ingredients: [{ name: 'Forest Beet', qty: 3 }, { name: 'Salt', qty: 1 }] });
    expect(s.recipes[1]).toMatchObject({ name: 'Popcorn', seconds: 90, needs: ['Cooking Station'] });
    expect(s.recipes[1].water).toBeUndefined();
    expect(s.recipes.map((r) => r.name)).not.toContain('Grilled Thing');
  });
  it('reads an NPC crafter: item level and categories', () => {
    const s = parseStation(smith);
    expect(s.station).toBe('Blacksmith');
    expect(s.crafter).toBe('Oswald Anders');
    expect(s.recipes[0]).toEqual({ name: 'Crestflame boots', station: 'Blacksmith', yield: 1, seconds: 0, category: 'Armor', level: 45,
      ingredients: [{ name: 'Sparkling Dust', qty: 1 }, { name: 'Celestium Bars', qty: 2 }] });
    expect(s.recipes[1]).toMatchObject({ name: 'Nails', yield: 2, category: 'Materials', needs: ['Forge'] });
  });
  it('names the "+" potion that is brewed from the plain one (the site draws the + as an icon)', () => {
    const p = { url: 'https://www.enshrouded.tools/crafting/alchemist', lines: ['Crafting', '/', 'Alchemist', 'Alchemist', 'Balthazar', 'NPC crafter', 'with', '2', 'recipes', '.', 'Food and potions', '2',
      'Health Potion', 'Instant', 'Health Potion', 'x', '1', 'Midnight Lily', 'x', '1', 'Health Potion', 'Instant', 'Penny Bun', 'x', '1'] };
    expect(parseStation(p).recipes.map((r) => r.name)).toEqual(['Health Potion +', 'Health Potion']);
  });
  it('writes "A or B" ingredients the way the app reads them ("A OR B")', () => {
    const p = { url: 'https://www.enshrouded.tools/crafting/spinning-wheel', lines: ['Crafting', '/', 'Spinning Wheel', 'Spinning Wheel', 'Crafting station', 'with', '1', 'recipes', '.', 'Materials', '1',
      'String', '30s', 'Plant Fiber or Paper Reed', 'x', '2'] };
    expect(parseStation(p).recipes[0].ingredients).toEqual([{ name: 'Plant Fiber OR Paper Reed', qty: 2 }]);
  });
  it('keeps item-level variants of the same name apart', () => {
    const p = { url: 'https://www.enshrouded.tools/crafting/blacksmith', lines: ['Crafting', '/', 'Blacksmith', 'Blacksmith', 'Oswald Anders', 'NPC crafter', 'with', '2', 'recipes', '.', 'Weapons', '2',
      'Dragon Sword', 'Instant', 'Iron Bars', 'x', '1', 'Lv 10', 'Dragon Sword', 'Instant', 'Gold Bars', 'x', '1', 'Lv 30'] };
    const out = buildRecipes([p], []);
    expect(out.map((r) => r.id)).toEqual(['et-blacksmith-dragon-sword-lv10', 'et-blacksmith-dragon-sword-lv30']);
  });
  it('keeps old recipe ids so pinned recipes still work, and marks the source', () => {
    const old = [{ id: 'r-7', name: 'Popcorn', station: 'Kitchen', yield: 5, seconds: 0, category: 'Food', note: 'x', ingredients: [], source: ['wiki'], verified: false },
      { id: 'r-9', name: 'Gone Thing', station: 'Basic Crafting', yield: 1, seconds: 0, category: 'x', note: '', ingredients: [], source: ['wiki'], verified: false }];
    const out = buildRecipes([kitchen, smith], old);
    const pop = out.find((r) => r.name === 'Popcorn');
    expect(pop.id).toBe('r-7');
    expect(pop.seconds).toBe(90);
    expect(pop.verified).toBe(true);
    expect(pop.source).toEqual(['enshrouded.tools']);
    expect(pop.url).toBe('https://www.enshrouded.tools/crafting/kitchen');
    expect(out.find((r) => r.name === 'Nails').id).toBe('et-blacksmith-nails');
    expect(out.find((r) => r.name === 'Gone Thing')).toMatchObject({ id: 'r-9', verified: false });
    expect(out).toHaveLength(5);
  });
});
