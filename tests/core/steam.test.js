import { describe, it, expect } from 'vitest';
const { parseLibraryFolders, findGameDir } = require('../../app/core/steam.js');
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
