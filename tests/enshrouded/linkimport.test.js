// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
const fs = require('fs');
const path = require('path');
const L = require('../../packs/enshrouded/logic/linkimport.js');
const T = require('../../packs/enshrouded/logic/tree.js');
const tree = require('../../packs/enshrouded/data/tree.json');
const gear = require('../../packs/enshrouded/data/gear.json').items;
const names = require('../../packs/enshrouded/data/names.json');
const codes = require('../../packs/enshrouded/data/linkcodes.json');
const data = { tree, gear, names, codes };
const byName = (n) => tree.nodes.filter((x) => x.name === n);
const one = (n) => byName(n)[0].id;
const connected = (alloc) => { const r = T.reachable(tree, alloc); return Object.keys(alloc).every((id) => r.has(id)); };

// a small, valid build: Double Jump + whatever links it back to a Spark, then Wand Specialization's path
const sample = () => L.pathTo(tree, {}, ['Double Jump', 'Wand Specialization']).alloc;

describe('enshrouded.tools skill tree links (#t=)', () => {
  it('round-trips: encode our allocation, decode it back exactly', () => {
    const alloc = { ...sample(), [one('Eternal Spark')]: 3 };
    const code = L.encodeToolsTree(tree, alloc);
    expect(code).toMatch(/^[0-9a-z.-]+$/);
    expect(L.decodeToolsTree(tree, code)).toEqual(alloc);
  });
  it('uses the site’s node order: base-36 index, ".level" only above 1, Sparks skipped, levels capped', () => {
    const i = tree.nodes.findIndex((n) => n.id === 'eternal-spark');
    const spark = tree.nodes.findIndex((n) => n.kind === 'root');
    expect(L.decodeToolsTree(tree, `${i.toString(36)}.9-${spark.toString(36)}-zz`)).toEqual({ 'eternal-spark': 3 });
  });
  it('readLink knows the skill tree and build planner links, and nothing else', () => {
    const code = L.encodeToolsTree(tree, sample());
    const r = L.readLink(`https://www.enshrouded.tools/skill-tree#t=${code}`, data);
    expect(r.site).toBe('enshrouded.tools');
    expect(r.exact).toBe(true);
    expect(r.alloc).toEqual(sample());
    expect(L.readLink('https://www.enshrouded.tools/de/skill-tree#t=' + code, data).alloc).toEqual(sample());
    expect(L.readLink('https://example.com/skill-tree#t=' + code, data)).toBeNull();
  });
});

