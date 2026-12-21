import { describe, it, expect } from 'vitest';
const cam = require('../../app/core/livecam.js');

// Builds the 0x40-byte camera record the game keeps (layout from the MIT Enshrouded Minimap mod):
// int64 x, y, z in 32.32 fixed point; float quaternion at 0x18; floats distance, fovY, aspect, near, far at 0x28.
function record({ x = 3420, y = 640, z = 1700, q = [0, Math.sin(Math.PI / 4), 0, Math.cos(Math.PI / 4)], distance = 4, fov = 1.0, aspect = 16 / 9, near = 0.1, far = 4000 } = {}) {
  const b = Buffer.alloc(0x40);
  b.writeBigInt64LE(BigInt(Math.round(x * 2 ** 32)), 0);
  b.writeBigInt64LE(BigInt(Math.round(y * 2 ** 32)), 8);
  b.writeBigInt64LE(BigInt(Math.round(z * 2 ** 32)), 16);
  q.forEach((v, i) => b.writeFloatLE(v, 0x18 + i * 4));
  [distance, fov, aspect, near, far].forEach((v, i) => b.writeFloatLE(v, 0x28 + i * 4));
  return b;
}

describe('live position: recognising the game camera record (read-only data)', () => {
  it('reads position in metres, map u/v and the yaw', () => {
    const c = cam.matchCamera(record(), 0);
    expect(c.x).toBeCloseTo(3420, 3); expect(c.z).toBeCloseTo(1700, 3);
    expect(c.u).toBeCloseTo(3420 / 10240, 6); expect(c.v).toBeCloseTo(1 - 1700 / 10240, 6);
    expect(c.yawDeg).toBeCloseTo(90, 3);
  });
  it('rejects records that are not a camera', () => {
    expect(cam.matchCamera(record({ x: 50000 }), 0)).toBeNull();
    expect(cam.matchCamera(record({ q: [0, 0, 0, 0] }), 0)).toBeNull();
    expect(cam.matchCamera(record({ fov: 9 }), 0)).toBeNull();
    expect(cam.matchCamera(record({ far: 0.5, near: 1 }), 0)).toBeNull();
    expect(cam.matchCamera(Buffer.alloc(0x40), 0)).toBeNull();
  });
  it('finds every camera record in a chunk of memory, 8-byte aligned', () => {
    const chunk = Buffer.concat([Buffer.alloc(0x100, 7), record(), Buffer.alloc(0x48), record({ x: 100, z: 9000 }), Buffer.alloc(0x20)]);
    const found = cam.scanChunk(chunk, 0x10000);
    expect(found.map((f) => f.address)).toEqual([0x10100, 0x10188]);
  });
  it('picks the player camera among several: steady, screen-like aspect, close to the player, moves between reads', () => {
    const a = { address: 1, x: 10, z: 10, aspect: 16 / 9, fov: 1, distance: 4 };
    const b = { address: 2, x: 10, z: 10, aspect: 1, fov: 1.6, distance: 300 };
    expect(cam.pickCamera([b, a], 16 / 9).address).toBe(1);
  });
  it('compass heading from the yaw, calibrated by an offset', () => {
    expect(cam.heading(90, 0)).toBe(90);
    expect(cam.heading(-30, 0)).toBe(330);
    expect(cam.heading(90, -90)).toBe(0);
  });
});
