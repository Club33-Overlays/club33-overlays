'use strict';
// Live position (agreed exception to the no-memory rule; see CLAUDE.md). READ-ONLY.
// Finds the game's camera record by its shape (app/core/livecam.js), then reads those 64 bytes a few times a second.
// It never writes, never injects, never sends input, and reads nothing but that record and the memory scanned to find it.
// The memory API is passed in (app/main/livemem.js on Windows), so the logic is tested without a game.
const { scanChunk, matchCamera, pickCamera, heading, SIZE } = require('../core/livecam');

const CHUNK = 4 * 1024 * 1024;
const MISSES_BEFORE_RESCAN = 3;

function createLivePos({ mem, emit, log, screenAspect = 16 / 9, headingOffset = () => 0, yieldEvery = () => new Promise((r) => setImmediate(r)) }) {
  let handle = null, address = null, misses = 0, state = 'off', lastPos = null;
  const setState = (s, extra = {}) => { if (s !== state) { state = s; log(`state ${s}`); } emit({ type: 'live-status', state: s, ...extra }); };

  async function scan() {
    const cands = [];
    let bytes = 0;
    for (const r of mem.regions(handle)) {
      for (let off = 0; off < r.size; off += CHUNK) {
        const n = Math.min(CHUNK, r.size - off);
        const buf = mem.read(handle, r.base + off, n);
        bytes += n;
        if (buf) for (const c of scanChunk(buf, r.base + off)) { cands.push(c); if (cands.length > 64) break; }
        await yieldEvery();
      }
    }
    log(`scan read ${Math.round(bytes / 1048576)} MB, ${cands.length} camera-shaped records`);
    const pick = pickCamera(cands, screenAspect);
    if (pick) log(`picked camera at 0x${pick.address.toString(16)} aspect ${pick.aspect.toFixed(2)} fov ${pick.fov.toFixed(2)} distance ${pick.distance.toFixed(1)}`);
    return pick ? pick.address : null;
  }

  async function start() {
    const pid = await mem.findPid();
    if (!pid) { setState('no-game'); return; }
    handle = mem.open(pid);
    if (!handle) { setState('no-access'); return; }
    setState('searching');
    address = await scan();
    misses = 0;
    if (address) { setState('tracking'); await tick(); } else setState('searching');
  }

  async function tick() {
    if (!handle) return;
    if (!address) { address = await scan(); if (!address) return; setState('tracking'); }
    const buf = mem.read(handle, address, SIZE);
    const c = buf && matchCamera(buf, 0);
    if (!c) {
      if (++misses >= MISSES_BEFORE_RESCAN) { address = null; misses = 0; setState('searching'); }
      return;
    }
    misses = 0;
    if (state !== 'tracking') setState('tracking');
    lastPos = { type: 'live-pos', x: c.x, y: c.y, z: c.z, u: c.u, v: c.v, yaw: c.yawDeg, heading: heading(c.yawDeg, headingOffset()), at: Date.now() };
    emit(lastPos);
  }

  function stop() { if (handle) mem.close(handle); handle = null; address = null; setState('off'); }
  return { start, tick, stop, status: () => ({ state, address, last: lastPos }) };
}

module.exports = { createLivePos };
