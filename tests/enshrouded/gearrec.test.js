import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { JSDOM } from 'jsdom';

const { parseCharacter, readCharacterSave, classifyInventorySlot } = require('../../packs/enshrouded/logic/savechar.js');
const { planImport } = require('../../packs/enshrouded/logic/importchar.js');
const { ARCHETYPES, inferArchetype, computeItemStats, scoreItem, recommendGear } = require('../../packs/enshrouded/logic/gearrec.js');
const gameids = require('../../packs/enshrouded/data/gameids.json');
const itemstats = require('../../packs/enshrouded/data/itemstats.json');
const skillsData = require('../../packs/enshrouded/data/tree.json').nodes; // the skill tree (the old Codex skills.json is retired)

// Helper: build a synthetic item record in Enshrouded's binary format
function buildItemRecord({ slot, idHex, count = 1, level, upgrades, gem }) {
  const bytes = [];
  const pushU16 = (v) => { bytes.push(v & 0xff, (v >>> 8) & 0xff); };
  const pushU32 = (v) => { bytes.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff); };
  const id = parseInt(idHex, 16) >>> 0;
  let fl = 0;
  if (level !== undefined) fl |= 1;
  if (upgrades) fl |= 16;
  if (gem) fl |= 32;
  bytes.push(slot & 0xff);
  pushU32(id);
  pushU16(count);
  bytes.push(fl);
  if (level !== undefined) bytes.push(level & 0xff);
  if (upgrades) { bytes.push(upgrades.unlocked & 0xff, upgrades.applied & 0xff); }
  if (gem) { pushU32(parseInt(gem.idHex, 16) >>> 0); bytes.push(gem.level & 0xff); }
  return bytes;
}

// Helper: build synthetic character_data + player_character blocks
function buildSyntheticCharacter({ name = 'TestHero', level = 25, xp = 5000, skills = [], equipped = [], bag = [], extra = [], junkPrefix = [] }) {
  // character_data: 5 bytes header + u32 nameLen + utf8 name + padding
  const nameBytes = Buffer.from(name, 'utf8');
  const cd = Buffer.alloc(16 + nameBytes.length);
  cd.writeUInt32LE(nameBytes.length, 5);
  nameBytes.copy(cd, 9);

  // player_character: 58 bytes header + u32 level + u32 xp + u32 nSkills + skills + junkPrefix + mask + equipped + invHeader + bag + extra + 22-byte tail
  const parts = [];
  const head = Buffer.alloc(70);
  head.writeUInt32LE(level, 58);
  head.writeUInt32LE(xp, 62);
  head.writeUInt32LE(skills.length, 66);
  parts.push(head);

  for (const s of skills) {
    const sb = Buffer.alloc(5);
    sb.writeUInt32LE(s.id >>> 0, 0);
    sb[4] = s.rank & 0xff;
    parts.push(sb);
  }

  if (junkPrefix.length) parts.push(Buffer.from(junkPrefix));

  // Equipped bitmask + sequential records (slot 0, 1, 2...)
  let mask = 0;
  const eqSorted = [...equipped].sort((a, b) => a.pos - b.pos);
  for (const e of eqSorted) mask |= (1 << e.pos);
  const maskBuf = Buffer.alloc(4);
  maskBuf.writeUInt32LE(mask >>> 0, 0);
  parts.push(maskBuf);
  eqSorted.forEach((e, idx) => {
    parts.push(Buffer.from(buildItemRecord({ ...e, slot: idx })));
  });

  // Inventory header [05][nBag][00][nExtra]
  parts.push(Buffer.from([5, bag.length, 0, extra.length]));
  for (const b of bag) parts.push(Buffer.from(buildItemRecord(b)));
  for (const ex of extra) parts.push(Buffer.from(buildItemRecord(ex)));

  // 22-byte tail starting with 02 00 03 00
  const tail = Buffer.alloc(22);
  tail[0] = 2; tail[1] = 0; tail[2] = 3; tail[3] = 0;
  parts.push(tail);

  return { characterData: new Uint8Array(cd), playerCharacter: new Uint8Array(Buffer.concat(parts)) };
}

