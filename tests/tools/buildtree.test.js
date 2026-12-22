import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
const { buildTreeFromSite, fillDesc } = require('../../tools/build_tree.js');

// The tree comes straight from the data enshrouded.tools/skill-tree draws from (c33-tree-site.json):
// every node's game id, type, class, position, levels and cost, and every link as a pair of game ids.
const IN = path.join(__dirname, '..', '..', 'tools', 'input');
const HAVE = fs.existsSync(path.join(IN, 'c33-tree-site.json'));   // tools/input is not in the installed app's source copy
const site = HAVE && JSON.parse(fs.readFileSync(path.join(IN, 'c33-tree-site.json'), 'utf8'));
const tree = HAVE && buildTreeFromSite({ site });
const byName = (nm) => tree.nodes.filter((n) => n.name === nm);
const one = (nm) => { const l = byName(nm); expect(l.length).toBe(1); return l[0]; };
const linked = (a, b) => tree.edges.some(([x, y]) => (x === a.id && y === b.id) || (x === b.id && y === a.id));

describe('effect text from the site data', () => {
  const node = (desc, args, max = 3) => ({ desc, descArgs: args, max });
  it('shows every level: percentages as %, durations in seconds, plain numbers as they are', () => {
    expect(fillDesc(node('Damage up by <b>%k</b>.', [{ k: 'num', fmt: 'Percentage', base: 0, scale: 0.05000000074505806 }]))).toBe('Damage up by 5% / 10% / 15%.');
    expect(fillDesc(node('Slowed for <b>%k</b>.', [{ k: 'num', fmt: 'Duration', base: 0, scale: 3 }]))).toBe('Slowed for 3s / 6s / 9s.');
    expect(fillDesc(node('Lasts <b>%k</b> minutes.', [{ k: 'num', fmt: 'Normal', base: 0, scale: 2 }]))).toBe('Lasts 2 / 4 / 6 minutes.');
  });
  it('one-level nodes show their single value; reductions show as positive numbers, like the site', () => {
    expect(fillDesc(node('Deal <b>%k</b> damage.', [{ k: 'num', fmt: 'Percentage', base: 5, scale: 0 }], 0))).toBe('Deal 500% damage.');
    expect(fillDesc(node('Reduced by <b>%k</b>.', [{ k: 'num', fmt: 'Percentage', base: 0, scale: -0.1 }]))).toBe('Reduced by 10% / 20% / 30%.');
  });
  it('keys show their action name, %% becomes %, and line breaks are kept', () => {
    expect(fillDesc(node('Hold %k.', [{ k: 'input', label: 'Action' }], 0))).toBe('Hold [Action].');
    expect(fillDesc(node('Default is <b>10%%</b>.\n\nSecond line.', [], 0))).toBe('Default is 10%.\n\nSecond line.');
  });
});

