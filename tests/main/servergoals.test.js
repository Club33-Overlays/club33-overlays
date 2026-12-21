import { describe, it, expect } from 'vitest';
const { sanitizeGoals, buildPayload, readShared, updateSharedGoals, githubClient } = require('../../app/core/sharedprogress.js');
const { createHostSync, createFollower } = require('../../app/main/serversync.js');

function fakeGitHub() {
  const files = {};
  const fetch = async (url, opts = {}) => {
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
      files[p] = { text: Buffer.from(body.content, 'base64').toString(), sha: `sha-${Math.random().toString(36).slice(2, 8)}` };
      return new Response(JSON.stringify({ content: { sha: files[p].sha } }), { status: 200 });
    }
    return new Response('', { status: 405 });
  };
  return { fetch, files };
}

function clock() {
  let now = 0; const timers = [];
  return {
    now: () => now,
    setTimer: (fn, ms) => { timers.push({ fn, at: now + ms }); },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const t = timers[0];
        if (!t || t.at > end) break;
        timers.shift(); now = t.at; await t.fn();
      }
      now = end;
    },
  };
}

describe('Server Chasing backwards-compatible schema & sync', () => {
  it('sanitizeGoals filters junk, clamps qty, and deduplicates ids', () => {
    const out = sanitizeGoals([
      null,
      { name: '   ' },
      { id: 'g-1', kind: 'material', name: 'Spark', qty: 30, addedBy: 'Zac' },
      { id: 'g-1', kind: 'material', name: 'Duplicate', qty: 5 },
      { id: 'g-2', kind: 'invalid', name: 'Iron Ore', qty: -5 },
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ id: 'g-1', kind: 'material', name: 'Spark', qty: 30, addedBy: 'Zac' });
    expect(out[1]).toMatchObject({ id: 'g-2', kind: 'material', name: 'Iron Ore', qty: 1 });
  });

  it('readShared handles legacy files without groupGoals seamlessly', async () => {
    const gh = fakeGitHub();
    gh.files['enshrouded/193293f8.json'] = {
      sha: 's1',
      text: JSON.stringify({ schema: 1, server: { id: '193293f8', name: 'Club 33' }, savedAt: 'A', knowledge: { aaaaaaaa: 1 } }),
    };
    const d = await readShared(gh.fetch, '193293f8');
    expect(d.groupGoals).toEqual([]);
  });

  it('updateSharedGoals adds and removes goals while preserving knowledge', async () => {
    const gh = fakeGitHub();
    gh.files['enshrouded/193293f8.json'] = {
      sha: 's1',
      text: JSON.stringify({ schema: 1, server: { id: '193293f8', name: 'Club 33' }, savedAt: 'A', knowledge: { aaaaaaaa: 3 } }),
    };
    const client = githubClient({ fetch: gh.fetch, token: 'github_pat_test' });
    const r1 = await updateSharedGoals({
      client, serverId: '193293f8',
      updater: (g) => [...g, { id: 'g-1', kind: 'material', name: 'Spark', qty: 30, addedBy: 'Zac', addedAt: '2026-12-20T00:00:00Z' }],
    });
    expect(r1.groupGoals).toHaveLength(1);
    const saved = JSON.parse(gh.files['enshrouded/193293f8.json'].text);
    expect(saved.knowledge).toEqual({ aaaaaaaa: 3 });
    expect(saved.groupGoals[0].name).toBe('Spark');

    const r2 = await updateSharedGoals({ client, serverId: '193293f8', updater: (g) => g.filter((x) => x.id !== 'g-1') });
    expect(r2.groupGoals).toEqual([]);
    expect(JSON.parse(gh.files['enshrouded/193293f8.json'].text).groupGoals).toBeUndefined();
  });

  it('createHostSync preserves remote groupGoals when uploading a new world save', async () => {
    const gh = fakeGitHub();
    const c = clock();
    gh.files['enshrouded/193293f8.json'] = {
      sha: 's1',
      text: JSON.stringify({
        schema: 1, server: { id: '193293f8', name: 'Club 33' }, savedAt: 'A', knowledge: { aaaaaaaa: 1 },
        groupGoals: [{ id: 'g-keep', kind: 'material', name: 'Saffron', qty: 30, addedBy: 'Zac', addedAt: '2026-12-20T00:00:00Z' }],
      }),
    };
    createHostSync({
      readWorld: () => ({ server: { id: '193293f8', name: 'Club 33' }, world: { savedAt: 'B', knowledge: { aaaaaaaa: { known: true }, bbbbbbbb: { known: true } }, research: {} } }),
      client: githubClient({ fetch: gh.fetch, token: 'T' }),
      by: 'Zac', version: '0.2.5', setTimer: c.setTimer, now: c.now,
    });
    await c.advance(10);
    const parsed = JSON.parse(gh.files['enshrouded/193293f8.json'].text);
    expect(parsed.knowledge.bbbbbbbb).toBe(1);
    expect(parsed.groupGoals).toHaveLength(1);
    expect(parsed.groupGoals[0].id).toBe('g-keep');
  });

  it('createFollower emits an update when groupGoals change even if savedAt/knowledge are unchanged', async () => {
    const gh = fakeGitHub();
    const c = clock();
    const got = [];
    const baseDoc = { schema: 1, server: { id: '193293f8', name: 'Club 33' }, savedAt: 'A', uploadedAt: 'T1', knowledge: { aaaaaaaa: 1 } };
    gh.files['enshrouded/193293f8.json'] = { sha: 's1', text: JSON.stringify(baseDoc) };
    createFollower({ fetch: gh.fetch, getFollow: () => '193293f8', setTimer: c.setTimer, onData: (d) => got.push(d) });
    await c.advance(10);
    expect(got).toHaveLength(1);
    expect(got[0].groupGoals).toEqual([]);

    gh.files['enshrouded/193293f8.json'].text = JSON.stringify({
      ...baseDoc,
      groupGoals: [{ id: 'g-9', kind: 'material', name: 'Spark', qty: 20, addedBy: 'Zac', addedAt: '2026-12-20T00:00:00Z' }],
    });
    await c.advance(5 * 60e3);
    expect(got).toHaveLength(2);
    expect(got[1].groupGoals[0].name).toBe('Spark');
  });

  it('buildPayload omits groupGoals when empty and includes when present', () => {
    const w = { savedAt: 'A', knowledge: { aaaaaaaa: { known: true } } };
    const p1 = buildPayload({ server: { id: '193293f8', name: 'Club 33' }, world: w, by: 'Zac', version: '0.2.5' });
    expect(p1.groupGoals).toBeUndefined();
    const p2 = buildPayload({ server: { id: '193293f8', name: 'Club 33' }, world: w, by: 'Zac', version: '0.2.5', groupGoals: [{ id: 'g-1', name: 'Spark', qty: 10 }] });
    expect(p2.groupGoals).toHaveLength(1);
  });
});