// Find real item IDs from gameids + itemstats for deterministic tests
const findIdByName = (name) => {
  const hit = Object.entries(gameids.items).find(([, v]) => v[0] === name);
  if (!hit) throw new Error('Item not found in gameids: ' + name);
  return hit[0];
};

describe('merged gameids & itemstats datasets', () => {
  it('merges the 765 missing item IDs into gameids.json without losing existing items', () => {
    expect(Object.keys(gameids.items).length).toBeGreaterThanOrEqual(4290);
    // Previously unknown ID in character2.ksd is now resolved
    expect(gameids.items['2fbb2056']).toBeTruthy();
    expect(gameids.items['2fbb2056'][0]).toBeTruthy();
    expect(gameids.credits).toContain('Nicolas Ferreira');
  });

  it('ships compact itemstats.json with source, verified flag, balancing, and >= 1986 stat items', () => {
    expect(itemstats.source).toContain('Nicolas Ferreira');
    expect(itemstats.verified).toBe(false);
    expect(itemstats.balancing.armorOffset).toBe(23);
    expect(itemstats.balancing.armorGradient).toBe(15);
    expect(Object.keys(itemstats.items).length).toBeGreaterThanOrEqual(1986);
    const withStats = Object.values(itemstats.items).filter((i) => i.ar || i.dm || i.a || i.p);
    expect(withStats.length).toBeGreaterThanOrEqual(1960);
  });
});

