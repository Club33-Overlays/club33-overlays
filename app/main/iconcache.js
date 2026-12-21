'use strict';
// Item icons from the public Enshrouded Wiki (enshrouded.wiki.gg), cached on disk in <userData>/icon-cache.
// Nothing from the game files is bundled: thumbnails are downloaded on demand, and the pages keep a built-in
// SVG fallback when an icon isn't cached (offline, or the wiki has no picture for that item).
// Only thumbnails are stored, in the user's own app data folder.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const API = 'https://enshrouded.wiki.gg/api.php';
const WIKI_HOST = 'enshrouded.wiki.gg';
const USER_AGENT = `Club33Overlays/${(() => { try { return require('../../package.json').version; } catch { return 'dev'; } })()} (fan overlay icon cache; https://github.com/Club33-Overlays/club33-overlays-releases)`;
const THUMB_SIZE = 64;
const BATCH = 50;                 // MediaWiki allows up to 50 titles per query for anonymous clients
const TIMEOUT_MS = 8000;
const GAP_MS = 250;               // polite pause between wiki requests
const MISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;   // retry "no picture" names after a week
const OFFLINE_COOLDOWN_MS = 5 * 60 * 1000;     // after a network error, don't retry for 5 minutes
const MAX_IMAGE_BYTES = 512 * 1024;
const MAX_NAMES = 1000;
const KINDS = new Set(['recipe', 'block', 'gear']);

// Names in our data that the wiki titles differently (checked Dec 20, 2026).
const ALIASES = {
  "gear:constantio's constructeer": ["Constantio's Constructeer, V2.0"],
  "gear:vorgoth's soulbound pieces": ["Vorgoth's Soulbound Set"],
  'gear:fur set': ['Fur Chest'],
  'block:mycelium': ['Mycelium (Overgrowth Material)'],
  'gear:emerguard / crestflame': ['Crestflame Set'],   // our data spells Emberguard "Emerguard"
  'gear:eternal fire / shock / bone arrows': ['Bone Arrow'],
  'gear:eternal heal cascade / chain heal': ['Eternal Heal Cascade I'],
};

