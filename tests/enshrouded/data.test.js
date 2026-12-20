import { describe, it, expect } from 'vitest';
const items = require('../../packs/enshrouded/data/items.json');
const skills = require('../../packs/enshrouded/data/skills.json');
const meta = require('../../packs/enshrouded/data/meta.json');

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
  it('items: ids, sources, numeric stats, valid upgrade levels', () => {
    check(items);
    for (const i of items) {
      for (const v of Object.values(i.stats || {})) expect(typeof v).toBe('number');
      for (const l of i.upgradeLevels || []) { expect(Number.isInteger(l.level)).toBe(true); expect(Array.isArray(l.ingredients)).toBe(true); }
    }
  });
  it('skills: ids, sources, numeric bonuses, requires point at real nodes', () => {
    const ids = check(skills);
    for (const s of skills) {
      for (const v of Object.values(s.bonuses || {})) expect(typeof v).toBe('number');
      for (const r of s.requires || []) expect(ids.has(r), `${s.id} requires missing ${r}`).toBe(true);
    }
  });
  it('has items with real stats and skill nodes with real bonuses from public sources', () => {
    expect(items.filter((i) => Object.keys(i.stats || {}).length).length).toBeGreaterThan(10);
    expect(skills.filter((s) => Object.keys(s.bonuses || {}).length).length).toBeGreaterThan(10);
  });
  it('credits list the public sources used', () => {
    expect(Array.isArray(meta.credits) && meta.credits.length > 0).toBe(true);
  });
});
