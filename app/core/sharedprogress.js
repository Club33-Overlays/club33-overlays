'use strict';
// Shared server progress on GitHub (public repo). The host's app writes with a key limited to that repo;
// everyone else reads without a key.
const crypto = require('crypto');
const zlib = require('zlib');

const SHARED_REPO = 'Club33-Overlays/club33-shared';
const API = `https://api.github.com/repos/${SHARED_REPO}/contents`;
const HEADERS = { 'User-Agent': 'club33-overlays', 'X-GitHub-Api-Version': '2022-11-28' };
const NO_CACHE = { 'Cache-Control': 'no-cache' };

// GitHub's error body: { message, errors: [{ message | code }] } → ": <detail>" (max ~160 chars), or '' if unreadable.
async function errorDetail(r) {
  let j; try { j = await r.json(); } catch { return ''; }
  if (!j || typeof j !== 'object') return '';
  const first = Array.isArray(j.errors) && j.errors[0] ? (j.errors[0].message || j.errors[0].code || '') : '';
  let detail = [typeof j.message === 'string' ? j.message : '', typeof first === 'string' ? first : ''].filter(Boolean).join(' — ').replace(/\s+/g, ' ').trim();
  if (detail.length > 160) detail = `${detail.slice(0, 159)}…`;
  return detail ? `: ${detail}` : '';
}
const SAFE_ID = /^[0-9a-f]{8}$/;
const GOAL_KINDS = new Set(['material', 'recipe', 'flame', 'boss', 'other']);
const MAX_GOALS = 50;

const flagInt = (v) => (typeof v.value === 'number' ? v.value : ((v.known ? 1 : 0) | (v.crafted ? 2 : 0) | (v.seen ? 4 : 0)));

function sanitizeGoals(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const g of raw) {
    if (!g || typeof g !== 'object') continue;
    const name = String(g.name || '').trim().slice(0, 80);
    if (!name) continue;
    const id = String(g.id || '').trim().slice(0, 40) || `g-${crypto.createHash('sha1').update(`${name}|${out.length}`).digest('hex').slice(0, 8)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const kind = GOAL_KINDS.has(g.kind) ? g.kind : 'material';
    const qtyNum = Math.floor(Number(g.qty));
    const qty = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.min(qtyNum, 99999) : 1;
    out.push({
      id,
      kind,
      name,
      qty,
      addedBy: String(g.addedBy || '').trim().slice(0, 40),
      addedAt: String(g.addedAt || '').slice(0, 40),
    });
    if (out.length >= MAX_GOALS) break;
  }
  return out;
}

const MAX_BASES = 50, MAX_CHESTS = 300, MAX_CHEST_ITEMS = 200;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const int = (v, max = 99999) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };
const slug = (v) => str(v, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'none';

// Shared base storage: keep only chest inventory facts (which base, which chest, which items).
// Chest ids are rebuilt from base/type/number so world coordinates never travel inside them; positions,
// base bounds, player ids and local paths are dropped.
function sanitizeStorageItem(it) {
  if (!it || typeof it !== 'object') return null;
  const id = str(it.id, 8).toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(id)) return null;
  const name = str(it.name, 80);
  if (!name) return null;
  const out = { id, name, count: Math.max(1, int(it.count)) };
  if (Number.isInteger(it.slot) && it.slot >= 0 && it.slot < 1000) out.slot = it.slot;
  if (it.rarity) out.rarity = str(it.rarity, 20);
  if (it.level) out.level = int(it.level, 1000);
  if (it.upgrades && typeof it.upgrades === 'object') out.upgrades = { applied: int(it.upgrades.applied, 100), unlocked: int(it.upgrades.unlocked, 100) };
  if (it.gem && typeof it.gem === 'object') {
    const gid = str(it.gem.id, 8).toLowerCase();
    out.gem = { ...( /^[0-9a-f]{8}$/.test(gid) ? { id: gid } : {}), name: str(it.gem.name, 80) || null, level: int(it.gem.level, 100) };
  }
  return out;
}

function sanitizeStorage(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.chests)) return null;
  const chests = [];
  const perBase = new Map();
  for (const ch of raw.chests.slice(0, MAX_CHESTS)) {
    if (!ch || typeof ch !== 'object') continue;
    const base = ch.base ? str(ch.base, 60) : null;
    const type = str(ch.type, 40) || 'Storage Chest';
    const index = int(ch.index, 10000) || 1;
    const id = `chest-${slug(base || 'unassigned')}-${slug(type)}-${index}`;
    const items = (Array.isArray(ch.items) ? ch.items : []).slice(0, MAX_CHEST_ITEMS).map(sanitizeStorageItem).filter(Boolean);
    const key = base || 'Unassigned';
    perBase.set(key, (perBase.get(key) || 0) + 1);
    chests.push({ id, base, type, isMagic: !!ch.isMagic, index,
      label: str(ch.label, 120) || (base ? `${base} · ${type} #${index}` : `${type} #${index}`),
      itemCount: items.length, items });
  }
  if (!chests.length) return null;
  const baseNames = Array.isArray(raw.bases) ? raw.bases.map((b) => (b && typeof b === 'object' ? b.name : b)).filter(Boolean).map((n) => str(n, 60)) : [];
  const names = [...new Set([...baseNames, ...[...perBase.keys()].filter((k) => k !== 'Unassigned')])].slice(0, MAX_BASES);
  const bases = names.map((name) => ({ name, chestCount: perBase.get(name) || 0 }));
  const totalItems = chests.reduce((a, c) => a + c.items.reduce((b, it) => b + it.count, 0), 0);
  return {
    savedAt: raw.savedAt ? str(raw.savedAt, 40) : null,
    bases,
    chests,
    totalChests: chests.length,
    totalItems: raw.totalItems != null ? int(raw.totalItems, 1e7) : totalItems,
    gearItems: int(raw.gearItems, 1e6),
  };
}

