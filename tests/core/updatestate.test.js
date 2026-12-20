import { describe, it, expect } from 'vitest';
const U = require('../../app/core/updatestate.js');
const T = 1000;

describe('update state: normal update', () => {
  it('first run of a hand-installed copy is checked, then becomes the last good version', () => {
    let r = U.onStart(U.empty(), { version: '0.3.0', now: T });
    expect(r.action).toBe('verify');
    const s = U.markHealthy(r.state, { version: '0.3.0', now: T + 1 });
    expect(s.lastGood).toEqual({ version: '0.3.0', at: T + 1 });
    expect(U.onStart(s, { version: '0.3.0', now: T + 2 }).action).toBe('none');
  });
  it('an update that starts and stays up becomes the last good version', () => {
    let s = U.markHealthy(U.empty(), { version: '0.3.0', now: T });
    s = U.beforeInstall(s, { from: '0.3.0', to: '0.3.1', now: T });
    const r = U.onStart(s, { version: '0.3.1', now: T });
    expect(r.action).toBe('verify');
    s = U.markHealthy(r.state, { version: '0.3.1', now: T });
    expect(s.pending).toBeNull();
    expect(s.lastGood.version).toBe('0.3.1');
    expect(s.failure).toBeNull();
  });
});

describe('update state: failures', () => {
  const base = () => U.beforeInstall(U.markHealthy(U.empty(), { version: '0.3.0', now: T }), { from: '0.3.0', to: '0.3.1', now: T });
  it('an update that crashes while starting rolls back to the last good version', () => {
    const r = U.crash(base(), { version: '0.3.1', error: 'TypeError: boom', now: T });
    expect(r.action).toBe('rollback');
    expect(r.target).toBe('0.3.0');
    expect(r.state.failure).toMatchObject({ from: '0.3.0', to: '0.3.1', stage: 'startup', error: 'TypeError: boom' });
  });
  it('an update that died before it was healthy (second start, no crash caught) rolls back', () => {
    let r = U.onStart(base(), { version: '0.3.1', now: T });
    expect(r.action).toBe('verify');
    r = U.onStart(r.state, { version: '0.3.1', now: T + 5 });
    expect(r.action).toBe('rollback');
    expect(r.target).toBe('0.3.0');
    expect(r.state.failure.stage).toBe('startup');
  });
  it('after the rollback the old version runs again and the failure stays for the report', () => {
    let r = U.crash(base(), { version: '0.3.1', error: 'x', now: T });
    let s = U.startRollback(r.state, { target: r.target });
    r = U.onStart(s, { version: '0.3.0', now: T });
    expect(r.action).toBe('verify');
    expect(r.state.pending).toBeNull();
    expect(r.state.failure).toMatchObject({ to: '0.3.1', rolledBackTo: '0.3.0' });
    s = U.markHealthy(r.state, { version: '0.3.0', now: T });
    expect(s.failure.to).toBe('0.3.1');
    expect(U.dismissFailure(s).failure).toBeNull();
  });
  it('a restart that is still on the old version means the install failed', () => {
    const r = U.onStart(base(), { version: '0.3.0', now: T });
    expect(r.action).toBe('install-failed');
    expect(r.state.pending).toBeNull();
    expect(r.state.failure).toMatchObject({ from: '0.3.0', to: '0.3.1', stage: 'install' });
  });
  it('a failed version is not offered again until a newer one exists', () => {
    const s = U.crash(base(), { version: '0.3.1', error: 'x', now: T }).state;
    expect(U.isBlocked(s, '0.3.1')).toBe(true);
    expect(U.isBlocked(s, '0.3.2')).toBe(false);
  });
  it('a crash with nothing to go back to is recorded but does not loop', () => {
    let s = U.beforeInstall(U.empty(), { from: '0.3.0', to: '0.3.1', now: T });
    const r = U.crash(s, { version: '0.3.1', error: 'x', now: T });
    expect(r.action).toBe('none');
    expect(r.state.failure.stage).toBe('startup');
  });
  it('a crash in a version that is not a fresh update does nothing', () => {
    const s = U.markHealthy(U.empty(), { version: '0.3.0', now: T });
    expect(U.crash(s, { version: '0.3.0', error: 'x', now: T }).action).toBe('none');
  });
  it('junk in the state file is treated as empty', () => {
    expect(U.load('not json')).toEqual(U.empty());
    expect(U.load(JSON.stringify({ lastGood: { version: '0.3.0', at: 1 } })).lastGood.version).toBe('0.3.0');
  });
});

describe('update failure report', () => {
  const { buildReport } = require('../../app/core/updatestate.js');
  it('has the versions, stage, error, system and the end of the update log', () => {
    const log = Array.from({ length: 900 }, (_, i) => `line ${i}`).join('\n');
    const md = buildReport({ failure: { from: '0.3.0', to: '0.3.1', stage: 'startup', error: 'TypeError: boom', at: 0, rolledBackTo: '0.3.0' },
      state: { lastGood: { version: '0.3.0', at: 0 } }, appVersion: '0.3.0', system: 'Windows 10.0.26100 x64', log });
    expect(md).toMatch(/^# Club 33 Overlays update report/);
    for (const s of ['0.3.0', '0.3.1', 'startup', 'TypeError: boom', 'Windows 10.0.26100 x64', 'line 899']) expect(md).toContain(s);
    expect(md).not.toContain('line 100\n');
    expect(md).toMatch(/give this file to Claude/i);
  });
});
