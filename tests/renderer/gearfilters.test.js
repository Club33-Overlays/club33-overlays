import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');
const gear = require('../../packs/enshrouded/data/gear.json').items;
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe('Gear tab: All gear filters', () => {
  it('pick a type, then an effect; the list shows only matching items; chips remove the effect', async () => {
    const c33 = makeBridge();
    const { document, window } = await openPage('main.html', c33, '?tab=gear');
    await tick();
    const sec = () => document.querySelector('[data-section="all-gear"]');
    const set = (sel, v) => { const s = sec().querySelector(sel); s.value = v; s.dispatchEvent(new window.Event('change', { bubbles: true })); };
    set('select.type', 'Weapons|Staff');
    const names = () => [...sec().querySelectorAll('.gear-item[data-gear]')].map((e) => gear.find((g) => g.slug === e.dataset.gear));
    expect(names().length).toBeGreaterThan(20);
    expect(names().every((g) => g.type === 'Staff')).toBe(true);
    const eff = sec().querySelector('select.effect-add');
    expect([...eff.querySelectorAll('optgroup')].map((g) => g.label)).toContain('Damage');
    set('select.effect-add', 'Fire Damage');
    expect(sec().querySelector('.effect-chip').textContent).toContain('Fire Damage');
    const n1 = names().length;
    expect(names().every((g) => (g.perksByRarity || []).some((p) => /^Fire Damage/.test(p.name)) || Object.keys(g.base || {}).some((k) => /^Fire Damage/.test(k)))).toBe(true);
    expect(sec().querySelector('.gear-count').textContent).toContain(String(n1));
    sec().querySelector('.effect-chip button').click();
    expect(names().length).toBeGreaterThan(n1);
    sec().querySelector('button.clear-filters').click();
    expect(sec().querySelector('select.type').value).toBe('');
    window.close();
  });
});
