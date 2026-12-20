import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const { createTail } = require('../../app/core/tail.js');

let dir, file, got, t;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tail-')); file = path.join(dir, 'enshrouded.log'); got = []; });
afterEach(() => { if (t) t.stop(); t = null; });

describe('createTail', () => {
  it('ignores what was already in the file and emits appended lines', async () => {
    fs.writeFileSync(file, 'old 1\nold 2\n');
    t = createTail(file, (l) => got.push(l), { pollMs: 20 });
    await wait(50);
    fs.appendFileSync(file, 'new 1\nnew 2\n');
    await wait(80);
    expect(got).toEqual(['new 1', 'new 2']);
  });
  it('joins a line split across two writes', async () => {
    fs.writeFileSync(file, '');
    t = createTail(file, (l) => got.push(l), { pollMs: 20 });
    await wait(40);
    fs.appendFileSync(file, '[I 1] [GameUi] Skill ');
    await wait(60);
    fs.appendFileSync(file, 'Tree opened\r\n');
    await wait(60);
    expect(got).toEqual(['[I 1] [GameUi] Skill Tree opened']);
  });
  it('recovers when the file is replaced by a new, shorter one (game restart)', async () => {
    fs.writeFileSync(file, 'x'.repeat(5000) + '\n');
    t = createTail(file, (l) => got.push(l), { pollMs: 20 });
    await wait(50);
    fs.writeFileSync(file, 'fresh start\n');
    await wait(80);
    fs.appendFileSync(file, 'second\n');
    await wait(80);
    expect(got).toEqual(['fresh start', 'second']);
  });
  it('waits quietly for a missing file, then reads it from the beginning once it appears', async () => {
    t = createTail(file, (l) => got.push(l), { pollMs: 20 });
    await wait(60);
    fs.writeFileSync(file, 'first line\n');
    await wait(80);
    expect(got).toEqual(['first line']);
  });
  it('reads only new bytes from a big file', async () => {
    fs.writeFileSync(file, "[I 0] [Client] Wait for Shutdown 'LoginTimeout'...\n".repeat(200000));
    let reads = 0;
    const spyFs = { ...fs, readSync: (...a) => { reads += a[2] ? 1 : 0; return fs.readSync(...a); } };
    t = createTail(file, (l) => got.push(l), { pollMs: 20, fs: spyFs });
    await wait(50);
    fs.appendFileSync(file, 'tail line\n');
    await wait(80);
    expect(got).toEqual(['tail line']);
    expect(reads).toBeLessThan(5);
  });
});
