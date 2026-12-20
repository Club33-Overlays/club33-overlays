import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const { parseCharacter, readCharacterSave, SaveFormatError } = require('../../packs/enshrouded/logic/savechar.js');
// Jason's save copies aren't in the public download's source folder; these tests skip there.
const NO_SAVES = !require('node:fs').existsSync(require('node:path').join(__dirname, '..', 'fixtures', 'saves', 'avaline.json'));

const FIX = path.join(__dirname, '..', 'fixtures', 'saves');
const gameids = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'packs', 'enshrouded', 'data', 'gameids.json'), 'utf8'));
const blocks = (name) => {
  const j = JSON.parse(fs.readFileSync(path.join(FIX, `${name}.json`), 'utf8'));
  return { characterData: new Uint8Array(Buffer.from(j.characterData, 'base64')), playerCharacter: new Uint8Array(Buffer.from(j.playerCharacter, 'base64')),
    playerKnowledge: new Uint8Array(Buffer.from(j.playerKnowledge, 'base64')) };
};

describe.skipIf(NO_SAVES)('character save parser', () => {
  it('reads Avaline: level, XP, learned skills with ranks', () => {
    const c = parseCharacter(blocks('avaline'), gameids);
    expect(c.name).toBe('Avaline');
    expect(c.level).toBe(15);
    expect(c.xp).toBe(715);
    const byName = Object.fromEntries(c.skills.map((s) => [s.name, s.rank]));
    expect(byName.Blink).toBe(1);
    expect(byName['Quick Charge']).toBe(3);
    expect(c.skills.every((s) => s.rank > 0)).toBe(true);   // rank 0 = not learned, left out
  });
  it('reads Avaline: 16 equipped slots and carried items with counts', () => {
    const c = parseCharacter(blocks('avaline'), gameids);
    expect(c.equipped).toHaveLength(16);
    expect(c.equipped.find((e) => e.pos === 9)).toMatchObject({ name: 'Hawk Boots', level: 21, slot: 'boots' });
    expect(c.equipped.find((e) => e.pos === 15)).toMatchObject({ name: 'Large Backpack', slot: 'backpack' });
    expect(c.equipped.find((e) => e.pos === 0).slot).toBe('look: head');
    expect(c.items).toContainEqual(expect.objectContaining({ name: 'Runes', count: 305, where: 'extra' }));
    expect(c.items).toContainEqual(expect.objectContaining({ name: 'Lockpick', count: 11, where: 'bag' }));
    expect(c.warnings).toEqual([]);
  });
  it('reads a fresh character (Yomama): level 25, nothing equipped, placeholder slots skipped', () => {
    const c = parseCharacter(blocks('yomama'), gameids);
    expect(c.name).toBe('Yomama');
    expect(c.level).toBe(25);
    expect(c.equipped).toEqual([]);
    expect(c.items).toEqual([]);
  });
  it('reads a whole .ksd file through the container reader', () => {
    const zstd = (f) => new Uint8Array(zlib.zstdDecompressSync(f));
    const c = readCharacterSave(fs.readFileSync(path.join(FIX, 'character0.ksd')), gameids, zstd);
    expect(c).toMatchObject({ name: 'Yomama', level: 25 });
  });
  it('garbage and cut-off data give a SaveFormatError, never a crash', () => {
    expect(() => readCharacterSave(new Uint8Array(100), gameids, () => new Uint8Array())).toThrow(SaveFormatError);
    const b = blocks('avaline');
    expect(() => parseCharacter({ ...b, playerCharacter: b.playerCharacter.subarray(0, 40) }, gameids)).toThrow(SaveFormatError);
    const broken = b.playerCharacter.slice(); broken.fill(0xff, 300);
    expect(() => parseCharacter({ ...b, playerCharacter: broken }, gameids)).toThrow(SaveFormatError);
  });
  it('reads the knowledge list: picked up / crafted / seen per save id', () => {
    const c = parseCharacter(blocks('avaline'), gameids);
    expect(Object.keys(c.knowledge)).toHaveLength(2117);
    const bone = Object.entries(gameids.items).find(([, v]) => v[0] === 'Bone Block')[0];
    expect(c.knowledge[bone]).toMatchObject({ known: true });
    expect(Object.values(c.knowledge).filter((v) => v.crafted).length).toBe(24 + 113 + 73);   // flags with bit 2
  });
  it('gives equipped gear its rarity', () => {
    const c = parseCharacter(blocks('avaline'), gameids);
    expect(c.equipped.find((e) => e.name === 'Ghost Glider').rarity).toBe('Legendary');
    expect(c.equipped.find((e) => e.name === 'Large Backpack').rarity).toBe('Common');
  });
  it('a character with no knowledge block still imports', () => {
    const b = blocks('avaline'); delete b.playerKnowledge;
    expect(parseCharacter(b, gameids).knowledge).toEqual({});
  });
});