const titleCase = (s) => s.replace(/(^|[\s\-\/(])([a-z])/g, (_m, a, b) => a + b.toUpperCase());
const capSet = (s) => s.replace(/\bsets?\b/gi, 'Set');

// Wiki titles to try, best first. MediaWiki titles are case-sensitive after the first letter, and the wiki
// capitalises "Set" and small words ("Staff Of Reeds"), while some of our gear entries name several sets.
function candidates(name, kind = 'recipe') {
  const n = String(name || '').replace(/\s+/g, ' ').trim();
  if (!n) return [];
  const out = [];
  const add = (x) => { x = String(x || '').replace(/\s+/g, ' ').trim(); if (x && !out.includes(x)) out.push(x); };
  add(n);
  add(capSet(n));
  add(titleCase(n));
  add(capSet(titleCase(n)));
  if (n.includes("/") || n.includes(",")) {
    const first = n.split(/\s*\/\s*|,\s*/)[0].trim();
    add(first);
    add(titleCase(first));
    if (kind === 'gear') { add(`${first} Set`); add(`${titleCase(first)} Set`); }
  }
  for (const a of ALIASES[`${kind}:${n.toLowerCase()}`] || []) add(a);
  return out.slice(0, 8);
}

const keyOf = (kind, name) => `${kind}:${String(name || '').replace(/\s+/g, ' ').trim().toLowerCase()}`;

function sniffMime(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };

function createIconCache({ dir, fetch, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), gapMs = GAP_MS, timeoutMs = TIMEOUT_MS }) {
  const indexFile = path.join(dir, 'index.json');
  let index = null;
  let chain = Promise.resolve();      // one lookup run at a time
  let offlineUntil = 0;
  const memo = new Map();             // key -> data URL (or null), avoids re-reading files on every re-render

  function loadIndex() {
    if (index) return index;
    try { const j = JSON.parse(fs.readFileSync(indexFile, 'utf8')); index = j && typeof j === 'object' && j.entries && typeof j.entries === 'object' ? j : { v: 1, entries: {} }; }
    catch { index = { v: 1, entries: {} }; }
    return index;
  }
  function saveIndex() {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${indexFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(index));
      fs.renameSync(tmp, indexFile);
    } catch { /* cache is best-effort */ }
  }
  function cachedUrl(key) {
    if (memo.has(key)) return memo.get(key);
    const e = loadIndex().entries[key];
    if (!e || e.s !== 'hit' || !e.f || !/^[a-f0-9]{16}\.(png|jpg|gif|webp)$/.test(e.f)) return undefined;
    try {
      const buf = fs.readFileSync(path.join(dir, e.f));
      const mime = sniffMime(buf);
      if (!mime) return undefined;
      const url = `data:${mime};base64,${buf.toString('base64')}`;
      memo.set(key, url);
      return url;
    } catch { return undefined; }
  }
  const freshMiss = (key) => { const e = loadIndex().entries[key]; return !!e && e.s === 'miss' && now() - (e.t || 0) < MISS_TTL_MS; };

  async function get(url, accept) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: accept }, signal: ctrl ? ctrl.signal : undefined });
      return res;
    } finally { if (timer) clearTimeout(timer); }
  }

  // Look up thumbnails for wiki titles. Returns Map title -> thumbnail URL (only for titles that have one).
  async function lookupTitles(titles) {
    const found = new Map();
    for (let i = 0; i < titles.length; i += BATCH) {
      const batch = titles.slice(i, i + BATCH);
      const u = `${API}?${new URLSearchParams({ action: 'query', titles: batch.join('|'), prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: String(THUMB_SIZE), redirects: '1', format: 'json', formatversion: '2' })}`;
      const res = await get(u, 'application/json');
      if (!res || !res.ok) throw new Error(`wiki HTTP ${res ? res.status : '?'}`);
      const j = await res.json();
      const q = (j && j.query) || {};
      const alias = {}; for (const x of q.normalized || []) alias[x.from] = x.to;
      const redir = {}; for (const x of q.redirects || []) redir[x.from] = x.to;
      const pages = {}; for (const p of q.pages || []) pages[p.title] = p;
      for (const t of batch) {
        let cur = alias[t] || t; const seen = new Set();
        while (redir[cur] && !seen.has(cur)) { seen.add(cur); cur = redir[cur]; }
        const p = pages[cur];
        const src = p && !p.missing && p.thumbnail && p.thumbnail.source;
        if (src) { try { const uu = new URL(src); if (uu.protocol === 'https:' && uu.hostname === WIKI_HOST) found.set(t, src); } catch { /* ignore bad URL */ } }
      }
      if (i + BATCH < titles.length && gapMs) await sleep(gapMs);
    }
    return found;
  }

  async function download(key, url) {
    if (gapMs) await sleep(gapMs);
    const res = await get(url, 'image/*');
    if (!res || !res.ok) throw new Error(`image HTTP ${res ? res.status : '?'}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IMAGE_BYTES) throw new Error('image too large');
    const mime = sniffMime(buf);
    if (!mime) throw new Error('not an image');
    const f = `${crypto.createHash('sha1').update(key).digest('hex').slice(0, 16)}.${EXT[mime]}`;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, f), buf);
    return { f, mime, url: `data:${mime};base64,${buf.toString('base64')}` };
  }

  async function run(pending) {
    // pending: [{ key, name, kind }]
    if (now() < offlineUntil) return;
    const cand = new Map(pending.map((p) => [p.key, candidates(p.name, p.kind)]));
    const titles = [...new Set([...cand.values()].flat())];
    let found;
    try { found = await lookupTitles(titles); }
    catch { offlineUntil = now() + OFFLINE_COOLDOWN_MS; return; }   // offline or wiki error: keep fallbacks, remember nothing
    let changed = false;
    for (const p of pending) {
      const hit = cand.get(p.key).map((t) => found.get(t)).find(Boolean);
      if (!hit) { index.entries[p.key] = { s: 'miss', t: now() }; changed = true; continue; }
      try {
        const d = await download(p.key, hit);
        index.entries[p.key] = { s: 'hit', f: d.f, t: now() };
        memo.set(p.key, d.url);
        changed = true;
      } catch (e) {
        if (/^image HTTP 404/.test(e.message)) { index.entries[p.key] = { s: 'miss', t: now() }; changed = true; }
        else { offlineUntil = now() + OFFLINE_COOLDOWN_MS; break; }
      }
    }
    if (changed) saveIndex();
  }

  // items: [{ name, kind }] -> { "kind:lowercased name": data URL | null }
  async function getIcons(items) {
    const list = (Array.isArray(items) ? items : []).slice(0, MAX_NAMES)
      .map((x) => ({ name: String((x && x.name) || '').slice(0, 120), kind: KINDS.has(x && x.kind) ? x.kind : 'recipe' }))
      .filter((x) => x.name.trim());
    const uniq = new Map();
    for (const x of list) uniq.set(keyOf(x.kind, x.name), { key: keyOf(x.kind, x.name), ...x });
    const pending = [...uniq.values()].filter((p) => cachedUrl(p.key) === undefined && !freshMiss(p.key));
    if (pending.length) {
      const job = chain.then(() => run(pending.filter((p) => cachedUrl(p.key) === undefined && !freshMiss(p.key)))).catch(() => {});
      chain = job;
      await job;
    }
    const out = {};
    for (const key of uniq.keys()) { const u = cachedUrl(key); out[key] = u === undefined ? null : u; }
    return out;
  }

  return { getIcons, dir };
}

function attach(ctx) {
  const { app, ipcMain, net } = require('electron');
  const cache = createIconCache({ dir: path.join(app.getPath('userData'), 'icon-cache'), fetch: (u, o) => net.fetch(u, o) });
  ipcMain.handle('icons:get', async (_e, items) => { try { return await cache.getIcons(items); } catch { return {}; } });
  return cache;
}

module.exports = { createIconCache, candidates, keyOf, sniffMime, attach, USER_AGENT, MISS_TTL_MS };
