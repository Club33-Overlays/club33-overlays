'use strict';
// Read-only decoder for player-placed base storage chests in Enshrouded world saves (world0.ksd).
// Decodes entity_chunkNN (palette GUIDs, 128m sub-chunk headers, packed 12-byte transforms, and
// container item records) and matches chest positions against baseNN bounding boxes + custom_strings.
// Container reader: vendored shroud-reader (MIT).
const { readKsd, readHeader } = require('../../../app/vendor/shroud-reader/ksd.js');

const CHEST_TEMPLATES = {
  '65baa890-022a-454b-9cb7-b92cb8c06cd4': { type: 'Small Chest', isMagic: false },
  '955ba32f-08ea-414d-bd98-ac75990aef04': { type: 'Small Magic Chest', isMagic: true },
  'b0dd7d8a-1e69-4518-b52f-e94cfa769ebc': { type: 'Medium Chest', isMagic: false },
  '35258d2b-393e-4d04-9392-bd990be5ae61': { type: 'Medium Magic Chest', isMagic: true },
  'bdebd6a9-9e59-4c65-b056-ad0070db97dc': { type: 'Large Chest', isMagic: false },
  '439225f1-191d-415c-a335-013419b202e7': { type: 'Large Magic Chest', isMagic: true },
  'fae7a62e-bc70-4d64-b55a-8d222c152f3a': { type: 'Huge Chest', isMagic: false },
  'bc9da485-1665-46fa-aa45-c40911719925': { type: 'Huge Magic Chest', isMagic: true },
  'd47db835-fe54-44fd-b5b3-d6c340673c41': { type: 'Wooden Chest', isMagic: false },
};

const hex = (n) => (n >>> 0).toString(16).padStart(8, '0');
const PLACEHOLDER_ITEM_ID = '72346fbc';
const round1 = (n) => Math.round(n * 10) / 10;

function readGuid(bytes, offset) {
  if (offset + 16 > bytes.length) return null;
  const b = bytes.subarray(offset, offset + 16);
  const h = (arr) => Array.from(arr, (x) => x.toString(16).padStart(2, '0')).join('');
  return (
    h([b[3], b[2], b[1], b[0]]) + '-' +
    h([b[5], b[4]]) + '-' +
    h([b[7], b[6]]) + '-' +
    h(b.subarray(8, 10)) + '-' +
    h(b.subarray(10, 16))
  );
}

function parseCustomStrings(data) {
  const out = {};
  if (!data || data.length < 16) return out;
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const dec = new TextDecoder('utf-8');
  for (let p = 4; p + 12 <= data.length;) {
    const key = Array.from(data.subarray(p, p + 8), (x) => x.toString(16).padStart(2, '0')).join('');
    const len = dv.getUint32(p + 8, true);
    if (len > 256 || p + 12 + len > data.length) break;
    out[key] = dec.decode(data.subarray(p + 12, p + 12 + len));
    p += 12 + len;
  }
  return out;
}

function parseBases(blocks, entityChunks, customStrings) {
  const out = [];
  const cs = customStrings || {};
  for (const b of blocks || []) {
    if (!b || !b.data || !/^base\d+$/.test(b.name || '')) continue;
    const d = b.data;
    if (d.length < 40) continue;
    const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
    const guid = Array.from(d.subarray(0, 16), (x) => x.toString(16).padStart(2, '0')).join('');
    const c = [0, 1, 2, 3, 4, 5].map((i) => dv.getUint32(16 + 4 * i, true) / 2);
    const base = {
      block: b.name,
      guid,
      name: null,
      level: null,
      min: { x: c[0], y: c[1], z: c[2] },
      max: { x: c[3], y: c[4], z: c[5] },
      center: { x: (c[0] + c[3]) / 2, y: (c[1] + c[4]) / 2, z: (c[2] + c[5]) / 2 },
    };
    // Look up Flame Altar level & custom_strings name in entity_chunkNN
    for (const e of entityChunks || []) {
      if (!e || e.length < 26) continue;
      for (let p = 1; p + 25 <= e.length; p++) {
        if (e[p - 1] !== 0x20) continue;
        let match = true;
        for (let k = 0; k < 16; k++) {
          if (e[p + k] !== d[k]) { match = false; break; }
        }
        if (!match) continue;
        if (e[p + 16] >= 1 && e[p + 16] <= 4) {
          base.level = e[p + 16];
          const strKey = Array.from(e.subarray(p + 17, p + 25), (x) => x.toString(16).padStart(2, '0')).join('');
          base.name = cs[strKey] || null;
          break;
        }
      }
      if (base.level !== null) break;
    }
    out.push(base);
  }
  return out;
}

