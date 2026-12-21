import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { JSDOM } from 'jsdom';

const {
  CHEST_TEMPLATES,
  parseCustomStrings,
  parseWorldChests,
  readWorldChests,
  summarizeStorage,
} = require('../../packs/enshrouded/logic/worldchests.js');
const { readWorldSave } = require('../../app/core/worldsave.js');
const { recommendGear } = require('../../packs/enshrouded/logic/gearrec.js');
const gameids = require('../../packs/enshrouded/data/gameids.json');
const itemstats = require('../../packs/enshrouded/data/itemstats.json');
const skillsData = require('../../packs/enshrouded/data/skills.json');

const findId = (name) => {
  const hit = Object.entries(gameids.items).find(([, v]) => v[0] === name);
  if (!hit) throw new Error('Missing item: ' + name);
  return hit[0];
};

function guidToBytes(guid) {
  const parts = guid.split('-');
  const hex = parts.join('');
  const raw = Buffer.from(hex, 'hex');
  // Mixed-endian GUID (first 3 groups LE)
  return Buffer.from([
    raw[3], raw[2], raw[1], raw[0],
    raw[5], raw[4],
    raw[7], raw[6],
    ...raw.subarray(8, 16),
  ]);
}

function encodeTransform(rx, ry, rz) {
  // Inverse of decodePosition: rx = ((w0>>>12)&0x1ff)/4, ry = (w1&0x3ff)/8, rz = ((w1>>>21)&0x3ff)/8
  const w0 = ((Math.round(rx * 4) & 0x1ff) << 12) >>> 0;
  const w1 = ((Math.round(ry * 8) & 0x3ff) | ((Math.round(rz * 8) & 0x3ff) << 21)) >>> 0;
  const buf = Buffer.alloc(12);
  buf.writeUInt32LE(w0, 0);
  buf.writeUInt32LE(w1, 4);
  buf.writeUInt32LE(0x40000000, 8);
  return buf;
}

function buildContainerItem({ idHex, count = 1, slot, level, durability, upgrades, gem }) {
  const bytes = [];
  const u16 = (v) => bytes.push(v & 0xff, (v >>> 8) & 0xff);
  const u32 = (v) => bytes.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
  let fl = 0;
  if (level !== undefined) fl |= 1;
  if (durability) fl |= 2;
  if (upgrades) fl |= 16;
  if (gem) fl |= 32;
  u32(parseInt(idHex, 16) >>> 0);
  u16(count);
  bytes.push(fl);
  if (level !== undefined) bytes.push(level & 0xff);
  if (durability) { u32(durability.cur); u32(durability.max); }
  if (upgrades) { bytes.push(upgrades.unlocked & 0xff, upgrades.applied & 0xff); }
  if (gem) { u32(parseInt(gem.idHex, 16) >>> 0); bytes.push(gem.level & 0xff); }
  bytes.push(slot & 0xff);
  return Buffer.from(bytes);
}

