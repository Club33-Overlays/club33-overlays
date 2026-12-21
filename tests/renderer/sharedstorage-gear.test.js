import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');

const storage = (savedAt, itemName) => ({
  savedAt, bases: [{ name: 'Home 3', chestCount: 1 }], totalChests: 1, totalItems: 1, gearItems: 1,
  chests: [{ id: 'chest-home-3-huge-chest-1', base: 'Home 3', type: 'Huge Chest', isMagic: false, index: 1, label: 'Home 3 · Huge Chest #1', itemCount: 1,
    items: [{ slot: 1, id: '1c3559ec', name: itemName, count: 1, rarity: 'Common', level: 30, upgrades: { applied: 0, unlocked: 1 } }] }],
});
const serverState = (st) => ({ data: { server: { id: '193293f8', name: 'Club 33 Server' }, savedAt: st.savedAt, uploadedAt: st.savedAt, uploadedBy: 'Max3Gs', entries: 0, groupGoals: [], storage: st }, marks: null, host: null, follower: null, servers: [], hasKey: false, settings: {} });

async function gearTab(c33) {
  const page = await openPage('main.html', c33, '?tab=gear');
  await new Promise((r) => setTimeout(r, 200));
  return page;
}

describe('Gear tab base storage from the shared server', () => {
  it('shows shared server storage when no local world0.ksd is loaded', async () => {
    const c33 = makeBridge({ server: serverState(storage('2026-12-20T21:32:38.000Z', 'Radiant Paladin Gloves')) });
    const { document, window, errors } = await gearTab(c33);
    expect(errors).toEqual([]);
    const card = document.querySelector('[data-section="base-storage"]');
    expect(card).toBeTruthy();
    expect(card.textContent).toContain('Synced from Club 33 Server');
    expect(card.textContent).toContain('Radiant Paladin Gloves');
    expect(card.textContent).toContain('Pick world0.ksd');   // local file loading stays available
    window.close();
  });

  it('prefers the newer source and local on ties', async () => {
    const c33 = makeBridge({ server: serverState(storage('2026-12-20T22:00:00.000Z', 'Shared Gloves')) });
    await c33.setProgress('enshrouded', { worldStorage: storage('2026-12-20T21:00:00.000Z', 'Local Gloves') });
    let page = await gearTab(c33);
    let card = page.document.querySelector('[data-section="base-storage"]');
    expect(card.textContent).toContain('Synced from Club 33 Server');
    expect(card.textContent).toContain('Shared Gloves');
    page.window.close();

    const c33b = makeBridge({ server: serverState(storage('2026-12-20T21:00:00.000Z', 'Shared Gloves')) });
    await c33b.setProgress('enshrouded', { worldStorage: storage('2026-12-20T21:00:00.000Z', 'Local Gloves') });
    page = await gearTab(c33b);
    card = page.document.querySelector('[data-section="base-storage"]');
    expect(card.textContent).toContain('Local world0.ksd');
    expect(card.textContent).toContain('Local Gloves');
    page.window.close();
  });
});
