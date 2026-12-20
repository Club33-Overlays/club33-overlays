// Vendored from shroud-reader 0.4.0 (https://github.com/dbt4u/shroud-reader), MIT, (c) 2026 ClairLibre.
// Container part only (src/shroud-reader.js lines 1-233), converted from ES module to CommonJS. Otherwise unchanged.
'use strict';
// shroud-reader: read Enshrouded save files (.ksd) in the browser and in Node.
// No dependencies. zstd decompression is passed in (see README).
// SPDX-License-Identifier: MIT

const VERSION = '0.4.0';

/**
 * Safety limits. A save file is untrusted input: these caps keep broken or crafted
 * files from exhausting memory or time. Override per call with `opts.limits`.
 */
const LIMITS = Object.freeze({
  fileSize: 256 * 2 ** 20,  // 256 MiB per .ksd
  blockCount: 4096,         // blocks per file
  blockSize: 64 * 2 ** 20,  // 64 MiB unpacked per block
  totalSize: 512 * 2 ** 20, // 512 MiB unpacked per file
});

/** German texts for KsdError codes. */
const MESSAGES_DE = {
  NO_SV2C: 'keine .ksd-Datei (SV2C-Kopf fehlt)',
  ZSTD_TRUNCATED: 'zstd-Frame abgeschnitten',
  ZSTD_INVALID: 'ungültiger zstd-Block',
  FILE_TOO_LARGE: 'Datei größer als erlaubt',
  TOO_MANY_BLOCKS: 'zu viele Blöcke',
  BLOCK_SIZE: 'Block hat eine unerwartete Größe',
  TOTAL_SIZE: 'Spielstand entpackt größer als erlaubt',
  NO_ZSTD: 'kein zstd-Decoder übergeben',
  BROKEN: 'beschädigte .ksd-Datei',
};

/**
 * Every problem with the file itself is reported as KsdError.
 * `code` is stable, `message` stays English, `message_de` is the German text.
 */
class KsdError extends Error {
  constructor(message, cause, code = 'BROKEN') {
    super(message, cause ? { cause } : undefined);
    this.name = 'KsdError'; this.code = code; this.message_de = MESSAGES_DE[code] ?? MESSAGES_DE.BROKEN;
  }
}

const SV2C = 0x43325653; // "SV2C" little endian
const S2BH = 0x48423253; // "S2BH"
const ZSTD = 0xfd2fb528;

const u8 = (b) => {
  if (b instanceof Uint8Array) return b;
  if (b instanceof ArrayBuffer || ArrayBuffer.isView(b)) return new Uint8Array(b.buffer ?? b, b.byteOffset ?? 0, b.byteLength);
  throw new TypeError('expected Uint8Array or ArrayBuffer');
};
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const ascii = (b) => String.fromCharCode(...b);
const lim = (opts) => ({ ...LIMITS, ...(opts?.limits || {}) });

/** Parse the 48 byte SV2C file header. */
function readHeader(bytes) {
  const b = u8(bytes), v = view(b);
  if (b.length < 0x30 || v.getUint32(0, true) !== SV2C) throw new KsdError('not a .ksd file (SV2C header missing)', undefined, 'NO_SV2C');
  return {
    magic: 'SV2C',
    version: v.getUint16(4, true),
    headerLength: v.getUint16(6, true),
    fileSize: v.getUint32(8, true),
    guid: hex(b.subarray(0x0c, 0x1c)),
    revision: v.getUint32(0x1c, true),
    time: new Date(v.getUint32(0x20, true) * 1000),
    reserved: v.getUint32(0x24, true),
    payloadSize: v.getUint32(0x28, true),
    blockCount: v.getUint32(0x2c, true),
  };
}

/**
 * Find the block directory at the end of the file.
 * Each entry: u32 name pointer (relative to the entry), u32 name length,
 * u32 block offset, u32 region length, u32 hash. Names follow without separators.
 */
