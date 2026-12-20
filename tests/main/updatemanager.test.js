import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { EventEmitter } from 'events';
const { createUpdateManager } = require('../../app/main/updatemanager.js');

function setup({ version = '0.3.1', state = null, installers = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c33um-'));
  const stateFile = path.join(dir, 'update-state.json');
  if (state) fs.writeFileSync(stateFile, JSON.stringify(state));
  const instDir = path.join(dir, 'installers');
  fs.mkdirSync(instDir, { recursive: true });
  for (const [v, body] of Object.entries(installers)) fs.writeFileSync(path.join(instDir, `${v}.exe`), body);
  const updater = new EventEmitter();
  const calls = { checks: 0, downloads: 0, quitAndInstall: [], ran: [], fetched: [], quit: 0, events: [] };
  updater.checkForUpdates = async () => { calls.checks++; };
  updater.downloadUpdate = async () => { calls.downloads++; };
  updater.quitAndInstall = (...a) => calls.quitAndInstall.push(a);
  let clock = 1000;
  const timers = [];
  const m = createUpdateManager({
    version, updater, stateFile, installersDir: instDir, logFile: path.join(dir, 'update.log'), system: 'test-os', healthyMs: 20000,
    broadcast: (e) => calls.events.push(e), now: () => clock,
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; },
    fetchInstaller: async (v, dest) => { calls.fetched.push(v); fs.writeFileSync(dest, 'downloaded ' + v); },
    runInstaller: (file, args) => calls.ran.push({ file, args, body: fs.readFileSync(file, 'utf8') }),
    quit: () => { calls.quit++; },
  });
  const readState = () => JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  const runTimers = async () => { while (timers.length) { const t = timers.shift(); await t.f(); } };
  return { m, updater, calls, readState, runTimers, dir, instDir, tick: (ms) => { clock += ms; } };
}

describe('update manager: getting an update', () => {
  it('downloads a new version in the background and offers a restart', async () => {
    const t = setup({ version: '0.3.0', state: { lastGood: { version: '0.3.0', at: 1 } } });
    await t.m.start();
    const file = path.join(t.dir, 'cache.exe'); fs.writeFileSync(file, 'setup 0.3.1');
    t.updater.emit('update-available', { version: '0.3.1' });
    expect(t.calls.downloads).toBe(1);
    t.updater.emit('download-progress', { percent: 41.7 });
    t.updater.emit('update-downloaded', { version: '0.3.1', downloadedFile: file });
    expect(t.calls.events).toContainEqual({ type: 'update', status: 'downloading', version: '0.3.1', pct: 42 });
    expect(t.calls.events).toContainEqual({ type: 'update', status: 'ready', version: '0.3.1' });
    expect(fs.readFileSync(path.join(t.instDir, '0.3.1.exe'), 'utf8')).toBe('setup 0.3.1');   // kept for a later rollback
    expect(t.m.status()).toMatchObject({ status: 'ready', version: '0.3.1' });
  });
  it('restart installs silently, starts the app again, and remembers what it was doing', async () => {
    const t = setup({ version: '0.3.0', state: { lastGood: { version: '0.3.0', at: 1 } } });
    await t.m.start();
    t.updater.emit('update-downloaded', { version: '0.3.1' });
    t.m.installNow();
    expect(t.calls.quitAndInstall).toEqual([[true, true]]);
    expect(t.readState().pending).toMatchObject({ from: '0.3.0', to: '0.3.1' });
  });
  it('restart with nothing downloaded does nothing', async () => {
    const t = setup({ version: '0.3.0' });
    await t.m.start();
    expect(t.m.installNow()).toBe(false);
    expect(t.calls.quitAndInstall).toEqual([]);
  });
  it('a version that already failed is not downloaded again', async () => {
    const t = setup({ version: '0.3.0', state: { lastGood: { version: '0.3.0', at: 1 }, failure: { from: '0.3.0', to: '0.3.1', stage: 'startup' } } });
    await t.m.start();
    t.updater.emit('update-available', { version: '0.3.1' });
    expect(t.calls.downloads).toBe(0);
    t.updater.emit('update-available', { version: '0.3.2' });
    expect(t.calls.downloads).toBe(1);
  });
});