function findSubChunks(e, afterPal) {
  const dv = new DataView(e.buffer, e.byteOffset, e.byteLength);
  const subchunks = [];
  for (let p = afterPal; p + 21 <= e.length; p++) {
    const cx = e[p], cy = e[p + 1], cz = e[p + 2];
    const count = dv.getUint32(p + 3, true);
    if (count < 1 || count > 200 || cx > 127 || cy > 31 || cz > 127) continue;
    const m0 = e[p + 19], m1 = e[p + 20];
    if ((m0 === 0x00 && m1 === 0x20) || (m0 === 0xff && m1 === 0x1f)) {
      subchunks.push({ p, cx, cy, cz, count });
    }
  }
  return subchunks;
}

function decodePosition(dv, markerOffset, sc) {
  if (!sc || markerOffset < 12) return null;
  const w0 = dv.getUint32(markerOffset - 12, true);
  const w1 = dv.getUint32(markerOffset - 8, true);
  const rx = ((w0 >>> 12) & 0x1ff) / 4;
  const ry = (w1 & 0x3ff) / 8;
  const rz = ((w1 >>> 21) & 0x3ff) / 8;
  return {
    x: round1(sc.cx * 128 + rx),
    y: round1(sc.cy * 128 + ry),
    z: round1(sc.cz * 128 + rz),
  };
}

function matchBase(pos, bases) {
  if (!pos || !bases || !bases.length) return null;
  const inside = bases.filter(
    (b) => pos.x >= b.min.x && pos.x <= b.max.x && pos.y >= b.min.y && pos.y <= b.max.y && pos.z >= b.min.z && pos.z <= b.max.z
  );
  if (!inside.length) return null;
  inside.sort((a, b) => {
    const da = (pos.x - a.center.x) ** 2 + (pos.y - a.center.y) ** 2 + (pos.z - a.center.z) ** 2;
    const db = (pos.x - b.center.x) ** 2 + (pos.y - b.center.y) ** 2 + (pos.z - b.center.z) ** 2;
    return da - db;
  });
  return {
    primary: inside[0].name || inside[0].block,
    block: inside[0].block,
    all: inside.map((b) => b.name || b.block),
  };
}

// Container item record inside entity_chunkNN:
// [u32 id][u16 count][u8 flags] + optional fields (bit0: u8 level, bit1: u32 cur/max dur,
// bit2: 8B extra, bit4: u8 unlocked + u8 applied upgrades, bit5: u32 gemId + u8 gemLevel) + [u8 slot]
function readContainerItem(e, dv, p) {
  if (p + 8 > e.length) return null;
  const id = dv.getUint32(p, true);
  const count = dv.getUint16(p + 4, true);
  const fl = e[p + 6];
  if (fl & ~0x37) return null;
  let q = p + 7;
  const r = { id, count, fl };
  if (fl & 1) { if (q + 1 > e.length) return null; r.level = e[q]; q += 1; }
  if (fl & 2) {
    if (q + 8 > e.length) return null;
    r.durability = { cur: dv.getUint32(q, true), max: dv.getUint32(q + 4, true) };
    q += 8;
  }
  if (fl & 4) { if (q + 8 > e.length) return null; q += 8; }
  if (fl & 16) {
    if (q + 2 > e.length) return null;
    r.upgrades = { unlocked: e[q], applied: e[q + 1] };
    q += 2;
  }
  if (fl & 32) {
    if (q + 5 > e.length) return null;
    r.gemId = dv.getUint32(q, true);
    r.gemLevel = e[q + 4];
    q += 5;
  }
  if (q >= e.length) return null;
  r.slot = e[q];
  r.end = q + 1;
  return r;
}