describe('savechar.js Phase 1 upgrades', () => {
  it('classifies inventory slots into backpack, actionbar1 (16-23), and actionbar2 (24-31)', () => {
    expect(classifyInventorySlot('bag', 0)).toEqual({ section: 'backpack' });
    expect(classifyInventorySlot('bag', 15)).toEqual({ section: 'backpack' });
    expect(classifyInventorySlot('bag', 16)).toEqual({ section: 'actionbar1', bar: 1, barSlot: 1 });
    expect(classifyInventorySlot('bag', 23)).toEqual({ section: 'actionbar1', bar: 1, barSlot: 8 });
    expect(classifyInventorySlot('bag', 24)).toEqual({ section: 'actionbar2', bar: 2, barSlot: 1 });
    expect(classifyInventorySlot('bag', 31)).toEqual({ section: 'actionbar2', bar: 2, barSlot: 8 });
    expect(classifyInventorySlot('bag', 32)).toEqual({ section: 'backpack' });
    expect(classifyInventorySlot('extra', 16)).toEqual({ section: 'backpack' });
  });

  it('decodes sequential equipped slots cleanly, preserving upgrades, socketed gems, and action-bar labels', () => {
    const helmId = findIdByName('Elder Hat');
    const chestId = findIdByName('Radiant Paladin Chestplate');
    const axeId = findIdByName('Deeproot Axe');
    const wandId = findIdByName('Ritual Tempest Wand');
    const gemEntry = Object.entries(gameids.items).find(([, v]) => /Gem of /i.test(v[0]));
    expect(gemEntry).toBeTruthy();
    const [gemId, [gemName]] = gemEntry;

    // Add a fake non-sequential mask earlier in junkPrefix that used to trigger ambiguity
    const fakeNonSeq = [
      0x20, 0x00, 0x00, 0x00, // fake mask with bit 5 set
      ...buildItemRecord({ slot: 9, idHex: helmId, level: 10 }), // non-sequential slot byte 9 != 0
    ];

    const blocks = buildSyntheticCharacter({
      name: 'SyntheticHero',
      level: 25,
      junkPrefix: fakeNonSeq,
      equipped: [
        { pos: 5, idHex: helmId, level: 28, upgrades: { unlocked: 5, applied: 3 } },
        { pos: 6, idHex: chestId, level: 28, upgrades: { unlocked: 1, applied: 0 } },
      ],
      bag: [
        { slot: 2, idHex: wandId, level: 20, upgrades: { unlocked: 4, applied: 1 } },
        { slot: 16, idHex: axeId, level: 25, upgrades: { unlocked: 5, applied: 5 }, gem: { idHex: gemId, level: 7 } },
        { slot: 24, idHex: wandId, level: 25, upgrades: { unlocked: 5, applied: 4 } },
      ],
    });

    const parsed = parseCharacter(blocks, gameids);
    expect(parsed.warnings).toEqual([]);
    expect(parsed.equipped).toHaveLength(2);
    expect(parsed.equipped[0]).toMatchObject({
      pos: 5,
      slot: 'helmet',
      name: 'Elder Hat',
      level: 28,
      upgrades: { applied: 3, unlocked: 5 },
    });
    expect(parsed.equipped[1]).toMatchObject({
      pos: 6,
      slot: 'chest',
      name: 'Radiant Paladin Chestplate',
      upgrades: { applied: 0, unlocked: 1 },
    });

    const bpWand = parsed.items.find((i) => i.slot === 2);
    expect(bpWand).toMatchObject({ section: 'backpack', upgrades: { applied: 1, unlocked: 4 } });
    expect(bpWand.bar).toBeUndefined();

    const bar1Axe = parsed.items.find((i) => i.slot === 16);
    expect(bar1Axe).toMatchObject({
      section: 'actionbar1',
      bar: 1,
      barSlot: 1,
      name: 'Deeproot Axe',
      level: 25,
      upgrades: { applied: 5, unlocked: 5 },
      gem: { id: gemId, name: gemName, level: 7 },
    });

    const bar2Wand = parsed.items.find((i) => i.slot === 24);
    expect(bar2Wand).toMatchObject({ section: 'actionbar2', bar: 2, barSlot: 1 });
  });

  const LIVE_MAX3GS = '/workspace/quest-research/saves/character1.ksd';
  it.skipIf(!fs.existsSync(LIVE_MAX3GS))('decodes live Max3Gs character1.ksd without ambiguity warnings', () => {
    const zstd = (f) => new Uint8Array(zlib.zstdDecompressSync(f));
    const c = readCharacterSave(fs.readFileSync(LIVE_MAX3GS), gameids, zstd);
    expect(c.name).toBe('Max3Gs');
    expect(c.level).toBe(25);
    expect(c.warnings).toEqual([]);
    expect(c.equipped).toHaveLength(11);
    expect(c.equipped.find((e) => e.slot === 'helmet')).toMatchObject({ name: 'Elder Hat', level: 28, upgrades: { applied: 0, unlocked: 1 } });
    const bar1Weapons = c.items.filter((i) => i.bar === 1 && i.barSlot <= 5);
    expect(bar1Weapons).toHaveLength(5);
    expect(bar1Weapons[0]).toMatchObject({ name: 'Deeproot Axe', level: 25, upgrades: { applied: 5, unlocked: 5 } });
  });
});

