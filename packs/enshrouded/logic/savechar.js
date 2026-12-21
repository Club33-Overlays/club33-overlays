'use strict';
// Reads an Enshrouded character save (a COPY of characterN.ksd) — read-only.
// Container: vendored shroud-reader (MIT). Character layout: our own code from published notes:
//   player_character: u32 level @58, u32 XP @62, u32 skill count @66, then count × [u32 node id][u8 rank];
//   … equipped mask u32 (bits 0-15 = slots, bits 16-18 add a u16 each) + one item record per slot bit (slot bytes 0, 1, 2…);
//   inventory header [05][n2][x][n3], n2 + n3 item records, then a 22-byte tail (30 in data version 6) "02 00 03 00 …".
//   item record: [u8 slot][u32 id][u16 count][u8 flags] + optional fields by flag bit
//   (0: u8 level, 1: 8 bytes durability, 2: 8 bytes, 3: 4 bytes, 4: 2 bytes [u8 unlocked, u8 applied] upgrades, 5: 5 bytes [u32 gemId, u8 gemLevel]).
// The parts between skills and gear are skipped by searching for structures that fit exactly.
const { readKsd } = require('../../../app/vendor/shroud-reader/ksd.js');

class SaveFormatError extends Error {
  constructor(msg) { super(msg); this.name = 'SaveFormatError'; }
}

const SLOT_NAMES = ['look: head', 'look: chest', 'look: hands', 'look: legs', 'look: feet',
  'helmet', 'chest', 'hands', 'legs', 'boots', 'ring 1', 'ring 2', 'shield', 'hook', 'glider', 'backpack'];
const hex = (n) => (n >>> 0).toString(16).padStart(8, '0');
const PLACEHOLDER_ITEM_ID = '72346fbc';

function classifyInventorySlot(where, slot) {
  if (where === 'bag' && slot >= 16 && slot <= 23) return { section: 'actionbar1', bar: 1, barSlot: slot - 15 };
  if (where === 'bag' && slot >= 24 && slot <= 31) return { section: 'actionbar2', bar: 2, barSlot: slot - 23 };
  return { section: 'backpack' };
}

function readRecord(pc, dv, q) {
  if (q + 8 > pc.length) return null;
  const r = { slot: pc[q], id: dv.getUint32(q + 1, true), count: dv.getUint16(q + 5, true) };
  const fl = pc[q + 7];
  if (fl & 0xc0) return null;
  q += 8;
  if (fl & 1) { if (q + 1 > pc.length) return null; r.level = pc[q]; q += 1; }
  if (fl & 2) q += 8;
  if (fl & 4) q += 8;
  if (fl & 8) q += 4;
  if (fl & 16) {
    if (q + 2 > pc.length) return null;
    r.upgradesUnlocked = pc[q];
    r.upgradesApplied = pc[q + 1];
    r.rarity = pc[q];
    q += 2;
  }
  if (fl & 32) {
    if (q + 5 > pc.length) return null;
    r.gemId = dv.getUint32(q, true);
    r.gemLevel = pc[q + 4];
    q += 5;
  }
  if (q > pc.length) return null;
  r.end = q;
  return r;
}

function inventoryAt(pc, dv, p) {
  if (pc[p] !== 5) return null;
  const n2 = pc[p + 1], n3 = pc[p + 3];
  let q = p + 4;
  const run = (n) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = readRecord(pc, dv, q);
      if (!r || (out.length && r.slot <= out[out.length - 1].slot)) return null;
      out.push(r); q = r.end;
    }
    return out;
  };
  const bag = run(n2); if (!bag) return null;
  const extra = run(n3); if (!extra) return null;
  const left = pc.length - q;
  if ((left !== 22 && left !== 30) || pc[q] !== 2 || pc[q + 1] !== 0 || pc[q + 2] !== 3 || pc[q + 3] !== 0) return null;
  return { at: p, bag, extra };
}

function equippedBefore(pc, dv, from, invAt) {
  const found = [];
  for (let m = from; m + 4 <= invAt; m++) {
    const mask = dv.getUint32(m, true);
    if (mask >>> 19) continue;
    let q = m + 4, ok = true, idx = 0;
    const eq = [];
    for (let b = 0; b < 16; b++) {
      if (!(mask & (1 << b))) continue;
      const r = readRecord(pc, dv, q);
      if (!r || r.slot !== idx) { ok = false; break; }
      r.pos = b; eq.push(r); idx++; q = r.end;
    }
    for (let b = 16; b < 19; b++) if (mask & (1 << b)) q += 2;
    if (ok && q === invAt) found.push(eq);
  }
  return found;
}

// player_knowledge: u32 version · u32 n · n × u32 id · n × u32 flags (bit 1 picked up/known, bit 2 crafted, bit 4 seen)
function parseKnowledge(data) {
  const out = {};
  if (!data || data.length < 8) return out;
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const n = dv.getUint32(4, true);
  if (8 + 8 * n > data.length) return out;
  for (let i = 0; i < n; i++) {
    const f = dv.getUint32(8 + 4 * n + 4 * i, true);
    out[hex(dv.getUint32(8 + 4 * i, true))] = { known: !!(f & 1), crafted: !!(f & 2), seen: !!(f & 4), value: f };
  }
  return out;
}