function readDirectory(bytes, count = readHeader(bytes).blockCount, opts) {
  const b = u8(bytes), v = view(b), n = count;
  if (!(n > 0) || n > lim(opts).blockCount || 20 * n > b.length - 0x30) return null;
  // names are at most 256 bytes each, so the directory starts within this window
  const lowest = Math.max(0x30, b.length - 20 * n - 256 * n);
  for (let p = b.length - 20 * n; p >= lowest; p--) {
    let sum = 0, ok = true;
    for (let k = 0; k < n; k++) {
      const len = v.getUint32(p + 20 * k + 4, true);
      if (len > 256) { ok = false; break; }
      sum += len;
    }
    if (!ok || p + 20 * n + sum !== b.length) continue;
    const out = [];
    for (let k = 0; k < n && ok; k++) {
      const e = p + 20 * k;
      const ptr = v.getUint32(e, true), len = v.getUint32(e + 4, true);
      const offset = v.getUint32(e + 8, true);
      if (e + ptr + len > b.length || offset + 14 > b.length) { ok = false; break; }
      out.push({ name: ascii(b.subarray(e + ptr, e + ptr + len)), offset, length: v.getUint32(e + 12, true), hash: v.getUint32(e + 16, true) });
    }
    if (ok && out.every((x) => v.getUint32(x.offset, true) === S2BH)) return { offset: p, entries: out };
  }
  return null;
}

/** Exact byte length of the zstd frame starting at `at`, plus its declared content size. */
function zstdFrame(bytes, at = 0) {
  const b = u8(bytes), v = view(b);
  if (at + 6 > b.length || v.getUint32(at, true) !== ZSTD) return null;
  const fhd = b[at + 4];
  const fcsFlag = fhd >> 6, single = (fhd >> 5) & 1, checksum = (fhd >> 2) & 1, dictFlag = fhd & 3;
  let p = at + 5 + (single ? 0 : 1) + [0, 1, 2, 4][dictFlag];
  const fcsSize = [single ? 1 : 0, 2, 4, 8][fcsFlag];
  if (p + fcsSize > b.length) throw new KsdError('truncated zstd frame header', undefined, 'ZSTD_TRUNCATED');
  let contentSize = null;
  if (fcsSize === 1) contentSize = b[p];
  else if (fcsSize === 2) contentSize = v.getUint16(p, true) + 256;
  else if (fcsSize === 4) contentSize = v.getUint32(p, true);
  else if (fcsSize === 8) contentSize = v.getUint32(p, true) + v.getUint32(p + 4, true) * 2 ** 32;
  p += fcsSize;
  for (;;) {
    if (p + 3 > b.length) throw new KsdError('truncated zstd frame', undefined, 'ZSTD_TRUNCATED');
    const h = b[p] | (b[p + 1] << 8) | (b[p + 2] << 16);
    const last = h & 1, type = (h >> 1) & 3, size = h >>> 3;
    if (type === 3) throw new KsdError('invalid zstd block', undefined, 'ZSTD_INVALID');
    p += 3 + (type === 1 ? 1 : size);
    if (p > b.length) throw new KsdError('truncated zstd frame', undefined, 'ZSTD_TRUNCATED');
    if (last) break;
  }
  if (checksum) p += 4;
  if (p > b.length) throw new KsdError('truncated zstd frame', undefined, 'ZSTD_TRUNCATED');
  return { length: p - at, contentSize };
}

function parse(bytes, opts) {
  const L = lim(opts);
  const b = u8(bytes);
  if (b.length > L.fileSize) throw new KsdError(`file larger than ${L.fileSize} bytes`, undefined, 'FILE_TOO_LARGE');
  const v = view(b);
  const header = readHeader(b);
  if (header.blockCount > L.blockCount) throw new KsdError(`too many blocks (${header.blockCount})`, undefined, 'TOO_MANY_BLOCKS');
  const directory = readDirectory(b, header.blockCount, opts);
  const starts = (directory ? directory.entries.map((e) => e.offset) : scanBlocks(b, header.headerLength)).slice(0, L.blockCount);
  const end = directory ? directory.offset : b.length;
  // directory order need not be offset order: a block ends at the next higher start
  const sorted = [...new Set(starts)].sort((a, c) => a - c);
  const nextStart = (o) => { const k = sorted.findIndex((x) => x > o); return k < 0 ? end : sorted[k]; };
  const blocks = starts.map((o, i) => {
    const regionEnd = Math.max(o, Math.min(nextStart(o), end));
    const blk = {
      index: i, name: directory?.entries[i]?.name ?? null, offset: o,
      type: b[o + 8], flag: b[o + 9], key: o + 14 <= b.length ? v.getUint32(o + 10, true) : 0,
      codec: 'raw', frame: null, size: 0, data: null, error: null,
    };
    const z = o + 14;
    if (z + 4 <= regionEnd && v.getUint32(z, true) === ZSTD) {
      blk.codec = 'zstd';
      try {
        const f = zstdFrame(b, z);
        blk.frame = b.subarray(z, z + f.length);
        blk.size = f.contentSize;
        if (f.contentSize != null && f.contentSize > L.blockSize) { blk.error = `block declares ${f.contentSize} bytes, above the limit`; blk.errorCode = 'BLOCK_SIZE'; }
      } catch (e) { setError(blk, e); }
    } else {
      blk.data = b.subarray(Math.min(z, regionEnd), regionEnd);
      blk.size = blk.data.length;
    }
    return blk;
  });
  return { header, blocks, directory, limits: L };
}

