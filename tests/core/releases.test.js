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
    expect(RELEASES_API).toBe('https://api.github.com/repos/Club33-Overlays/club33-overlays-releases/releases?per_page=10');
  });
});

describe('frequent update checks', () => {
  const { createReleaseChecker } = require('../../app/core/releases.js');
  const release = { tag_name: 'v0.2.5', html_url: 'https://github.com/x/y/releases/tag/v0.2.5', body: 'sha256: ' + 'b'.repeat(64),
    assets: [{ name: 'Club-33-Overlays-0.2.5-alpha-win-x64.zip', browser_download_url: 'https://github.com/x/y/releases/download/v0.2.5/z.zip' }] };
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

describe('releases without the app zip are skipped', () => {
  const { createReleaseChecker } = require('../../app/core/releases.js');
  const H = 'a'.repeat(64);
  const mk = (v, over = {}) => ({ tag_name: 'v' + v, html_url: 'https://github.com/x/y/releases/tag/v' + v, body: 'sha256: ' + H, draft: false, prerelease: false,
    assets: [{ name: `Club-33-Overlays-${v}-alpha-win-x64.zip`, browser_download_url: `https://github.com/x/y/releases/download/v${v}/z.zip` }], ...over });
  const answer = (list) => async () => new Response(JSON.stringify(list), { status: 200 });
  it('a hand-made release with no zip does not hide the newest installable one', async () => {
    const check = createReleaseChecker({ fetch: answer([mk('0.2.6', { assets: [] }), mk('0.2.4')]) });
    expect((await check()).release.tag_name).toBe('v0.2.4');
  });
  it('drafts, pre-releases and releases without a checksum are skipped too', async () => {
    const check = createReleaseChecker({ fetch: answer([mk('0.3.0', { draft: true }), mk('0.2.9', { prerelease: true }), mk('0.2.8', { body: 'no sum' }), mk('0.2.7')]) });
    expect((await check()).release.tag_name).toBe('v0.2.7');
  });
  it('no installable release at all is reported as none', async () => {
    let n = 0;
    const fetch = async (u, o) => { n++; return o.headers['If-None-Match'] ? new Response(null, { status: 304 })
      : new Response(JSON.stringify([mk('0.2.5', { assets: [] })]), { status: 200, headers: { ETag: '"e"' } }); };
    const check = createReleaseChecker({ fetch });
    expect(await check()).toEqual({ release: null });
    expect(await check()).toEqual({ release: null }); // unchanged (304) stays "none", no error
    expect(n).toBe(2);
  });
});
