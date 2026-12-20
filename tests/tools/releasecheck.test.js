import { describe, it, expect } from 'vitest';
const { decideRelease, notesFor } = require('../../tools/releasecheck.js');

const CHANGELOG = `# Changelog

## 0.2.5
- Quest list from enshrouded.tools.
- Fix: overlay remembers its size.

## 0.2.4
- Download includes the source code.
`;

describe('automatic release decision', () => {
  it('releases when package.json is newer than the latest release, with that version\'s changelog notes', () => {
    const d = decideRelease({ version: '0.2.5', latestTag: 'v0.2.4', changelog: CHANGELOG });
    expect(d).toMatchObject({ release: true, tag: 'v0.2.5' });
    expect(d.notes).toBe('- Quest list from enshrouded.tools.\n- Fix: overlay remembers its size.');
  });
  it('does nothing when the version was not bumped', () => {
    expect(decideRelease({ version: '0.2.4', latestTag: 'v0.2.4', changelog: CHANGELOG })).toMatchObject({ release: false });
  });
  it('refuses to go backwards (an out-of-date copy can never replace a newer release)', () => {
    const d = decideRelease({ version: '0.2.3', latestTag: 'v0.2.4', changelog: CHANGELOG });
    expect(d.release).toBe(false);
    expect(d.error).toMatch(/older/i);
  });
  it('a bumped version without changelog notes is an error, so every release says what changed', () => {
    const d = decideRelease({ version: '0.2.6', latestTag: 'v0.2.5', changelog: CHANGELOG });
    expect(d.release).toBe(false);
    expect(d.error).toMatch(/CHANGELOG/);
  });
  it('first release ever, and odd version strings', () => {
    expect(decideRelease({ version: '0.2.5', latestTag: '', changelog: CHANGELOG }).release).toBe(true);
    expect(decideRelease({ version: '0.2.5-beta', latestTag: 'v0.2.4', changelog: CHANGELOG }).error).toMatch(/x\.y\.z/);
  });
  it('notes end with the checksum line the app needs', () => {
    expect(notesFor('- thing', 'a'.repeat(64))).toBe(`- thing\n\nsha256: ${'a'.repeat(64)}`);
    expect(() => notesFor('- thing', 'nope')).toThrow();
  });
});
