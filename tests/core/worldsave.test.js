import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
const { findServerDirs, findWorldFiles, readWorldSave, WorldFormatError } = require('../../app/core/worldsave.js');
const zstd = (f) => new Uint8Array(zlib.zstdDecompressSync(f));
const FIX = path.join(__dirname, '..', 'fixtures', 'saves', 'world2.ksd');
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
