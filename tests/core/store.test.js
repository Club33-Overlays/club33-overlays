import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { createStore } = require('../../app/core/store.js');

let dir;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c33-')); });

describe('store', () => {
  it('creates defaults when empty dir', () => {
    const s = createStore(dir);
    const g = s.get();
    expect(g.setupDone).toBe(false);
    expect(g.hotkeys).toEqual({ toggle: 'Ctrl+Alt+E', lock: 'Ctrl+Alt+L', pin: 'Ctrl+Alt+T', main: 'Ctrl+Alt+M' });
    expect(s.profiles().map((p) => p.name)).toEqual(['Main']);
    expect(s.activeProfile().name).toBe('Main');
  });

  it('turns controller access on by default (hold L3+R3), and old settings files get it too', () => {
    expect(createStore(dir).get().controller).toEqual({ enabled: true, combo: 'L3+R3' });
    const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'c33-'));
    fs.writeFileSync(path.join(d2, 'settings.json'), JSON.stringify({ version: 1, setupDone: true }));
    expect(createStore(d2).get().controller).toEqual({ enabled: true, combo: 'L3+R3' });
  });

  it('set deep-merges and persists across createStore', () => {
    const s = createStore(dir);
    s.set({ user: { name: 'Jason' }, overlay: { enshrouded: { pinned: false } } });
    s.set({ overlay: { enshrouded: { locked: true } } });
    const g = createStore(dir).get();
    expect(g.user.name).toBe('Jason');
    expect(g.overlay.enshrouded).toMatchObject({ pinned: false, locked: true });
    expect(g.hotkeys.toggle).toBe('Ctrl+Alt+E');
  });

  it('replaces arrays instead of concatenating', () => {
    const s = createStore(dir);
    s.set({ packs: { enabled: ['enshrouded', 'x'] } });
    s.set({ packs: { enabled: ['enshrouded'] } });
    expect(s.get().packs.enabled).toEqual(['enshrouded']);
  });

  it('loads defaults and backs up corrupt file', () => {
    fs.writeFileSync(path.join(dir, 'settings.json'), '{"ver');
    const s = createStore(dir);
    expect(s.get().setupDone).toBe(false);
    expect(fs.existsSync(path.join(dir, 'settings.json.bak'))).toBe(true);
  });

  it('progress is per profile', () => {
    const s = createStore(dir);
    const a = s.activeProfile();
    s.setProgress('enshrouded', { quests: { q1: { done: true } } });
    const b = s.addProfile('Alt');
    s.setActiveProfile(b.id);
    expect(s.progress('enshrouded')).toEqual({});
    s.setActiveProfile(a.id);
    expect(createStore(dir).progress('enshrouded').quests.q1.done).toBe(true);
  });
  it('treats valid-JSON non-objects as corrupt (finding 5)', () => {
    fs.writeFileSync(path.join(dir, 'settings.json'), 'null');
    fs.writeFileSync(path.join(dir, 'profiles.json'), '{"a":1}');
    const s = createStore(dir);
    expect(s.get().packs.enabled).toEqual([]);
    expect(s.activeProfile().name).toBe('Main');
    expect(fs.existsSync(path.join(dir, 'settings.json.bak'))).toBe(true);
  });
  it('a failed save does not throw (file locked by antivirus etc.) (finding 5)', () => {
    const s = createStore(dir);
    fs.rmSync(path.join(dir, 'settings.json'));
    fs.mkdirSync(path.join(dir, 'settings.json'));   // rename onto a directory fails
    expect(() => s.set({ user: { name: 'X' } })).not.toThrow();
    expect(s.get().user.name).toBe('X');
  });
  it('a profile without a progress field does not crash', () => {
    fs.writeFileSync(path.join(dir, 'profiles.json'), JSON.stringify([{ id: 'p1', name: 'Old' }]));
    const s = createStore(dir);
    expect(s.progress('enshrouded')).toEqual({});
  });
});

describe('characters', () => {
  it('lists each character with level, linked save and number of builds', () => {
    const s = createStore(dir);
    s.setProgress('enshrouded', { character: { name: 'Avaline', level: 16 }, saveFile: 'C:\\x\\character1.ksd', builds: [{ id: 'a' }, { id: 'b' }] });
    const alt = s.addProfile('Alt');
    expect(s.profileSummaries('enshrouded')).toEqual([
      { id: s.profiles()[0].id, name: 'Main', level: 16, saveFile: 'C:\\x\\character1.ksd', builds: 2, active: true },
      { id: alt.id, name: 'Alt', level: null, saveFile: null, builds: 0, active: false }]);
  });
  it('deletes a character, switching to another if it was the one in use, but never the last one', () => {
    const s = createStore(dir);
    const main = s.activeProfile();
    const alt = s.addProfile('Alt');
    s.setActiveProfile(alt.id);
    expect(s.deleteProfile(alt.id)).toBe(true);
    expect(s.activeProfile().id).toBe(main.id);
    expect(s.deleteProfile(main.id)).toBe(false);
    expect(s.profiles()).toHaveLength(1);
    expect(createStore(dir).profiles()).toHaveLength(1);   // saved
  });
  it('copies a build to another character as a new build there', () => {
    const s = createStore(dir);
    const alt = s.addProfile('Alt');
    expect(s.copyBuildTo(alt.id, 'enshrouded', { id: 'b1', name: 'Battlemage', tree: { x: 1 } })).toBe(true);
    s.setActiveProfile(alt.id);
    const b = s.progress('enshrouded').builds;
    expect(b).toHaveLength(1);
    expect(b[0].name).toBe('Battlemage');
    expect(b[0].id).not.toBe('b1');
    expect(s.copyBuildTo('nope', 'enshrouded', { id: 'x' })).toBe(false);
  });
});
