import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
const { buildGear, parsePage } = require('../../tools/build_gear.js');

const IN = path.join(__dirname, '..', '..', 'tools', 'input', 'c33-gear-pages.json');
const HAVE = fs.existsSync(IN);   // tools/input is not in the installed app's source copy
const tree = require('../../packs/enshrouded/data/tree.json');
const pages = HAVE ? JSON.parse(fs.readFileSync(IN, 'utf8')).items : [];
const page = (slug) => pages.find((p) => p.url.endsWith(`/items/${slug}`));

describe.skipIf(!HAVE)('gear pages from enshrouded.tools', () => {
  it('armor: level range, base stats, armor per rarity, stacking rarity bonuses with skill ranks', () => {
    const it = parsePage(page('radiant-paladin-chestplate'), tree);
    expect(it).toMatchObject({ slug: 'radiant-paladin-chestplate', name: 'Radiant Paladin Chestplate', category: 'Armor', type: 'Chest', cls: 'Warrior', level: [30, 55], set: 'Radiant Paladin Set' });
    expect(it.base).toMatchObject({ Health: 300, Stamina: 30, 'Frost Resistance': 4 });
    expect(it.armorByRarity.Common).toEqual({ physical: [78, 138], magical: [39, 69] });
    expect(it.armorByRarity.Legendary).toEqual({ physical: [88, 148], magical: [44, 74] });
    expect(it.perksByRarity).toEqual([
      { rarity: 'Common', name: 'Cutting Armor' },
      { rarity: 'Uncommon', name: 'Health', value: 100 },
      { rarity: 'Rare', name: 'Blood Rage', value: 1, skill: true },
      { rarity: 'Epic', name: 'Piercing Armor' },
      { rarity: 'Legendary', name: 'Veteran', value: 1, skill: true },
    ]);
  });
  it('in-game text, where it drops and how it is crafted (no site write-up)', () => {
    const gs = parsePage(page('shroud-vessels-greatsword'), tree);
    expect(gs.inGameText).toMatch(/^A tainted blade\./);
    expect(gs.about).toBeUndefined();
    expect(gs.droppedBy).toEqual([{ name: 'Vorgoth', kind: 'Boss' }]);
    const ch = parsePage(page('adventurer-chest-crafted'), tree);
    expect(ch.craft).toEqual({ at: 'Blacksmith', needs: 'Forge', materials: [['Bones', 2], ['Dried Fur', 2], ['Copper Bars', 4], ['Amber', 4], ['Giant Critter Scales', 3]] });
  });
  it('page labels are never taken for perks', () => {
    const bad = buildGear(pages, tree).items.flatMap((i) => i.perksByRarity.map((p) => p.name)).filter((n) => /^(Item level|Upgrade tiers|Tier \d+)$/.test(n));
    expect(bad).toEqual([]);
  });
  it('weapons: damage mix, multiplier, attack speed, parry power', () => {
    const it = parsePage(page('abyssal-wing-axe'), tree);
    expect(it).toMatchObject({ category: 'Weapons', type: 'Two-Handed Axe', level: [1, 55] });
    expect(it.weapon).toEqual({ damageTypes: { Cutting: 0.5, Shroud: 0.5 }, multiplier: 1.5, speed: 0.77, parry: 0.55 });
  });
  it('crafted versions keep their level and variant', () => {
    const it = parsePage(page('lupas-scalper-crafted-level-46'), tree);
    expect(it).toMatchObject({ name: "Lupa's Scalper", variant: 'crafted', level: [46, 46], type: 'Daggers', cls: 'Ranger' });
    expect(it.weapon.damageTypes).toEqual({ Piercing: 1 });
    expect(it.weapon.speed).toBe(0.4);
  });
  it('rings with a flat perk list; shields with block and a skill perk', () => {
    const ring = parsePage(page('alchemists-ring'), tree);
    expect(ring).toMatchObject({ category: 'Rings', level: [2, 2], base: { Health: 15, 'Health Regeneration': 3, 'Time In The Shroud': 30 } });
    expect(ring.perksByRarity).toEqual([{ rarity: 'Common', name: 'Health', value: 20 }]);
    const sh = parsePage(page('astrodome-shield-crafted'), tree);
    expect(sh).toMatchObject({ category: 'Shields', variant: 'crafted', level: [45, 45], block: 22 });
    expect(sh.weapon.parry).toBe(1.15);
    expect(sh.perksByRarity.find((p) => p.name === 'Vigorous Deflection')).toMatchObject({ skill: true, value: 1 });
  });
  it('the whole set: 1,229 items, every one with a type, a level and its page', () => {
    const g = buildGear(pages, tree);
    expect(g.items.length).toBe(1229);
    for (const it of g.items) {
      expect(it.type && it.name && it.url).toBeTruthy();
      expect(it.level[0]).toBeGreaterThanOrEqual(0);
    }
    const cats = {}; g.items.forEach((x) => { cats[x.category] = (cats[x.category] || 0) + 1; });
    expect(cats).toEqual({ Armor: 765, Weapons: 367, Shields: 59, Rings: 38 });
    expect(g.source).toMatch(/enshrouded\.tools/);
  });
});