function buildSyntheticWorld() {
  const smallGuid = '65baa890-022a-454b-9cb7-b92cb8c06cd4';
  const magicGuid = '439225f1-191d-415c-a335-013419b202e7';
  const axeId = findId('Deeproot Axe');
  const chestId = findId('Radiant Paladin Chestplate');
  const gemEntry = Object.entries(gameids.items).find(([, v]) => /Gem of Bleeding/i.test(v[0]));
  const [gemId, [gemName]] = gemEntry;

  // custom_strings block: 4-byte header + [8B key][u32 len][utf8]
  const strKey = Buffer.from('1122334455667788', 'hex');
  const baseNameBuf = Buffer.from('Test Keep', 'utf8');
  const csBuf = Buffer.alloc(4 + 8 + 4 + baseNameBuf.length);
  strKey.copy(csBuf, 4);
  csBuf.writeUInt32LE(baseNameBuf.length, 12);
  baseNameBuf.copy(csBuf, 16);

  // base00 block: 16B guid + 6 × u32 (world coord * 2) covering x: 4100..4200, y: 700..800, z: 2700..2800
  const baseGuid = Buffer.from('aabbccddeeff00112233445566778899', 'hex');
  const baseBuf = Buffer.alloc(40);
  baseGuid.copy(baseBuf, 0);
  [4100, 700, 2700, 4200, 800, 2800].forEach((v, i) => baseBuf.writeUInt32LE(v * 2, 16 + i * 4));

  // entity_chunk00: u16 palette count (2) + 2 GUIDs + altar ref + subchunk (32,5,21) with 3 records:
  //   1) player-placed Small Chest inside Test Keep (4150, 750, 2750)
  //   2) world-placed (ff 1f) loot chest — MUST be skipped
  //   3) player-placed Large Magic Chest outside any base (in subchunk 10, 2, 10)
  //   4) exact duplicate of Large Magic Chest at same coords — MUST be deduplicated
  const parts = [];
  const palCount = Buffer.alloc(2);
  palCount.writeUInt16LE(2, 0);
  parts.push(palCount, guidToBytes(smallGuid), guidToBytes(magicGuid));

  // Altar entry tying baseGuid -> level 3 + strKey
  parts.push(Buffer.from([0x00, 0x20]), baseGuid, Buffer.from([3]), strKey);

  // Sub-chunk (32, 5, 21) -> origin (4096, 640, 2688); count = 2
  const sc1 = Buffer.alloc(7);
  sc1[0] = 32; sc1[1] = 5; sc1[2] = 21; sc1.writeUInt32LE(2, 3);
  parts.push(sc1);

  // Record 1: player-placed Small Chest at (4096+54=4150, 640+110=750, 2688+62=2750)
  parts.push(encodeTransform(54, 110, 62));
  parts.push(Buffer.from([0x00, 0x20, 0x00, 0x00, 0x01, 0xa8, 0x76, 0xc0, 0x0c, 0x03, 0x18, 0x00]));
  parts.push(buildContainerItem({ idHex: axeId, slot: 1, level: 25, durability: { cur: 300, max: 400 }, upgrades: { unlocked: 5, applied: 4 }, gem: { idHex: gemId, level: 7 } }));
  parts.push(buildContainerItem({ idHex: chestId, slot: 2, level: 30, upgrades: { unlocked: 1, applied: 0 } }));
  parts.push(Buffer.from([0x00, 0x00])); // terminator (slot 0 <= lastSlot)

  // Record 2: world-placed loot chest (ff 1f) — must be ignored
  parts.push(encodeTransform(60, 110, 62));
  parts.push(Buffer.from([0xff, 0x1f, 0x00, 0x00, 0x01, 0xa8, 0x76, 0xc0, 0x0c, 0x03, 0x18, 0x00]));
  parts.push(buildContainerItem({ idHex: axeId, slot: 1, level: 10 }));
  parts.push(Buffer.from([0x00, 0x00]));

  // Sub-chunk (10, 2, 10) outside any base -> origin (1280, 256, 1280); count = 2
  const sc2 = Buffer.alloc(7);
  sc2[0] = 10; sc2[1] = 2; sc2[2] = 10; sc2.writeUInt32LE(2, 3);
  parts.push(sc2);

  // Record 3: player-placed Large Magic Chest outside bases
  const magicRec = Buffer.concat([
    encodeTransform(12, 10, 14),
    Buffer.from([0x00, 0x20, 0x01, 0x00, 0x01, 0x12, 0xc6, 0x6a, 0xdb, 0x05, 0x28, 0x00]),
    buildContainerItem({ idHex: chestId, slot: 1, level: 28 }),
    Buffer.from([0x00, 0x00]),
  ]);
  // Push twice to test deduplication
  parts.push(magicRec, magicRec);

  return {
    gemName,
    ksd: {
      blocks: [
        { name: 'custom_strings', data: new Uint8Array(csBuf) },
        { name: 'base00', data: new Uint8Array(baseBuf) },
        { name: 'entity_chunk00', data: new Uint8Array(Buffer.concat(parts)) },
      ],
    },
  };
}

describe('worldchests.js decoder', () => {
  it('decodes player chests, upgrades, gems, base bounding boxes, filters ff 1f world chests, and deduplicates', () => {
    const { ksd, gemName } = buildSyntheticWorld();
    const res = parseWorldChests(ksd, gameids);
    expect(res.warnings).toEqual([]);
    expect(res.bases).toHaveLength(1);
    expect(res.bases[0]).toMatchObject({ block: 'base00', name: 'Test Keep', level: 3 });

    // World-placed (ff 1f) skipped and duplicate Magic Chest deduped -> exactly 2 chests
    expect(res.chests).toHaveLength(2);

    const c1 = res.chests[0];
    expect(c1).toMatchObject({
      type: 'Small Chest',
      isMagic: false,
      base: 'Test Keep',
      label: 'Test Keep · Small Chest #1',
    });
    expect(c1.items).toHaveLength(2);
    expect(c1.items[0]).toMatchObject({
      name: 'Deeproot Axe',
      level: 25,
      durability: { cur: 300, max: 400 },
      upgrades: { applied: 4, unlocked: 5 },
      gem: { name: gemName, level: 7 },
    });

    const c2 = res.chests[1];
    expect(c2).toMatchObject({
      type: 'Large Magic Chest',
      isMagic: true,
      base: null,
      label: 'Large Magic Chest #1',
    });
  });

  it('fails safely with warnings on missing or corrupt entity_chunk00 without throwing', () => {
    const missing = parseWorldChests({ blocks: [] }, gameids);
    expect(missing.chests).toEqual([]);
    expect(missing.warnings.length).toBeGreaterThan(0);

    const corrupt = parseWorldChests({ blocks: [{ name: 'entity_chunk00', data: new Uint8Array([0xff, 0xff, 1, 2, 3]) }] }, gameids);
    expect(corrupt.chests).toEqual([]);
    expect(corrupt.warnings.length).toBeGreaterThan(0);

    const badKsd = readWorldChests(new Uint8Array(64), gameids, () => new Uint8Array());
    expect(badKsd.chests).toEqual([]);
    expect(badKsd.warnings.length).toBeGreaterThan(0);
  });

  const LIVE_WORLD = '/workspace/club33-overlays/sample-save/world0.ksd';
  it.skipIf(!fs.existsSync(LIVE_WORLD))('decodes Club33 sample world0.ksd: 25 chests matched to Home 3 and 303 East', () => {
    const zstd = (f) => new Uint8Array(zlib.zstdDecompressSync(f));
    const bytes = fs.readFileSync(LIVE_WORLD);
    const world = readWorldSave(bytes, zstd, gameids);
    expect(Object.keys(world.knowledge).length).toBeGreaterThan(100);
    expect(world.storage).toBeTruthy();
    expect(world.storage.warnings).toEqual([]);
    expect(world.storage.chests).toHaveLength(25);
    expect(world.storage.chests.every((c) => c.base === 'Home 3' || c.base === '303 East')).toBe(true);
    expect(world.storage.chests.filter((c) => c.isMagic)).toHaveLength(2);
    const fenrig = world.storage.chests.flatMap((c) => c.items).find((i) => i.name === "Fenrig's Axe");
    expect(fenrig).toMatchObject({ gem: { name: 'Gem of Bleeding', level: 7 } });
  });
});

