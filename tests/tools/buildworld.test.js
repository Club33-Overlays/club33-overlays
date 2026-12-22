import { describe, it, expect } from 'vitest';
const path = require('path');
const fs = require('fs');
const { parseQuest, parseSurvivor, parseNear, buildQuests, buildSurvivors } = require('../../tools/build_world.js');

const sample = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'pages', 'et-world-sample.json'), 'utf8')).items;
const page = (end) => sample.find((p) => p.url.endsWith(end));

describe('build_world: quests from enshrouded.tools quest pages', () => {
  it('reads giver, XP, steps with their place, and rewards', () => {
    const q = parseQuest(page('/quests/a-beehive-smoker'));
    expect(q.id).toBe('a-beehive-smoker');
    expect(q.name).toBe('A Beehive Smoker');
    expect(q.giver).toBe('Farmer');
    expect(q.survivor).toBe('Emily Fray');
    expect(q.xp).toBe(300);
    expect(q.steps.map((s) => s.title)).toEqual(['Investigate Emily Fray\'s Tavern In Brittlebush', 'Investigate The Honey Shipment Route', 'Defeat The Vukah Honey Thief', 'Place The Beehive Smoker']);
    expect(q.steps[0].at).toBe('"Far Away Fray" Tavern');
    expect(q.steps[0].near[0]).toEqual({ m: 90, dir: 'W', of: 'Brittlebush' });
    expect(q.steps[3].at).toBeUndefined();
    expect(q.rewards).toEqual([{ name: 'Beehive Smoker', qty: 1 }]);
    expect(q.unlocks).toEqual(['Honey Beehive']);
  });
  it('reads the survivor a Flame quest rescues', () => {
    const q = parseQuest(page('/quests/find-the-sleeping-survivor'));
    expect(q.giver).toBe('The Flame');
    expect(q.rescues).toBe('Oswald Anders');
    expect(q.xp).toBe(800);
    expect(q.steps).toHaveLength(3);
    expect(q.steps[0].at).toBe('Ancient Vault — Blacksmith');
  });
  it('keeps no journal or description prose, only facts', () => {
    const q = parseQuest(page('/quests/a-beehive-smoker'));
    expect(JSON.stringify(q)).not.toMatch(/ordered a|Ages ago|route marker is/);
  });
  it('parses distances and directions', () => {
    expect(parseNear('about 100 m east of the Ancient Vault - Blacksmith, 150 m south of the Springlands Ancient Spire and 180 m north-east of Rookmore.'))
      .toEqual([{ m: 100, dir: 'E', of: 'Ancient Vault - Blacksmith' }, { m: 150, dir: 'S', of: 'Springlands Ancient Spire' }, { m: 180, dir: 'NE', of: 'Rookmore' }]);
  });
});

describe('build_world: survivors', () => {
  it('reads role, rescue, assistants, schedule, stations and quest levels', () => {
    const s = parseSurvivor(page('/survivors/oswald-anders'));
    expect(s).toMatchObject({ id: 'oswald-anders', name: 'Oswald Anders', role: 'Blacksmith', type: 'Craftspeople', region: 'Springlands',
      rescuedAt: 'Ancient Vault (Blacksmith)', rescueQuest: 'Find the Sleeping Survivor', assistants: ['Rochelle Anders'],
      bed: '21:30 to 23:00', up: '6:30 to 8:00', recipes: 223 });
    expect(s.stations).toEqual(['Blast Furnace', 'Charcoal Kiln', 'Forge', 'Smelter']);
    expect(s.quests).toHaveLength(16);
    expect(s.quests[1]).toEqual({ name: 'Forge Weaponry or Armor', level: 3, xp: 75 });
    expect(s.quests[0]).toEqual({ name: 'The Blacksmith Needs A Shop', level: 1 });
    expect(s.quests.find((q) => q.name === 'The Blacksmith\'s Family')).toEqual({ name: 'The Blacksmith\'s Family', xp: 250, rescues: 'Rochelle Anders' });
  });
});

