'use strict';
// Live position, read-only. Recognises the game's camera record in a block of the game's memory.
// Layout (from the MIT Enshrouded Minimap mod by Miguel Oppermann, facts only):
//   0x00 int64 x, 0x08 int64 y, 0x10 int64 z (32.32 fixed point, metres); 0x18 float[4] orientation quaternion;
//   0x28 float distance, 0x2C fovY, 0x30 aspect, 0x34 near, 0x38 far. Embervale is 10,240 m square.
// No offsets into the game's code are used, so a game update rarely breaks it; the record is found by its shape.
const WORLD = 10240;
const SIZE = 0x40;
const FIX = 2 ** 32;

function fixed(buf, o) {
  const hi = buf.readInt32LE(o + 4), lo = buf.readUInt32LE(o);
  return hi + lo / FIX;
}

function matchCamera(buf, o) {
  if (o + SIZE > buf.length) return null;
  // quick reject on the integer metres before any float work
  const hx = buf.readInt32LE(o + 4), hy = buf.readInt32LE(o + 12), hz = buf.readInt32LE(o + 20);
  if (hx < -512 || hx > WORLD + 512 || hz < -512 || hz > WORLD + 512 || hy < -5000 || hy > 8000) return null;
  if (hx === 0 && hz === 0) return null;
  const q = [0, 1, 2, 3].map((i) => buf.readFloatLE(o + 0x18 + i * 4));
  const ql = q.reduce((a, v) => a + v * v, 0);
  if (!Number.isFinite(ql) || ql < 0.35 || ql > 1.75) return null;
  const [distance, fov, aspect, near, far] = [0, 1, 2, 3, 4].map((i) => buf.readFloatLE(o + 0x28 + i * 4));
  if (![distance, fov, aspect, near, far].every(Number.isFinite)) return null;
  if (distance < 0 || distance > 512 || fov < 0.1 || fov > 3.2 || aspect < 0.35 || aspect > 5 || near < 0 || near > 32 || far <= near + 1 || far < 16 || far > 1e7) return null;
  const x = fixed(buf, o), y = fixed(buf, o + 8), z = fixed(buf, o + 16);
  const n = Math.sqrt(ql), [qx, qy, qz, qw] = q.map((v) => v / n);
  const yaw = Math.atan2(2 * (qw * qy + qx * qz), 1 - 2 * (qy * qy + qz * qz));
  return { x, y, z, u: x / WORLD, v: 1 - z / WORLD, yawDeg: (yaw * 180) / Math.PI, distance, fov, aspect };
}

function scanChunk(buf, baseAddress) {
  const out = [];
  for (let o = 0; o + SIZE <= buf.length; o += 8) {
    const c = matchCamera(buf, o);
    if (c) out.push({ address: baseAddress + o, ...c });
  }
  return out;
}

// Several camera-shaped records can exist (shadow, UI, cut-scene). The player's view has the screen's aspect,
// a normal field of view and sits a few metres from the player.
function pickCamera(cands, screenAspect = 16 / 9) {
  const score = (c) => Math.abs(c.aspect - screenAspect) * 10 + Math.abs(c.fov - 1.0) + Math.min(c.distance, 50) / 10;
  return [...cands].sort((a, b) => score(a) - score(b))[0] || null;
}

const heading = (yawDeg, offsetDeg = 0) => Math.round(((((yawDeg + offsetDeg) % 360) + 360) % 360) * 10) / 10;

module.exports = { matchCamera, scanChunk, pickCamera, heading, SIZE, WORLD };
