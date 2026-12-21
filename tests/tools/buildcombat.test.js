import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
const { parseEnemy, parseWeaponPage, buildWeaponDamage, damageAt } = require('../../tools/build_combat.js');

const IN = path.join(__dirname, '..', '..', 'tools', 'input');
const load = (f) => (fs.existsSync(path.join(IN, f)) ? JSON.parse(fs.readFileSync(path.join(IN, f), 'utf8')) : null);
const EN = load('c33-enemies-pages.json');
const WK = load('c33-wikily-weapons.json');

describe('enemy pages (enshrouded.tools)', () => {
  it('reads name, faction, regions and damage taken per type', () => {
    const e = parseEnemy({ path: '/enemies/x', text: "Enemies/Ancient Constructs/Ancient G.A.R.D. Construct (Dozer)FactionAncient ConstructsRegionsCinder's CradleXP multiplierx1Health per extra player+48%Ancient G.A.R.D. Construct (Dozer)Ancients enemy found in Cinder's Cradle.AboutThe Dozer...Where it spawns7 spawn points on the mapDamage taken100% is normal damageCutting80%Piercing80%Blunt120%Poison50%Fire80%Ice120%Shroud100%Shock50%DropsArchaic Shardsx3-5Always" });
    expect(e).toMatchObject({ name: 'Ancient G.A.R.D. Construct (Dozer)', faction: 'Ancient Constructs', regions: ["Cinder's Cradle"], xp: 1 });
    expect(e.taken).toEqual({ Cutting: 0.8, Piercing: 0.8, Blunt: 1.2, Poison: 0.5, Fire: 0.8, Ice: 1.2, Shroud: 1, Shock: 0.5 });
    expect(e.url).toBe('https://www.enshrouded.tools/enemies/x');
  });
  it('stops the faction at the next field when a page has no Regions line, and reads the boss flag', () => {
    const e = parseEnemy({ path: '/enemies/y', text: 'Enemies/The Fell/Fell ThunderbruteFactionThe FellBossYesXP multiplierx3Health per extra player+48%Fell Thunderbrute...Damage takenCutting100%DropsX' });
    expect(e).toMatchObject({ faction: 'The Fell', boss: true, xp: 3, regions: [] });
    const d = parseEnemy({ path: '/enemies/z', text: 'Enemies/Drak/Drak WarriorFactionDrakEarly Access nameDrak WarriorBehaviorHostileRegionsKindlewastesXP multiplierx1Damage takenCutting100%' });
    expect(d).toMatchObject({ faction: 'Drak', regions: ['Kindlewastes'] });
    expect(d.boss).toBeUndefined();
  });
  it.skipIf(!EN)('reads every enemy page with all eight damage types', () => {
    const all = EN.pages.map(parseEnemy).filter(Boolean);
    expect(all.length).toBeGreaterThanOrEqual(140);
    const full = all.filter((e) => Object.keys(e.taken).length === 8);
    expect(full.length / all.length).toBeGreaterThan(0.9);
  });
});

describe('weapon damage (wikily.gg: the number the game shows)', () => {
  const t = WK && buildWeaponDamage(WK.pages);
  it.skipIf(!WK)('every weapon page with a range gets its level 1 and level 55 damage', () => {
    expect(t.weapons.dreadbane).toMatchObject({ type: 'Two-Handed Hammer', exact: { 46: 118, 47: 120, 48: 123, 49: 124 } });
    expect(t.weapons['lupas-scalper']).toMatchObject({ type: 'Daggers', exact: { 46: 51, 47: 52, 48: 53, 49: 53 } });
    expect(t.weapons['abysswalker']).toMatchObject({ from: [1, 16], to: [55, 138] });
    expect(t.weapons['pine-shortbow']).toMatchObject({ to: [55, 50] });
    expect(t.weapons['forest-longbow']).toMatchObject({ to: [55, 69] });
  });
  it.skipIf(!WK)('one level curve fits every published damage number', () => {
    for (const [slug, w] of Object.entries(t.weapons)) {
      for (const [L, D] of Object.entries(w.exact || {})) {
        const tops = Object.values(t.weapons).filter((o) => o.type === w.type && o.to).map((o) => o.to[1]);
        const top = w.to ? w.to[1] : new Set(tops).size === 1 ? tops[0] : null;
        if (top) expect(damageAt(t, top, +L).value, `${slug} ${L}`).toBe(D);
      }
    }
  });
  it.skipIf(!WK)('levels pinned by published numbers are exact; others are marked estimated', () => {
    expect(damageAt(t, 138, 46)).toEqual({ value: 118, exact: true });
    expect(damageAt(t, 138, 55)).toEqual({ value: 138, exact: true });
    const mid = damageAt(t, 138, 25);
    expect(mid.exact).toBe(false);
    expect(mid.value).toBeGreaterThan(damageAt(t, 138, 20).value - 1);
    expect(mid.value).toBeLessThan(damageAt(t, 138, 35).value + 1);
  });
});

describe('weapon page with "Item level 46; 1-55 (found)" (wikily 1.0 layout)', () => {
  const text = ['Legendary Two-Handed Greatsword', "Shroud Vessel's Greatsword", 'At item level 46', 'Damage', '118',
    'Upgrades', 'Item level', 'Enhancement', 'Cost', 'Values', 'Versions', 'Rarity', 'Legendary', 'Values',
    'Damage 16 to 138, Durability 325 to 567', 'Item', 'Type', 'Two-Handed Greatsword', 'Item level', '46; 1-55 (found)'].join('\n');
  it('reads the found range 1 to 55 from the Versions block', () => {
    const w = parseWeaponPage({ path: '/enshrouded/weapons/shroud-vessels-greatsword', text, tables: [[['Damage', '118']]] });
    expect(w.from).toEqual([1, 16]);
    expect(w.to).toEqual([55, 138]);
    expect(w.exact[46]).toBe(118);
  });
  it('leaves a weapon without a damage range alone', () => {
    const w = parseWeaponPage({ path: '/x', text: 'Rare Shield\nX\nItem level\n1-55', tables: [] });
    expect(w.to).toBeUndefined();
  });
});
