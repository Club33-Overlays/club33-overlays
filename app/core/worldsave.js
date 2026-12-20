'use strict';
// Enshrouded server world saves (read-only, from a copy). Used by the host's app to share server progress.
const fs = require('fs');
const path = require('path');
const { readKsd, readHeader } = require('../vendor/shroud-reader/ksd.js');
const { parseKnowledge } = require('../../packs/enshrouded/logic/savechar');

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

function findWorldFiles(saveDir) {
  let names = [];
  try { names = fs.readdirSync(saveDir); } catch { return []; }
  return names.filter((f) => /^[0-9a-f]{8}(-\d+)?$/i.test(f)).map((file) => {
    const p = path.join(saveDir, file);
    try { const st = fs.statSync(p); return st.isFile() ? { path: p, file, worldId: file.slice(0, 8).toLowerCase(), mtimeMs: st.mtimeMs, size: st.size } : null; } catch { return null; }
  }).filter(Boolean).sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function readWorldSave(bytes, zstd) {
  let ksd;
  try { ksd = readKsd(bytes, { zstd }); } catch (e) { throw new WorldFormatError(`not a readable save (${e.message})`); }
  const get = (n) => { const b = ksd.blocks.find((x) => x.name === n); return b && b.data ? b.data : null; };
  const wk = get('world_knowledge');
  if (!wk || !get('world_metadata')) throw new WorldFormatError('not a world save');
  const research = {};
  for (const b of ksd.blocks) if (b.data && b.name && RESEARCH.test(b.name)) research[b.name] = b.data;
  let savedAt = null;
  try { savedAt = readHeader(bytes).time.toISOString(); } catch { /* keep null */ }
  return { savedAt, knowledge: parseKnowledge(wk), research };
}

module.exports = { findServerDirs, findWorldFiles, readWorldSave, WorldFormatError, RESEARCH };
