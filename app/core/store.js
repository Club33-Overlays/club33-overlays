'use strict';
// Settings + character profiles, stored as JSON in the user's app-data folder.
// Writes are atomic (temp file + rename) so a crash mid-save can't leave half a file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_HOTKEYS = { toggle: 'Ctrl+Alt+E', lock: 'Ctrl+Alt+L', pin: 'Ctrl+Alt+T', main: 'Ctrl+Alt+M' };

function defaults() {
  return {
    version: 1,
    user: { name: '' },
    packs: { enabled: [] },
    overlay: {},
    hotkeys: { ...DEFAULT_HOTKEYS },
    logFollower: { enabled: true, path: null },
    controller: { enabled: true, combo: 'L3+R3' },
    livePosition: { enabled: false, headingOffset: 0 },
    server: { follow: null, host: { enabled: false, folder: null } },
    setupDone: false,
    activeProfileId: null,
  };
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Objects merge key by key; arrays and plain values replace.
function deepMerge(base, patch) {
  if (!isObj(base) || !isObj(patch)) return patch;
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) out[k] = isObj(v) && isObj(base[k]) ? deepMerge(base[k], v) : v;
  return out;
}

// shape: 'object' or 'array' — anything else (bad JSON, null, wrong type) counts as corrupt.
function readJson(file, fallback, shape) {
  if (!fs.existsSync(file)) return fallback;
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (shape === 'array' ? !Array.isArray(v) : !isObj(v)) throw new Error('wrong shape');
    return v;
  } catch {
    try { fs.copyFileSync(file, file + '.bak'); } catch { /* best effort */ }
    return fallback;
  }
}

// Windows antivirus/indexers can lock a file for a moment: retry briefly, then give up quietly.
function writeJson(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
      fs.renameSync(tmp, file);
      return true;
    } catch (e) {
      const until = Date.now() + 25 * (attempt + 1); while (Date.now() < until) { /* short wait */ }
      if (attempt === 3) { try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ } console.warn(`could not save ${file}: ${e.message}`); }
    }
  }
  return false;
}

function createStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const sFile = path.join(dir, 'settings.json');
  const pFile = path.join(dir, 'profiles.json');
  let settings = deepMerge(defaults(), readJson(sFile, {}, 'object'));
  let profiles = readJson(pFile, [], 'array').filter((p) => isObj(p) && p.id);
  for (const p of profiles) { if (!isObj(p.progress)) p.progress = {}; if (!p.name) p.name = 'Character'; }
  if (!profiles.length) profiles.push({ id: crypto.randomUUID(), name: 'Main', progress: {} });
  if (!profiles.some((p) => p.id === settings.activeProfileId)) settings.activeProfileId = profiles[0].id;
  const save = () => { writeJson(sFile, settings); writeJson(pFile, profiles); };
  save();

  const active = () => profiles.find((p) => p.id === settings.activeProfileId);
  return {
    get: () => settings,
    set(patch) { settings = deepMerge(settings, patch); save(); return settings; },
    profiles: () => profiles.map(({ id, name }) => ({ id, name })),
    addProfile(name) {
      const p = { id: crypto.randomUUID(), name: String(name || 'Character').trim() || 'Character', progress: {} };
      profiles.push(p); save(); return { id: p.id, name: p.name };
    },
    renameProfile(id, name) { const p = profiles.find((x) => x.id === id); const n = String(name || '').trim(); if (p && n) { p.name = n; save(); } },
    activeProfile: () => { const p = active(); return { id: p.id, name: p.name }; },
    // Characters for the Import tab: name, level, the save it was imported from, how many builds it holds.
    profileSummaries: (packId) => profiles.map((p) => {
      const pr = (p.progress && p.progress[packId]) || {};
      return { id: p.id, name: p.name, level: pr.character && Number.isFinite(pr.character.level) ? pr.character.level : null,
        saveFile: typeof pr.saveFile === 'string' ? pr.saveFile : null, builds: Array.isArray(pr.builds) ? pr.builds.length : 0, active: p.id === settings.activeProfileId };
    }),
    deleteProfile(id) {
      if (profiles.length < 2 || !profiles.some((p) => p.id === id)) return false;
      profiles = profiles.filter((p) => p.id !== id);
      if (settings.activeProfileId === id) settings.activeProfileId = profiles[0].id;
      save(); return true;
    },
    copyBuildTo(id, packId, build) {
      const p = profiles.find((x) => x.id === id);
      if (!p || !build || typeof build !== 'object') return false;
      const pr = p.progress[packId] || (p.progress[packId] = {});
      const copy = { ...JSON.parse(JSON.stringify(build)), id: `b-${crypto.randomUUID().slice(0, 8)}`, savedAt: new Date().toISOString() };
      delete copy.fromGame;
      pr.builds = [...(Array.isArray(pr.builds) ? pr.builds : []), copy];
      save(); return true;
    },
    setActiveProfile(id) { if (profiles.some((p) => p.id === id)) { settings.activeProfileId = id; save(); } },
    progress: (packId) => active().progress[packId] || {},
    setProgress(packId, patch) {
      const p = active();
      p.progress[packId] = deepMerge(p.progress[packId] || {}, patch);
      save();
      return p.progress[packId];
    },
  };
}

module.exports = { createStore, deepMerge, DEFAULT_HOTKEYS };
