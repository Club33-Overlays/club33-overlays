import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
const yazl = require('yazl');
const { runSelfUpdate } = require('../../app/main/selfinstall.js');
const { EXE } = require('../../app/core/selfupdate.js');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'c33si-'));
const zipBuf = (entries) => new Promise((res) => {
  const z = new yazl.ZipFile(); const parts = [];
  for (const [n, t] of Object.entries(entries)) z.addBuffer(Buffer.from(t), n);
  z.outputStream.on('data', (c) => parts.push(c)).on('end', () => res(Buffer.concat(parts)));
  z.end();
});

async function run(buf, over = {}, deps = {}) {
  const dataDir = tmp(), installDir = 'C:\\Games\\Club 33';
  const events = [], spawned = []; let quit = 0;
  const upd = { version: '0.1.2', url: 'https://github.com/x/y/releases/download/v0.1.2/a-win-x64.zip', size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), ...over };
  const r = await runSelfUpdate(upd, {
    fetch: async () => new Response(buf, { status: 200, headers: { 'content-length': String(buf.length) } }),
    dataDir, installDir, onProgress: (e) => events.push(e),
    startHelper: (exe, args) => spawned.push({ exe, args }), quit: () => quit++, pid: 4242, ...deps,
  });
  return { r, events, spawned, quit, dataDir };
}

describe('one-click update', () => {
  it('downloads, checks, unpacks, starts the NEW exe as the update helper (no script, no command window), and quits', async () => {
    const buf = await zipBuf({ [EXE]: 'exe', 'resources/app.asar': 'asar' });
    const { r, events, spawned, quit, dataDir } = await run(buf);
    expect(r.ok).toBe(true);
    expect(events.map((e) => e.status)).toEqual(expect.arrayContaining(['downloading', 'installing']));
    expect(spawned).toHaveLength(1);
    const appDir = path.join(dataDir, 'updates', '0.1.2', 'app');
    expect(spawned[0].exe).toBe(path.join(appDir, EXE));
    const { parseApplyArgs } = require('../../app/core/applyupdate.js');
    expect(parseApplyArgs(['x', ...spawned[0].args])).toEqual({ source: appDir, target: 'C:\\Games\\Club 33', pid: 4242, log: path.join(dataDir, 'logs', 'update.log') });
    expect(fs.readdirSync(path.join(dataDir, 'updates')).some((f) => f.endsWith('.cmd'))).toBe(false);
    expect(quit).toBe(1);
    expect(fs.existsSync(path.join(dataDir, 'updates', '0.1.2.zip'))).toBe(false);   // zip cleaned up after unpacking
  });
  it('a bad checksum stops before anything is unpacked or restarted', async () => {
    const buf = await zipBuf({ [EXE]: 'exe', 'resources/app.asar': 'asar' });
    const { r, spawned, quit } = await run(buf, { sha256: 'b'.repeat(64) });
    expect(r).toMatchObject({ ok: false });
    expect(r.error).toMatch(/checksum/);
    expect(spawned).toEqual([]); expect(quit).toBe(0);
  });
  it('a failed download reports an error and changes nothing', async () => {
    const r = await runSelfUpdate({ version: '0.1.2', url: 'https://github.com/x', size: 1, sha256: 'a'.repeat(64) }, {
      fetch: async () => new Response('nope', { status: 404 }), dataDir: tmp(), installDir: 'C:\\x', onProgress: () => {}, startHelper: () => {}, quit: () => { throw new Error('should not quit'); },
    });
    expect(r.ok).toBe(false); expect(r.error).toMatch(/404/);
  });
  it('unpacks with Electron archive handling off (otherwise writing app.asar never finishes), and turns it back on', async () => {
    const buf = await zipBuf({ [EXE]: 'exe', 'resources/app.asar': 'asar' });
    let seen = null;
    const before = process.noAsar;
    const { r } = await run(buf, { }, { extractUpdate: async (zip, out) => { seen = process.noAsar; return require('../../app/core/selfupdate.js').extractUpdate(zip, out); } });
    expect(r.ok).toBe(true);
    expect(seen).toBe(true);
    expect(process.noAsar).toBe(before);
  });
  it('an unpack that never finishes becomes an error instead of hanging', async () => {
    const buf = await zipBuf({ [EXE]: 'exe', 'resources/app.asar': 'asar' });
    const { r, quit } = await run(buf, {}, { extractUpdate: () => new Promise(() => {}), unpackTimeoutMs: 50 });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/unpack/i);
    expect(quit).toBe(0);
  });
});
