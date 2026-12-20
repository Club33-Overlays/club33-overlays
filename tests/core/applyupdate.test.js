import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { parseApplyArgs, helperArgs, applyUpdate } = require('../../app/core/applyupdate.js');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'c33au-'));
function appDir(dir, version) {
  fs.mkdirSync(path.join(dir, 'resources'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'Club 33 Overlays.exe'), `exe ${version}`);
  fs.writeFileSync(path.join(dir, 'resources', 'app.asar'), `asar ${version}`);
  return dir;
}
function fakes({ aliveFor = 0, copyFailures = 0 } = {}) {
  let t = 0, copies = 0; const log = [], launched = [], killed = [];
  return {
    log, launched, killed,
    deps: {
      isAlive: () => t < aliveFor, kill: (pid) => { killed.push(pid); aliveFor = 0; },
      sleep: async (ms) => { t += ms; }, now: () => t,
      copy: (s, d) => { copies++; if (copies <= copyFailures) { const e = new Error('EBUSY: resource busy'); e.code = 'EBUSY'; throw e; } fs.cpSync(s, d, { recursive: true, force: true }); },
      launch: (exe) => launched.push(exe), write: (line) => log.push(line),
    },
  };
}

describe('update helper arguments', () => {
  it('round-trips source, target, pid and log through the command line (paths with spaces)', () => {
    const a = helperArgs({ source: 'C:\\Users\\Jo Bo\\AppData\\Roaming\\Club 33 Overlays\\updates\\0.2.3\\app', target: 'C:\\Games\\Club 33', pid: 4242, log: 'C:\\l\\update.log' });
    expect(a[0]).toBe('--c33-apply-update');
    expect(parseApplyArgs(['C:\\x\\Club 33 Overlays.exe', ...a])).toEqual({ source: 'C:\\Users\\Jo Bo\\AppData\\Roaming\\Club 33 Overlays\\updates\\0.2.3\\app', target: 'C:\\Games\\Club 33', pid: 4242, log: 'C:\\l\\update.log' });
  });
  it('is not helper mode for a normal start or incomplete arguments', () => {
    expect(parseApplyArgs(['app.exe'])).toBeNull();
    expect(parseApplyArgs(['app.exe', '--c33-apply-update', '--target=C:\\x'])).toBeNull();
  });
});

describe('applying an update', () => {
  it('waits for the old app to close, copies the new files over it, keeps unrelated files, and starts it', async () => {
    const src = appDir(tmp(), 'new'), dst = appDir(tmp(), 'old');
    fs.writeFileSync(path.join(dst, 'keep-me.txt'), 'mine');
    const f = fakes({ aliveFor: 3000 });
    const r = await applyUpdate({ source: src, target: dst, pid: 1 }, f.deps);
    expect(r.ok).toBe(true);
    expect(fs.readFileSync(path.join(dst, 'resources', 'app.asar'), 'utf8')).toBe('asar new');
    expect(fs.readFileSync(path.join(dst, 'keep-me.txt'), 'utf8')).toBe('mine');
    expect(f.launched).toEqual([path.join(dst, 'Club 33 Overlays.exe')]);
    expect(f.killed).toEqual([]);
    expect(f.log.join('\n')).toMatch(/closed/);
  });
  it('closes the old app itself if it hangs around, then carries on', async () => {
    const src = appDir(tmp(), 'new'), dst = appDir(tmp(), 'old');
    const f = fakes({ aliveFor: Infinity });
    const r = await applyUpdate({ source: src, target: dst, pid: 77 }, f.deps);
    expect(r.ok).toBe(true);
    expect(f.killed).toEqual([77]);
    expect(fs.readFileSync(path.join(dst, 'Club 33 Overlays.exe'), 'utf8')).toBe('exe new');
  });
  it('retries while files are still locked', async () => {
    const src = appDir(tmp(), 'new'), dst = appDir(tmp(), 'old');
    const f = fakes({ copyFailures: 3 });
    expect((await applyUpdate({ source: src, target: dst, pid: 1 }, f.deps)).ok).toBe(true);
    expect(f.log.filter((l) => /busy/i.test(l)).length).toBe(3);
  });
  it('if copying keeps failing it logs why and starts the old version again', async () => {
    const src = appDir(tmp(), 'new'), dst = appDir(tmp(), 'old');
    const f = fakes({ copyFailures: 1000 });
    const r = await applyUpdate({ source: src, target: dst, pid: 1 }, f.deps);
    expect(r.ok).toBe(false);
    expect(f.launched).toEqual([path.join(dst, 'Club 33 Overlays.exe')]);
    expect(f.log.join('\n')).toMatch(/FAILED/);
  });
  it('refuses a source that is not an unpacked app, without touching the target', async () => {
    const dst = appDir(tmp(), 'old'); const f = fakes();
    const r = await applyUpdate({ source: tmp(), target: dst, pid: 1 }, f.deps);
    expect(r.ok).toBe(false);
    expect(fs.readFileSync(path.join(dst, 'resources', 'app.asar'), 'utf8')).toBe('asar old');
  });
});
