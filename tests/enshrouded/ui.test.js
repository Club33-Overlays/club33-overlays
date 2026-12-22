// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
require('../../app/renderer/ui.js');
const lib = require('../../packs/enshrouded/logic/index.js');
const quests = require('../../packs/enshrouded/ui/quests.js');
const recipes = require('../../packs/enshrouded/ui/recipes.js');
const builds = require('../../packs/enshrouded/ui/builds.js');
const gear = require('../../packs/enshrouded/ui/gear.js');
const farming = require('../../packs/enshrouded/ui/farming.js');
const consumables = require('../../packs/enshrouded/ui/consumables.js');

const data = {
  quests: [{ id: 'q1', name: 'First Steps', region: 'Springlands', main: true, steps: ['Light the Flame', 'Find the Blacksmith'], source: ['s'], verified: true },
    { id: 'q2', name: 'Side Thing', region: 'Revelwood', main: false, steps: [], source: ['wiki'], verified: false }],
  recipes: [{ id: 'r1', name: 'Wood Acid', station: 'Charcoal Kiln', yield: 10, ingredients: [{ name: 'Any wood', qty: 15 }, { name: 'Resin', qty: 2 }], source: ['k'], verified: true }],
  unlocks: [{ id: 'u1', name: 'Resin', unlock: 'Tap trees in Springlands', source: ['x'], verified: false }],
  locations: [{ id: 'l1', name: 'Longkeep', region: 'Springlands', why: 'Resin trees nearby', source: ['l'], verified: false }],
  survivors: [], bosses: [], flames: [{ level: 2, ingredients: [{ name: 'Resin', qty: 5 }], source: ['f'], verified: false }],
  altars: [{ level: 2, ingredients: [{ name: 'Shroud Core', qty: 1 }], verified: false, source: ['a'] }],
  items: [{ id: 'i1', name: 'Old Sword', slot: 'Weapon', stats: { damage: 10 }, source: ['w'], verified: false },
    { id: 'i2', name: 'New Sword', slot: 'Weapon', stats: { damage: 14 }, source: ['w'], verified: false }],
  skills: [{ id: 'n1', name: 'Unity', cost: 1, detail: 'mana', bonuses: { mana: 5 }, source: ['b'], verified: false }],
};

let root, progress, calls;
function ctx() {
  return {
    data, lib, progress,
    setProgress: (patch) => { calls.push(patch); progress = window.C33.deepMerge(progress, patch); return Promise.resolve(progress); },
    openTool: () => {},
  };
}
beforeEach(() => { document.body.innerHTML = '<div id="root"></div>'; root = document.getElementById('root'); progress = {}; calls = []; });

describe('quests tab', () => {
  it('checking a step saves steps[i]=true and shows the next step', () => {
    quests.render(root, ctx());
    const box = root.querySelector('[data-quest="q1"] input[data-step="0"]');
    box.checked = true; box.dispatchEvent(new window.Event('change'));
    expect(calls[0]).toEqual({ quests: { q1: { steps: [true, false], done: false } } });
    quests.render(root, ctx());
    expect(root.querySelector('[data-quest="q1"] .next').textContent).toContain('Find the Blacksmith');
  });
  it('shows the unverified badge only for unverified entries', () => {
    quests.render(root, ctx());
    expect(root.querySelector('[data-quest="q2"] .unverified')).not.toBeNull();
    expect(root.querySelector('[data-quest="q1"] .unverified')).toBeNull();
  });
  it('shows a step\'s place and distances, the level, XP and who you rescue', () => {
    const q3 = { id: 'q3', name: 'A Beehive Smoker', region: 'Springlands', giver: 'Farmer', survivor: 'Emily Fray', level: 6, xp: 300, main: false, order: 3,
      steps: [{ title: 'Investigate The Tavern', at: '"Far Away Fray" Tavern', near: [{ m: 90, dir: 'W', of: 'Brittlebush' }] }, { title: 'Place The Smoker' }],
      rewards: [{ name: 'Beehive Smoker', qty: 1 }], reward: 'Beehive Smoker; unlocks Honey Beehive', rescues: 'Lady Leclair', source: ['enshrouded.tools'], verified: true };
    quests.render(root, { ...ctx(), data: { ...data, quests: [q3] } });
    const card = root.querySelector('[data-quest="q3"]');
    const step = card.querySelector('ol.steps li').textContent;
    expect(step).toContain('Investigate The Tavern');
    expect(step).toContain('"Far Away Fray" Tavern');
    expect(step).toContain('90 m W of Brittlebush');
    expect(card.querySelector('.next').textContent).toContain('Investigate The Tavern');
    expect(card.querySelector('.next').textContent).not.toContain('[object');
    const facts = card.querySelector('.quest-facts').textContent;
    expect(facts).toContain('Level 6'); expect(facts).toContain('300 XP'); expect(facts).toContain('Rescues Lady Leclair');
    expect(card.textContent).toContain('Farmer (Emily Fray)');
    expect(quests.stepText(q3.steps[0])).toBe('Investigate The Tavern — at "Far Away Fray" Tavern (90 m W of Brittlebush)');
    expect(quests.stepText('Plain step')).toBe('Plain step');
  });
});

