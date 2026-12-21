'use strict';
// Enshrouded server world saves (read-only, from a copy). Used by the host's app to share server progress.
const fs = require('fs');
const path = require('path');
const { readKsd, readHeader } = require('../vendor/shroud-reader/ksd.js');
const { parseKnowledge } = require('../../packs/enshrouded/logic/savechar');
const { parseWorldChests } = require('../../packs/enshrouded/logic/worldchests');

class WorldFormatError extends Error { constructor(m) { super(m); this.name = 'WorldFormatError'; } }

// Blocks kept for quest research. Never: bases/building (base*, snapping), player ids (known_users), player-written text (custom_strings).
const RESEARCH = /^(world_knowledge|logic|miscellaneous|world_metadata|chunk_persistent_data|entity_chunk\d+)$/;

function findServerDirs(libraries) {
  const out = [];
  for (const lib of libraries || []) {
    for (const serverDir of [path.join(lib, 'steamapps', 'common', 'EnshroudedServer'), path.join(lib, 'EnshroudedServer')]) {
      if (!fs.existsSync(serverDir)) continue;
      let cfg = {};
      try { cfg = JSON.parse(fs.readFileSync(path.join(serverDir, 'enshrouded_server.json'), 'utf8')); } catch { /* defaults */ }
      const saveDir = path.resolve(serverDir, String(cfg.saveDirectory || './savegame'));
      out.push({ serverDir, saveDir, name: String(cfg.name || 'Enshrouded server').slice(0, 80) });
    }
  }
  return out;
}

// Old dedicated-server saves: "3ad85aea" (+ backups "3ad85aea-1"), the world id was the file name.
// Since the October 2026 update: "world0.ksd" (world slots worldN.ksd); backups live in backup\ as worldN.ksd.backup-K.
const OLD_WORLD = /^[0-9a-f]{8}(-\d+)?$/i;
const NEW_WORLD = /^world\d+\.ksd$/i;

function findWorldFiles(saveDir) {
  let names = [];
  try { names = fs.readdirSync(saveDir); } catch { return []; }
  return names.filter((f) => OLD_WORLD.test(f) || NEW_WORLD.test(f)).map((file) => {
    const p = path.join(saveDir, file);
    // worldId null = not in the file name; take it from the save's header (worldIdOf) after reading.
    const worldId = NEW_WORLD.test(file) ? null : file.slice(0, 8).toLowerCase();
    try { const st = fs.statSync(p); return st.isFile() ? { path: p, file, worldId, mtimeMs: st.mtimeMs, size: st.size } : null; } catch { return null; }
  }).filter(Boolean).sort((a, b) => b.mtimeMs - a.mtimeMs);
}

// Shared progress is stored as enshrouded/<8 hex>.json, so the id must be 8 hex digits.
// New-format saves carry a 16-byte world GUID in the SV2C header; its first 4 bytes (8 hex digits) identify the world.
function worldIdOf(file, bytes) {
  if (file && file.worldId && /^[0-9a-f]{8}$/.test(file.worldId)) return file.worldId;
  return readHeader(bytes).guid.slice(0, 8).toLowerCase();
}

function readWorldSave(bytes, zstd, gameids) {
  let ksd;
  try { ksd = readKsd(bytes, { zstd }); } catch (e) { throw new WorldFormatError(`not a readable save (${e.message})`); }
  const get = (n) => { const b = ksd.blocks.find((x) => x.name === n); return b && b.data ? b.data : null; };
  const wk = get('world_knowledge');
  if (!wk || !get('world_metadata')) throw new WorldFormatError('not a world save');
  const research = {};
  for (const b of ksd.blocks) if (b.data && b.name && RESEARCH.test(b.name)) research[b.name] = b.data;
  let savedAt = null;
  try { savedAt = readHeader(bytes).time.toISOString(); } catch { /* keep null */ }
  let storage = null;
  if (gameids) {
    try { storage = { savedAt, ...parseWorldChests(ksd, gameids) }; } catch (e) { storage = { savedAt, chests: [], bases: [], warnings: [e.message] }; }
  }
  return { savedAt, knowledge: parseKnowledge(wk), research, ...(storage ? { storage } : {}) };
}

module.exports = { findServerDirs, findWorldFiles, worldIdOf, readWorldSave, WorldFormatError, RESEARCH };