function parseEntityChunk(e, bases, gameids, seenKeys, warnings) {
  const chests = [];
  if (!e || e.length < 24) { warnings.push('entity_chunk too short; skipped'); return chests; }
  const dv = new DataView(e.buffer, e.byteOffset, e.byteLength);
  const nPal = dv.getUint16(0, true);
  const afterPal = 2 + 16 * nPal;
  if (nPal === 0 || afterPal >= e.length) {
    warnings.push('entity_chunk palette invalid or truncated; skipped');
    return chests;
  }

  const pal = [];
  for (let i = 0; i < nPal; i++) pal.push(readGuid(e, 2 + 16 * i));

  const subchunks = findSubChunks(e, afterPal);
  const itemsDb = (gameids && gameids.items) || {};
  const rarities = (gameids && gameids.rarities) || [];
  // 72346fbc = "First Flameborn Reward Items": placeholder stacks, not real storage items.
  const itemName = (id) => (hex(id) === PLACEHOLDER_ITEM_ID ? null : (itemsDb[hex(id)] || [])[0] || null);
  const itemRarity = (id) => {
    const ri = (itemsDb[hex(id)] || [])[2];
    return typeof ri === 'number' ? rarities[ri] || null : null;
  };

  let scIdx = 0;
  for (let p = afterPal; p + 12 <= e.length; p++) {
    // Only player-placed entities (00 20 <u16 palIdx>); skip world-placed (ff 1f) loot chests
    if (e[p] !== 0x00 || e[p + 1] !== 0x20) continue;
    const idx = e[p + 2] | (e[p + 3] << 8);
    if (idx >= nPal) continue;
    if (e[p + 4] !== 0x01) continue;

    const guid = pal[idx];
    const tpl = CHEST_TEMPLATES[guid] || null;
    const tb = e[p + 9];
    const cap = e[p + 10] | (e[p + 11] << 8);

    // Non-chest entities (e.g. secret doors with tb=65, cap=191) are skipped unless known chest template
    if (!tpl && (tb > 12 || cap < 1 || cap > 80)) continue;
    if (cap > 128) continue;

    const rawItems = [];
    let q = p + 12;
    let lastSlot = 0;
    for (;;) {
      const r = readContainerItem(e, dv, q);
      if (!r || r.slot <= lastSlot || r.slot > cap) break;
      lastSlot = r.slot;
      rawItems.push(r);
      q = r.end;
    }

    // For unknown template GUIDs, require at least 1 known item to treat as a storage chest
    const knownCount = rawItems.filter((r) => itemName(r.id)).length;
    if (!tpl && knownCount === 0) continue;

    while (scIdx + 1 < subchunks.length && subchunks[scIdx + 1].p < p) scIdx++;
    const sc = subchunks.length && subchunks[scIdx].p < p ? subchunks[scIdx] : null;
    const pos = decodePosition(dv, p, sc);
    const baseMatch = matchBase(pos, bases);

    const type = tpl ? tpl.type : 'Storage Chest';
    const isMagic = tpl ? tpl.isMagic : false;

    const items = [];
    let unknownItems = 0;
    for (const r of rawItems) {
      const name = itemName(r.id);
      if (!name) { unknownItems++; continue; }
      const rar = itemRarity(r.id);
      const entry = {
        slot: r.slot,
        id: hex(r.id),
        name,
        count: r.count,
        ...(rar ? { rarity: rar } : {}),
        ...(r.level ? { level: r.level } : {}),
        ...(r.durability ? { durability: r.durability } : {}),
        ...(r.upgrades ? { upgrades: { applied: r.upgrades.applied, unlocked: r.upgrades.unlocked } } : {}),
      };
      if (r.gemId) {
        entry.gem = { id: hex(r.gemId), name: itemName(r.gemId), level: r.gemLevel || 0 };
      }
      items.push(entry);
    }

    // Stable key & deduplication (prevents double-counting identical chest/magic-chest copies)
    const posKey = pos ? `${Math.round(pos.x)}_${Math.round(pos.y)}_${Math.round(pos.z)}` : `off_${p}`;
    const dedupeKey = `${type}|${posKey}`;
    if (seenKeys.has(dedupeKey)) {
      p = Math.max(p, q - 1);
      continue;
    }
    seenKeys.add(dedupeKey);

    chests.push({
      id: `chest-${(baseMatch ? baseMatch.block : 'world')}-${type.toLowerCase().replace(/[^a-z0-9]+/g, '')}-${posKey}`,
      type,
      isMagic,
      capacity: cap,
      base: baseMatch ? baseMatch.primary : null,
      bases: baseMatch ? baseMatch.all : [],
      pos,
      items,
      unknownItems,
    });

    p = Math.max(p, q - 1);
  }
  return chests;
}

