import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
const { findServerDirs, findWorldFiles, worldIdOf, readWorldSave, WorldFormatError } = require('../../app/core/worldsave.js');
const zstd = (f) => new Uint8Array(zlib.zstdDecompressSync(f));
const FIX = path.join(__dirname, '..', 'fixtures', 'saves', 'world2.ksd');
const NEW = path.join(__dirname, '..', 'fixtures', 'saves', 'world0.ksd');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'c33ws-'));

describe('server world save', () => {
  it('finds the dedicated server folder in a Steam library and its save folder from the server config', () => {
    const lib = tmp(); const srv = path.join(lib, 'steamapps', 'common', 'EnshroudedServer');
    fs.mkdirSync(path.join(srv, 'mysaves'), { recursive: true });
    fs.writeFileSync(path.join(srv, 'enshrouded_server.json'), JSON.stringify({ name: "Zac's Server", saveDirectory: './mysaves' }));
    const dirs = findServerDirs([lib, path.join(tmp(), 'nope')]);
    expect(dirs).toEqual([{ serverDir: srv, saveDir: path.join(srv, 'mysaves'), name: "Zac's Server" }]);
  });
  it('defaults to ./savegame and the folder name when there is no config', () => {
    const lib = tmp(); const srv = path.join(lib, 'steamapps', 'common', 'EnshroudedServer');
    fs.mkdirSync(path.join(srv, 'savegame'), { recursive: true });
    expect(findServerDirs([lib])[0]).toMatchObject({ saveDir: path.join(srv, 'savegame'), name: 'Enshrouded server' });
  });
  it('lists world files (live copy and backups), newest first, ignoring index/info files', () => {
    const d = tmp(); const t = (f, s) => { fs.writeFileSync(path.join(d, f), 'x'); fs.utimesSync(path.join(d, f), s, s); };
    t('3ad85aea', 3000); t('3ad85aea-1', 2000); t('3ad85aea-index', 4000); t('3ad85aea_info', 4000); t('3ad85aea-2', 5000); t('readme.txt', 6000);
    expect(findWorldFiles(d).map((x) => x.file)).toEqual(['3ad85aea-2', '3ad85aea', '3ad85aea-1']);
    expect(findWorldFiles(d)[0].worldId).toBe('3ad85aea');
  });
  it.skipIf(!fs.existsSync(FIX))('reads a world save: saved time, the shared knowledge list, and the research blocks (no building data)', () => {
    const w = readWorldSave(fs.readFileSync(FIX), zstd);
    expect(Object.keys(w.knowledge)).toHaveLength(41);
    expect(w.savedAt).toMatch(/^20\d\d-/);
    expect(Object.keys(w.research).sort()).toEqual(expect.arrayContaining(['world_knowledge', 'logic', 'miscellaneous', 'world_metadata']));
    expect(Object.keys(w.research).some((k) => /^base/.test(k) || k === 'known_users' || k === 'custom_strings')).toBe(false);
  });
  it.skipIf(!fs.existsSync(FIX))('rejects a character save or garbage', () => {
    expect(() => readWorldSave(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'saves', 'character0.ksd')), zstd)).toThrow(WorldFormatError);
    expect(() => readWorldSave(Buffer.from('nope'), zstd)).toThrow(WorldFormatError);
  });
});

describe('new-format server world save (world0.ksd, since October 2026)', () => {
  it('finds worldN.ksd in the savegame folder, ignoring backups, the backup/migrated folders and old index files', () => {
    const d = tmp(); const t = (f, s) => { fs.writeFileSync(path.join(d, f), 'x'); fs.utimesSync(path.join(d, f), s, s); };
    t('world0.ksd', 3000); t('world0.ksd.backup-0', 5000); t('3ad85aea-index', 4000); t('readme.txt', 6000);
    fs.mkdirSync(path.join(d, 'backup')); fs.mkdirSync(path.join(d, 'migrated')); fs.writeFileSync(path.join(d, 'migrated', '3ad85aea'), 'x');
    const files = findWorldFiles(d);
    expect(files.map((x) => x.file)).toEqual(['world0.ksd']);
    expect(files[0].worldId).toBeNull();
  });
  it('lists several world slots newest first, and still lists old-format saves', () => {
    const d = tmp(); const t = (f, s) => { fs.writeFileSync(path.join(d, f), 'x'); fs.utimesSync(path.join(d, f), s, s); };
    t('world0.ksd', 1000); t('world1.ksd', 2000); t('3ad85aea', 1500);
    expect(findWorldFiles(d).map((x) => x.file)).toEqual(['world1.ksd', '3ad85aea', 'world0.ksd']);
  });
  it.skipIf(!fs.existsSync(NEW))('reads the live world0.ksd save and takes an 8-hex world id from its header', () => {
    const bytes = fs.readFileSync(NEW);
    const w = readWorldSave(bytes, zstd);
    expect(Object.keys(w.knowledge).length).toBeGreaterThan(0);
    expect(w.savedAt).toMatch(/^20\d\d-/);
    expect(Object.keys(w.research)).toEqual(expect.arrayContaining(['world_knowledge', 'world_metadata']));
    expect(Object.keys(w.research).some((k) => /^base/.test(k) || k === 'known_users' || k === 'custom_strings')).toBe(false);
    const id = worldIdOf({ worldId: null }, bytes);
    expect(id).toMatch(/^[0-9a-f]{8}$/);
  });
  it('keeps the file-name world id for old-format saves', () => {
    expect(worldIdOf({ worldId: '3ad85aea' }, Buffer.from('unused'))).toBe('3ad85aea');
  });
});
