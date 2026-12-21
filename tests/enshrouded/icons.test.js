// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
require('../../app/renderer/ui.js');
const lib = require('../../packs/enshrouded/logic/index.js');
const icons = require('../../packs/enshrouded/ui/icons.js');
const recipes = require('../../packs/enshrouded/ui/recipes.js');
const blocks = require('../../packs/enshrouded/ui/blocks.js');
const gear = require('../../packs/enshrouded/ui/gear.js');
const charscreen = require('../../packs/enshrouded/ui/charscreen.js');
globalThis.C33Tools = Object.assign(globalThis.C33Tools || {}, { icons, blocks, charscreen });

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhA==';
const data = {
  recipes: [{ id: 'r1', name: 'Wood Acid', station: 'Charcoal Kiln', category: 'Materials', ingredients: [{ name: 'Any wood', qty: 15 }] },
    { id: 'r2', name: 'Advanced Glider', station: 'Carpenter', category: 'Traversal', ingredients: [] },
    { id: 'r3', name: 'Flat Bread', station: 'Oven', category: 'Food', ingredients: [] }],
  blocks: { meta: { sets: [{ set: 1, region: 'Springlands' }] }, blocks: [
    { id: 'b1', name: 'Copper Block', type: 'Block', set: 1, ingredients: [], yield: 100 },
    { id: 'b2', name: 'Straw Roof Block', type: 'Roof', set: 1, ingredients: [], yield: 100 },
    { id: 'b3', name: 'Ivy', type: 'Overgrowth', set: 1, ingredients: [], yield: 100 }] },
  items: [{ id: 'i1', name: 'Adorned Drakling Daggers', slot: 'Daggers' }, { id: 'i2', name: 'Lunar Tides Bow', slot: 'Bow' },
    { id: 'i3', name: 'Adventurer set', slot: 'Armor set (5 pieces)' }, { id: 'i4', name: 'Ring of the Mother Flame', slot: 'Ring' }],
  // the All gear list draws from the item catalog
  gear: { items: [{ slug: 'i1', name: 'Adorned Drakling Daggers', type: 'Daggers', category: 'Weapons', rarity: 'Epic', level: [1, 1] },
    { slug: 'i2', name: 'Lunar Tides Bow', type: 'Bow', category: 'Weapons', rarity: 'Rare', level: [1, 1] },
    { slug: 'i3', name: 'Adventurer Chest', type: 'Chest', category: 'Armor', rarity: 'Common', level: [1, 1] },
    { slug: 'i4', name: 'Ring of the Mother Flame', type: 'Ring', category: 'Rings', rarity: 'Legendary', level: [1, 1] }] },
  flames: [], altars: [],
};
let root, progress;
const ctx = () => ({ data, lib, progress, setProgress: async (p) => { progress = window.C33.deepMerge(progress, p); return progress; }, openTool: () => {} });
beforeEach(() => { document.body.innerHTML = '<div id="root"></div>'; root = document.getElementById('root'); progress = {}; delete window.c33; });
afterEach(() => { delete window.c33; vi.useRealTimers(); });
const tick = (ms = 80) => new Promise((r) => setTimeout(r, ms));

describe('SVG fallback mapping', () => {
  it('maps gear slots', () => {
    const g = (slot, name = '') => icons.gearIcon({ slot, name });
    expect(g('Daggers')).toBe('daggers');
    expect(g('Bow')).toBe('bow');
    expect(g('Staff')).toBe('staff');
    expect(g('Wand')).toBe('wand');
    expect(g('One-handed sword')).toBe('sword');
    expect(g('Two-handed axe')).toBe('axe');
    expect(g('Two-handed hammer')).toBe('hammer');
    expect(g('One-handed club')).toBe('mace');
    expect(g('Armor set (5 pieces)')).toBe('armorset');
    expect(g('Ring')).toBe('ring');
    expect(g('Ammo')).toBe('ammo');
    expect(g('Spells')).toBe('spell');
    expect(g('helmet')).toBe('helmet');
    expect(g('chest')).toBe('chest');
    expect(g('hands')).toBe('gloves');
    expect(g('legs')).toBe('legs');
    expect(g('boots')).toBe('boots');
    expect(g('shield')).toBe('shield');
    expect(g('ring 1')).toBe('ring');
    expect(g('glider')).toBe('glider');
    expect(g('backpack')).toBe('backpack');
    expect(g('', 'Ghost Blade')).toBe('sword');
    expect(g('', 'Something odd')).toBe('item');
  });
  it('maps recipe categories and names', () => {
    const r = (x) => icons.recipeIcon(x);
    expect(r({ name: 'Flat Bread', category: 'Food' })).toBe('food');
    expect(r({ name: 'Chamomile Tea', category: 'Food' })).toBe('drink');
    expect(r({ name: 'Ultimate Mana Potion', category: 'Consumables' })).toBe('potion');
    expect(r({ name: 'Iron Bars', category: 'Materials' })).toBe('bars');
    expect(r({ name: 'Silver Dust', category: 'Materials' })).toBe('dust');
    expect(r({ name: 'Blue Fabric', category: 'Materials' })).toBe('fabric');
    expect(r({ name: 'Wheat Seedling', category: 'Farming' })).toBe('plant');
    expect(r({ name: 'Advanced Glider', category: 'Traversal' })).toBe('glider');
    expect(r({ name: 'Grappling Hook', category: 'Traversal' })).toBe('hook');
    expect(r({ name: 'Large Backpack', category: 'Storage' })).toBe('backpack');
    expect(r({ name: 'Small Chest', category: 'Storage' })).toBe('storage');
    expect(r({ name: 'Blast Furnace', category: 'Stations' })).toBe('station');
    expect(r({ name: 'Eternal Fireball I', category: 'Spells' })).toBe('spell');
    expect(r({ name: 'Charcoal', category: 'Materials' })).toBe('material');
  });
  it('maps building block types', () => {
    expect(icons.blockIcon({ type: 'Block' })).toBe('block');
    expect(icons.blockIcon({ type: 'Roof' })).toBe('roof');
    expect(icons.blockIcon({ type: 'Overgrowth' })).toBe('overgrowth');
  });
  it('every fallback key has an SVG', () => {
    for (const k of ['daggers', 'bow', 'armorset', 'roof', 'overgrowth', 'food']) expect(icons.SVG_KEYS).toContain(k);
  });
});