function parseCharacter({ characterData, playerCharacter, playerKnowledge }, gameids) {
  const pc = playerCharacter, cd = characterData;
  if (!pc || !cd || pc.length < 100 || cd.length < 10) throw new SaveFormatError('character blocks missing or too short');
  const dv = new DataView(pc.buffer, pc.byteOffset, pc.byteLength);
  const cdv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const items = (gameids && gameids.items) || {};
  const tree = (gameids && gameids.skills) || {};
  // 72346fbc = "First Flameborn Reward Items": placeholder stacks a fresh character starts with, not real items.
  const itemName = (id) => (hex(id) === PLACEHOLDER_ITEM_ID ? null : (items[hex(id)] || [])[0] || null);
  const rarities = (gameids && gameids.rarities) || [];
  const rarity = (id) => { const r = (items[hex(id)] || [])[2]; return typeof r === 'number' ? rarities[r] || null : null; };

  const extras = (r) => {
    const out = {};
    if (r.level) out.level = r.level;
    if (r.upgradesUnlocked !== undefined) {
      out.upgrades = { applied: r.upgradesApplied || 0, unlocked: r.upgradesUnlocked };
    }
    if (r.gemId) {
      out.gem = { id: hex(r.gemId), name: itemName(r.gemId), level: r.gemLevel || 0 };
    }
    return out;
  };

  const nameLen = cdv.getUint32(5, true);
  if (nameLen < 1 || nameLen > 64 || 9 + nameLen > cd.length) throw new SaveFormatError('character name not found');
  let name;
  try { name = new TextDecoder('utf-8', { fatal: true }).decode(cd.subarray(9, 9 + nameLen)); } catch { throw new SaveFormatError('character name not readable'); }

  const level = dv.getUint32(58, true), xp = dv.getUint32(62, true), nSkills = dv.getUint32(66, true);
  if (level < 1 || level > 100 || nSkills > 1000 || 70 + nSkills * 5 > pc.length) throw new SaveFormatError('level/skills out of range');
  const skills = [];
  for (let i = 0; i < nSkills; i++) {
    const id = dv.getUint32(70 + i * 5, true), rank = pc[74 + i * 5];
    if (!rank) continue;
    const t = tree[String(id)];
    skills.push({ id, name: t ? t[0] : null, rank, max: t ? t[1] : null, detail: t ? t[2] : '' });
  }
  const afterSkills = 70 + nSkills * 5;

  const invs = [];
  for (let p = afterSkills; p < pc.length - 26; p++) { const r = inventoryAt(pc, dv, p); if (r) invs.push(r); }
  if (!invs.length) throw new SaveFormatError('inventory not found');
  const score = (inv) => [...inv.bag, ...inv.extra].filter((r) => itemName(r.id)).length;
  const inv = invs.reduce((a, b) => (score(b) >= score(a) ? b : a));

  const warnings = [];
  const eqs = equippedBefore(pc, dv, afterSkills, inv.at);
  let chosenEq = null;
  if (eqs.length === 1) {
    chosenEq = eqs[0];
  } else if (eqs.length > 1) {
    // Disambiguate if multiple valid sequential runs end at inv.at: pick the unique highest known-item score.
    const eqScore = (list) => list.filter((r) => itemName(r.id)).length;
    const scored = eqs.map((list) => ({ list, s: eqScore(list) })).sort((a, b) => b.s - a.s);
    if (scored[0].s > scored[1].s) chosenEq = scored[0].list;
    else warnings.push('equipped gear was ambiguous; skipped');
  } else {
    warnings.push('equipped gear not found; skipped');
  }

  const equipped = chosenEq
    ? chosenEq.map((r) => ({
      pos: r.pos,
      slot: SLOT_NAMES[r.pos],
      id: hex(r.id),
      name: itemName(r.id),
      rarity: rarity(r.id),
      ...extras(r),
    })).filter((e) => e.name)
    : [];

  let unknownItems = 0;
  const toItem = (where) => (r) => {
    const n = itemName(r.id);
    if (!n) { unknownItems++; return null; }
    const rar = rarity(r.id);
    return {
      where,
      slot: r.slot,
      ...classifyInventorySlot(where, r.slot),
      id: hex(r.id),
      name: n,
      count: r.count,
      ...(rar ? { rarity: rar } : {}),
      ...extras(r),
    };
  };
  const carried = [...inv.bag.map(toItem('bag')), ...inv.extra.map(toItem('extra'))].filter(Boolean);

  return { name, level, xp, skills, equipped, items: carried, unknownItems, warnings, knowledge: parseKnowledge(playerKnowledge) };
}

// bytes = the whole .ksd (already copied off the original); zstd = frame → Uint8Array
function readCharacterSave(bytes, gameids, zstd) {
  let ksd;
  try { ksd = readKsd(bytes, { zstd }); } catch (e) { throw new SaveFormatError(`not a readable save (${e.message})`); }
  const get = (n) => { const b = ksd.blocks.find((x) => x.name === n); return b && b.data ? b.data : null; };
  const characterData = get('character_data'), playerCharacter = get('player_character');
  if (!characterData || !playerCharacter) throw new SaveFormatError('not a character save');
  return parseCharacter({ characterData, playerCharacter, playerKnowledge: get('player_knowledge') }, gameids);
}

module.exports = { parseCharacter, readCharacterSave, parseKnowledge, classifyInventorySlot, SaveFormatError, SLOT_NAMES };
