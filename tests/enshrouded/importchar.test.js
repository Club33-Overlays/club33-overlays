import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
const { planImport } = require('../../packs/enshrouded/logic/importchar.js');
const { parseCharacter } = require('../../packs/enshrouded/logic/savechar.js');
// Jason's save copies aren't in the public download's source folder; these tests skip there.
const NO_SAVES = !require('node:fs').existsSync(require('node:path').join(__dirname, '..', 'fixtures', 'saves', 'avaline.json'));

const D = path.join(__dirname, '..', '..', 'packs', 'enshrouded', 'data');
const load = (n) => JSON.parse(fs.readFileSync(path.join(D, `${n}.json`), 'utf8'));
const data = { skills: load('skills'), items: load('items'), recipes: load('recipes'), blocks: load('blocks').blocks, gameids: load('gameids') };
const fix = (name) => { const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'saves', `${name}.json`), 'utf8'));
  return parseCharacter({ characterData: new Uint8Array(Buffer.from(j.characterData, 'base64')), playerCharacter: new Uint8Array(Buffer.from(j.playerCharacter, 'base64')),
    playerKnowledge: j.playerKnowledge ? new Uint8Array(Buffer.from(j.playerKnowledge, 'base64')) : undefined }, load('gameids')); };
const NOW = new Date('2026-12-20T12:00:00Z');

describe.skipIf(NO_SAVES)('import plan', () => {
  const ava = NO_SAVES ? null : fix('avaline');
  it('summarises before anything changes', () => {
    const { summary } = planImport(ava, data, {}, NOW);
    expect(summary).toMatchObject({ name: 'Avaline', level: 15, xp: 715 });
    expect(summary.skillPoints).toBe(ava.skills.reduce((a, s) => a + s.rank, 0));
    expect(summary.itemKinds).toBeGreaterThan(40);
    expect(summary.gear).toBe(11);   // helmet..backpack; the 5 "look" slots are appearance only
  });
  it('makes a "From game" build: one node per rank, app skills where the name matches, tree nodes otherwise', () => {
    const { patch } = planImport(ava, data, {}, NOW);
    const b = patch.builds.find((x) => x.fromGame);
    expect(b.name).toBe('From game (Avaline, Dec 20)');
    expect(patch.activeBuildId).toBe(b.id);
    const qc = data.skills.find((s) => s.name === 'Quick Charge');
    if (qc) expect(b.nodes.filter((n) => n.id === qc.id)).toHaveLength(3);
    const blink = b.nodes.filter((n) => (n.name || (data.skills.find((s) => s.id === n.id) || {}).name) === 'Blink');
    expect(blink).toHaveLength(1);
    expect(b.nodes).toHaveLength(ava.skills.reduce((a, s) => a + s.rank, 0));
  });
  it('gear: armor pieces map to the app\'s sets when one exists, others become your own items', () => {
    const { patch } = planImport(ava, data, {}, NOW);
    const b = patch.builds.find((x) => x.fromGame);
    const all = [...data.items, ...patch.customItems];
    const names = b.gear.map((g) => (all.find((i) => i.id === g.id) || {}).name);
    expect(names).toContain('Hawk Boots');
    expect(names.every(Boolean)).toBe(true);
    expect(new Set(b.gear.map((g) => g.id)).size).toBe(b.gear.length);
  });
  it('carried items fill "have" counts, summed per name, including "A OR B" ingredients', () => {
    const { patch } = planImport(ava, data, {}, NOW);
    expect(patch.have.Runes).toBe(305);
    expect(patch.have.Flax).toBe(16);
    expect(patch.have['Plant Fiber OR Paper Reed']).toBe(8);   // 8 Plant Fiber carried, no Paper Reed
    expect(patch.character).toMatchObject({ name: 'Avaline', level: 15, xp: 715, importedAt: NOW.toISOString() });
  });
  it('re-import replaces the old From-game build, zeroes items no longer carried, keeps hand-typed counts', () => {
    const before = { builds: [{ id: 'mine', name: 'My plan', nodes: [], gear: [] }, { id: 'old', name: 'From game (old)', fromGame: true, nodes: [], gear: [] }],
      have: { 'Gold Coins': 999, 'Iron Bars': 7, 'Dragon Egg': 2 }, importedHave: ['Gold Coins', 'Dragon Egg'] };
    const { patch } = planImport(ava, data, before, NOW);
    expect(patch.builds.map((b) => b.id)).toContain('mine');
    expect(patch.builds.filter((b) => b.fromGame)).toHaveLength(1);
    expect(patch.have['Gold Coins']).toBe(9);
    expect(patch.have['Dragon Egg']).toBe(0);
    expect(patch.have['Iron Bars']).toBeUndefined();   // not touched: deepMerge keeps 7
  });
  it('a fresh character imports level only', () => {
    const { summary, patch } = planImport(fix('yomama'), data, {}, NOW);
    expect(summary).toMatchObject({ level: 25, skillPoints: 0, gear: 0, itemKinds: 0 });
    expect(patch.character.level).toBe(25);
  });
  it('keeps the worn gear for the character screen', () => {
    const { patch } = planImport(ava, data, {}, NOW);
    expect(patch.character.equipped.find((e) => e.slot === 'boots')).toMatchObject({ name: 'Hawk Boots', level: 21, rarity: 'Rare' });
    expect(patch.character.equipped).toHaveLength(16);
  });
  it('ticks building blocks the character has picked up, and counts them in the summary', () => {
    const { patch, summary } = planImport(ava, data, {}, NOW);
    expect(patch.gameBlocks['block-boneblock']).toBe(true);
    expect(patch.gameBlocks['block-roughstoneblock']).toBe(true);
    expect(summary.blocks).toBe(Object.keys(patch.gameBlocks).length);
    expect(summary.blocks).toBeGreaterThan(20);
  });
  it('marks recipes: crafted for certain, picked-up as probable', () => {
    const { patch, summary } = planImport(ava, data, {}, NOW);
    const vals = Object.values(patch.gameRecipes);
    expect(vals.every((v) => v === 'crafted' || v === 'known')).toBe(true);
    expect(vals.filter((v) => v === 'crafted').length).toBeGreaterThan(5);
    expect(summary.recipesCrafted).toBe(vals.filter((v) => v === 'crafted').length);
    const wb = data.recipes.find((r) => r.name === 'Workbench');
    if (wb) expect(patch.gameRecipes[wb.id]).toBe('crafted');
  });
  it('re-import replaces game marks rather than merging old ones', () => {
    const { patch } = planImport(ava, data, { gameBlocks: { 'block-zzz': true }, gameRecipes: { 'r-zzz': 'known' } }, NOW);
    expect(patch.gameBlocks['block-zzz']).toBe(false);
    expect(patch.gameRecipes['r-zzz']).toBe(null);
  });
});
