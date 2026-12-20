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

describe('frequent update checks', () => {
  const { createReleaseChecker } = require('../../app/core/releases.js');
  const release = { tag_name: 'v0.2.5', html_url: 'https://github.com/x/y/releases/tag/v0.2.5', body: 'x', assets: [] };
  it('asks GitHub "only if changed" after the first check, and reuses the last answer on 304', async () => {
    const calls = [];
    const fetch = async (url, opts) => {
      calls.push(opts.headers['If-None-Match'] || null);
      if (opts.headers['If-None-Match'] === '"abc"') return new Response(null, { status: 304 });
      return new Response(JSON.stringify(release), { status: 200, headers: { ETag: '"abc"' } });
    };
    const check = createReleaseChecker({ fetch });
    expect((await check()).release.tag_name).toBe('v0.2.5');
    expect((await check()).release.tag_name).toBe('v0.2.5');
    expect(calls).toEqual([null, '"abc"']);
  });
  it('no release yet (404) is not an error', async () => {
    const check = createReleaseChecker({ fetch: async () => new Response('{}', { status: 404 }) });
    expect(await check()).toEqual({ release: null });
  });
  it('GitHub errors are reported, not thrown away silently', async () => {
    const check = createReleaseChecker({ fetch: async () => new Response('{}', { status: 500 }) });
    await expect(check()).rejects.toThrow(/500/);
  });
});
