import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
const { createCharImport } = require('../../app/main/charimport.js');
const { deepMerge } = require('../../app/core/store.js');
// Jason's save copies aren't in the public download's source folder; these tests skip there.
const NO_SAVES = !require('node:fs').existsSync(require('node:path').join(__dirname, '..', 'fixtures', 'saves', 'avaline.json'));

const D = path.join(__dirname, '..', '..', 'packs', 'enshrouded', 'data');
const load = (n) => JSON.parse(fs.readFileSync(path.join(D, `${n}.json`), 'utf8'));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function setup() {
  const steam = fs.mkdtempSync(path.join(os.tmpdir(), 'c33ci-'));
  const remote = path.join(steam, 'userdata', '37514863', '1203620', 'remote');
  fs.mkdirSync(remote, { recursive: true });
  const save = path.join(remote, 'character0.ksd');
  fs.copyFileSync(path.join(__dirname, '..', 'fixtures', 'saves', 'character0.ksd'), save);
  fs.chmodSync(save, 0o444);   // like a file the game owns: we must never need write access
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'c33tmp-'));
  let progress = { have: { Wood: 3 } };
  const events = [];
  const ci = createCharImport({
    steamRoot: () => steam, extraDirs: () => [], tmpDir: () => tmp,
    packData: (n) => load(n),
    getProgress: () => progress, setProgress: (patch) => { progress = deepMerge(progress, patch); return progress; },   // same merge as the real store
    broadcast: (ev) => events.push(ev),
  });
  return { ci, save, tmp, events, progress: () => progress };
}

describe.skipIf(NO_SAVES)('character import (main process)', () => {
  it('lists saves with the character name and level', () => {
    const { ci, save } = setup();
    const list = ci.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ path: save, name: 'Yomama', level: 25, account: '37514863' });
  });
  it('preview shows a summary and changes nothing; the original is untouched and no temp copies are left', () => {
    const { ci, save, tmp, progress } = setup();
    const before = sha(save);
    ci.list();
    const r = ci.preview(save);
    expect(r.ok).toBe(true);
    expect(r.summary).toMatchObject({ name: 'Yomama', level: 25 });
    expect(progress()).toEqual({ have: { Wood: 3 } });
    expect(sha(save)).toBe(before);
    expect(fs.readdirSync(tmp)).toEqual([]);
  });
  it('apply fills the active profile and tells the windows', () => {
    const { ci, save, events, progress } = setup();
    ci.list();
    const r = ci.apply(save);
    expect(r.ok).toBe(true);
    expect(progress().character).toMatchObject({ name: 'Yomama', level: 25 });
    expect(progress().have.Wood).toBe(3);
    expect(events).toContainEqual({ type: 'progress-changed', packId: 'enshrouded' });
  });
  it('refuses paths that are not a listed save, and reports unreadable saves without changing anything', () => {
    const { ci, save, progress } = setup();
    expect(ci.preview(save).ok).toBe(false);          // not listed yet
    ci.list();
    expect(ci.apply('/etc/passwd').ok).toBe(false);
    fs.chmodSync(save, 0o644); fs.writeFileSync(save, 'garbage'); fs.chmodSync(save, 0o444);
    const r = ci.apply(save);
    expect(r).toMatchObject({ ok: false });
    expect(r.error).toMatch(/format changed/i);
    expect(progress().character).toBeUndefined();
  });
});
