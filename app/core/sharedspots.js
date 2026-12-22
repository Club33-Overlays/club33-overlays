'use strict';
// Spots players found for places whose position nobody published (enshrouded.tools has none for them).
// One file in the public Club33-Overlays/club33-shared repo: enshrouded/spots.json → { schema: 1, spots: { placeId: { name, u, v, by, at } } }.
// Everyone reads it without a key; writing needs the same upload key the server host uses.
const SPOTS_PATH = 'enshrouded/spots.json';
const RAW = 'https://api.github.com/repos/Club33-Overlays/club33-shared/contents/enshrouded/spots.json';
const MAX = 2000;
const ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const onMap = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;

function sanitizeSpots(raw) {
  const out = { schema: 1, spots: {} };
  const spots = raw && typeof raw === 'object' && raw.spots && typeof raw.spots === 'object' ? raw.spots : {};
  for (const [id, s] of Object.entries(spots)) {
    if (!ID.test(id) || !s || !onMap(s.u) || !onMap(s.v)) continue;
    out.spots[id] = { name: str(s.name, 80), u: Math.round(s.u * 1e5) / 1e5, v: Math.round(s.v * 1e5) / 1e5, by: str(s.by, 40), at: str(s.at, 40) };
    if (Object.keys(out.spots).length >= MAX) break;
  }
  return out;
}

async function readSpots(fetch) {
  try {
    const r = await fetch(RAW, { cache: 'no-store', headers: { 'User-Agent': 'club33-overlays', 'Cache-Control': 'no-cache', Accept: 'application/vnd.github.raw' } });
    if (!r.ok) return sanitizeSpots(null);
    return sanitizeSpots(JSON.parse(await r.text()));
  } catch { return sanitizeSpots(null); }
}

// Add (or move) one spot, keeping everyone else's. client: githubClient from sharedprogress (needs the upload key).
async function updateSpots({ client, add, now = new Date() }) {
  if (!add || !ID.test(String(add.id)) || !onMap(add.u) || !onMap(add.v)) throw new Error('That spot is not on the map.');
  const cur = await client.get(SPOTS_PATH);
  let j = null; try { j = cur && cur.text ? JSON.parse(cur.text) : null; } catch { j = null; }
  const next = sanitizeSpots(j);
  next.spots[add.id] = { name: str(add.name, 80), u: add.u, v: add.v, by: str(add.by, 40), at: now.toISOString() };
  const clean = sanitizeSpots(next);
  await client.put(SPOTS_PATH, JSON.stringify(clean, null, 1), cur ? cur.sha : undefined, `Spot for ${clean.spots[add.id].name || add.id} (by ${clean.spots[add.id].by || 'a player'})`);
  return clean;
}

module.exports = { SPOTS_PATH, sanitizeSpots, readSpots, updateSpots };

// The app's view of spots: the shared file plus this PC's spots not uploaded yet (pending: true).
// io: { load(name), save(name, value), readKey(), client(key), fetch, by() } — files are 'spots-shared' and 'spots-mine'.
function createSpotStore(io) {
  let shared = sanitizeSpots(io.load('spots-shared'));
  let mine = sanitizeSpots(io.load('spots-mine'));
  const keep = () => { io.save('spots-shared', shared); io.save('spots-mine', mine); };
  const upload = async () => {
    const key = io.readKey();
    if (!key || !Object.keys(mine.spots).length) return { shared: false };
    const client = io.client(key);
    for (const [id, s] of Object.entries(mine.spots)) {
      shared = await updateSpots({ client, add: { id, ...s } });
      delete mine.spots[id];
      keep();
    }
    return { shared: true };
  };
  return {
    view() {
      const spots = { ...shared.spots };
      for (const [id, s] of Object.entries(mine.spots)) spots[id] = { ...s, pending: true };
      return { spots, canShare: !!io.readKey() };
    },
    async refresh() {
      const got = await readSpots(io.fetch);
      if (Object.keys(got.spots).length || !Object.keys(shared.spots).length) shared = got;
      keep();
      try { await upload(); } catch { /* stays pending; retried next time */ }
      return this.view();
    },
    async save(s) {
      if (!s || !ID.test(String(s.id)) || !onMap(s.u) || !onMap(s.v)) return { ok: false, error: 'That spot is not on the map.' };
      mine.spots[s.id] = { name: str(s.name, 80), u: s.u, v: s.v, by: str(io.by(), 40), at: new Date().toISOString() };
      mine = sanitizeSpots(mine);
      keep();
      try { const r = await upload(); return { ok: true, shared: r.shared }; } catch (e) { return { ok: true, shared: false, error: `Saved on this PC, not shared yet: ${e.message}` }; }
    },
  };
}

module.exports.createSpotStore = createSpotStore;