function parseWorldChests(ksdOrBlocks, gameids) {
  const warnings = [];
  const blocks = (ksdOrBlocks && ksdOrBlocks.blocks) || [];
  const entityBlocks = blocks.filter((b) => b && b.data && /^entity_chunk\d+$/.test(b.name || ''));
  if (!entityBlocks.length) {
    warnings.push('No entity_chunk block found in world save.');
    return { chests: [], bases: [], warnings };
  }

  const csBlock = blocks.find((b) => b && b.name === 'custom_strings' && b.data);
  const customStrings = csBlock ? parseCustomStrings(csBlock.data) : {};
  const entityDatas = entityBlocks.map((b) => b.data);
  const bases = parseBases(blocks, entityDatas, customStrings);

  const seenKeys = new Set();
  const chests = [];
  for (const eb of entityBlocks) {
    try {
      const found = parseEntityChunk(eb.data, bases, gameids, seenKeys, warnings);
      chests.push(...found);
    } catch (err) {
      warnings.push(`Failed to decode ${eb.name}: ${err.message}`);
    }
  }

  // Assign clean per-(base, type) numbering & default label
  const counters = new Map();
  for (const ch of chests) {
    const k = `${ch.base || ''}|${ch.type}`;
    const n = (counters.get(k) || 0) + 1;
    counters.set(k, n);
    ch.index = n;
    ch.label = ch.base ? `${ch.base} · ${ch.type} #${n}` : `${ch.type} #${n}`;
  }

  return {
    chests,
    bases: bases.map((b) => ({ block: b.block, name: b.name, level: b.level, min: b.min, max: b.max })),
    warnings,
  };
}

function readWorldChests(bytes, gameids, zstd) {
  let ksd;
  try {
    ksd = readKsd(bytes, { zstd });
  } catch (e) {
    return { savedAt: null, chests: [], bases: [], warnings: [`Could not read world save (${e.message})`] };
  }
  let savedAt = null;
  try { savedAt = readHeader(bytes).time.toISOString(); } catch { /* ignore */ }
  const res = parseWorldChests(ksd, gameids);
  return { savedAt, ...res };
}

function summarizeStorage(parsed, itemstats) {
  const p = parsed || { chests: [], bases: [], warnings: [] };
  const statsItems = (itemstats && itemstats.items) || {};
  let totalItems = 0;
  let gearItems = 0;
  const chests = (p.chests || []).map((ch) => {
    for (const it of ch.items || []) {
      totalItems += it.count || 1;
      const meta = statsItems[it.id];
      if (meta && meta.s && meta.s !== 'consumable' && meta.s !== 'ammo' && meta.s !== 'spell') gearItems++;
    }
    return {
      id: ch.id,
      type: ch.type,
      isMagic: !!ch.isMagic,
      capacity: ch.capacity,
      base: ch.base || null,
      bases: ch.bases || [],
      index: ch.index || 1,
      label: ch.label || ch.type,
      items: ch.items || [],
    };
  });
  return {
    savedAt: p.savedAt || null,
    bases: (p.bases || []).filter((b) => b.name).map((b) => ({ block: b.block, name: b.name, level: b.level })),
    chests,
    totalItems,
    gearItems,
    warnings: p.warnings || [],
  };
}

module.exports = {
  CHEST_TEMPLATES,
  parseCustomStrings,
  parseBases,
  parseWorldChests,
  readWorldChests,
  summarizeStorage,
};
