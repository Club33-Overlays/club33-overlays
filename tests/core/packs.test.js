import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const { loadPacks } = require('../../app/core/packs.js');

let dir;
const put = (name, body) => { fs.mkdirSync(path.join(dir, name)); fs.writeFileSync(path.join(dir, name, 'pack.json'), body); };
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'packs-')); });

describe('loadPacks', () => {
  it('loads valid packs and skips bad ones with a reason', () => {
    put('good', JSON.stringify({ id: 'good', name: 'Good', version: '1.0.0', panels: [], tools: [] }));
    put('noid', JSON.stringify({ name: 'x', version: '1', panels: [], tools: [] }));
    put('broken', '{nope');
    const log = [];
    const packs = loadPacks(dir, (m) => log.push(m));
    expect(packs.map((p) => p.id)).toEqual(['good']);
    expect(packs[0].dir).toBe(path.join(dir, 'good'));
    expect(log).toHaveLength(2);
  });
  it('loads the real Enshrouded pack', () => {
    const packs = loadPacks(path.join(__dirname, '../../packs'));
    const e = packs.find((p) => p.id === 'enshrouded');
    expect(e.name).toBe('Enshrouded');
    expect(e.panels.map((p) => p.id)).toEqual(['nav', 'chasing', 'nextQuest', 'flame', 'bosses', 'serverChasing', 'search', 'session', 'context']);
    expect(e.tools.map((t) => t.id)).toEqual(['quests', 'recipes', 'farming', 'world', 'bestiary', 'gear', 'builds']);
  });
  it('returns [] for a missing folder', () => {
    expect(loadPacks(path.join(dir, 'nope'))).toEqual([]);
  });
});
