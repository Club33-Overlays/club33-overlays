import { describe, it, expect } from 'vitest';
const { sanitizeSpots, updateSpots, readSpots, SPOTS_PATH } = require('../../app/core/sharedspots');

describe('shared place spots', () => {
  it('keeps only well-formed spots: a place id, a position on the map, who and when', () => {
    const s = sanitizeSpots({ schema: 1, spots: {
      'hollow-halls-1': { name: 'Hollow Halls', u: 0.25, v: 0.5, by: 'Jason', at: '2026-12-21T00:00:00Z' },
      'Bad Id!': { u: 0.1, v: 0.1 }, 'off-map': { u: 1.5, v: 0.1 }, 'no-pos': { name: 'x' } } });
    expect(Object.keys(s.spots)).toEqual(['hollow-halls-1']);
    expect(s.spots['hollow-halls-1']).toEqual({ name: 'Hollow Halls', u: 0.25, v: 0.5, by: 'Jason', at: '2026-12-21T00:00:00Z' });
    expect(sanitizeSpots(null)).toEqual({ schema: 1, spots: {} });
  });
  it('adds a spot to the shared file, keeping everyone else\'s', async () => {
    const files = { [SPOTS_PATH]: { sha: 'a1', text: JSON.stringify({ schema: 1, spots: { 'wolf-cave': { name: 'Wolf Cave', u: 0.4, v: 0.4, by: 'Zac', at: 'x' } } }) } };
    const puts = [];
    const client = { get: async (p) => files[p] || null, put: async (p, text, sha, msg) => { puts.push({ p, sha, msg }); files[p] = { sha: 'a2', text }; return 'a2'; } };
    const out = await updateSpots({ client, add: { id: 'hollow-halls-1', name: 'Hollow Halls', u: 0.2, v: 0.3, by: 'Jason' }, now: new Date('2026-12-21T01:00:00Z') });
    expect(Object.keys(out.spots).sort()).toEqual(['hollow-halls-1', 'wolf-cave']);
    expect(puts[0]).toMatchObject({ p: SPOTS_PATH, sha: 'a1' });
    expect(puts[0].msg).toContain('Hollow Halls');
    expect(JSON.parse(files[SPOTS_PATH].text).spots['hollow-halls-1'].at).toBe('2026-12-21T01:00:00.000Z');
  });
  it('creates the file the first time', async () => {
    let put = null;
    const client = { get: async () => null, put: async (p, text, sha) => { put = { p, sha, text }; return 's'; } };
    await updateSpots({ client, add: { id: 'x-cave', name: 'X Cave', u: 0.1, v: 0.1, by: 'Zac' } });
    expect(put.sha).toBeUndefined();
    expect(JSON.parse(put.text).spots['x-cave'].u).toBe(0.1);
  });
  it('refuses a spot off the map', async () => {
    const client = { get: async () => null, put: async () => 's' };
    await expect(updateSpots({ client, add: { id: 'x', name: 'X', u: 2, v: 0 } })).rejects.toThrow(/map/);
  });
  it('reads the shared file without a key; a missing or broken file is no spots', async () => {
    const ok = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ schema: 1, spots: { 'a-b': { name: 'A', u: 0.1, v: 0.2, by: 'Z', at: 't' } } }) });
    expect((await readSpots(ok)).spots['a-b'].v).toBe(0.2);
    expect(await readSpots(async () => ({ ok: false, status: 404 }))).toEqual({ schema: 1, spots: {} });
    expect(await readSpots(async () => ({ ok: true, status: 200, text: async () => 'nope' }))).toEqual({ schema: 1, spots: {} });
  });
});

describe('spot store in the app', () => {
  const { createSpotStore } = require('../../app/core/sharedspots');
  const mkIO = (key) => {
    const disk = {}; const remote = { file: null }; const puts = [];
    const client = { get: async () => remote.file, put: async (p, text, sha) => { puts.push(sha); remote.file = { sha: 'n', text }; return 'n'; } };
    return { disk, remote, puts, io: { load: (n) => disk[n] || null, save: (n, v) => { disk[n] = v; }, readKey: () => key, client: () => client,
      fetch: async () => (remote.file ? { ok: true, text: async () => remote.file.text } : { ok: false, status: 404 }), by: () => 'Jason' } };
  };
  it('without the upload key a spot is kept on this PC and shown, not shared', async () => {
    const t = mkIO(''); const s = createSpotStore(t.io);
    const r = await s.save({ id: 'hidden-hall', name: 'Hidden Hall', u: 0.3, v: 0.4 });
    expect(r).toMatchObject({ ok: true, shared: false });
    expect(s.view().spots['hidden-hall']).toMatchObject({ u: 0.3, v: 0.4, by: 'Jason', pending: true });
    expect(t.puts).toEqual([]);
  });
  it('with the key it is uploaded for everyone; pending spots go up on the next refresh', async () => {
    const t = mkIO(''); const s = createSpotStore(t.io);
    await s.save({ id: 'a-hall', name: 'A', u: 0.1, v: 0.1 });
    t.io.readKey = () => 'github_pat_x';
    await s.refresh();
    expect(JSON.parse(t.remote.file.text).spots['a-hall'].by).toBe('Jason');
    expect(s.view().spots['a-hall'].pending).toBeUndefined();
    const r = await s.save({ id: 'b-hall', name: 'B', u: 0.2, v: 0.2 });
    expect(r.shared).toBe(true);
    expect(Object.keys(JSON.parse(t.remote.file.text).spots).sort()).toEqual(['a-hall', 'b-hall']);
  });
  it('a failed upload keeps the spot on this PC and says why', async () => {
    const t = mkIO('github_pat_x'); t.io.client = () => ({ get: async () => null, put: async () => { throw new Error('GitHub refused the upload key (HTTP 403)'); } });
    const s = createSpotStore(t.io);
    const r = await s.save({ id: 'c-hall', name: 'C', u: 0.2, v: 0.2 });
    expect(r).toMatchObject({ ok: true, shared: false });
    expect(r.error).toMatch(/403/);
    expect(s.view().spots['c-hall'].pending).toBe(true);
  });
  it('refuses a spot that is not on the map', async () => {
    const s = createSpotStore(mkIO('').io);
    expect((await s.save({ id: 'x', name: 'X', u: 3, v: 0 })).error).toMatch(/map/);
  });
});
