import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const char = { name: 'Avaline', level: 15, skills: [], equipped: [
  { slot: 'chest', name: 'Radiant Paladin Chestplate', rarity: 'Legendary', level: 55 },
], items: [{ where: 'bag', section: 'actionbar1', bar: 1, barSlot: 1, name: 'Abysswalker', rarity: 'Legendary', level: 46 }] };
async function tab(name, progress = {}) {
  const c33 = makeBridge();
  await c33.setProgress('enshrouded', progress);
  const page = await openPage('main.html', c33, `?tab=${name}`);
  await tick();
  return { c33, ...page };
}
const set = (el, v) => { el.value = v; el.dispatchEvent(new el.ownerDocument.defaultView.Event('change', { bubbles: true })); };
const card = (doc) => doc.querySelector('.item-card');

describe('item card', () => {
  it('clicking an item in the item database opens its card, like enshrouded.tools', async () => {
    const { document, window, errors } = await tab('gear');
    const q = document.querySelector('[data-section="gear-db"] input.search');
    q.value = 'abysswalker'; q.dispatchEvent(new window.Event('input', { bubbles: true })); await tick();
    document.querySelector('[data-section="gear-db"] [data-gear="abysswalker"]').click(); await tick();
    const c = card(document);
    expect(c).toBeTruthy();
    const t = c.textContent;
    for (const s of ['Abysswalker', 'Legendary', 'Two-Handed Hammer', 'Item level', 'Damage', 'Blunt 50%', 'Shroud 50%', 'x1.5', 'Attack Speed', '0.77s', 'Parry Power'])
      expect(t, s).toContain(s);
    expect(c.querySelector('.ic-flavor').textContent.length).toBeGreaterThan(20);
    expect(errors).toEqual([]);
    window.close();
  });
  it('shows the damage the game shows at the chosen item level, exact where published', async () => {
    const { document, window } = await tab('gear');
    const q = document.querySelector('[data-section="gear-db"] input.search');
    q.value = 'abysswalker'; q.dispatchEvent(new window.Event('input', { bubbles: true })); await tick();
    document.querySelector('[data-gear="abysswalker"]').click(); await tick();
    set(card(document).querySelector('input.ic-level'), '55'); await tick();
    expect(card(document).querySelector('.ic-damage').textContent).toMatch(/138/);
    set(card(document).querySelector('input.ic-level'), '1'); await tick();
    expect(card(document).querySelector('.ic-damage').textContent).toMatch(/16/);
    set(card(document).querySelector('input.ic-level'), '30'); await tick();
    expect(card(document).querySelector('.ic-damage').textContent).toMatch(/≈/);
    window.close();
  });
  it('rarity picker: bonuses up to the chosen rarity count, the rest are dimmed', async () => {
    const { document, window } = await tab('gear');
    const q = document.querySelector('[data-section="gear-db"] input.search');
    q.value = 'radiant paladin chestplate'; q.dispatchEvent(new window.Event('input', { bubbles: true })); await tick();
    document.querySelector('[data-gear="radiant-paladin-chestplate"]').click(); await tick();
    set(card(document).querySelector('select.ic-rarity'), 'Uncommon'); await tick();
    const rows = [...card(document).querySelectorAll('.ic-perk')];
    expect(rows.filter((r) => !r.classList.contains('off')).map((r) => r.textContent)).toEqual(['Cutting Armor', 'Health +100']);
    expect(rows.filter((r) => r.classList.contains('off')).length).toBe(3);
    window.close();
  });
  it('items from your save open with their own rarity and level (worn gear, action bar weapons)', async () => {
    const { document, window } = await tab('gear', { character: char });
    document.querySelector('.slot[data-gear-name="Radiant Paladin Chestplate"]').click(); await tick();
    expect(card(document).querySelector('.ic-name').textContent).toContain('Radiant Paladin Chestplate');
    expect(card(document).querySelector('select.ic-rarity').value).toBe('Legendary');
    expect(card(document).querySelector('input.ic-level').value).toBe('55');
    window.close();
  });
  it('closes with the close button and with Escape', async () => {
    const { document, window } = await tab('gear');
    const q = document.querySelector('[data-section="gear-db"] input.search');
    q.value = 'abysswalker'; q.dispatchEvent(new window.Event('input', { bubbles: true })); await tick();
    document.querySelector('[data-gear="abysswalker"]').click(); await tick();
    card(document).querySelector('.ic-close').click(); await tick();
    expect(card(document)).toBeNull();
    document.querySelector('[data-gear="abysswalker"]').click(); await tick();
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await tick();
    expect(card(document)).toBeNull();
    window.close();
  });
  it('links to the item page and tells where it comes from', async () => {
    const { document, window, c33 } = await tab('gear');
    const q = document.querySelector('[data-section="gear-db"] input.search');
    q.value = 'adventurer chest'; q.dispatchEvent(new window.Event('input', { bubbles: true })); await tick();
    document.querySelector('[data-gear="adventurer-chest-crafted"]').click(); await tick();
    expect(card(document).textContent).toMatch(/Where to get it/);
    expect(card(document).textContent).toMatch(/Crafted at the Blacksmith/);
    card(document).querySelector('a.ic-src').click(); await tick();
    expect(c33.calls).toContainEqual(['openExternal', 'https://www.enshrouded.tools/items/adventurer-chest-crafted']);
    window.close();
  });
});

describe('item card: where to get it', () => {
  it('Abysswalker lists its chests by region and Show on map opens the World map with those regions lit', async () => {
    const { document, window } = await tab('gear');
    const q = document.querySelector('[data-section="gear-db"] input.search');
    q.value = 'abysswalker'; q.dispatchEvent(new window.Event('input', { bubbles: true })); await tick();
    document.querySelector('[data-gear="abysswalker"]').click(); await tick();
    expect(card(document).textContent).toMatch(/18 chests can roll it \(12 gold, 6 silver\): Springlands 4, Revelwood 4/);
    card(document).querySelector('button.ic-map').click(); await tick(120);
    expect(card(document)).toBeNull();
    expect(document.querySelector('svg.world-map .region-hl[data-region="Springlands"]')).not.toBeNull();
    window.close();
  });
  it('a ring placed in the world: Navigate there sets the target to its spot', async () => {
    const { document, window, c33 } = await tab('gear');
    const q = document.querySelector('[data-section="gear-db"] input.search');
    q.value = 'ancestral star'; q.dispatchEvent(new window.Event('input', { bubbles: true })); await tick();
    document.querySelector('[data-gear="ancestral-star"]').click(); await tick();
    expect(card(document).textContent).toMatch(/One placed in the world/);
    card(document).querySelector('button.ic-map').click(); await tick(120);
    expect((await c33.getProgress('enshrouded')).nav.target.label).toMatch(/Ancestral Star: At Hidden Tomb Entry/);
    window.close();
  });
});

describe('item card shows the item’s picture', () => {
  it('has the item icon beside its name', async () => {
    const { makeBridge, openPage } = require('./fakeBridge.js');
    const c33 = makeBridge();
    const { document, window } = await openPage('main.html', c33, '?tab=gear');
    await new Promise((r) => setTimeout(r, 80));
    window.C33Tools.itemCard.open({ slug: 'candlelight-wand' });
    await new Promise((r) => setTimeout(r, 30));
    const head = document.querySelector('.item-card .ic-head');
    expect(head.querySelector('.item-icon')).toBeTruthy();
    expect(head.querySelector('.ic-name').textContent).toContain('Candlelight Wand');
    window.close();
  });
});