function buildPayload({ server, world, by, version, now = new Date(), groupGoals, storage }) {
  const knowledge = {};
  for (const k of Object.keys(world.knowledge).sort()) knowledge[k] = flagInt(world.knowledge[k]);
  const payload = { schema: 1, game: 'enshrouded', server: { id: server.id, name: server.name }, savedAt: world.savedAt,
    uploadedAt: now.toISOString(), uploadedBy: String(by || '').slice(0, 40), appVersion: version, knowledge };
  const goals = sanitizeGoals(groupGoals);
  if (goals.length) payload.groupGoals = goals;
  const stored = sanitizeStorage(storage || (world && world.storage));
  if (stored) payload.storage = stored;
  return payload;
}

function buildResearch({ server, world, now = new Date() }) {
  const blocks = {};
  for (const [name, data] of Object.entries(world.research || {})) blocks[name] = zlib.gzipSync(Buffer.from(data)).toString('base64');
  return { schema: 1, server: { id: server.id }, savedAt: world.savedAt, uploadedAt: now.toISOString(), blocks };
}

function fingerprint(obj) {
  const { uploadedAt, ...rest } = obj;   // eslint-disable-line no-unused-vars
  return crypto.createHash('sha256').update(JSON.stringify(rest)).digest('hex');
}