describe('tool pages (Tools and gear)', () => {
  const tree = require('../../packs/enshrouded/data/tree.json');
  it('reads a pickaxe perk list where the sign and number are separate lines', () => {
    const lines = ['Items', '/', 'Tools and gear', '/', 'Iron Pickaxe', 'Iron Pickaxe', 'Rare', 'Pickaxes', 'Item level', '20', 'Stamina Cost', '2',
      'Perks', 'Stamina Regeneration', '+', '12', 'Stamina', '+', '16', 'Mason', '+', '1', 'Increases the skill level of Mason', 'How to craft'];
    const it = require('../../tools/build_gear.js').parsePage({ url: 'https://www.enshrouded.tools/items/iron-pickaxe', lines }, tree);
    expect(it.category).toBe('Tools and gear');
    expect(it.perksByRarity).toEqual([
      { rarity: 'Rare', name: 'Stamina Regeneration', value: 12 },
      { rarity: 'Rare', name: 'Stamina', value: 16 },
      { rarity: 'Rare', name: 'Mason', value: 1, skill: true },
    ]);
  });
});

describe('gear: where it drops from chests, and no copied write-ups', () => {
  const tree = require('../../packs/enshrouded/data/tree.json');
  const lines = ['Items', '/', 'Two-Handed Axes', '/', 'Abyssal Wing Axe', 'Abyssal Wing Axe', 'Common', 'Two-Handed Axe', 'About', 'A long write-up by the site.',
    'Found in chests', '347 chests can roll it', "120 gold, 227 silver; 195 in the Veilwater Basin, 117 in Cinder's Cradle, 7 in the Kindlewastes, 6 in the Revelwood; 13 inside the Hollow Halls.", 'Bonus per rarity'];
  const item = parsePage({ url: 'https://www.enshrouded.tools/items/abyssal-wing-axe', lines }, tree);
  it('reads the chest count, gold/silver split and the regions', () => {
    expect(item.chests).toEqual({ total: 347, gold: 120, silver: 227, regions: { 'Veilwater Basin': 195, "Cinder's Cradle": 117, Kindlewastes: 7, Revelwood: 6 }, hollowHalls: 13 });
  });
  it('keeps no site write-up', () => { expect(item.about).toBeUndefined(); });
});

describe('gear: fixed places in the world', () => {
  const tree = require('../../packs/enshrouded/data/tree.json');
  const lines = ['Items', '/', 'Rings', '/', 'Ancestral Star', 'Ancestral Star', 'Rare', 'Ring', 'Where to find it', 'One in Embervale', 'At Hidden Tomb Entry',
    'In a cave, 79 m under the rock. The nearest opening to the sky is about 63 m north-east, 20 m higher.', 'Show the opening',
    'About 80 m east of Gardens Of Earthly Delights', 'In a buried room, 28 m below the surface.', 'Perks'];
  const item = parsePage({ url: 'https://www.enshrouded.tools/items/ancestral-star', lines }, tree);
  it('keeps the count and each spot (a place, or a distance from one), with a short depth note', () => {
    expect(item.found).toEqual({ count: 1, spots: [{ where: 'At Hidden Tomb Entry', note: 'in a cave, 79 m under the rock' }, { where: 'About 80 m east of Gardens Of Earthly Delights', note: 'in a buried room, 28 m below the surface' }] });
  });
});
