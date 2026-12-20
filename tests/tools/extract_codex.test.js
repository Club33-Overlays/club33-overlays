import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
const { extractCodex } = require('../../tools/extract_codex.js');
const html = fs.readFileSync(new URL('../fixtures/codex_mini.html', import.meta.url), 'utf8');

describe('extractCodex', () => {
  const d = extractCodex(html);
  it('counts', () => {
    expect(d.quests).toHaveLength(2); expect(d.recipes).toHaveLength(2);
    expect(d.unlocks).toHaveLength(2); expect(d.flames).toHaveLength(1); expect(d.altars).toHaveLength(1);
  });
  it('sorts by name and maps quest fields', () => {
    expect(d.quests.map((q) => q.name)).toEqual(['Alpha Quest', 'Beta Quest']);
    const b = d.quests[1];
    expect(b).toMatchObject({ id: 'q-b', steps: ['Do a', 'Do b'], main: true, source: ['s1'], verified: true });
    expect(d.quests[0]).toMatchObject({ verified: false, main: false, steps: [] });
  });
  it('keeps loose ingredients and nulls missing qty', () => {
    const wood = d.recipes.find((r) => r.id === 'r-1');
    expect(wood).toMatchObject({ yield: 10, verified: true, station: 'Charcoal Kiln' });
    expect(wood.ingredients[0]).toEqual({ name: 'Any wood', qty: 15 });
    const goo = d.recipes.find((r) => r.id === 'r-2');
    expect(goo.ingredients[0]).toEqual({ name: 'Goo', qty: null });
    expect(goo.verified).toBe(false);
  });
  it('unlock verified only for verified 1.0 extract', () => {
    expect(d.unlocks.find((u) => u.id === 'u1').verified).toBe(true);
    expect(d.unlocks.find((u) => u.id === 'u2').verified).toBe(false);
  });
  it('converts flame and altar ingredient dicts to lists', () => {
    expect(d.flames[0]).toMatchObject({ level: 2, verified: true, ingredients: [{ name: 'Spark', qty: 1 }, { name: 'Resin', qty: 5 }] });
    expect(d.altars[0]).toMatchObject({ level: 2, verified: false, ingredients: [{ name: 'Shroud Core', qty: 1 }] });
  });
  it('status-less entries are unverified; official is verified', () => {
    expect(d.locations[0].verified).toBe(false);
    expect(d.skills.find((s) => s.id === 'sk1').verified).toBe(true);
  });
  it('seeds unique items and skill nodes from builds', () => {
    expect(d.items).toHaveLength(1);
    expect(d.items[0]).toMatchObject({ name: "Polymath's Wand", slot: 'Wand', stats: {}, verified: false });
    const blink = d.skills.find((s) => s.name === 'Blink');
    expect(blink).toMatchObject({ cost: 2, detail: 'teleport', bonuses: {}, verified: true });
  });
  it('throws without the data block', () => {
    expect(() => extractCodex('<html></html>')).toThrow('codex-data block not found');
  });
});

describe('quest order (finding 7)', () => {
  it('keeps the Codex order as an order field', () => {
    const d = extractCodex(html);
    expect(d.quests.find((q) => q.id === 'q-b').order).toBe(0);
    expect(d.quests.find((q) => q.id === 'q-a').order).toBe(1);
  });
});