function githubClient({ fetch, token }) {
  const auth = () => (token ? { Authorization: `Bearer ${token}` } : {});
  return {
    async get(path) {
      // Never let Electron's HTTP cache serve an old copy: a stale 404 hides the file's sha, and GitHub then
      // rejects the update with HTTP 422 ("sha" wasn't supplied).
      const r = await fetch(`${API}/${path}`, { cache: 'no-store', headers: { ...HEADERS, ...auth(), ...NO_CACHE, Accept: 'application/vnd.github+json' } });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      const j = await r.json();
      return { sha: j.sha, text: Buffer.from(j.content || '', 'base64').toString('utf8') };
    },
    async put(path, text, sha, message) {
      if (!token) throw new Error('no upload key set (Import tab → Server → I host the server)');
      const send = (useSha) => fetch(`${API}/${path}`, { method: 'PUT', cache: 'no-store', headers: { ...HEADERS, ...auth(), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, content: Buffer.from(text).toString('base64'), ...(useSha ? { sha: useSha } : {}) }) });
      let r = await send(sha);
      if (!sha && r.status === 422) {
        // Updating an existing file without its sha is rejected with 422. Look the sha up again (uncached) and retry once.
        const cur = await this.get(path).catch(() => null);
        if (cur && cur.sha) { sha = cur.sha; r = await send(sha); }
      }
      if (r.status === 401 || r.status === 403) throw new Error(`GitHub refused the upload key (HTTP ${r.status}) — check it's for ${SHARED_REPO} with Contents: Read and write`);
      if (!r.ok) throw new Error(`GitHub upload failed (HTTP ${r.status})${await errorDetail(r)}`);
      return (await r.json()).content.sha;
    },
  };
}

async function listShared(fetch) {
  const r = await fetch(`${API}/enshrouded`, { cache: 'no-store', headers: { ...HEADERS, ...NO_CACHE, Accept: 'application/vnd.github+json' } });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return (await r.json()).map((f) => /^([0-9a-f]{8})\.json$/.exec(f.name)).filter(Boolean).map((m) => m[1]);
}

async function readShared(fetch, id) {
  if (!SAFE_ID.test(String(id))) return null;
  const r = await fetch(`${API}/enshrouded/${id}.json`, { cache: 'no-store', headers: { ...HEADERS, ...NO_CACHE, Accept: 'application/vnd.github.raw' } });
  if (!r.ok) return null;
  let j; try { j = JSON.parse(await r.text()); } catch { return null; }
  if (!j || j.schema !== 1 || !j.server || typeof j.knowledge !== 'object') return null;
  const knowledge = {};
  for (const [k, v] of Object.entries(j.knowledge)) if (/^[0-9a-f]{8}$/.test(k) && Number.isInteger(v)) knowledge[k] = v;
  return { server: { id: String(j.server.id).slice(0, 8), name: String(j.server.name || 'Server').slice(0, 80) }, savedAt: String(j.savedAt || ''),
    uploadedAt: String(j.uploadedAt || ''), uploadedBy: String(j.uploadedBy || '').slice(0, 40), knowledge, groupGoals: sanitizeGoals(j.groupGoals),
    storage: sanitizeStorage(j.storage) };
}

async function updateSharedGoals({ client, serverId, updater, message, now = new Date() }) {
  if (!SAFE_ID.test(String(serverId))) throw new Error('Invalid server id');
  const filePath = `enshrouded/${serverId}.json`;
  const cur = await client.get(filePath);
  if (!cur || !cur.text) throw new Error('No shared server file found yet — the host must share progress at least once first.');
  let j;
  try { j = JSON.parse(cur.text); } catch { throw new Error('Shared server file is not valid JSON.'); }
  if (!j || j.schema !== 1 || !j.server || typeof j.knowledge !== 'object') throw new Error('Shared server file has an unexpected format.');
  const prevGoals = sanitizeGoals(j.groupGoals);
  const nextGoals = sanitizeGoals(updater(prevGoals));
  const nextPayload = { ...j, uploadedAt: now.toISOString(), groupGoals: nextGoals };
  if (!nextGoals.length) delete nextPayload.groupGoals;
  const serverName = String(j.server.name || 'Server').slice(0, 80);
  await client.put(filePath, JSON.stringify(nextPayload), cur.sha, message || `${serverName}: update group goals`);
  return { groupGoals: nextGoals, uploadedAt: nextPayload.uploadedAt };
}

module.exports = { SHARED_REPO, GOAL_KINDS, sanitizeGoals, sanitizeStorage, buildPayload, buildResearch, fingerprint, githubClient, listShared, readShared, updateSharedGoals };
