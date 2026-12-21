'use strict';
// Host: every 5 minutes read a copy of the server world save and upload progress if it changed
// (research blocks at most once an hour). Everyone: every 5 minutes fetch the followed server's progress.
const { buildPayload, buildResearch, fingerprint, listShared, readShared, sanitizeGoals } = require('../core/sharedprogress');

const FIVE_MIN = 5 * 60 * 1000, HOUR = 60 * 60 * 1000;

function createHostSync({ readWorld, client, by, version, setTimer = setTimeout, now = Date.now, onStatus = () => {} }) {
  let lastFp = null, lastResearchFp = null, lastResearchAt = -Infinity, stopped = false;
  async function tick() {
    if (stopped) return;
    try {
      const { server, world } = await readWorld();
      // world.storage (when the host read chests) rides along; buildPayload sanitizes it before upload.
      const payload = buildPayload({ server, world, by, version, now: new Date(now()), storage: world.storageSummary || world.storage });
      const path = `enshrouded/${server.id}.json`;
      let uploaded = false;
      const fp = fingerprint({ ...payload, savedAt: null, ...(payload.storage ? { storage: { ...payload.storage, savedAt: null } } : {}) });
      if (fp !== lastFp) {
        const cur = await client.get(path);
        // Preserve any shared groupGoals already stored on GitHub so host save syncs never wipe them.
        if (cur && cur.text) {
          try {
            const existing = JSON.parse(cur.text);
            const preserved = sanitizeGoals(existing && existing.groupGoals);
            if (preserved.length) payload.groupGoals = preserved;
          } catch { /* ignore unreadable existing json */ }
        }
        await client.put(path, JSON.stringify(payload), cur && cur.sha, `${server.name}: progress (${payload.savedAt})`);
        lastFp = fp; uploaded = true;
      }
      if (now() - lastResearchAt >= HOUR) {
        const research = buildResearch({ server, world, now: new Date(now()) });
        const rfp = fingerprint({ ...research, savedAt: null });
        if (rfp !== lastResearchFp) {
          const rpath = `enshrouded/${server.id}.research.json`;
          const cur = await client.get(rpath);
          await client.put(rpath, JSON.stringify(research), cur && cur.sha, `${server.name}: research snapshot`);
          lastResearchFp = rfp; uploaded = true;
        }
        lastResearchAt = now();
      }
      onStatus({ ok: true, uploaded, at: new Date(now()).toISOString(), server, savedAt: payload.savedAt, entries: Object.keys(payload.knowledge).length });
    } catch (e) {
      onStatus({ ok: false, error: e.message, at: new Date(now()).toISOString() });
    }
    if (!stopped) setTimer(tick, FIVE_MIN);
  }
  setTimer(tick, 0);
  return { stop() { stopped = true; }, runNow: tick };
}

function createFollower({ fetch, getFollow, setTimer = setTimeout, onData = () => {}, onStatus = () => {} }) {
  let stopped = false, lastKey = null;
  async function tick() {
    if (stopped) return;
    try {
      let id = getFollow();
      if (!id) { const ids = await listShared(fetch); if (ids.length === 1) id = ids[0]; onStatus({ servers: ids }); }
      if (id) {
        const d = await readShared(fetch, id);
        if (d) {
          const goalsSig = (d.groupGoals || []).map((g) => `${g.id}:${g.qty}:${g.name}`).join(',');
          const key = `${d.savedAt}|${d.uploadedAt}|${Object.keys(d.knowledge).length}|${goalsSig}`;
          if (key !== lastKey) { lastKey = key; onData(d); }
        }
      }
    } catch (e) { onStatus({ error: e.message }); }
    if (!stopped) setTimer(tick, FIVE_MIN);
  }
  setTimer(tick, 0);
  return { stop() { stopped = true; }, runNow: tick };
}

module.exports = { createHostSync, createFollower, FIVE_MIN };
