import { describe, it, expect } from 'vitest';
const fs = require('node:fs');
const path = require('node:path');
const { sanitizeStorage, buildPayload, readShared, updateSharedGoals, githubClient } = require('../../app/core/sharedprogress.js');

const rawStorage = {
  savedAt: '2026-12-20T21:32:38.000Z',
  bases: [{ block: 'base04', name: 'Home 3', level: 3, min: { x: 4100, y: 760, z: 2740 }, max: { x: 4200, y: 770, z: 2810 } }],
  chests: [
    { id: 'chest-base04-hugechest-4179_766_2755', type: 'Huge Chest', isMagic: false, base: 'Home 3', bases: ['Home 3'], index: 1,
      label: 'Home 3 · Huge Chest #1', pos: { x: 4179.2, y: 766, z: 2755.1 }, ownerId: 'player-1234', path: 'C:\\saves\\world0.ksd',
      items: [
        { slot: 2, id: '1c3559ec', name: 'Radiant Paladin Gloves', count: 1, rarity: 'Common', level: 30, upgrades: { applied: 0, unlocked: 1 }, durability: { cur: 100, max: 100 }, pos: { x: 1 } },
        { slot: 4, id: '3993797a', name: 'Lesser Ring', count: 1, rarity: 'Rare', gem: { id: 'aaaabbbb', name: 'Gem of Bleeding', level: 7 } },
        { slot: 5, id: 'not-an-id', name: 'Bad', count: 1 },
      ] },
    { id: 'chest-base03-smallchest-4377_778_2827', type: 'Small Chest', base: '303 East', index: 1, items: [{ slot: 1, id: '10ef81f1', name: 'Royal Boots', count: 2 }] },
  ],
  totalItems: 4, gearItems: 3, warnings: ['x'],
};

describe('shared base storage', () => {
  it('sanitizeStorage keeps chest inventory facts and strips coordinates, player ids and paths', () => {
    const s = sanitizeStorage(rawStorage);
    expect(s).toMatchObject({ savedAt: '2026-12-20T21:32:38.000Z', totalChests: 2, totalItems: 4, gearItems: 3 });
    expect(s.bases).toEqual([{ name: 'Home 3', chestCount: 1 }, { name: '303 East', chestCount: 1 }]);
    expect(s.chests[0]).toMatchObject({ id: 'chest-home-3-huge-chest-1', base: 'Home 3', index: 1, itemCount: 2, label: 'Home 3 · Huge Chest #1' });
    expect(s.chests[0].items[0]).toEqual({ id: '1c3559ec', name: 'Radiant Paladin Gloves', count: 1, slot: 2, rarity: 'Common', level: 30, upgrades: { applied: 0, unlocked: 1 } });
    expect(s.chests[0].items[1].gem).toEqual({ id: 'aaaabbbb', name: 'Gem of Bleeding', level: 7 });
    const txt = JSON.stringify(s);
    for (const bad of ['4179', '4377', 'pos', 'min', 'max', 'ownerId', 'player-1234', 'world0.ksd', 'base04', 'durability', 'warnings']) expect(txt).not.toContain(bad);
    expect(sanitizeStorage(undefined)).toBeNull();
    expect(sanitizeStorage({ chests: [] })).toBeNull();
  });

  it('sanitizeStorage bounds sizes and string lengths', () => {
    const big = { chests: Array.from({ length: 400 }, (_, i) => ({ base: 'B'.repeat(200), type: 'Small Chest', index: i + 1,
      items: Array.from({ length: 300 }, () => ({ id: '10ef81f1', name: 'N'.repeat(300), count: 1 })) })) };
    const s = sanitizeStorage(big);
    expect(s.chests.length).toBeLessThanOrEqual(300);
    expect(s.chests[0].items.length).toBeLessThanOrEqual(200);
    expect(s.chests[0].base.length).toBeLessThanOrEqual(60);
    expect(s.chests[0].items[0].name.length).toBeLessThanOrEqual(80);
  });

  it('buildPayload attaches sanitized storage only when provided; readShared round-trips it', async () => {
    const world = { savedAt: 'S', knowledge: { aaaaaaaa: 1 }, storage: rawStorage };
    const server = { id: '193293f8', name: 'Enshrouded server' };
    const plain = buildPayload({ server, world: { ...world, storage: undefined }, by: 'Zac', version: '0.3.5' });
    expect(plain.storage).toBeUndefined();
    const withStorage = buildPayload({ server, world, by: 'Zac', version: '0.3.5' });
    expect(withStorage.storage.totalChests).toBe(2);
    const text = JSON.stringify(withStorage);
    const fetch = async () => new Response(text, { status: 200 });
    const d = await readShared(fetch, '193293f8');
    expect(d.storage).toEqual(withStorage.storage);
    const d2 = await readShared(async () => new Response(JSON.stringify(plain), { status: 200 }), '193293f8');
    expect(d2.storage).toBeNull();
  });

  it('updateSharedGoals keeps the shared storage when group goals change', async () => {
    const server = { id: '193293f8', name: 'Enshrouded server' };
    let stored = JSON.stringify(buildPayload({ server, world: { savedAt: 'S', knowledge: {}, storage: rawStorage }, by: 'Zac', version: '0.3.5' }));
    let sha = 's1'; let putBody = null;
    const fetch = async (url, opts = {}) => {
      if ((opts.method || 'GET') === 'GET') return new Response(JSON.stringify({ sha, content: Buffer.from(stored).toString('base64') }), { status: 200 });
      putBody = JSON.parse(opts.body); stored = Buffer.from(putBody.content, 'base64').toString(); sha = 's2';
      return new Response(JSON.stringify({ content: { sha } }), { status: 200 });
    };
    const before = JSON.parse(stored).storage;
    await updateSharedGoals({ client: githubClient({ fetch, token: 'T' }), serverId: '193293f8', updater: () => [{ id: 'g1', name: 'Iron Bars', kind: 'material', qty: 5 }] });
    expect(JSON.parse(stored).groupGoals).toHaveLength(1);
    expect(JSON.parse(stored).storage).toEqual(before);
  });
});