describe('icons on the tabs (no bridge)', () => {
  it('recipes show an SVG fallback icon next to each recipe, without calling anything', () => {
    recipes.render(root, ctx());
    const cards = [...root.querySelectorAll('.card.recipe')];
    expect(cards.length).toBe(3);
    for (const c of cards) { const ic = c.querySelector('.title .item-icon'); expect(ic).not.toBeNull(); expect(ic.querySelector('svg')).not.toBeNull(); }
    expect(root.querySelector('[data-recipe="r2"] .item-icon').dataset.iconFallback).toBe('glider');
  });
  it('building blocks show icons by type', () => {
    blocks.render(root, ctx());
    expect(root.querySelector('[data-block="b1"] .item-icon').dataset.iconFallback).toBe('block');
    expect(root.querySelector('[data-block="b2"] .item-icon').dataset.iconFallback).toBe('roof');
    expect(root.querySelector('[data-block="b3"] .item-icon').dataset.iconFallback).toBe('overgrowth');
  });
  it('gear lists every item with an icon, and the character screen slots get icons', () => {
    progress = { character: { name: 'A', level: 3, equipped: [{ slot: 'helmet', name: 'Adventurer Helmet', rarity: 'Common' }] } };
    gear.render(root, ctx());
    const rows = [...root.querySelectorAll('.gear-item')];
    expect(rows.length).toBe(4);
    for (const r of rows) expect(r.querySelector('.item-icon svg')).not.toBeNull();
    expect(root.querySelector('.gear-item[data-gear="i1"] .item-icon').dataset.iconFallback).toBe('daggers');
    expect(root.querySelector('.slot[data-slot="helmet"] .item-icon').dataset.iconFallback).toBe('helmet');
    expect(charscreen).toBeTruthy();
  });
  it('the bridge being absent never throws', async () => {
    expect(() => { recipes.render(root, ctx()); gear.render(root, ctx()); }).not.toThrow();
    await tick();
  });
});

describe('icons with the app bridge', () => {
  it('swaps in the cached wiki thumbnail when the main process returns one', async () => {
    const calls = [];
    window.c33 = { icons: async (items) => { calls.push(items); return Object.fromEntries(items.map((i) => [`${i.kind}:${i.name.toLowerCase()}`, i.name === 'Wood Acid' ? PNG : null])); } };
    recipes.render(root, ctx());
    await tick();
    expect(calls.length).toBe(1);
    expect(calls[0]).toContainEqual({ name: 'Wood Acid', kind: 'recipe' });
    const hit = root.querySelector('[data-recipe="r1"] .item-icon');
    expect(hit.querySelector('img').getAttribute('src')).toBe(PNG);
    expect(hit.dataset.iconSource).toBe('wiki');
    const miss = root.querySelector('[data-recipe="r3"] .item-icon');
    expect(miss.querySelector('img')).toBeNull();
    expect(miss.querySelector('svg')).not.toBeNull();
  });
  it('asks the bridge for gear and blocks too', async () => {
    const asked = [];
    window.c33 = { icons: async (items) => { asked.push(...items); return {}; } };
    recipes.render(root, ctx());
    root.querySelector('.view-switch button.view-blocks').click();
    gear.render(document.body.appendChild(document.createElement('div')), ctx());
    await tick(120);
    expect(asked).toContainEqual({ name: 'Copper Block', kind: 'block' });
    expect(asked).toContainEqual({ name: 'Lunar Tides Bow', kind: 'gear' });
  });
  it('keeps the fallback if the bridge rejects or returns a non-image URL', async () => {
    window.c33 = { icons: async () => { throw new Error('offline'); } };
    recipes.render(root, ctx());
    await tick();
    expect(root.querySelector('[data-recipe="r1"] .item-icon img')).toBeNull();
    window.c33 = { icons: async (items) => Object.fromEntries(items.map((i) => [`${i.kind}:${i.name.toLowerCase()}`, 'https://evil.example/x.png'])) };
    recipes.render(root, ctx());
    await tick();
    expect(root.querySelector('[data-recipe="r1"] .item-icon img')).toBeNull();
  });
});
