import { describe, it, expect } from 'vitest';
const { createLivePos } = require('../../app/main/livepos.js');

function record(x, z, yawDeg = 0) {
  const b = Buffer.alloc(0x40);
  b.writeBigInt64LE(BigInt(Math.round(x * 2 ** 32)), 0);
  b.writeBigInt64LE(BigInt(Math.round(600 * 2 ** 32)), 8);
  b.writeBigInt64LE(BigInt(Math.round(z * 2 ** 32)), 16);
  const t = (yawDeg * Math.PI) / 180;
  [0, Math.sin(t / 2), 0, Math.cos(t / 2)].forEach((v, i) => b.writeFloatLE(v, 0x18 + i * 4));
  [4, 1.0, 16 / 9, 0.1, 4000].forEach((v, i) => b.writeFloatLE(v, 0x28 + i * 4));
  return b;
}

// A fake game process: one region of memory holding a camera record we can move.
function fakeGame() {
  const mem = Buffer.alloc(0x2000);
  const at = 0x1200;
  record(1000, 2000).copy(mem, at);
  const g = {
    base: 0x7000000,
    move(x, z, yaw) { record(x, z, yaw).copy(mem, at); },
    wipe() { mem.fill(0, at, at + 0x40); },
    reads: 0, writes: 0, opened: [],
    api: {
      findPid: async () => 4242,
      open: (pid) => { g.opened.push(pid); return { pid }; },
      close: () => {},
      regions: function* () { yield { base: g.base, size: mem.length }; },
      read: (_h, addr, size) => { g.reads++; const o = addr - g.base; return o >= 0 && o + size <= mem.length ? Buffer.from(mem.subarray(o, o + size)) : null; },
    },
  };
  return g;
}

describe('live position reader (read-only)', () => {
  it('finds the camera, then reports position, map spot and heading on each tick', async () => {
    const g = fakeGame(); const seen = [];
    const lp = createLivePos({ mem: g.api, emit: (e) => seen.push(e), log: () => {} });
    await lp.start();
    expect(lp.status().state).toBe('tracking');
    g.move(1024, 9216, 90);
    await lp.tick();
    const last = seen.filter((e) => e.type === 'live-pos').at(-1);
    expect(last.x).toBeCloseTo(1024, 2); expect(last.u).toBeCloseTo(0.1, 6); expect(last.v).toBeCloseTo(0.1, 6);
    expect(last.heading).toBeCloseTo(90, 0);
  });
  it('has no way to write: the memory API it is given has no write call, and it never asks for one', () => {
    const g = fakeGame();
    const lp = createLivePos({ mem: g.api, emit: () => {}, log: () => {} });
    expect(Object.keys(g.api)).not.toContain('write');
    expect(typeof lp.write).toBe('undefined');
  });
  it('rescans when the record disappears, and says so', async () => {
    const g = fakeGame(); const seen = [];
    const lp = createLivePos({ mem: g.api, emit: (e) => seen.push(e), log: () => {} });
    await lp.start();
    g.wipe();
    for (let i = 0; i < 4; i++) await lp.tick();
    expect(lp.status().state).toBe('searching');
    g.move(500, 500, 0);
    await lp.tick();
    expect(lp.status().state).toBe('tracking');
  });
  it('waits quietly when the game is not running', async () => {
    const g = fakeGame(); g.api.findPid = async () => null;
    const lp = createLivePos({ mem: g.api, emit: () => {}, log: () => {} });
    await lp.start();
    expect(lp.status().state).toBe('no-game');
  });
  it('applies the north calibration to the heading', async () => {
    const g = fakeGame(); const seen = [];
    const lp = createLivePos({ mem: g.api, emit: (e) => seen.push(e), log: () => {}, headingOffset: () => -90 });
    await lp.start(); g.move(1000, 2000, 90); await lp.tick();
    expect(seen.filter((e) => e.type === 'live-pos').at(-1).heading).toBeCloseTo(0, 0);
  });
});