describe('update manager: health check', () => {
  it('a new version that stays up 20 s becomes the last good version and keeps its own installer', async () => {
    const t = setup({ version: '0.3.1', state: { lastGood: { version: '0.3.0', at: 1 }, pending: { from: '0.3.0', to: '0.3.1', at: 1, starts: 0 } } });
    await t.m.start();
    t.m.appReady();
    await t.runTimers();
    expect(t.readState().lastGood.version).toBe('0.3.1');
    expect(t.readState().pending).toBeNull();
    expect(t.calls.fetched).toEqual(['0.3.1']);                      // first install by hand: fetch our own installer
    expect(fs.existsSync(path.join(t.instDir, '0.3.1.exe'))).toBe(true);
  });
  it('old installers are cleaned up, keeping the last good one', async () => {
    const t = setup({ version: '0.3.2', state: { lastGood: { version: '0.3.1', at: 1 }, pending: { from: '0.3.1', to: '0.3.2', starts: 0 } }, installers: { '0.3.0': 'a', '0.3.1': 'b', '0.3.2': 'c' } });
    await t.m.start(); t.m.appReady(); await t.runTimers();
    expect(fs.readdirSync(t.instDir).sort()).toEqual(['0.3.2.exe']);
    expect(t.calls.fetched).toEqual([]);
  });
});

describe('update manager: rollback', () => {
  const pending = { lastGood: { version: '0.3.0', at: 1 }, pending: { from: '0.3.0', to: '0.3.1', at: 1, starts: 0 } };
  it('a crash while the new version starts reinstalls the last good version silently and quits', async () => {
    const t = setup({ version: '0.3.1', state: pending, installers: { '0.3.0': 'setup 0.3.0' } });
    expect(await t.m.crashed(new Error('boom'))).toBe('rollback');   // the caller must not show an error box (it would block the exit)
    expect(t.calls.ran).toEqual([{ file: path.join(t.instDir, '0.3.0.exe'), args: ['--updated', '/S', '--force-run'], body: 'setup 0.3.0' }]);
    expect(t.calls.quit).toBe(1);
    expect(t.readState()).toMatchObject({ failure: { to: '0.3.1', stage: 'startup' }, pending: { rollback: '0.3.0' } });
  });
  it('downloads the last good installer when it is not on this PC', async () => {
    const t = setup({ version: '0.3.1', state: pending });
    await t.m.crashed(new Error('boom'));
    expect(t.calls.fetched).toEqual(['0.3.0']);
    expect(t.calls.ran[0].body).toBe('downloaded 0.3.0');
  });
  it('a second start that never got healthy rolls back too', async () => {
    const t = setup({ version: '0.3.1', state: { ...pending, pending: { ...pending.pending, starts: 1 } }, installers: { '0.3.0': 'x' } });
    await t.m.start();
    expect(t.calls.ran.length).toBe(1);
  });
  it('back on the old version, the main screen is told about the failed update', async () => {
    const t = setup({ version: '0.3.0', state: { ...pending, pending: { ...pending.pending, rollback: '0.3.0' }, failure: { from: '0.3.0', to: '0.3.1', stage: 'startup', error: 'boom', at: 1 } } });
    await t.m.start();
    expect(t.m.status()).toMatchObject({ failure: { to: '0.3.1', rolledBackTo: '0.3.0' } });
    const md = t.m.report();
    expect(md).toContain('boom');
    expect(md).toContain('test-os');
    t.m.dismissFailure();
    expect(t.m.status().failure).toBeNull();
  });
  it('everything is written to the update log', async () => {
    const t = setup({ version: '0.3.1', state: pending, installers: { '0.3.0': 'x' } });
    await t.m.crashed(new Error('boom'));
    const log = fs.readFileSync(path.join(t.dir, 'update.log'), 'utf8');
    expect(log).toMatch(/boom/);
    expect(log).toMatch(/rolling back to 0\.3\.0/);
  });
});