describe('quests tab: survivors view', () => {
  it('lists survivors with role, rescue, assistants and daily schedule', () => {
    const sv = [{ id: 'npc-oswald-anders', name: 'Oswald Anders', role: 'Blacksmith', type: 'Craftspeople', region: 'Springlands', rescuedAt: 'Ancient Vault (Blacksmith)',
      rescueQuest: 'Find the Sleeping Survivor', assistants: ['Rochelle Anders'], bed: '21:30 to 23:00', up: '6:30 to 8:00', recipes: 223, stations: ['Forge'],
      quests: [{ name: 'Glider', level: 3, xp: 75 }], url: 'https://www.enshrouded.tools/survivors/oswald-anders', source: ['enshrouded.tools'], verified: true }];
    quests.render(root, { ...ctx(), data: { ...data, survivors: sv } });
    root.querySelector('button.view-survivors').click();
    const card = root.querySelector('[data-survivor="npc-oswald-anders"]');
    expect(card).not.toBeNull();
    const t = card.textContent;
    for (const x of ['Blacksmith', 'Springlands', 'Ancient Vault (Blacksmith)', 'Find the Sleeping Survivor', 'Rochelle Anders', '21:30 to 23:00', '6:30 to 8:00', '223 recipes', 'Forge', 'Glider']) expect(t).toContain(x);
    root.querySelector('button.view-quests').click();
    expect(root.querySelector('[data-survivor]')).toBeNull();
    expect(root.querySelector('[data-quest="q1"]')).not.toBeNull();
  });
});

describe('recipes tab: many recipes', () => {
  it('shows 120 at a time with a Show more button, plus time, tools and level', () => {
    const many = Array.from({ length: 300 }, (_, i) => ({ id: `x${i}`, name: `Thing ${i}`, station: 'Kitchen', yield: 5, seconds: 90, needs: ['Cooking Station'], water: 5, level: 20,
      ingredients: [{ name: 'Salt', qty: 1 }], source: ['enshrouded.tools'], verified: true }));
    recipes.render(root, { ...ctx(), data: { ...data, recipes: many } });
    expect(root.querySelectorAll('[data-recipe]').length).toBe(120);
    const t = root.querySelector('[data-recipe="x0"]').textContent;
    expect(t).toContain('1 min 30s'); expect(t).toContain('needs Cooking Station'); expect(t).toContain('5 water'); expect(t).toContain('Lv 20');
    root.querySelector('button.more').click();
    expect(root.querySelectorAll('[data-recipe]').length).toBe(240);
  });
});