describe('build_world: merging into the app data', () => {
  const pages = sample;
  const old = [{ id: 'a-beehive-smoker', order: 65, name: 'A Beehive Smoker', giver: 'Farmer', region: 'Various / see journal', main: true, steps: [], reward: '', prereq: '', url: 'x', note: 'old', source: ['wiki-quests'], verified: false }];
  const qs = buildQuests(pages, old);
  it('keeps id and order, fills facts, marks the source and verified', () => {
    const q = qs.find((x) => x.id === 'a-beehive-smoker');
    expect(q.order).toBe(65);
    expect(q.steps).toHaveLength(4);
    expect(q.reward).toBe('Beehive Smoker; unlocks Honey Beehive');
    expect(q.url).toBe('https://www.enshrouded.tools/quests/a-beehive-smoker');
    expect(q.source).toEqual(['enshrouded.tools']);
    expect(q.verified).toBe(true);
  });
  it('takes the region from where the steps happen', () => {
    const r = buildQuests(pages, old, [], { 'far away fray tavern': 'Springlands', brittlebush: 'Springlands' });
    expect(r.find((x) => x.id === 'a-beehive-smoker').region).toBe('Springlands');
  });
  it('does not repeat a reward that the quest also unlocks', () => {
    const p = { url: 'https://www.enshrouded.tools/quests/claim', lines: ['Quests', '/', 'The Flame', '/', 'Claim', 'Claim', 'You unlocks the', 'Flame Altar', '.', 'Steps', '1', '1', 'Talk', 'Done', 'Given by', 'The Flame', 'Rewards', '1', 'Flame Altar'] };
    expect(buildQuests([p], [])[0].reward).toBe('Flame Altar');
  });
  it('adds quests that were missing, after the old ones', () => {
    const q = qs.find((x) => x.id === 'find-the-sleeping-survivor');
    expect(q.order).toBeGreaterThan(65);
    expect(q.level).toBeUndefined();
  });
  it('takes quest levels from survivor pages', () => {
    const withLv = buildQuests(pages, [{ id: 'forge-weaponry-or-armor', order: 1, name: 'Forge Weaponry or Armor', steps: [] }], [parseSurvivor(page('/survivors/oswald-anders'))]);
    expect(withLv.find((x) => x.id === 'forge-weaponry-or-armor').level).toBe(3);
    const sv = buildSurvivors(pages, [{ id: 'npc-oswald-anders', name: 'Oswald Anders', where: 'old where', why: 'old why', source: ['survivors'], verified: true }]);
    expect(sv[0]).toMatchObject({ id: 'npc-oswald-anders', name: 'Oswald Anders', why: 'old why', role: 'Blacksmith', source: ['enshrouded.tools'], verified: true });
  });
});

describe('build_world: Flame Altar levels', () => {
  const { parseFlames, buildFlames, buildAltars } = require('../../tools/build_world.js');
  const L = ['Flame Altar', 'Flame Altar upgrades', 'Each upgrade widens the building area around that altar.', 'Claim', '40', 'm', 'Shroud Core', '1', 'Upgrade 1', '80', 'm', 'Shroud Core', '1',
    'Upgrade 2', '120', 'm', 'Shroud Core', '5', 'Needs Flame Level 2', 'Upgrade 3', '160', 'm', 'Shroud Nexus', '5', 'Needs Flame Level 3',
    'Every Flame level', '2', 'Level', 'Opens', 'Survivors', 'Time in the Shroud', 'Offering',
    '2', 'Springlands', '0', '6:00', '5', 'Resin', ',', '1', 'Spark',
    '3', 'Revelwood', '2', '7:00', '10', 'Wax', ',', '5', 'Spark', ',', '1', 'Scavenger Matron Helmet',
    'Time in the Shroud starts at 5:00 at Flame level 1 and each level adds 60 seconds. Every level past the first also gives 1 attribute point.'];
  const page = { url: 'https://www.enshrouded.tools/flame-altar', lines: L };
  it('reads each level: region, survivors, Shroud time, offering and attribute points', () => {
    const f = parseFlames(page);
    expect(f.levels).toHaveLength(2);
    expect(f.levels[1]).toEqual({ level: 3, opens: 'Revelwood', survivors: 2, shroudTime: '7:00', attributePoints: 2,
      ingredients: [{ name: 'Wax', qty: 10 }, { name: 'Spark', qty: 5 }, { name: 'Scavenger Matron Helmet', qty: 1 }] });
    expect(f.altars[3]).toEqual({ size: 160, ingredients: [{ name: 'Shroud Nexus', qty: 5 }], flame: 3 });
  });
  it('replaces the community numbers and keeps the altar count', () => {
    const out = buildFlames(page, [{ level: 2, altars: 4, ingredients: [], note: 'old', source: ['launch'], verified: false }]);
    expect(out[0]).toMatchObject({ level: 2, altars: 4, opens: 'Springlands', survivors: 0, shroudTime: '6:00', attributePoints: 1, source: ['enshrouded.tools'], verified: true });
    expect(out[0].note).toBeUndefined();
    const alt = buildAltars(page, [{ level: 1, size: 40, flame: 1, label: 'Craft + claim', ingredients: [{ name: 'Stone (any stone type)', qty: 5 }, { name: 'Shroud Core', qty: 1 }], source: ['altar-1-0'], verified: false },
      { level: 4, size: 160, flame: 3, label: 'Altar 3 → 4', ingredients: [{ name: 'Shroud Nexus', qty: 5 }], source: ['altar-1-0'], verified: false }]);
    expect(alt[1]).toMatchObject({ size: 160, flame: 3, verified: true, source: ['altar-1-0', 'enshrouded.tools'] });
    expect(alt[0].verified).toBe(true);
  });
});

