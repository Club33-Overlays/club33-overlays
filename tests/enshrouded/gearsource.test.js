import { describe, it, expect } from 'vitest';
const { whereToGet } = require('../../packs/enshrouded/logic/gearsource.js');

const world = { regions: [
  { name: 'Springlands', bosses: [{ name: 'Fell Thunderbrute', where: ['At Rookmore'] }], creatures: [{ name: 'Scavenger Hound', faction: 'Scavengers', spawns: 105, levels: '3 to 11' }] },
  { name: 'Revelwood', bosses: [], creatures: [{ name: 'Scavenger Hound', faction: 'Scavengers', spawns: 40, levels: '11 to 15' }] }],
places: [{ id: 'rookmore', name: 'Rookmore', region: 'Springlands', u: 0.33, v: 0.83 }, { id: 'gardens', name: 'Gardens Of Earthly Delights', region: 'Revelwood', u: 0.5, v: 0.5 }] };

describe('where to get a piece of gear', () => {
  it('fixed spots in the world become map targets', () => {
    const r = whereToGet({ name: 'Ancestral Star', found: { count: 2, spots: [{ where: 'At Rookmore', note: 'in a cave' }, { where: 'About 1024 m east of Gardens Of Earthly Delights' }] } }, { world });
    expect(r.lines[0]).toBe('2 placed in the world');
    expect(r.targets.map((t) => t.label)).toEqual(['Ancestral Star: At Rookmore (in a cave)', 'Ancestral Star: About 1024 m east of Gardens Of Earthly Delights']);
    expect(r.targets[1].u).toBeCloseTo(0.6, 6);
  });
  it('chests: how many and in which regions, most first', () => {
    const r = whereToGet({ name: 'Abysswalker', chests: { total: 18, gold: 12, silver: 6, regions: { Revelwood: 4, Springlands: 6 } } }, { world });
    expect(r.lines).toContain('18 chests can roll it (12 gold, 6 silver): Springlands 6, Revelwood 4');
    expect(r.regions).toEqual([['Springlands', 6], ['Revelwood', 4]]);
  });
  it('drops: the enemy, the regions it spawns in, and boss spots', () => {
    const r = whereToGet({ name: 'Acid Cleaver', droppedBy: [{ name: 'Scavenger Hound', kind: 'Scavenger' }, { name: 'Fell Thunderbrute', kind: 'Boss' }] }, { world });
    expect(r.lines).toContain('Dropped by Scavenger Hound: spawns in Springlands (Lv 3 to 11), Revelwood (Lv 11 to 15)');
    expect(r.lines).toContain('Dropped by Fell Thunderbrute (Boss)');
    expect(r.targets.find((t) => /Fell Thunderbrute/.test(t.label))).toMatchObject({ u: 0.33, v: 0.83 });
  });
  it('crafting', () => {
    const r = whereToGet({ name: 'Iron Sword', craft: { at: 'Blacksmith', needs: 'Forge', materials: [['Iron Bars', 5]] } }, { world });
    expect(r.lines).toContain('Crafted at the Blacksmith (needs Forge): Iron Bars x5');
  });
  it('says so when nothing is known', () => {
    expect(whereToGet({ name: 'Mystery' }, { world }).lines).toEqual(['No source listed on enshrouded.tools.']);
  });
});
