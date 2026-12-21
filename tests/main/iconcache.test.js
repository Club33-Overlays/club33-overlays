import { describe, it, expect } from 'vitest';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { createIconCache, candidates, keyOf, MISS_TTL_MS } = require('../../app/main/iconcache.js');

// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhA==', 'base64');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'c33icons-'));

// Fake wiki: pages maps title -> thumbnail file (or null for a page without a picture). Unknown titles are missing.
function fakeWiki(pages, opts = {}) {
  const calls = [];
  const fetch = async (url, o = {}) => {
    calls.push({ url, ua: o.headers && o.headers['User-Agent'] });
    if (opts.offline) throw new TypeError('fetch failed');
    if (url.startsWith('https://enshrouded.wiki.gg/api.php')) {
      const titles = new URL(url).searchParams.get('titles').split('|');
      const out = { query: { normalized: [], pages: [] } };
      for (const t of titles) {
        const norm = t[0].toUpperCase() + t.slice(1);
        if (norm !== t) out.query.normalized.push({ from: t, to: norm });
        if (!(norm in pages)) out.query.pages.push({ title: norm, missing: true });
        else if (pages[norm]) out.query.pages.push({ title: norm, pageimage: pages[norm], thumbnail: { source: `https://enshrouded.wiki.gg/images/thumb/${pages[norm]}/64px-${pages[norm]}`, width: 64, height: 64 } });
        else out.query.pages.push({ title: norm });
      }
      return new Response(JSON.stringify(out), { status: 200 });
    }
    if (url.startsWith('https://enshrouded.wiki.gg/images/')) return new Response(opts.badImage ? 'not an image' : PNG, { status: 200 });
    return new Response('', { status: 404 });
  };
  return { fetch, calls };
}
const apiCalls = (w) => w.calls.filter((c) => c.url.includes('api.php')).length;

describe('icon candidates', () => {
  it('tries the wiki capitalisation of "Set" and small words', () => {
    expect(candidates('Adventurer set', 'gear')).toContain('Adventurer Set');
    expect(candidates('Staff of Reeds', 'gear')).toContain('Staff Of Reeds');
  });
  it('falls back to the first set named in a combined gear entry', () => {
    expect(candidates('Bloodfeather / Frostbite Slasher / Assassin sets', 'gear')).toContain('Bloodfeather Set');
  });
  it('uses known aliases', () => {
    expect(candidates("Constantio's Constructeer", 'gear')).toContain("Constantio's Constructeer, V2.0");
    expect(candidates('Mycelium', 'block')).toContain('Mycelium (Overgrowth Material)');
  });
  it('keys are case- and space-insensitive per kind', () => {
    expect(keyOf('recipe', '  Iron   Bars ')).toBe('recipe:iron bars');
    expect(keyOf('block', 'Iron Bars')).not.toBe(keyOf('recipe', 'Iron Bars'));
  });
});

describe('icon cache', () => {
  it('fetches a thumbnail, returns a data: URL, and serves the next call from disk', async () => {
    const dir = tmp();
    const w = fakeWiki({ 'Iron Bars': 'Iron_Bars.png' });
    const c = createIconCache({ dir, fetch: w.fetch, gapMs: 0 });
    const r = await c.getIcons([{ name: 'Iron Bars', kind: 'recipe' }]);
    expect(r['recipe:iron bars']).toMatch(/^data:image\/png;base64,/);
    expect(fs.existsSync(path.join(dir, 'index.json'))).toBe(true);
    expect(w.calls.every((x) => /^Club33Overlays\//.test(x.ua))).toBe(true);
    const n = w.calls.length;
    // a fresh cache object (new app launch) reads the file, no network
    const c2 = createIconCache({ dir, fetch: w.fetch, gapMs: 0 });
    expect((await c2.getIcons([{ name: 'iron bars', kind: 'recipe' }]))['recipe:iron bars']).toBe(r['recipe:iron bars']);
    expect(w.calls.length).toBe(n);
  });

  it('resolves gear sets through the "Set" candidate', async () => {
    const w = fakeWiki({ 'Adventurer Set': 'Adventurer_Set.png' });
    const c = createIconCache({ dir: tmp(), fetch: w.fetch, gapMs: 0 });
    const r = await c.getIcons([{ name: 'Adventurer set', kind: 'gear' }]);
    expect(r['gear:adventurer set']).toMatch(/^data:image\/png/);
  });

  it('records misses and does not ask the wiki again until the TTL passes', async () => {
    let t = 1_000_000;
    const w = fakeWiki({});
    const c = createIconCache({ dir: tmp(), fetch: w.fetch, gapMs: 0, now: () => t });
    expect(await c.getIcons([{ name: 'No Such Thing', kind: 'recipe' }])).toEqual({ 'recipe:no such thing': null });
    expect(apiCalls(w)).toBe(1);
    await c.getIcons([{ name: 'No Such Thing', kind: 'recipe' }]);
    expect(apiCalls(w)).toBe(1);
    t += MISS_TTL_MS + 1;
    await c.getIcons([{ name: 'No Such Thing', kind: 'recipe' }]);
    expect(apiCalls(w)).toBe(2);
  });

  it('fails silently offline and does not record misses', async () => {
    const dir = tmp();
    const off = fakeWiki({}, { offline: true });
    const c = createIconCache({ dir, fetch: off.fetch, gapMs: 0 });
    expect(await c.getIcons([{ name: 'Iron Bars', kind: 'recipe' }])).toEqual({ 'recipe:iron bars': null });
    const idx = fs.existsSync(path.join(dir, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')) : { entries: {} };
    expect(idx.entries['recipe:iron bars']).toBeUndefined();
    const n = off.calls.length;
    await c.getIcons([{ name: 'Iron Bars', kind: 'recipe' }]);   // cooldown: no hammering while offline
    expect(off.calls.length).toBe(n);
  });

  it('batches lookups, at most 50 titles per API call', async () => {
    const pages = {}; const items = [];
    for (let i = 0; i < 60; i++) { pages[`Item ${i}`] = `Item_${i}.png`; items.push({ name: `Item ${i}`, kind: 'recipe' }); }
    const w = fakeWiki(pages);
    const c = createIconCache({ dir: tmp(), fetch: w.fetch, gapMs: 0 });
    const r = await c.getIcons(items);
    expect(Object.values(r).filter(Boolean).length).toBe(60);
    expect(apiCalls(w)).toBe(2);
    for (const call of w.calls.filter((x) => x.url.includes('api.php'))) expect(new URL(call.url).searchParams.get('titles').split('|').length).toBeLessThanOrEqual(50);
  });

  it('ignores downloads that are not images', async () => {
    const w = fakeWiki({ 'Iron Bars': 'Iron_Bars.png' }, { badImage: true });
    const c = createIconCache({ dir: tmp(), fetch: w.fetch, gapMs: 0 });
    expect(await c.getIcons([{ name: 'Iron Bars', kind: 'recipe' }])).toEqual({ 'recipe:iron bars': null });
  });

  it('ignores junk input', async () => {
    const w = fakeWiki({});
    const c = createIconCache({ dir: tmp(), fetch: w.fetch, gapMs: 0 });
    expect(await c.getIcons(null)).toEqual({});
    expect(await c.getIcons([null, { kind: 'recipe' }, 'x'])).toEqual({});
    expect(w.calls.length).toBe(0);
  });
});
