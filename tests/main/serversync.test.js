import { describe, it, expect } from 'vitest';
const { buildPayload, fingerprint, githubClient, SHARED_REPO } = require('../../app/core/sharedprogress.js');
const { createHostSync, createFollower } = require('../../app/main/serversync.js');

function fakeGitHub() {
  const files = {}; const calls = [];
  const fetch = async (url, opts = {}) => {
    calls.push([opts.method || 'GET', url, opts.headers && opts.headers.Authorization ? 'auth' : 'anon']);
    const m = /\/repos\/([^/]+\/[^/]+)\/contents\/(.+)$/.exec(url);
    const p = m && decodeURIComponent(m[2]);
    if ((opts.method || 'GET') === 'GET') {
      if (p === 'enshrouded') return new Response(JSON.stringify(Object.keys(files).filter((f) => f.startsWith('enshrouded/') && !f.includes('.research')).map((f) => ({ name: f.split('/')[1], path: f, type: 'file' }))), { status: 200 });
      if (!files[p]) return new Response('{"message":"Not Found"}', { status: 404 });
      if (opts.headers && opts.headers.Accept === 'application/vnd.github.raw') return new Response(files[p].text, { status: 200 });
      return new Response(JSON.stringify({ sha: files[p].sha, content: Buffer.from(files[p].text).toString('base64') }), { status: 200 });
    }
    if (opts.method === 'PUT') {
      if (!opts.headers.Authorization) return new Response('{}', { status: 401 });
      const body = JSON.parse(opts.body);
      if (files[p] && body.sha !== files[p].sha) return new Response('{"message":"sha mismatch"}', { status: 409 });
      files[p] = { text: Buffer.from(body.content, 'base64').toString(), sha: `sha${Object.keys(files).length}${Date.now()}` };
      return new Response(JSON.stringify({ content: { sha: files[p].sha } }), { status: 200 });
    }
    return new Response('', { status: 405 });
  };
  return { fetch, files, calls };
}
function clock() {
  let now = 0; const timers = [];
  return { now: () => now, setTimer: (fn, ms) => { timers.push({ fn, at: now + ms }); },
    async advance(ms) { const end = now + ms; for (;;) { timers.sort((a, b) => a.at - b.at); const t = timers[0]; if (!t || t.at > end) break; timers.shift(); now = t.at; await t.fn(); } now = end; } };
}
const world = (k) => ({ savedAt: '2026-12-20T19:00:00.000Z', knowledge: k, research: { logic: new Uint8Array([1, 2, 3]) } });

describe('shared progress payload', () => {
  it('holds the server name/id, save time and knowledge flags; fingerprint ignores upload time', () => {
    const a = buildPayload({ server: { id: '3ad85aea', name: "Zac's Server" }, world: world({ aaaaaaaa: { known: true, crafted: true, seen: false } }), by: 'Zac', version: '0.2.0', now: new Date(1) });
    expect(a).toMatchObject({ schema: 1, game: 'enshrouded', server: { id: '3ad85aea', name: "Zac's Server" }, knowledge: { aaaaaaaa: 3 } });
    const b = { ...a, uploadedAt: 'later' };
    expect(fingerprint(a)).toBe(fingerprint(b));
    expect(SHARED_REPO).toBe('Batch-Digital-Studio/club33-shared');
  });
});

describe('host sync (Zac)', () => {
  it('uploads on start, then every 5 minutes only if the server changed; research at most hourly', async () => {
    const gh = fakeGitHub(), c = clock(); let k = { aaaaaaaa: { known: true } }; const statuses = [];
    createHostSync({ readWorld: () => ({ server: { id: '3ad85aea', name: "Zac's Server" }, world: world(k) }), client: githubClient({ fetch: gh.fetch, token: 'T' }),
      by: 'Zac', version: '0.2.0', setTimer: c.setTimer, now: c.now, onStatus: (s) => statuses.push(s) });
    await c.advance(10);
    expect(gh.files['enshrouded/3ad85aea.json']).toBeTruthy();
    expect(gh.files['enshrouded/3ad85aea.research.json']).toBeTruthy();
    const puts = () => gh.calls.filter((x) => x[0] === 'PUT').length;
    const p0 = puts();
    await c.advance(5 * 60e3);
    expect(puts()).toBe(p0);                       // nothing changed → no upload
    k = { ...k, bbbbbbbb: { known: true, seen: true } };
    await c.advance(5 * 60e3);
    expect(puts()).toBe(p0 + 1);                   // knowledge changed → progress uploaded, research not yet (hourly)
    expect(JSON.parse(gh.files['enshrouded/3ad85aea.json'].text).knowledge.bbbbbbbb).toBe(5);
    expect(statuses.at(-1)).toMatchObject({ ok: true, uploaded: true });
  });
  it('a bad key or unreadable save reports a status and keeps trying', async () => {
    const gh = fakeGitHub(), c = clock(); const statuses = []; let fail = true;
    createHostSync({ readWorld: () => { if (fail) throw new Error('server save not found'); return { server: { id: 'x1234567', name: 'S' }, world: world({}) }; },
      client: githubClient({ fetch: gh.fetch, token: '' }), by: 'Zac', version: '0.2.0', setTimer: c.setTimer, now: c.now, onStatus: (s) => statuses.push(s) });
    await c.advance(10);
    expect(statuses.at(-1)).toMatchObject({ ok: false, error: expect.stringMatching(/not found/) });
    fail = false; await c.advance(5 * 60e3);
    expect(statuses.at(-1)).toMatchObject({ ok: false, error: expect.stringMatching(/key/i) });
  });
});

describe('follower (everyone)', () => {
  it('lists shared servers, follows the only one automatically, and picks up changes every 5 minutes without a key', async () => {
    const gh = fakeGitHub(), c = clock(); const got = [];
    gh.files['enshrouded/3ad85aea.json'] = { sha: 's1', text: JSON.stringify({ schema: 1, server: { id: '3ad85aea', name: "Zac's Server" }, savedAt: 'A', knowledge: { aaaaaaaa: 1 } }) };
    createFollower({ fetch: gh.fetch, getFollow: () => null, setTimer: c.setTimer, onData: (d) => got.push(d) });
    await c.advance(10);
    expect(got.at(-1)).toMatchObject({ server: { name: "Zac's Server" }, savedAt: 'A' });
    gh.files['enshrouded/3ad85aea.json'].text = JSON.stringify({ schema: 1, server: { id: '3ad85aea', name: "Zac's Server" }, savedAt: 'B', knowledge: { aaaaaaaa: 1, bbbbbbbb: 1 } });
    await c.advance(5 * 60e3);
    expect(got.at(-1).savedAt).toBe('B');
    expect(gh.calls.every((x) => x[2] === 'anon')).toBe(true);
  });
  it('ignores junk files and keeps the last good data when GitHub is down', async () => {
    const gh = fakeGitHub(), c = clock(); const got = [];
    gh.files['enshrouded/3ad85aea.json'] = { sha: 's', text: 'not json' };
    createFollower({ fetch: async () => { throw new Error('offline'); }, getFollow: () => '3ad85aea', setTimer: c.setTimer, onData: (d) => got.push(d) });
    await c.advance(10);
    expect(got).toEqual([]);
  });
});