describe('gearrec.js scoring & recommendations', () => {
  it('infers archetypes from learned skills', () => {
    expect(inferArchetype([], skillsData).archetype).toBe('balanced');
    expect(inferArchetype([
      { name: 'Blink', rank: 1 },
      { name: 'Water Aura', rank: 1 },
      { name: 'Intelligence', rank: 3 },
      { name: 'Spirit', rank: 2 },
    ], skillsData).archetype).toBe('mage');
    expect(inferArchetype([
      { name: 'Sharpshooter', rank: 2 },
      { name: 'Dexterity', rank: 3 },
      { name: 'Multishot', rank: 1 },
    ], skillsData).archetype).toBe('ranger');
    expect(inferArchetype([
      { name: 'Heavy Specialization', rank: 2 },
      { name: 'Constitution', rank: 3 },
      { name: 'Strength', rank: 2 },
    ], skillsData).archetype).toBe('warrior');
  });

  it('computes armor, weapon damage, and max-upgrade potential accurately', () => {
    const chestId = findIdByName('Radiant Paladin Chestplate');
    const axeId = findIdByName('Deeproot Axe');

    const chestNow = computeItemStats({ id: chestId, level: 28, upgrades: { applied: 0, unlocked: 1 } }, itemstats);
    const chestMax = computeItemStats({ id: chestId, level: 28, upgrades: { applied: 0, unlocked: 1 } }, itemstats, { atMaxUpgrades: true });
    expect(chestNow.totalArmor).toBeGreaterThan(80);
    expect(chestMax.totalArmor).toBeGreaterThan(chestNow.totalArmor);

    const axeNow = computeItemStats({ id: axeId, level: 25, upgrades: { applied: 5, unlocked: 5 } }, itemstats);
    expect(axeNow.weaponDamage).toBeGreaterThan(50);
  });

  it('recommends equip-now, upgrade-candidate, and upgrade-equipped appropriately across archetypes', () => {
    const weakHelm = findIdByName('Scout Hood');
    const strongHelm = findIdByName('Elder Hat');
    const weakAxe = findIdByName('Iron Axe');
    const strongAxe = findIdByName('Deeproot Axe');
    const manaRing = findIdByName('Superior Ring of Mana');
    const ancientRing = findIdByName('Ring of the Ancients');

    const char = {
      name: 'Tester',
      level: 25,
      skills: [{ name: 'Intelligence', rank: 4 }, { name: 'Blink', rank: 1 }],
      equipped: [
        { pos: 5, slot: 'helmet', id: weakHelm, name: 'Scout Hood', rarity: 'Uncommon', level: 10, upgrades: { applied: 2, unlocked: 2 } },
        { pos: 10, slot: 'ring 1', id: manaRing, name: 'Superior Ring of Mana', rarity: 'Uncommon', level: 20, upgrades: { applied: 0, unlocked: 2 } },
      ],
      items: [
        { where: 'bag', slot: 0, section: 'backpack', id: strongHelm, name: 'Elder Hat', rarity: 'Legendary', level: 28, count: 1, upgrades: { applied: 0, unlocked: 1 } },
        { where: 'bag', slot: 1, section: 'backpack', id: ancientRing, name: 'Ring of the Ancients', rarity: 'Legendary', level: 20, count: 1, upgrades: { applied: 0, unlocked: 5 } },
        { where: 'bag', slot: 2, section: 'backpack', id: strongAxe, name: 'Deeproot Axe', rarity: 'Legendary', level: 25, count: 1, upgrades: { applied: 5, unlocked: 5 } },
        { where: 'bag', slot: 16, section: 'actionbar1', bar: 1, barSlot: 1, id: weakAxe, name: 'Iron Axe', rarity: 'Rare', level: 15, count: 1, upgrades: { applied: 0, unlocked: 3 } },
      ],
    };

    const rec = recommendGear(char, { itemstats, gameids, skills: skillsData }, { archetype: 'auto' });
    expect(rec.archetype).toBe('mage');
    expect(rec.yourGear.equipped).toHaveLength(2);
    expect(rec.yourGear.actionBar).toHaveLength(1);

    const equipNows = rec.suggestions.filter((s) => s.kind === 'equip-now');
    expect(equipNows.some((s) => s.slot === 'helmet' && s.candidate.name === 'Elder Hat')).toBe(true);
    expect(equipNows.some((s) => s.slot === 'ring 2' && s.candidate.name === 'Ring of the Ancients')).toBe(true);
    expect(equipNows.some((s) => s.slot === 'Melee weapon' && s.candidate.name === 'Deeproot Axe')).toBe(true);

    // Archetype weighting: Elder Hat (Mage) scores higher for Mage than Warrior
    const elderMage = scoreItem({ id: strongHelm, rarity: 'Legendary', level: 28 }, itemstats, 'mage');
    const elderWarrior = scoreItem({ id: strongHelm, rarity: 'Legendary', level: 28 }, itemstats, 'warrior');
    expect(elderMage.currentScore).toBeGreaterThan(elderWarrior.currentScore);
  });

  it('planImport preserves items and skills on patch.character for the Gear tab', () => {
    const parsed = {
      name: 'Max3Gs', level: 25, xp: 1000,
      skills: [{ id: 1, name: 'Blink', rank: 1, max: 1, detail: '' }],
      equipped: [{ pos: 5, slot: 'helmet', id: findIdByName('Elder Hat'), name: 'Elder Hat', rarity: 'Legendary', level: 28, upgrades: { applied: 0, unlocked: 1 } }],
      items: [{ where: 'bag', slot: 16, section: 'actionbar1', bar: 1, barSlot: 1, id: findIdByName('Deeproot Axe'), name: 'Deeproot Axe', count: 1, rarity: 'Legendary', level: 25, upgrades: { applied: 5, unlocked: 5 } }],
      warnings: [],
      knowledge: {},
    };
    const plan = planImport(parsed, { skills: skillsData, items: [], recipes: [], blocks: [], gameids }, {}, new Date('2026-12-20T00:00:00Z'));
    expect(plan.patch.character.items).toHaveLength(1);
    expect(plan.patch.character.skills).toHaveLength(1);
    expect(plan.patch.character.equipped[0].upgrades).toEqual({ applied: 0, unlocked: 1 });
  });
});

