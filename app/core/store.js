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

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    try { fs.copyFileSync(file, file + '.bak'); } catch { /* best effort */ }
    return fallback;
  }
}

function writeJson(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function createStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const sFile = path.join(dir, 'settings.json');
  const pFile = path.join(dir, 'profiles.json');
  let settings = deepMerge(defaults(), readJson(sFile, {}));
  let profiles = readJson(pFile, []);
  if (!Array.isArray(profiles)) profiles = [];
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
    renameProfile(id, name) { const p = profiles.find((x) => x.id === id); if (p) { p.name = name; save(); } },
    activeProfile: () => { const p = active(); return { id: p.id, name: p.name }; },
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