function checkUnpacked(blk, data, L, total) {
  if (!(data instanceof Uint8Array)) data = u8(data);
  if (data.length > L.blockSize || (blk.size != null && data.length !== blk.size)) throw new KsdError(`block ${blk.name ?? blk.index}: unexpected size ${data.length}`, undefined, 'BLOCK_SIZE');
  if (total + data.length > L.totalSize) throw new KsdError('save unpacks to more than the total size limit', undefined, 'TOTAL_SIZE');
  return data;
}

/**
 * Read a whole .ksd file.
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {{zstd?: (frame: Uint8Array) => Uint8Array, limits?: object}} [opts] zstd decompressor;
 *   without it compressed blocks keep `data: null`, their frame and `error` code NO_ZSTD.
 * Blocks that cannot be read carry `error` instead of `data`; a broken header throws KsdError.
 */
function readKsd(bytes, opts = {}) {
  let ksd;
  try { ksd = parse(bytes, opts); } catch (e) { throw e instanceof KsdError ? e : new KsdError('broken .ksd file: ' + e.message, e, 'BROKEN'); }
  if (opts.zstd) {
    let total = 0;
    for (const blk of ksd.blocks) {
      if (!blk.frame || blk.error) continue;
      try { blk.data = checkUnpacked(blk, opts.zstd(blk.frame), ksd.limits, total); total += blk.data.length; } catch (e) { setError(blk, e); }
    }
  } else if (!opts.deferZstd) noZstd(ksd);
  return ksd;
}

function setError(blk, e) { blk.error = e.message; blk.errorCode = e.code ?? 'BROKEN'; }
function noZstd(ksd) {
  for (const blk of ksd.blocks) if (blk.frame && !blk.error) { blk.error = 'no zstd decoder given'; blk.errorCode = 'NO_ZSTD'; }
}

/** Like readKsd, for asynchronous decoders such as DecompressionStream. */
async function readKsdAsync(bytes, opts = {}) {
  const ksd = readKsd(bytes, { ...opts, zstd: undefined, deferZstd: true });
  if (opts.zstd) {
    let total = 0;
    for (const blk of ksd.blocks) {
      if (!blk.frame || blk.error) continue;
      try { blk.data = checkUnpacked(blk, await opts.zstd(blk.frame), ksd.limits, total); total += blk.data.length; } catch (e) { setError(blk, e); }
    }
  } else noZstd(ksd);
  return ksd;
}

/** Fallback when no directory is found: S2BH markers followed by u32 = 2. */
function scanBlocks(bytes, start = 0x30) {
  const b = u8(bytes), v = view(b), out = [];
  for (let i = start; i + 8 <= b.length; i++) {
    if (v.getUint32(i, true) === S2BH && v.getUint32(i + 4, true) === 2) out.push(i);
  }
  return out;
}

/** Guess which file a save is from its block names. */
function kind(ksd) {
  const names = new Set(ksd.blocks.map((x) => x.name));
  if (names.has('character_data')) return 'character';
  if (names.has('world_metadata')) return 'world';
  if (names.has('known_players')) return 'global';
  return 'unknown';
}

module.exports = { VERSION, LIMITS, MESSAGES_DE, KsdError, readHeader, readDirectory, zstdFrame, readKsd, readKsdAsync, scanBlocks, kind };
