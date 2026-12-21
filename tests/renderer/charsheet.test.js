import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const set = (el, v) => { el.value = v; el.dispatchEvent(new el.ownerDocument.defaultView.Event('change', { bubbles: true })); };
// Constitution node 134064960 (1 point); Radiant Paladin Chestplate, Legendary, level 55: Health 300 + 100.
const char = { name: 'Avaline', level: 15, skills: [{ id: '134064960', rank: 1 }],
  equipped: [{ slot: 'chest', name: 'Radiant Paladin Chestplate', rarity: 'Legendary', level: 55 }], items: [] };
async function tab(name, progress = {}) {
  const c33 = makeBridge();
  await c33.setProgress('enshrouded', progress);
  const page = await openPage('main.html', c33, `?tab=${name}`);
  await tick();
  return { c33, ...page };
}
const sheet = (doc) => doc.querySelector('[data-section="sheet"]');
const val = (doc, k) => sheet(doc).querySelector(`[data-stat="${k}"] .v`).textContent;

describe('character sheet: food', () => {
  it('three food slots: Beef Stew adds 240 Health, remembered, and its other buffs are listed', async () => {
    const { document, window, c33 } = await tab('gear', { character: char });
    const s = sheet(document);
    const slots = s.querySelectorAll('select.food');
    expect(slots.length).toBe(3);
    set(slots[0], 'beef-stew'); await tick(80);
    expect(val(document, 'health')).toBe(String(550 + 240));
    expect((await c33.getProgress('enshrouded')).sheetFood).toEqual(['beef-stew', '', '']);
    expect(sheet(document).querySelector('.cs-food').textContent).toContain('Health Regeneration');
    window.close();
  });
});

describe('character sheet on the Gear tab', () => {
  it('works out Health, Mana, Stamina and armor from your skills and gear', async () => {
    const { document, window, errors } = await tab('gear', { character: char });
    expect(sheet(document)).toBeTruthy();
    expect(val(document, 'health')).toBe('550');
    expect(val(document, 'mana')).toBe('100');
    expect(val(document, 'stamina')).toBe('130');
    expect(+val(document, 'armor-physical')).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    window.close();
  });
  it('Flame level adds to every attribute and is remembered', async () => {
    const { document, window, c33 } = await tab('gear', { character: char });
    set(sheet(document).querySelector('select.flame'), '9'); await tick(80);
    expect(val(document, 'health')).toBe(String(550 + 8 * 50));
    expect((await c33.getProgress('enshrouded')).flameLevel).toBe(9);
    window.close();
  });
  it('pick a weapon: damage the game shows, hit with bonuses, crit, expected hit and DPS', async () => {
    const { document, window } = await tab('gear', { character: char });
    const s = sheet(document);
    set(s.querySelector('input.weapon'), 'Abysswalker'); await tick(80);
    // Legendary Abysswalker: half Blunt, half Shroud; its own perks Shroud +20%, Blunt +10%, Crit Damage +24%
    const hit = 69 * 1.2 + 69 * 1.1;
    // the Legendary chestplate gives Veteran +1: +2% crit with melee weapons
    const avg = hit * (1 + 0.12 * (0.8 + 0.24));
    expect(val(document, 'shown')).toBe('138');
    expect(val(document, 'hit')).toBe(String(Math.round(hit)));
    expect(val(document, 'crit')).toBe('12%');
    expect(val(document, 'expected')).toBe(String(Math.round(avg)));
    expect(val(document, 'dps')).toBe(String(Math.round(avg / 0.77)));
    expect(sheet(document).textContent).toMatch(/Blunt 76/);
    window.close();
  });
  it('pick an enemy: the hit after its weaknesses', async () => {
    const { document, window } = await tab('gear', { character: char, sheetWeapon: { name: 'Abysswalker', level: 55, rarity: 'Legendary' } });
    set(sheet(document).querySelector('input.target'), 'Ancient B.L.D.R. Construct'); await tick(80);
    // Blunt 69 × 1.1 (its perk) × 1.2 (construct) + Shroud 69 × 1.2 (its perks) × 1.0
    expect(val(document, 'vs')).toBe(String(Math.round(69 * 1.1 * 1.2 + 69 * 1.2)));
    window.close();
  });
  it('without an imported character it still works from gear you pick, and says what is missing', async () => {
    const { document, window } = await tab('gear', {});
    expect(val(document, 'health')).toBe('100');
    expect(sheet(document).textContent).toMatch(/Import your character/);
    window.close();
  });
  it('updates by itself when your character changes', async () => {
    const { document, window, c33 } = await tab('gear', { character: char });
    await c33.setProgress('enshrouded', { character: { ...char, equipped: [] } });
    c33.emit({ type: 'progress-changed', packId: 'enshrouded' }); await tick(120);
    expect(val(document, 'health')).toBe('150');
    window.close();
  });
});

describe('character sheet on the Builds tab', () => {
  it("uses the build's skill tree", async () => {
    const T = require('../../packs/enshrouded/data/tree.json');
    const con = T.nodes.filter((n) => n.name === 'Constitution').slice(0, 2).map((n) => n.id);
    const { document, window } = await tab('builds', { character: char, builds: [{ id: 'b1', name: 'Tank', nodes: [], gear: [], tree: { [con[0]]: 1, [con[1]]: 1 } }], activeBuildId: 'b1' });
    expect(val(document, 'health')).toBe(String(100 + 2 * 50 + 400));
    window.close();
  });
});
