import { describe, it, expect } from 'vitest';
const { githubClient, listShared, readShared } = require('../../app/core/sharedprogress.js');

// Fake GitHub contents API: existing files need their current sha on PUT, otherwise 422 like the real API.
function fakeGitHub({ files = {}, hideShaOnGet = false, stale404Gets = 0 } = {}) {
  const calls = [];
  const fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    calls.push({ method, url, cache: opts.cache, headers: opts.headers || {}, body: opts.body });
    const p = decodeURIComponent(/\/contents\/(.+)$/.exec(url)[1]);
    if (method === 'GET') {
      if (stale404Gets > 0) { stale404Gets--; return new Response('{"message":"Not Found"}', { status: 404 }); }
      if (p === 'enshrouded') return new Response(JSON.stringify(Object.keys(files).map((f) => ({ name: f.split('/')[1] }))), { status: 200 });
      if (!files[p]) return new Response('{"message":"Not Found"}', { status: 404 });
      if (opts.headers && opts.headers.Accept === 'application/vnd.github.raw') return new Response(files[p].text, { status: 200 });
      const j = { content: Buffer.from(files[p].text).toString('base64'), encoding: 'base64' };
      if (!hideShaOnGet) j.sha = files[p].sha;
      return new Response(JSON.stringify(j), { status: 200 });
    }
    if (method === 'PUT') {
      const body = JSON.parse(opts.body);
      if (files[p] && !body.sha) return new Response(JSON.stringify({ message: 'Invalid request.\n\n"sha" wasn\'t supplied.', documentation_url: 'x', status: '422' }), { status: 422 });
      if (files[p] && body.sha !== files[p].sha) return new Response(JSON.stringify({ message: `is at ${files[p].sha} but expected ${body.sha}` }), { status: 409 });
      files[p] = { text: Buffer.from(body.content, 'base64').toString(), sha: `sha-${calls.length}` };
      return new Response(JSON.stringify({ content: { sha: files[p].sha } }), { status: files[p] ? 200 : 201 });
    }
    return new Response('', { status: 405 });
  };
  return { fetch, files, calls };
}

describe('shared progress upload (HTTP 422 fix)', () => {
  it('reads the current sha without HTTP caching (no-store + no-cache)', async () => {
    const gh = fakeGitHub({ files: { 'enshrouded/193293f8.json': { sha: 'abc', text: '{}' } } });
    const client = githubClient({ fetch: gh.fetch, token: 'T' });
    expect(await client.get('enshrouded/193293f8.json')).toEqual({ sha: 'abc', text: '{}' });
    const g = gh.calls[0];
    expect(g.cache).toBe('no-store');
    expect(g.headers['Cache-Control']).toBe('no-cache');
  });

  it('follower reads (list + file) also bypass the HTTP cache', async () => {
    const doc = JSON.stringify({ schema: 1, server: { id: '193293f8', name: 'S' }, knowledge: {} });
    const gh = fakeGitHub({ files: { 'enshrouded/193293f8.json': { sha: 'abc', text: doc } } });
    expect(await listShared(gh.fetch)).toEqual(['193293f8']);
    expect(await readShared(gh.fetch, '193293f8')).toMatchObject({ server: { id: '193293f8' } });
    expect(gh.calls).toHaveLength(2);
    for (const c of gh.calls) { expect(c.cache).toBe('no-store'); expect(c.headers['Cache-Control']).toBe('no-cache'); }
  });

  it('a missing sha on an existing file (e.g. stale cached 404) is recovered by looking the sha up again and retrying once', async () => {
    const gh = fakeGitHub({ files: { 'enshrouded/193293f8.json': { sha: 'cur1', text: '{"old":true}' } } });
    const client = githubClient({ fetch: gh.fetch, token: 'T' });
    // Caller believed the file did not exist (cur = null), so it passes no sha.
    const newSha = await client.put('enshrouded/193293f8.json', '{"new":true}', undefined, 'progress');
    expect(newSha).toBeTruthy();
    expect(gh.files['enshrouded/193293f8.json'].text).toBe('{"new":true}');
    expect(gh.calls.map((c) => c.method)).toEqual(['PUT', 'GET', 'PUT']);
    expect(JSON.parse(gh.calls[2].body).sha).toBe('cur1');
    expect(gh.calls[1].cache).toBe('no-store');
  });

  it('a genuinely new file is still created without a sha (no retry)', async () => {
    const gh = fakeGitHub();
    const client = githubClient({ fetch: gh.fetch, token: 'T' });
    await client.put('enshrouded/abcd1234.json', '{}', undefined, 'new');
    expect(gh.calls.map((c) => c.method)).toEqual(['PUT']);
    expect(gh.files['enshrouded/abcd1234.json'].text).toBe('{}');
  });

  it('shows GitHub\'s own error message on 422 instead of hiding it', async () => {
    const fetch = async (url, opts = {}) => ((opts.method || 'GET') === 'PUT'
      ? new Response(JSON.stringify({ message: 'Invalid request.', errors: [{ message: 'content is too large' }] }), { status: 422 })
      : new Response('{"message":"Not Found"}', { status: 404 }));
    const client = githubClient({ fetch, token: 'T' });
    await expect(client.put('enshrouded/193293f8.json', '{}', 'somesha', 'm')).rejects.toThrow('GitHub upload failed (HTTP 422): Invalid request. — content is too large');
  });

  it('keeps the plain error when GitHub returns no JSON body, and truncates very long details', async () => {
    const plain = githubClient({ fetch: async () => new Response('oops', { status: 422 }), token: 'T' });
    await expect(plain.put('enshrouded/193293f8.json', '{}', 'somesha', 'm')).rejects.toThrow(/^GitHub upload failed \(HTTP 422\)$/);
    const long = githubClient({ fetch: async () => new Response(JSON.stringify({ message: 'x'.repeat(400) }), { status: 500 }), token: 'T' });
    const err = await long.put('enshrouded/193293f8.json', '{}', 'somesha', 'm').catch((e) => e);
    expect(err.message.startsWith('GitHub upload failed (HTTP 500): xxx')).toBe(true);
    expect(err.message.length).toBeLessThanOrEqual('GitHub upload failed (HTTP 500): '.length + 160);
  });
});