describe('Gear tab UI integration', () => {
  it('renders Your Gear action-bar weapons, upgrade suggestions, and playstyle selector', async () => {
    const dom = new JSDOM('<!doctype html><div id="root"></div>');
    globalThis.document = dom.window.document;
    globalThis.Node = dom.window.Node;
    globalThis.C33 = require('../../app/renderer/ui.js');
    globalThis.C33Tools = { charscreen: require('../../packs/enshrouded/ui/charscreen.js') };
    const gearUi = require('../../packs/enshrouded/ui/gear.js');
    const lib = require('../../packs/enshrouded/logic/index.js');

    const root = dom.window.document.getElementById('root');
    const progress = {
      character: {
        name: 'Max3Gs',
        level: 25,
        xp: 12000,
        skills: [{ id: 1, name: 'Blink', rank: 1 }],
        equipped: [
          { pos: 5, slot: 'helmet', id: findIdByName('Elder Hat'), name: 'Elder Hat', rarity: 'Legendary', level: 28, upgrades: { applied: 0, unlocked: 1 } },
        ],
        items: [
          { where: 'bag', slot: 16, section: 'actionbar1', bar: 1, barSlot: 1, id: findIdByName('Deeproot Axe'), name: 'Deeproot Axe', count: 1, rarity: 'Legendary', level: 25, upgrades: { applied: 5, unlocked: 5 }, gem: { id: '00000001', name: 'Gem of Bleeding', level: 7 } },
        ],
      },
    };
    const ctx = {
      data: { items: [], flames: [], altars: [], skills: skillsData, itemstats, gameids },
      lib,
      progress,
      setProgress: async (patch) => Object.assign(progress, patch),
      openTool: () => {},
    };

    gearUi.render(root, ctx);

    expect(root.querySelector('[data-section="gear-rec"]')).toBeTruthy();
    expect(root.querySelector('.gear-archetype')).toBeTruthy();
    expect(root.querySelector('.gear-weapon[data-bar="1-1"]').textContent).toContain('Deeproot Axe');
    expect(root.querySelector('.gear-weapon[data-bar="1-1"]').textContent).toContain('5/5');
    expect(root.querySelector('.gear-weapon[data-bar="1-1"]').textContent).toContain('Gem of Bleeding');
    expect(root.querySelector('.slot[data-slot="helmet"]').textContent).toContain('0/1');
    expect(root.querySelectorAll('.gear-sug').length).toBeGreaterThan(0);
    expect(root.querySelector('.gear-rec .unverified')).toBeTruthy();

    // Switching playstyle persists to progress.gearArchetype
    const sel = root.querySelector('.gear-archetype');
    sel.value = 'warrior';
    sel.dispatchEvent(new dom.window.Event('change'));
    await new Promise((r) => setTimeout(r, 10));
    expect(progress.gearArchetype).toBe('warrior');
    expect(root.querySelector('.gear-arch-reason').textContent).toContain('Warrior');
  });
});
