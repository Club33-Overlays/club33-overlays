import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { parseLibraryFolders, findGameDir, findCharacterSaves } = require('../../app/core/steam.js');
const VDF = `"libraryfolders"
{
	"0"
	{
		"path"		"C:\\\\Program Files (x86)\\\\Steam"
		"label"		""
		"apps" { "1203220" "1" }
	}
	"1"
	{
		"path"		"D:\\\\SteamLibrary"
	}
}`;
describe('steam', () => {
  it('parses library paths from libraryfolders.vdf', () => {
    expect(parseLibraryFolders(VDF)).toEqual(['C:\\Program Files (x86)\\Steam', 'D:\\SteamLibrary']);
  });
  it('returns [] for junk', () => { expect(parseLibraryFolders('nope')).toEqual([]); });
  it('finds the game in the second library', () => {
    const exists = (p) => p.replace(/\\/g, '/') === 'D:/SteamLibrary/steamapps/common/Enshrouded';
    expect(findGameDir(parseLibraryFolders(VDF), 'Enshrouded', exists).replace(/\\/g, '/')).toBe('D:/SteamLibrary/steamapps/common/Enshrouded');
  });
  it('returns null when not installed', () => { expect(findGameDir(['C:\\x'], 'Enshrouded', () => false)).toBeNull(); });
});

describe('logPathIn (setup must not say Found for a missing log)', () => {
  const { logPathIn } = require('../../app/core/steam.js');
  it('returns the log path only when the file exists', () => {
    expect(logPathIn('D:\\G', () => true).replace(/\\/g, '/')).toBe('D:/G/enshrouded.log');
    expect(logPathIn('D:\\G', () => false)).toBeNull();
    expect(logPathIn(null, () => true)).toBeNull();
  });
});

describe('findCharacterSaves', () => {
  it('lists character saves from every Steam account and extra folders, newest first, skipping backups and world saves', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'c33steam-'));
    const mk = (rel, t) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'x'); fs.utimesSync(f, t, t); return f; };
    const a = mk('userdata/111/1203620/remote/character0.ksd', 1000);
    const b = mk('userdata/222/1203620/remote/character1.ksd', 3000);
    mk('userdata/222/1203620/remote/3ad85aea.ksd', 4000);
    mk('userdata/222/1203620/remote/backup/character1.ksd.backup-6', 5000);
    mk('userdata/333/999/remote/character0.ksd', 6000);
    const extra = mk('saved/character2.ksd', 2000);
    const list = findCharacterSaves(root, [path.join(root, 'saved')]);
    expect(list.map((x) => x.path)).toEqual([b, extra, a]);
    expect(list[0]).toMatchObject({ account: '222', file: 'character1.ksd' });
  });
  it('returns [] when Steam has no userdata folder', () => {
    expect(findCharacterSaves(path.join(os.tmpdir(), 'no-such-steam-x'), [])).toEqual([]);
  });
});
