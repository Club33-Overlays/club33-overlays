import { describe, it, expect } from 'vitest';
const fs = require('fs');
const path = require('path');
const meta = require('../../packs/enshrouded/data/meta.json');
const D = path.join(__dirname, '..', '..', 'packs', 'enshrouded', 'data');
const read = (n) => JSON.parse(fs.readFileSync(path.join(D, `${n}.json`), 'utf8'));

const check = (list) => {
  const ids = new Set();
  for (const x of list) {
    expect(x.id, JSON.stringify(x)).toBeTruthy(); expect(x.name).toBeTruthy();
    expect(Array.isArray(x.source) ? x.source.length : !!x.source, `${x.id} has no source`).toBeTruthy();
    expect(typeof x.verified).toBe('boolean');
    expect(ids.has(x.id), `duplicate ${x.id}`).toBe(false); ids.add(x.id);
  }
  return ids;
};
describe('enshrouded data', () => {
  it('the old Codex skill and item lists are retired (the skill tree and gear catalog replace them)', () => {
    expect(fs.existsSync(path.join(D, 'skills.json'))).toBe(false);
    expect(fs.existsSync(path.join(D, 'items.json'))).toBe(false);
    expect(read('../pack').data).not.toContain('skills');
  });
  it('quests, recipes and survivors: ids, sources and verified flags on every entry', () => {
    check(read('quests')); check(read('recipes')); check(read('survivors'));
  });
  it('every place and region carries a source and verified', () => {
    const w = read('world');
    for (const x of [...w.regions, ...w.places]) { expect(x.source).toBeTruthy(); expect(typeof x.verified).toBe('boolean'); }
  });
  it('credits list the public sources used', () => {
    expect(Array.isArray(meta.credits) && meta.credits.length > 0).toBe(true);
  });
});