describe('food, potions, gems and spells', () => {
  const items = [
    { id: 'beef-stew', name: 'Beef Stew', kind: 'food', rarity: 'Uncommon', foodType: 'Meat', duration: '50 min', stats: [{ stat: 'Health', value: '240' }],
      recipe: { station: 'Kitchen', needs: ['Cooking Station'], seconds: 360, makes: 5, ingredients: [{ name: 'Eggs', qty: 2 }] }, unlock: 'start the quest Cooking Warm Food',
      url: 'https://www.enshrouded.tools/items/beef-stew', source: ['enshrouded.tools'], verified: true },
    { id: 'gem-of-burning', name: 'Gem of Burning', kind: 'gem', rarity: 'Common', itemLevel: '1 to 105', stats: [{ stat: 'Fire Damage per Second', value: '6' }],
      found: { places: 1, firstPlace: "Moth's Grove" }, chests: 12, droppedBy: ['Hollow Reaper'], source: ['enshrouded.tools'], verified: true }];
  it('lists them with buffs, recipe, unlock and where to find them, filtered by kind', () => {
    consumables.render(root, { ...ctx(), data: { ...data, consumables: { items } } });
    const stew = root.querySelector('[data-consumable="beef-stew"]').textContent;
    for (const x of ['Beef Stew', 'Meat', '50 min', 'Health 240', 'Kitchen', 'needs Cooking Station', 'makes 5', '2 × Eggs', 'Unlocks: start the quest Cooking Warm Food']) expect(stew).toContain(x);
    const gem = root.querySelector('[data-consumable="gem-of-burning"]').textContent;
    for (const x of ['Fire Damage per Second 6', "Moth's Grove", '12 chests', 'Hollow Reaper', 'item level 1 to 105']) expect(gem).toContain(x);
    const sel = root.querySelector('select.kind'); sel.value = 'gem'; sel.dispatchEvent(new window.Event('change'));
    expect(root.querySelector('[data-consumable="beef-stew"]')).toBeNull();
    expect(root.querySelector('[data-consumable="gem-of-burning"]')).not.toBeNull();
  });
});

describe('recipes tab', () => {
  it('pinning a recipe shows its still-needed list', () => {
    progress = { have: { 'Any wood': 5 } };
    recipes.render(root, ctx());
    root.querySelector('[data-recipe="r1"] button.pin').click();
    expect(calls[0]).toEqual({ recipes: { pinned: [{ id: 'r1', crafts: 1 }] } });
    recipes.render(root, ctx());
    const need = root.querySelector('.needs').textContent;
    expect(need).toContain('Any wood'); expect(need).toContain('5 / 15');
  });
});

