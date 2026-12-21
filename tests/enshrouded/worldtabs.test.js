// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
require('../../app/renderer/ui.js');
const world = require('../../packs/enshrouded/ui/world.js');
const bestiary = require('../../packs/enshrouded/ui/bestiary.js');

const W = { regions: [
  { id: 'springlands', name: 'Springlands', flame: 2, enemyLevels: '3 to 9', questLevels: '1 to 13', area: '8.4 km²', rain: '23.1% of the time',
    bosses: [{ name: 'Direwolf', where: ['140 m east of Ancient Vault (Farmer)'] }], survivors: [{ name: 'Oswald Anders', role: 'Blacksmith', where: 'Ancient Vault (Blacksmith)' }],
    creatures: [{ name: 'Wolf', faction: 'Wildlife', spawns: 210, levels: '1 to 9' }, { name: 'Direwolf', faction: 'Wildlife', spawns: 1, levels: '9', boss: true }],
    totals: { 'Gold chests': 68, 'Flame altars': 13 }, places: ['Rookmore'], source: ['enshrouded.tools'], verified: true },
  { id: 'revelwood', name: 'Revelwood', flame: 3, enemyLevels: '11 to 15', bosses: [], survivors: [], creatures: [{ name: 'Wolf', faction: 'Wildlife', spawns: 40, levels: '11 to 15' }], totals: {}, places: [], source: ['enshrouded.tools'], verified: true }],
places: [
  { id: 'rookmore', name: 'Rookmore', region: 'Springlands', type: 'Village', level: 3, chests: { gold: 1, silver: 3, wooden: 5 }, shrines: 1, quests: ['Forge Weaponry or Armor'],
    ores: ['Flintstone', 'Salt'], plants: ['Penny Bun'], nearby: [{ name: 'Braelyn Bridge', dist: '200 m east' }], url: 'https://www.enshrouded.tools/places/rookmore', source: ['enshrouded.tools'], verified: true },
  { id: 'wolf-cave', name: 'Wolf Cave', region: 'Springlands', type: 'Cave', level: 5, plants: ['Resin'], source: ['enshrouded.tools'], verified: true }] };
const enemies = { enemies: [{ id: 'wolf', name: 'Wolf', faction: 'Wildlife', regions: ['Springlands', 'Revelwood'], xp: 4, taken: { Cutting: 1, Fire: 1.5, Ice: 0.5 }, url: 'https://www.enshrouded.tools/enemies/wolf' },
  { id: 'direwolf', name: 'Direwolf', faction: 'Wildlife', regions: ['Springlands'], xp: 50, taken: { Cutting: 1 } }] };

let root;
const ctx = (over = {}) => ({ data: { world: W, enemies, ...over }, progress: {}, setProgress: () => Promise.resolve({}), openExternal: () => {} });
beforeEach(() => { document.body.innerHTML = '<div id="r"></div>'; root = document.getElementById('r'); });

describe('World tab', () => {
  it('shows a region with its Flame level, levels, bosses, survivors and totals', () => {
    world.render(root, ctx());
    const t = root.querySelector('[data-region="springlands"]').textContent;
    for (const x of ['Flame level 2', 'Enemies 3 to 9', 'Quests 1 to 13', '8.4 km²', 'Direwolf', '140 m east of Ancient Vault (Farmer)', 'Oswald Anders', 'Blacksmith', 'Gold chests 68']) expect(t).toContain(x);
  });
  it('lists the region\'s places with chests, quests, ores, plants and what is near', () => {
    world.render(root, ctx());
    const t = root.querySelector('[data-place="rookmore"]').textContent;
    for (const x of ['Rookmore', 'Village', 'Lv 3', '1 gold · 3 silver · 5 wooden', 'Forge Weaponry or Armor', 'Flintstone', 'Penny Bun', 'Braelyn Bridge (200 m east)']) expect(t).toContain(x);
  });
  it('switches region and finds places by a resource found there', () => {
    world.render(root, ctx());
    root.querySelector('button[data-pick="revelwood"]').click();
    expect(root.querySelector('[data-region="revelwood"]')).not.toBeNull();
    const box = root.querySelector('input.place-q');
    box.value = 'resin'; box.dispatchEvent(new window.Event('input'));
    expect([...root.querySelectorAll('[data-place]')].map((e) => e.dataset.place)).toEqual(['wolf-cave']);
  });
});

describe('Bestiary tab', () => {
  it('shows damage taken (weak and strong), XP, regions with spawn levels, and boss places', () => {
    bestiary.render(root, ctx());
    const wolf = root.querySelector('[data-enemy="wolf"]').textContent;
    for (const x of ['Wolf', 'Wildlife', '4 XP', 'Fire ×1.5', 'Ice ×0.5', 'Springlands Lv 1 to 9', 'Revelwood Lv 11 to 15']) expect(wolf).toContain(x);
    expect(root.querySelector('[data-enemy="wolf"] .weak').textContent).toContain('Fire');
    expect(root.querySelector('[data-enemy="wolf"] .strong').textContent).toContain('Ice');
    const dw = root.querySelector('[data-enemy="direwolf"]').textContent;
    expect(dw).toContain('Boss'); expect(dw).toContain('140 m east of Ancient Vault (Farmer)');
  });
  it('filters by name and by bosses only', () => {
    bestiary.render(root, ctx());
    const box = root.querySelector('input.enemy-q'); box.value = 'dire'; box.dispatchEvent(new window.Event('input'));
    expect([...root.querySelectorAll('[data-enemy]')].map((e) => e.dataset.enemy)).toEqual(['direwolf']);
    box.value = ''; box.dispatchEvent(new window.Event('input'));
    const cb = root.querySelector('input.bosses-only'); cb.checked = true; cb.dispatchEvent(new window.Event('change'));
    expect([...root.querySelectorAll('[data-enemy]')].map((e) => e.dataset.enemy)).toEqual(['direwolf']);
  });
});

describe('typing in a search box', () => {
  it('keeps the cursor in the box when the page re-renders on each key', () => {
    const quests = require('../../packs/enshrouded/ui/quests.js');
    const c = { data: { quests: [{ id: 'a', name: 'Alpha', steps: [], source: ['s'], verified: true }] }, progress: {}, setProgress: () => Promise.resolve({}) };
    quests.render(root, c);
    let box = root.querySelector('input[type=search]');
    box.focus(); box.value = 'al'; box.setSelectionRange(2, 2);
    box.dispatchEvent(new window.Event('input'));
    box = root.querySelector('input[type=search]');
    expect(document.activeElement).toBe(box);
    expect(box.value).toBe('al');
    expect(box.selectionStart).toBe(2);
  });
});
