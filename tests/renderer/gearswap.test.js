import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const char = { name: 'Avaline', level: 30, equipped: [
  { slot: 'chest', name: 'Radiant Paladin Chestplate', rarity: 'Legendary', level: 55 },
  { slot: 'ring 1', name: "Alchemist's Ring", rarity: 'Common', level: 2 },
  { slot: 'look: head', name: 'Royal Crown', rarity: 'Common' },
] };
async function gear(progress = {}) {
  const c33 = makeBridge();
  await c33.setProgress('enshrouded', progress);
  const page = await openPage('main.html', c33, '?tab=gear');
  await tick();
  return { c33, ...page };
}
const card = (doc, s) => doc.querySelector(`[data-section="${s}"]`);
const set = (el, v) => { el.value = v; el.dispatchEvent(new el.ownerDocument.defaultView.Event('change', { bubbles: true })); };

describe('Gear tab: swap and compare', () => {
  it('lists what you wear, matched to the item database (looks are left out)', async () => {
    const { document, window, errors } = await gear({ character: char });
    const c = card(document, 'swap');
    expect(c).toBeTruthy();
    const worn = c.querySelector('.worn').textContent;
    expect(worn).toContain('Radiant Paladin Chestplate');
    expect(worn).toContain("Alchemist's Ring");
    expect(worn).not.toContain('Royal Crown');
    expect(errors).toEqual([]);
    window.close();
  });
  it('picking a slot, an item and a rarity shows every stat that changes', async () => {
    const { document, window } = await gear({ character: char });
    const c = card(document, 'swap');
    set(c.querySelector('select.slot'), 'chest'); await tick();
    set(card(document, 'swap').querySelector('input.item'), 'Radiant Paladin Chestplate'); await tick();
    set(card(document, 'swap').querySelector('select.rarity'), 'Common'); await tick();
    set(card(document, 'swap').querySelector('input.level'), '55'); await tick();
    const res = card(document, 'swap').querySelector('.swap-result').textContent;
    expect(res).toMatch(/Health/);
    expect(res).toMatch(/-100/);
    expect(res).toMatch(/Veteran \(skill\)/);
    window.close();
  });
  it('without an imported character it still works from an empty set of gear', async () => {
    const { document, window } = await gear({});
    const c = card(document, 'swap');
    expect(c.textContent).toMatch(/Import your character/i);
    set(c.querySelector('select.slot'), 'ring 2'); await tick();
    set(card(document, 'swap').querySelector('input.item'), "Alchemist's Ring"); await tick();
    expect(card(document, 'swap').querySelector('.swap-result').textContent).toMatch(/Health/);
    window.close();
  });
});

describe('Gear tab: nothing worn', () => {
  it('says so when the imported save has no armor on', async () => {
    const { document, window } = await gear({ character: { name: 'Yomama', level: 25, equipped: [] } });
    expect(card(document, 'swap').querySelector('.worn').textContent).toMatch(/Yomama has no armor/);
    window.close();
  });
});

describe('Gear tab: item database', () => {
  it('searches every item with stats (1,295 pages minus stat-less outfits and instruments) by name and shows stats with a link to the item page', async () => {
    const { document, window, c33 } = await gear({});
    const c = card(document, 'gear-db');
    expect(c.textContent).toMatch(/1,082/);
    const q = c.querySelector('input.search');
    q.value = 'radiant paladin'; q.dispatchEvent(new window.Event('input', { bubbles: true })); await tick(80);
    const rows = card(document, 'gear-db').querySelectorAll('.db-item');
    expect(rows.length).toBeGreaterThanOrEqual(5);
    const chestRow = [...rows].find((r) => /Radiant Paladin Chestplate/.test(r.textContent));
    expect(chestRow.textContent).toMatch(/Physical/);
    chestRow.querySelector('a.src').click(); await tick();
    expect(c33.calls).toContainEqual(['openExternal', 'https://www.enshrouded.tools/items/radiant-paladin-chestplate']);
    window.close();
  });
});

describe('Gear tab: item database is compact and at the bottom', () => {
  it('is the last card on the Gear tab', async () => {
    const { document, window } = await gear({});
    const cards = [...document.querySelectorAll('.card')];
    expect(cards[cards.length - 1].dataset.section).toBe('gear-db');
    window.close();
  });
  it('shows one table row per item, with the full stat line on hover, in a scrolling box', async () => {
    const { document, window } = await gear({});
    const c = card(document, 'gear-db');
    expect(c.querySelector('.db-scroll table.db-table')).toBeTruthy();
    const row = c.querySelector('tr.db-item');
    expect(row.querySelectorAll('td').length).toBe(6);   // name · rarity · type · class · level · stats
    expect(row.querySelector('td.stats').title.length).toBeGreaterThan(0);
    expect(row.querySelector('div')).toBeNull();          // no second line
    window.close();
  });
});
