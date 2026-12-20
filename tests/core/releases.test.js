import { describe, it, expect } from 'vitest';
const { pickUpdate } = require('../../app/core/releases.js');
const rel = (over = {}) => ({ tag_name: 'v0.1.1', html_url: 'https://github.com/Club33-Overlays/club33-overlays-releases/releases/tag/v0.1.1', body: 'Fixed stuff', draft: false, prerelease: false,
  assets: [{ name: 'Club-33-Overlays-0.1.1-alpha-win-x64.zip', browser_download_url: 'https://github.com/x/y/releases/download/v0.1.1/Club-33-Overlays-0.1.1-alpha-win-x64.zip' }], ...over });

describe('pickUpdate', () => {
  it('returns the newer release with its zip download link', () => {
    expect(pickUpdate('0.1.0', rel())).toMatchObject({ version: '0.1.1', url: 'https://github.com/x/y/releases/download/v0.1.1/Club-33-Overlays-0.1.1-alpha-win-x64.zip',
      page: 'https://github.com/Club33-Overlays/club33-overlays-releases/releases/tag/v0.1.1', notes: 'Fixed stuff' });
  });
  it('nothing when not newer, a draft, or junk', () => {
    expect(pickUpdate('0.1.1', rel())).toBeNull();
    expect(pickUpdate('0.1.0', rel({ draft: true }))).toBeNull();
    expect(pickUpdate('0.1.0', null)).toBeNull();
    expect(pickUpdate('0.1.0', { message: 'Not Found' })).toBeNull();
  });
  it('falls back to the release page when there is no zip', () => {
    expect(pickUpdate('0.1.0', rel({ assets: [] })).url).toBe('https://github.com/Club33-Overlays/club33-overlays-releases/releases/tag/v0.1.1');
  });
  it('only trusts https github links', () => {
    const r = rel({ assets: [{ name: 'Club-33-Overlays-0.1.1-alpha-win-x64.zip', browser_download_url: 'http://evil.example/x.zip' }], html_url: 'https://evil.example/' });
    expect(pickUpdate('0.1.0', r)).toBeNull();
  });
  it('notes are trimmed to a short length', () => {
    expect(pickUpdate('0.1.0', rel({ body: 'x'.repeat(2000) })).notes.length).toBeLessThanOrEqual(500);
  });
});

describe('update address', () => {
  it('checks the Club33-Overlays organization for new versions', () => {
    const { RELEASES_API } = require('../../app/core/releases.js');
    expect(RELEASES_API).toBe('https://api.github.com/repos/Club33-Overlays/club33-overlays-releases/releases/latest');
  });
});