describe.skipIf(!HAVE)('skill tree built from the site data', () => {
  it('has all 243 nodes: 43 active, 123 passive, 65 attribute and the 12 Spark roots', () => {
    expect(tree.nodes.length).toBe(243);
    const k = {}; tree.nodes.forEach((n) => { k[n.kind] = (k[n.kind] || 0) + 1; });
    expect(k).toEqual({ active: 43, passive: 123, attribute: 65, root: 12 });
  });
  it('every node is exactly where the site puts it, with its own single game id', () => {
    expect(new Set(tree.nodes.map((n) => n.id)).size).toBe(243);
    const bySave = new Map(tree.nodes.map((n) => [n.saveIds[0], n]));
    for (const s of site.nodes) {
      const n = bySave.get(String(s.id));
      expect(n, s.name).toBeTruthy();
      expect(n.saveIds).toEqual([String(s.id)]);
      expect([n.x, n.y, n.name]).toEqual([s.x, s.y, s.name]);
    }
  });
  it('has exactly the site’s 312 links, no more and no fewer', () => {
    const idOf = new Map(tree.nodes.map((n) => [n.saveIds[0], n.id]));
    const want = new Set(site.links.map(([a, b]) => [idOf.get(String(a)), idOf.get(String(b))].sort().join('|')));
    const have = new Set(tree.edges.map(([a, b]) => [a, b].sort().join('|')));
    expect(tree.edges.length).toBe(312);
    expect([...have].sort()).toEqual([...want].sort());
  });
  it('levels and cost per level match the site (max 0 means one level)', () => {
    expect([one('Well Rested').maxRank, one('Well Rested').cost]).toEqual([3, 1]);
    expect([one('Arcane Concentration').maxRank, one('Arcane Concentration').cost]).toEqual([1, 5]);
    expect([one('Airborne Architect').maxRank, one('Airborne Architect').cost]).toEqual([1, 3]);
    expect(byName('Spark').every((n) => n.cost === 0 && n.kind === 'root')).toBe(true);
  });
  it('the 12 Sparks are the starting points and every node can be reached from them', () => {
    expect(tree.roots.length).toBe(12);
    expect(tree.roots.every((id) => tree.nodes.find((n) => n.id === id).name === 'Spark')).toBe(true);
    const adj = {}; tree.edges.forEach(([a, b]) => { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); });
    const seen = new Set(tree.roots); const q = [...tree.roots];
    while (q.length) for (const m of adj[q.shift()] || []) if (!seen.has(m)) { seen.add(m); q.push(m); }
    expect(seen.size).toBe(243);
  });
  it('links that were missing before are there', () => {
    expect(linked(one('Splash Dash'), one('Strategic Maneuver'))).toBe(true);
    expect(byName('Spark').some((s) => linked(s, one('Well Rested')))).toBe(true);
    expect(linked(one('Airborne Architect'), one('Miner'))).toBe(true);
    expect(linked(one('Totem Mastery'), one('Iceman'))).toBe(true);
  });
  it('classes are the site’s own: Warrior 64, Ranger 74, Mage 74, Neutral 31', () => {
    const c = {}; tree.nodes.forEach((n) => { c[n.group] = (c[n.group] || 0) + 1; });
    expect(c).toEqual({ Warrior: 64, Ranger: 74, Mage: 74, Neutral: 31 });
  });
  it('every node has the site’s full effect text, numbers filled in', () => {
    for (const n of tree.nodes) {
      expect(n.text.length, n.name).toBeGreaterThan(10);
      expect(n.text, n.name).not.toMatch(/%k|<b>|%%/);
    }
    expect(one('Good Metabolism').text).toMatch(/Health and Mana Potions restore 20% more/);
    expect(one('Sneak Attack').text).toMatch(/\+900% increased damage/);
    expect(one('Blood Magic').text).toMatch(/Cooldown: 2 minutes/);
    expect(one('Well Rested').text).toMatch(/2 \/ 4 \/ 6 minutes/);
    expect(one('Counterstrike').text).toMatch(/8% \/ 16% \/ 24% chance to reflect 20% \/ 40% \/ 60%/);
  });
  it('skills that add a plain stat carry it per level, from the site data', () => {
    expect(one('Mage Apprentice').effects).toEqual([{ stat: 'dmg:Wand', per: [0.05, 0.1, 0.15] }, { stat: 'dmg:Staff', per: [0.05, 0.1, 0.15] }]);
    expect(one('Fatal Precision').effects).toEqual([{ stat: 'crit', per: [0.01, 0.02, 0.03] }, { stat: 'critDmg', per: [0.05, 0.1, 0.15] }]);
    expect(one('Ranger').effects).toEqual([{ stat: 'attr:Dexterity', per: [1, 2, 3] }, { stat: 'attr:Endurance', per: [1, 2, 3] }, { stat: 'staminaRegen', per: [5, 10, 15] }]);
    expect(one('Slasher').effects).toEqual([{ stat: 'meleeType:Cutting', per: [0.1, 0.2, 0.3] }]);
    expect(one('Bone to Ash').effects).toEqual([{ stat: 'vs:Hollow', per: [0.05, 0.1, 0.15], when: 'target' }]);
    expect(one('Backstab Mastery').effects[0]).toMatchObject({ stat: 'backstab', when: 'backstab' });
  });
  it('attribute nodes and Flame skills give their attribute', () => {
    const str = byName('Strength')[0];
    expect(str.effects).toEqual([{ stat: 'attr:Strength', per: [1] }]);
  });
  it('the per-level line is kept for nodes with levels', () => {
    expect(one('Well Rested').perLevel).toBe('2 minutes per level');
    expect(one('Mage Apprentice').perLevel).toBe('5% damage per level');
  });
  it('is sourced, verified and says how the links were taken', () => {
    expect(tree.source).toMatch(/enshrouded\.tools\/skill-tree/);
    expect(tree.verified).toBe(true);
    expect(tree.edgeMethod).toMatch(/site’s own tree data/);
    expect(tree.hidden).toBeUndefined();
  });
});

describe('archetype markers', () => {
  const { ARCHETYPES, archetypeSpots } = require('../../tools/build_tree.js');
  it('places the 12 archetypes from the site\'s angles and distances around the tree centre', () => {
    const a = archetypeSpots();
    expect(a).toHaveLength(12);
    expect(ARCHETYPES.map((x) => x.name)[0]).toBe('Survivor');
    const wiz = a.find((x) => x.name === 'Wizard');
    expect(wiz.group).toBe('Mage');
    expect(Math.round(wiz.x)).toBe(Math.round(4000 + 1900 * Math.cos(15 * Math.PI / 180)));
    expect(Math.round(wiz.y)).toBe(Math.round(4000 + 1900 * Math.sin(15 * Math.PI / 180)));
  });
  it('is in tree.json', () => {
    const t = require('../../packs/enshrouded/data/tree.json');
    expect(t.archetypes.map((x) => x.name)).toContain('Guardian');
  });
});