describe('builds tab', () => {
  it('pasting a bad code shows an error and does not throw', () => {
    builds.render(root, ctx());
    root.querySelector('textarea.paste').value = 'garbage';
    expect(() => root.querySelector('button.import').click()).not.toThrow();
    expect(root.querySelector('.error').textContent).toBe('not a Club 33 build code');
  });
  it('a shared code carries the build\'s gear, and only well-formed pieces', () => {
    const code = lib.encodeBuild({ name: 'Tank', nodes: [], gear: [], tree: {}, loadout: [{ slot: 'feet', slug: 'hawk-boots', name: 'Hawk Boots', rarity: 'Rare' }, { slot: 'bogus', name: 1 }, null] });
    builds.render(root, ctx());
    root.querySelector('textarea.paste').value = code;
    root.querySelector('button.import').click();
    const added = calls.at(-1).builds.at(-1);
    expect(added.loadout).toEqual([{ slot: 'feet', slug: 'hawk-boots', name: 'Hawk Boots', rarity: 'Rare' }]);
  });
  it('the old Codex gear list and its totals are gone', () => {
    progress = { builds: [{ id: 'b1', name: 'Mage', nodes: [{ id: 'n1' }], gear: [] }], activeBuildId: 'b1' };
    builds.render(root, ctx());
    expect(root.querySelector('.totals')).toBeNull();
    expect(root.querySelector('select.add-gear')).toBeNull();
  });
  it('a build\'s gear: pick an item for a slot from the gear catalog, set its rarity, remove it', () => {
    const gear = { items: [{ slug: 'hawk-boots', name: 'Hawk Boots', category: 'Armor', type: 'Feet', rarity: 'Rare', level: [15, 25] },
      { slug: 'iron-sword', name: 'Iron Sword', category: 'Weapons', type: 'One-Handed Sword', rarity: 'Common', level: [10, 10] }] };
    progress = { builds: [{ id: 'b1', name: 'Tank', nodes: [], gear: [] }], activeBuildId: 'b1' };
    const c = { ...ctx(), data: { ...data, gear } };
    builds.render(root, c);
    const ed = root.querySelector('[data-section="loadout-edit"]');
    const feet = ed.querySelector('input[data-slot="feet"]');
    expect(ed.querySelector(`datalist#${feet.getAttribute('list')}`).textContent).toContain('Hawk Boots');
    expect(ed.querySelector(`datalist#${feet.getAttribute('list')}`).textContent).not.toContain('Iron Sword');
    feet.value = 'Hawk Boots'; feet.dispatchEvent(new window.Event('change'));
    expect(calls.at(-1).builds[0].loadout).toEqual([{ slot: 'feet', slug: 'hawk-boots', name: 'Hawk Boots', rarity: 'Rare' }]);
    builds.render(root, { ...c, progress });
    const rar = root.querySelector('[data-section="loadout-edit"] select[data-rarity-slot="feet"]');
    rar.value = 'Legendary'; rar.dispatchEvent(new window.Event('change'));
    expect(calls.at(-1).builds[0].loadout[0].rarity).toBe('Legendary');
    builds.render(root, { ...c, progress });
    root.querySelector('[data-section="loadout-edit"] button[data-remove="feet"]').click();
    expect(calls.at(-1).builds[0].loadout).toEqual([]);
  });
});

describe('gear tab', () => {
  it('compares two items with better side marked', () => {
    gear.render(root, ctx());
    root.querySelector('select.cmp-a').value = 'i1';
    root.querySelector('select.cmp-a').dispatchEvent(new window.Event('change'));
    root.querySelector('select.cmp-b').value = 'i2';
    root.querySelector('select.cmp-b').dispatchEvent(new window.Event('change'));
    const row = root.querySelector('.compare tr[data-stat="damage"]');
    expect(row.className).toContain('better-b');
  });
  it('compares pieces from the gear catalog at their own rarity and top level', () => {
    const g = { items: [
      { slug: 'a-boots', name: 'A Boots', category: 'Armor', type: 'Feet', rarity: 'Rare', level: [20, 20], base: {}, armorByRarity: { Rare: { physical: [30, 30] } }, perksByRarity: [] },
      { slug: 'b-boots', name: 'B Boots', category: 'Armor', type: 'Feet', rarity: 'Epic', level: [30, 30], base: {}, armorByRarity: { Epic: { physical: [45, 45] } }, perksByRarity: [] }] };
    gear.render(root, { ...ctx(), data: { ...data, items: [], gear: g } });
    const a = root.querySelector('select.cmp-a'); a.value = 'gear:a-boots'; a.dispatchEvent(new window.Event('change'));
    const b = root.querySelector('select.cmp-b'); b.value = 'gear:b-boots'; b.dispatchEvent(new window.Event('change'));
    const row = root.querySelector('.compare tr[data-stat="Physical Armor"]');
    expect(row.className).toContain('better-b');
    expect(row.textContent).toContain('45');
  });
});

