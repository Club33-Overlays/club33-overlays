import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');
const tree = require('../../packs/enshrouded/data/tree.json');
const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const set = (el, v) => { el.value = v; el.dispatchEvent(new el.ownerDocument.defaultView.Event('change', { bubbles: true })); };
const typeIn = (el, v) => { el.value = v; el.dispatchEvent(new el.ownerDocument.defaultView.Event('input', { bubbles: true })); };
async function tab(name, progress = {}) {
  const c33 = makeBridge();
  await c33.setProgress('enshrouded', progress);
  const page = await openPage('main.html', c33, `?tab=${name}`);
  await tick();
  return { c33, ...page };
}
const card = (doc) => doc.querySelector('.item-card');
const char = { name: 'Avaline', level: 15, skills: [], items: [], equipped: [
  { slot: 'backpack', name: 'Large Backpack', rarity: 'Common' },
  { slot: 'glider', name: 'Ghost Glider', rarity: 'Legendary' },
  { slot: 'shield', name: 'Ethereal Plane', rarity: 'Rare', level: 21 },
] };

describe('Gear tab: All gear (the whole catalog, clickable)', () => {
  it('lists every catalog item, filters by category and name, and every tile opens its card', async () => {
    const { document, window, errors } = await tab('gear');
    const sec = document.querySelector('[data-section="all-gear"]');
    expect(sec.querySelector('h3').textContent).toMatch(/1,292/);
    expect(sec.textContent).not.toMatch(/null|undefined/);
    set(sec.querySelector('select.type'), 'Tools and gear|Backpacks'); await tick();
    typeIn(sec.querySelector('input.search'), 'large backpack'); await tick();
    const tile = sec.querySelector('[data-gear="large-backpack"]');
    expect(tile).toBeTruthy();
    expect(sec.querySelector('[data-gear="large-backpack-outdated"]')).toBeNull();   // old copies hidden
    tile.click(); await tick();
    expect(card(document).textContent).toContain('Slots');
    expect(card(document).textContent).toContain('32');
    expect(errors).toEqual([]);
    window.close();
  });
});

describe('character screen: every tile with an item opens a card', () => {
  it('tools and gear (backpack, glider) open their catalog card', async () => {
    const { document, window } = await tab('gear', { character: char });
    document.querySelector('.slot[data-slot="glider"]').click(); await tick();
    expect(card(document).querySelector('.ic-name').textContent).toContain('Ghost Glider');
    expect(card(document).textContent).toContain('Stamina per Second');
    window.close();
  });
  it('an item no 1.0 list has still opens a card from what the save says, marked not published', async () => {
    const { document, window } = await tab('gear', { character: char });
    document.querySelector('.slot[data-slot="shield"]').click(); await tick();
    const c = card(document);
    expect(c).toBeTruthy();
    expect(c.querySelector('.ic-name').textContent).toContain('Ethereal Plane');
    expect(c.textContent).toContain('21');
    expect(c.querySelector('.ic-missing').textContent).toMatch(/not in the item lists/i);
    window.close();
  });
});

describe('Gear tab character sheet: skills from a build or the save', () => {
  const ENTRY = tree.edges.map(([a, b]) => (tree.roots.includes(a) ? b : tree.roots.includes(b) ? a : null))
    .find((id) => id && tree.nodes.find((n) => n.id === id).kind === 'attribute');
  const attr = tree.nodes.find((n) => n.id === ENTRY).name;
  const v = (doc) => +doc.querySelector(`[data-section="sheet"] [data-stat="attr-${attr}"] .v`).textContent;
  const progress = { character: char, flameLevel: 1, builds: [{ id: 'b1', name: 'My build', nodes: [], gear: [], tree: { [ENTRY]: 1 } }], activeBuildId: 'b1' };
  it('uses the active build’s tree when it has points, and says so', async () => {
    const { document, window } = await tab('gear', progress);
    const pick = document.querySelector('[data-section="sheet"] select.skills-from');
    expect(pick.value).toBe('build:b1');
    expect(v(document)).toBe(1);   // Flame 1 adds nothing; 1 point from the build
    set(pick, 'save'); await tick(80);
    expect(v(document)).toBe(0);   // the imported character has no points
    window.close();
  });
});