describe('build_world: World tab data (regions and places)', () => {
  const { parseRegion, parsePlace, buildWorld } = require('../../tools/build_world.js');
  it('reads a region: Flame level, levels, area, bosses with places, creatures, survivors and totals', () => {
    const r = parseRegion(page('/regions/springlands'));
    expect(r).toMatchObject({ id: 'springlands', name: 'Springlands', flame: 2, enemyLevels: '3 to 9', allEnemyLevels: '1 to 18', questLevels: '1 to 13', shroudLevels: '1 and 2', area: '8.4 km²' });
    expect(r.bosses.find((b) => b.name === 'Fell Thunderbrute').where).toHaveLength(4);
    expect(r.bosses.find((b) => b.name === 'Direwolf').where).toEqual(['140 m east of Ancient Vault (Farmer)']);
    expect(r.creatures).toHaveLength(60);
    expect(r.creatures[0]).toEqual({ name: 'Fell Scout', faction: 'The Fell', spawns: 656, levels: '3 to 11' });
    expect(r.creatures.find((c) => c.name === 'Common Goat')).toMatchObject({ onlyHere: true, faction: 'Wildlife' });
    expect(r.creatures.find((c) => c.name === 'Fell Thunderbrute')).toMatchObject({ boss: true, onlyHere: true });
    expect(r.survivors).toContainEqual({ name: 'Oswald Anders', role: 'Blacksmith', where: 'Ancient Vault (Blacksmith)' });
    expect(r.totals).toMatchObject({ 'Gold chests': 68, 'Flame altars': 13, 'Grapple points': 145 });
    expect(r.places).toContain('Rookmore');
  });
  it('reads a sub-region and a region opened at two Flame levels', () => {
    const sub = parseRegion({ url: 'https://www.enshrouded.tools/regions/low-meadows', lines: ['Regions', '/', 'Springlands', '/', 'Low Meadows', 'Part of', 'Springlands', 'Typical enemy levels', '3 to 9'] });
    expect(sub).toMatchObject({ name: 'Low Meadows', partOf: 'Springlands', enemyLevels: '3 to 9' });
    expect(parseRegion({ url: 'x/regions/albaneve-summits', lines: ['Regions', '/', 'Albaneve Summits', 'Opened at Flame level', '6 and 7'] }).flame).toBe('6 and 7');
  });
  it('reads a place: region, type, level, chests, quests, creatures, ores, plants and what is nearby', () => {
    const p = parsePlace(page('/places/rookmore'));
    expect(p).toMatchObject({ id: 'rookmore', name: 'Rookmore', region: 'Springlands', type: 'Village', level: 3, chests: { gold: 1, silver: 3, wooden: 5 }, shrines: 1 });
    expect(p.quests).toEqual(['Forge Weaponry or Armor']);
    expect(p.creatures).toContain('Fell Scout');
    expect(p.ores).toEqual(['Flintstone', 'Salt']);
    expect(p.plants).toContain('Penny Bun');
    expect(p.nearby[0]).toEqual({ name: 'Ancient Vault (Blacksmith)', dist: '180 m north-east' });
  });
  it('reads a dungeon location page too', () => {
    const p = parsePlace(page('/locations/springlands-hollow-halls'));
    expect(p).toMatchObject({ name: 'Springlands Hollow Halls', region: 'Springlands', type: 'Hollow Halls', level: 3 });
    expect(p.creatures).toContain('Hollow Wretch');
  });
  it('builds world.json with source and verified', () => {
    const w = buildWorld(sample);
    expect(w.regions.map((r) => r.name)).toEqual(['Springlands']);
    expect(w.places.map((p) => p.name).sort()).toEqual(['Rookmore', 'Springlands Hollow Halls']);
    for (const x of [...w.regions, ...w.places]) { expect(x.source).toEqual(['enshrouded.tools']); expect(x.verified).toBe(true); }
  });
});