describe('farming tab', () => {
  it('finds where a material comes from across data', () => {
    farming.render(root, ctx(), { material: 'Resin' });
    const t = root.querySelector('.farm-results').textContent;
    expect(t).toContain('Tap trees in Springlands');
    expect(t).toContain('Longkeep');
  });
  it('lists the places where a plant or ore grows, lowest level first, and item drops', () => {
    const world = { regions: [], places: [
      { id: 'b', name: 'Big Mine', region: 'Revelwood', type: 'Mine', level: 15, ores: ['Salt', 'Iron Ore'] },
      { id: 'a', name: 'Rookmore', region: 'Springlands', type: 'Village', level: 3, ores: ['Flintstone', 'Salt'] },
      { id: 'c', name: 'Pond', region: 'Springlands', level: 2, plants: ['Penny Bun'] }] };
    const consumables = { items: [{ id: 'g', name: 'Gem of Skulls', droppedBy: ['Hollow Reaper'], chests: 3, found: { places: 1, firstPlace: 'Hollow Halls' } }] };
    const hits = farming.sourcesFor({ ...data, world, consumables }, 'salt');
    const found = hits.filter((x) => x.kind === 'Found at');
    expect(found.map((x) => x.title)).toEqual(['Rookmore (Springlands, Lv 3)', 'Big Mine (Revelwood, Lv 15)']);
    const gem = farming.sourcesFor({ ...data, world, consumables }, 'Gem of Skulls');
    expect(gem.find((x) => x.kind === 'Drops and chests').text).toContain('dropped by Hollow Reaper');
  });
});

describe('farming tab: navigate to a material', () => {
  it('each place it is found has Navigate, and Show all puts every spot on the map', () => {
    const world = { regions: [], places: [{ id: 'a', name: 'Rookmore', region: 'Springlands', level: 3, u: 0.3, v: 0.8, ores: ['Salt'] }] };
    let opened = null;
    farming.render(root, { ...ctx(), data: { ...data, world }, openTool: (t) => { opened = t; } }, { material: 'Salt' });
    root.querySelector('.farm-results button.nav-go').click();
    expect(calls.at(-1).nav.target).toMatchObject({ u: 0.3, v: 0.8 });
    expect(calls.at(-1).nav.target.label).toContain('Salt');
    root.querySelector('button.farm-map').click();
    expect(opened).toBe('world');
  });
});

describe('review fixes: tools', () => {
  it('ticking every step marks the quest done', () => {
    progress = { quests: { q1: { steps: [true, false] } } };
    quests.render(root, ctx());
    const box = root.querySelector('[data-quest="q1"] input[data-step="1"]');
    box.checked = true; box.dispatchEvent(new window.Event('change'));
    expect(calls[0]).toEqual({ quests: { q1: { steps: [true, true], done: true } } });
  });
  it('a hostile build code with null/garbage entries imports safely and the tab still renders (finding 6)', async () => {
    const code = lib.encodeBuild({ name: 'Bad', nodes: [null, 5, { id: 'n1', bonuses: 'x' }, { id: 'n1', bonuses: { mana: 'a', hp: 3 } }], gear: [null, { id: 7 }] });
    builds.render(root, ctx());
    root.querySelector('textarea.paste').value = code;
    root.querySelector('button.import').click();
    await new Promise((r) => setTimeout(r, 0));
    const saved = progress.builds[0];
    expect(saved.nodes).toEqual([{ id: 'n1', bonuses: {} }, { id: 'n1', bonuses: { hp: 3 } }]);
    expect(saved.gear).toEqual([{ id: '7' }]);
    expect(() => builds.render(root, ctx())).not.toThrow();
  });
  it('resolve tolerates junk already saved in progress', () => {
    progress = { builds: [{ id: 'b', name: 'Old', nodes: [null], gear: [undefined] }], activeBuildId: 'b' };
    expect(() => builds.render(root, ctx())).not.toThrow();
  });
  it('gear tab lets players add upgrade levels to an item (finding 8)', async () => {
    gear.render(root, ctx());
    root.querySelector('select.ul-item').value = 'i1';
    root.querySelector('input.ul-level').value = '2';
    root.querySelector('input.ul-ings').value = 'Iron Bars: 4, Resin: 1';
    root.querySelector('button.ul-add').click();
    await new Promise((r) => setTimeout(r, 0));
    expect(progress.itemUpgrades.i1).toEqual([{ level: 2, ingredients: [{ name: 'Iron Bars', qty: 4 }, { name: 'Resin', qty: 1 }] }]);
  });
});