describe('combined character + storage recommendations & Base Storage UI', () => {
  it('recommends stronger gear from base storage with chest location & custom label override', () => {
    const { ksd } = buildSyntheticWorld();
    const storage = summarizeStorage(parseWorldChests(ksd, gameids), itemstats);
    const chestId = storage.chests[0].id;
    const weakChest = findId('Alchemist Apprentice Chest');

    const char = {
      name: 'Max3Gs',
      level: 25,
      skills: [],
      equipped: [
        { pos: 6, slot: 'chest', id: weakChest, name: 'Alchemist Apprentice Chest', rarity: 'Common', level: 5, upgrades: { applied: 0, unlocked: 1 } },
      ],
      items: [],
    };

    const rec = recommendGear(char, { itemstats, gameids, skills: skillsData }, {
      archetype: 'auto',
      storage,
      chestLabels: { [chestId]: 'Armory Chest' },
    });
    expect(rec.storageSummary).toMatchObject({ chestCount: 2 });
    const chestSug = rec.suggestions.find((s) => s.slot === 'chest' && s.kind === 'equip-now');
    expect(chestSug).toBeTruthy();
    expect(chestSug.candidate.name).toBe('Radiant Paladin Chestplate');
    expect(chestSug.source).toBe('storage');
    expect(chestSug.location).toBe('In Armory Chest');
  });

  it('renders Base Storage card with search, base filter, gear-only toggle, custom labels, and storage badges', async () => {
    const { ksd } = buildSyntheticWorld();
    const storage = summarizeStorage(parseWorldChests(ksd, gameids), itemstats);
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
        xp: 10000,
        skills: [],
        equipped: [
          { pos: 6, slot: 'chest', id: findId('Alchemist Apprentice Chest'), name: 'Alchemist Apprentice Chest', rarity: 'Common', level: 5 },
        ],
        items: [],
      },
      worldStorage: storage,
      chestLabels: {},
    };
    const ctx = {
      data: { items: [], flames: [], altars: [], skills: skillsData, itemstats, gameids },
      lib,
      progress,
      setProgress: async (patch) => Object.assign(progress, patch),
      openTool: () => {},
    };

    gearUi.render(root, ctx);

    // Storage recommendation badge appears in Upgrade Suggestions
    expect(root.querySelector('.sug-loc').textContent).toContain('Test Keep · Small Chest #1');

    // Base Storage section renders both chests and gem badge
    const storageEl = root.querySelector('[data-section="base-storage"]');
    expect(storageEl).toBeTruthy();
    expect(storageEl.querySelectorAll('.storage-chest')).toHaveLength(2);
    expect(storageEl.textContent).toContain('Gem of Bleeding');
    expect(storageEl.textContent).toContain('✨ Magic');

    // Base filter narrows to Test Keep only
    const baseSel = storageEl.querySelector('.storage-base-filter');
    baseSel.value = 'Test Keep';
    baseSel.dispatchEvent(new dom.window.Event('change'));
    expect(root.querySelectorAll('.storage-chest')).toHaveLength(1);

    // Edit custom chest label and save
    root.querySelector('.chest-edit-btn').click();
    const inp = root.querySelector('.chest-label-input');
    expect(inp).toBeTruthy();
    inp.value = 'Main Weapon Locker';
    [...root.querySelectorAll('.storage-chest button')].find((b) => b.textContent === 'Save').click();
    await new Promise((r) => setTimeout(r, 10));
    expect(progress.chestLabels[storage.chests[0].id]).toBe('Main Weapon Locker');
    expect(root.querySelector('.sug-loc').textContent).toContain('Main Weapon Locker');
  });
});