describe('build_world: map positions', () => {
  const { pinOf, addPins } = require('../../tools/build_world.js');
  it('reads the place\'s own pin from its first map link', () => {
    expect(pinOf({ pins: [{ map: '/map' }, { map: '/map#map=embervale&z=5&u=0.33412&v=0.8334&pin=0.33412,0.8334' }, { map: '/map#map=embervale&z=6.5&u=0.3366&v=0.8345&3d=1' }] }))
      .toEqual({ u: 0.33412, v: 0.8334 });
    expect(pinOf({ pins: [{ map: '/map' }] })).toBeNull();
  });
  it('adds u and v to the places that have a pin', () => {
    const w = { regions: [], places: [{ id: 'rookmore', name: 'Rookmore', url: 'https://www.enshrouded.tools/places/rookmore' }, { id: 'x', name: 'X', url: 'https://www.enshrouded.tools/locations/x' }] };
    addPins(w, [{ path: '/places/rookmore', pins: [{ map: '/map#map=embervale&u=0.3&v=0.8&pin=0.33412,0.8334' }] }, { path: '/locations/x', pins: [{ map: '/map' }] }]);
    expect(w.places[0]).toMatchObject({ u: 0.33412, v: 0.8334 });
    expect(w.places[1].u).toBeUndefined();
  });
});

describe('build_world: places with no pin of their own', () => {
  const { fillFromNearby } = require('../../tools/build_world.js');
  it('estimates them from the "nearby" notes of places that have a pin, and marks them estimated', () => {
    const w = { places: [
      { name: 'Rookmore', u: 0.5, v: 0.5, nearby: [{ name: 'Longkeep', dist: '1024 m east' }] },
      { name: 'Woodgard', u: 0.6, v: 0.6, nearby: [{ name: 'Longkeep', dist: '1024 m north' }] },
      { name: 'Longkeep' }] };
    fillFromNearby(w);
    const l = w.places[2];
    expect(l.u).toBeCloseTo(0.6, 6); expect(l.v).toBeCloseTo(0.5, 6);
    expect(l.estimated).toBe(true);
  });
});

describe('places added by hand (shroud lairs from Jason\'s map picture)', () => {
  const { addManualPlaces } = require('../../tools/build_world.js');
  it('adds them as unverified places named by region, with the region of the nearest known place', () => {
    const world = { regions: [], places: [{ id: 'rookmore', name: 'Rookmore', region: 'Springlands', u: 0.3, v: 0.8 }, { id: 'x', name: 'X', region: 'Revelwood', u: 0.4, v: 0.6 }] };
    addManualPlaces(world, { source: 'Jason (map picture, 2026-12-21)', places: [{ type: 'Shroud Lair', u: 0.31, v: 0.79 }, { type: 'Shroud Lair', u: 0.32, v: 0.78 }, { type: 'Shroud Lair', u: 0.41, v: 0.6 }] });
    const lairs = world.places.filter((p) => p.type === 'Shroud Lair');
    expect(lairs.map((p) => p.name)).toEqual(['Shroud Lair (Springlands 1)', 'Shroud Lair (Springlands 2)', 'Shroud Lair (Revelwood 1)']);
    expect(lairs[0]).toMatchObject({ id: 'shroud-lair-springlands-1', region: 'Springlands', u: 0.31, v: 0.79, verified: false, source: ['Jason (map picture, 2026-12-21)'], estimated: true });
  });
  it('the 15 lairs are in world.json', () => {
    const w = require('../../packs/enshrouded/data/world.json');
    expect(w.places.filter((p) => p.type === 'Shroud Lair')).toHaveLength(15);
  });
});