describe('enshrouded.tools build planner links (#g=)', () => {
  it('reads each slot’s item, rarity and ticked bonuses, plus the tree', () => {
    const code = L.encodeToolsTree(tree, sample());
    // perks bitmask 0b10011 = Common, Uncommon and Legendary bonuses ticked
    const g = `head.vorgoths-soulbound-crown.4.${(0b10011).toString(36)}~wand.candlelight-wand.4.v~ring1.no-such-item.2.0~st.${code}`;
    const r = L.readLink(`https://www.enshrouded.tools/build-planner#g=${g}`, data);
    expect(r.alloc).toEqual(sample());
    expect(r.loadout).toEqual([
      { slot: 'head', slug: 'vorgoths-soulbound-crown', name: 'Vorgoth’s Soulbound Crown'.replace('’', "'"), rarity: 'Legendary', perks: ['Common', 'Uncommon', 'Legendary'] },
      { slot: 'wand', slug: 'candlelight-wand', name: 'Candlelight Wand', rarity: 'Legendary', perks: ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'] },
    ]);
    expect(r.unknown).toEqual(['no-such-item']);
  });
});

describe('metabot.gg planner links (?b=)', () => {
  // metabot packs 2 bits per node in its own order, 6 bits per character, trailing "A"s dropped
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const enc = (alloc) => { const bits = []; for (const id of codes.metabot.order) { const v = Math.min(3, alloc[id] || 0); bits.push(v >> 1, v & 1); }
    let s = ''; for (let i = 0; i < bits.length; i += 6) { let b = 0; for (let d = 0; d < 6; d++) b = (b << 1) | (bits[i + d] || 0); s += A[b]; } return s.replace(/A+$/, ''); };
  it('decodes exactly, with the character and Flame level when the link has them', () => {
    const alloc = { ...sample(), [one('Eternal Spark')]: 2 };
    const r = L.readLink(`https://metabot.gg/en/enshrouded/skill-tree?b=${enc(alloc)}&lvl=30&fl=7`, data);
    expect(r.site).toBe('metabot.gg');
    expect(r.alloc).toEqual(alloc);
    expect(r.level).toBe(30);
    expect(r.flame).toBe(7);
  });
  it('drops points that don’t connect back to a Spark, as metabot does', () => {
    const r = L.readLink(`https://metabot.gg/en/enshrouded/skill-tree?b=${enc({ [one('Exalted')]: 1 })}`, data);
    expect(r.alloc).toEqual({});
    expect(r.dropped).toEqual(['exalted']);
  });
});

describe('skill-order steps from guides', () => {
  it('reads the skill name and rank, dropping notes in brackets', () => {
    expect(L.parseStep('Wand Mastery 2')).toEqual({ name: 'Wand Mastery', rank: 2, note: '' });
    expect(L.parseStep('Intelligence (first node)')).toEqual({ name: 'Intelligence', rank: null, note: 'first node' });
    expect(L.parseStep('Begone! (stun)')).toEqual({ name: 'Begone!', rank: null, note: 'stun' });
    expect(L.parseStep('Healer 1')).toEqual({ name: 'Healer', rank: 1, note: '' });
  });
  it('places an ordered list on the tree: exact when one node fits, by area when several do, and lists the rest', () => {
    const steps = [['Double Jump', 'Center', 2], ['Intelligence (first node)', 'Battlemage', 1], ['Eternal Spark 1', 'Battlemage', 1],
      ['Wand Specialization (ultimate)', 'Battlemage', 3], ['Waters of Life', 'Healer', 2], ['Made Up Skill', 'Healer', 1]]
      .map(([text, area, cost]) => ({ text, area, cost }));
    const r = L.placeOrder(tree, steps);
    expect(r.placed[0]).toMatchObject({ nodeId: 'double-jump', how: 'exact' });
    expect(r.placed.find((p) => p.step.text.startsWith('Intelligence')).how).toBe('area');
    expect(r.missed.map((m) => m.step.text)).toContain('Made Up Skill');
    expect(r.alloc['double-jump']).toBe(1);
    expect(connected(r.alloc)).toBe(true);
    for (const p of r.placed) expect(tree.nodes.find((n) => n.id === p.nodeId).name.toLowerCase()).toBe(L.parseStep(p.step.text).name.toLowerCase());
  });
  it('when every node of that name in the area is taken, takes the nearest one elsewhere', () => {
    const inArea = tree.nodes.filter((n) => n.name === 'Intelligence' && L.areaOf(tree, n) === 'Battlemage');
    const start = Object.fromEntries(inArea.map((n) => [n.id, 1]));
    const r = L.placeOrder(tree, [{ text: 'Intelligence', area: 'Battlemage', cost: 1 }], start);
    expect(r.missed).toEqual([]);
    expect(Object.keys(r.alloc).filter((id) => !start[id]).some((id) => id.startsWith('intelligence-'))).toBe(true);
  });
  it('a step an earlier path already covered counts as placed, not missed', () => {
    const start = L.pathTo(tree, {}, ['Wand Specialization']).alloc;
    const r = L.placeOrder(tree, [{ text: 'Wand Specialization', area: 'Battlemage', cost: 3 }], start);
    expect(r.missed).toEqual([]);
    expect(r.placed[0].how).toBe('already');
  });
  it('"(starting node)" means the node next to a Spark', () => {
    const r = L.placeOrder(tree, [{ text: 'Spirit (starting node)', area: 'Wizard', cost: 1 }]);
    const id = r.placed[0].nodeId;
    expect(tree.edges.some(([a, b]) => (a === id && tree.roots.includes(b)) || (b === id && tree.roots.includes(a)))).toBe(true);
    expect(L.areaOf(tree, tree.nodes.find((n) => n.id === id))).toBe('Wizard');
  });
  it('"(starting node)" when every starting node is taken: any node by that name in the area', () => {
    const starts = tree.nodes.filter((n) => n.name === 'Spirit' && tree.edges.some(([a, b]) => (a === n.id && tree.roots.includes(b)) || (b === n.id && tree.roots.includes(a))));
    const r = L.placeOrder(tree, [{ text: 'Spirit (starting node)', area: 'Wizard', cost: 1 }], Object.fromEntries(starts.map((n) => [n.id, 1])));
    expect(r.missed).toEqual([]);
  });
  it('flags a step whose cost differs from the node’s', () => {
    const r = L.placeOrder(tree, [{ text: 'Double Jump', area: 'Center', cost: 5 }]);
    expect(r.placed[0].costMismatch).toEqual({ guide: 5, node: 2 });
  });
});

describe('cheapest path to named skills (estimated)', () => {
  it('adds the cheapest connected route to each skill and reports what it couldn’t find', () => {
    const r = L.pathTo(tree, {}, ['Wand Specialization', 'No Such Skill']);
    expect(r.alloc['wand-specialization']).toBe(1);
    expect(connected(r.alloc)).toBe(true);
    expect(r.missed).toEqual(['No Such Skill']);
    expect(r.added.length).toBe(Object.keys(r.alloc).length);
  });
});

describe('reading a guide page', () => {
  const code = L.encodeToolsTree(tree, sample());
  const html = fs.readFileSync(path.join(__dirname, '../fixtures/pages/guide-sample.html'), 'utf8').replace('TREECODE', code);
  const doc = L.pageToDoc(html, 'https://example.com/sample-battlemage');
  it('turns the page into title, author, date and sections, skipping menus, scripts, footers and comments', () => {
    expect(doc.title).toBe('Sample Battlemage Build (1.0)');
    expect(doc.author).toBe('Sample Author');
    expect(doc.date).toBe('2026-11-19');
    expect(doc.sections.map((s) => s.heading)).toEqual(['Sample Battlemage Build (1.0)', 'TLDR Build', 'Best Skills (Level 1-50)', 'Best Armor', 'Best Weapons']);
    expect(JSON.stringify(doc)).not.toMatch(/Menu item|evil|© Example|Great build/);
    expect(doc.links).toContain(`https://www.enshrouded.tools/skill-tree#t=${code}`);
  });
  it('finds the author from a link to their author page', () => {
    const d = L.pageToDoc('<html><body><article><h1>X</h1><div class="post-author"><p><a href="/author/someone/">Some One</a></p></div><p>Text</p></article></body></html>', 'https://example.com/x');
    expect(d.author).toBe('Some One');
  });
  it('builds an import: planner link inside the page wins for the tree; gear, gems, food, spells and notes are collected', () => {
    const r = L.readGuide(doc, data);
    expect(r.name).toBe('Sample Battlemage Build (1.0)');
    expect(r.source).toEqual({ url: 'https://example.com/sample-battlemage', title: 'Sample Battlemage Build (1.0)', author: 'Sample Author', date: '2026-11-19' });
    expect(r.tree.from).toBe('enshrouded.tools link in the page');
    expect(r.tree.alloc).toEqual(sample());
    expect(r.tree.estimated).toEqual([]);
    expect(r.loadout.map((x) => `${x.slot}:${x.slug}`)).toEqual(['head:vorgoths-soulbound-crown', 'hands:flaming-gauntlets', 'ring1:ring-of-the-mother-flame', 'ranged:torchlight-staff', 'wand:candlelight-wand']);
    expect(r.mentions.gems).toEqual(['Gem of Burning']);
    expect(r.mentions.food).toEqual(['Strawberry Milkshake']);
    expect(r.mentions.spells).toEqual(['Eternal Fireball III']);
    expect(r.notes.length).toBe(5);
  });
  it('without a planner link, places the skill-order table and marks area placements and misses', () => {
    const r = L.readGuide(L.pageToDoc(html.replace(/<p>Plan it yourself.*?<\/p>/, ''), 'https://example.com/x'), data);
    expect(r.tree.from).toBe('skill order table');
    expect(r.tree.alloc['wand-specialization']).toBe(1);
    expect(r.tree.alloc.unity).toBe(2);
    expect(r.tree.estimated.length).toBeGreaterThan(0);
    expect(r.tree.missed).toEqual(['Made Up Skill']);
    expect(connected(r.tree.alloc)).toBe(true);
  });
  it('without a table either, plots the cheapest path to the skills it names, all marked estimated', () => {
    const bare = '<html><body><main><h1>Wand build</h1><p>Take Wand Specialization and Life Burst early.</p><p>Use a Candlelight Wand.</p></main></body></html>';
    const r = L.readGuide(L.pageToDoc(bare, 'https://example.com/y'), data);
    expect(r.tree.from).toBe('skills named on the page');
    expect(r.tree.alloc['wand-specialization']).toBe(1);
    expect(r.tree.alloc['life-burst']).toBe(1);
    expect(r.tree.estimated.sort()).toEqual(Object.keys(r.tree.alloc).sort());
    expect(r.loadout.map((x) => x.slug)).toEqual(['candlelight-wand']);
    expect(r.loadout[0]).toMatchObject({ assumed: true, perks: [] });   // a page naming an item doesn't say which bonuses its copy has
  });
  it('a page listing several builds offers them to pick from', () => {
    const list = '<html><body><main><h1>All builds</h1><h2>Battlemage</h2><p>Wand.</p><a href="https://metabot.gg/en/enshrouded/skill-tree?b=gAAB">Open in the skill planner</a>'
      + '<h2>Healer</h2><p>Heals.</p><a href="https://metabot.gg/en/enshrouded/skill-tree?b=QAAB">Open in the skill planner</a></main></body></html>';
    const r = L.readGuide(L.pageToDoc(list, 'https://metabot.gg/en/enshrouded/builds'), data);
    expect(r.choices.map((c) => c.name)).toEqual(['Battlemage', 'Healer']);
    expect(r.choices[0].link).toMatch(/b=gAAB/);
  });
  it('an index page that links to build guides on the same site lists them', () => {
    const idx = '<html><body><main><h1>Builds</h1><a href="/guides/fireball-battlemage-build">Fireball Battlemage</a><a href="/guides/paladin-build">Paladin</a><a href="/about">About</a><a href="#top">Top</a></main></body></html>';
    const r = L.readGuide(L.pageToDoc(idx, 'https://site.example/guides/builds'), data);
    expect(r.others).toEqual([{ name: 'Fireball Battlemage', url: 'https://site.example/guides/fireball-battlemage-build' }, { name: 'Paladin', url: 'https://site.example/guides/paladin-build' }]);
  });
});
