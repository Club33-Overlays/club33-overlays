'use strict';
// Shared server progress on GitHub (public repo). The host's app writes with a key limited to that repo;
// everyone else reads without a key.
const crypto = require('crypto');
const zlib = require('zlib');

const SHARED_REPO = 'Batch-Digital-Studio/club33-shared';
const API = `https://api.github.com/repos/${SHARED_REPO}/contents`;
const HEADERS = { 'User-Agent': 'club33-overlays', 'X-GitHub-Api-Version': '2022-11-28' };
const SAFE_ID = /^[0-9a-f]{8}$/;

const flagInt = (v) => (v.known ? 1 : 0) | (v.crafted ? 2 : 0) | (v.seen ? 4 : 0);

function buildPayload({ server, world, by, version, now = new Date() }) {
  const knowledge = {};
  for (const k of Object.keys(world.knowledge).sort()) knowledge[k] = flagInt(world.knowledge[k]);
  return { schema: 1, game: 'enshrouded', server: { id: server.id, name: server.name }, savedAt: world.savedAt,
    uploadedAt: now.toISOString(), uploadedBy: String(by || '').slice(0, 40), appVersion: version, knowledge };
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
      const r = await fetch(`${API}/${path}`, { headers: { ...HEADERS, ...auth(), Accept: 'application/vnd.github+json' } });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      const j = await r.json();
      return { sha: j.sha, text: Buffer.from(j.content || '', 'base64').toString('utf8') };
    },
    async put(path, text, sha, message) {
      if (!token) throw new Error('no upload key set (Import tab → Server → I host the server)');
      const r = await fetch(`${API}/${path}`, { method: 'PUT', headers: { ...HEADERS, ...auth(), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, content: Buffer.from(text).toString('base64'), ...(sha ? { sha } : {}) }) });
      if (r.status === 401 || r.status === 403) throw new Error(`GitHub refused the upload key (HTTP ${r.status}) — check it's for ${SHARED_REPO} with Contents: Read and write`);
      if (!r.ok) throw new Error(`GitHub upload failed (HTTP ${r.status})`);
      return (await r.json()).content.sha;
    },
  };
}

async function listShared(fetch) {
  const r = await fetch(`${API}/enshrouded`, { headers: { ...HEADERS, Accept: 'application/vnd.github+json' } });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return (await r.json()).map((f) => /^([0-9a-f]{8})\.json$/.exec(f.name)).filter(Boolean).map((m) => m[1]);
}

async function readShared(fetch, id) {
  if (!SAFE_ID.test(String(id))) return null;
  const r = await fetch(`${API}/enshrouded/${id}.json`, { headers: { ...HEADERS, Accept: 'application/vnd.github.raw' } });
  if (!r.ok) return null;
  let j; try { j = JSON.parse(await r.text()); } catch { return null; }
  if (!j || j.schema !== 1 || !j.server || typeof j.knowledge !== 'object') return null;
  const knowledge = {};
  for (const [k, v] of Object.entries(j.knowledge)) if (/^[0-9a-f]{8}$/.test(k) && Number.isInteger(v)) knowledge[k] = v;
  return { server: { id: String(j.server.id).slice(0, 8), name: String(j.server.name || 'Server').slice(0, 80) }, savedAt: String(j.savedAt || ''),
    uploadedAt: String(j.uploadedAt || ''), uploadedBy: String(j.uploadedBy || '').slice(0, 40), knowledge };
}

module.exports = { SHARED_REPO, buildPayload, buildResearch, fingerprint, githubClient, listShared, readShared };
