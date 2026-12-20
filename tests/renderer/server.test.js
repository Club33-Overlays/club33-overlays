import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const recipes = require('../../packs/enshrouded/data/recipes.json');

const SERVER = {
  data: { server: { id: '3ad85aea', name: "Zac's Server" }, savedAt: '2026-12-20T19:00:00.000Z', uploadedAt: '2026-12-20T19:01:00.000Z', uploadedBy: 'Zac', entries: 94 },
  marks: { blocks: { 'block-hollowhallsblock': true }, recipes: { [recipes[2].id]: 'crafted' } },
  host: null, follower: { at: '2026-12-20T19:02:00.000Z' }, servers: ['3ad85aea'], hasKey: false, settings: { follow: null, host: { enabled: false, folder: null } },
};

describe('server progress on the pages', () => {
  it('Import tab shows which server you follow and when it last changed', async () => {
    const c33 = makeBridge({ server: SERVER, setup: { 'server-status': () => SERVER, 'char-list': () => [] } });
    const { document, window, errors } = await openPage('main.html', c33, '?tab=import');
    await tick();
    const card = document.querySelector('.server-card');
    expect(card.textContent).toContain("Zac's Server");
    expect(card.textContent).toMatch(/every 5 minutes/);
    expect(card.querySelector('input.host-enabled').checked).toBe(false);
    expect(errors).toEqual([]);
    window.close();
  });
  it('host setup: turning hosting on, saving a key (never shown back) and picking the folder go to the app', async () => {
    const st = { ...SERVER, settings: { follow: null, host: { enabled: true, folder: null } }, host: { ok: false, error: 'no upload key set' } };
    const c33 = makeBridge({ server: st, setup: { 'server-status': () => st, 'char-list': () => [], 'server-key': () => ({ ...st, hasKey: true }), 'server-host': () => st } });
    const { document, window } = await openPage('main.html', c33, '?tab=import');
    await tick();
    const card = document.querySelector('.server-card');
    expect(card.textContent).toMatch(/no upload key set/);
    const key = card.querySelector('input.host-key');
    expect(key.type).toBe('password');
    key.value = 'github_pat_ABCDEFGHIJKLMNOPQRSTUVWXYZ012345'; card.querySelector('button.save-key').click(); await tick();
    expect(c33.calls).toContainEqual(['setup', 'server-key', 'github_pat_ABCDEFGHIJKLMNOPQRSTUVWXYZ012345']);
    expect(document.querySelector('.server-card input.host-key').value).toBe('');
    expect(document.querySelector('.server-card').textContent).not.toContain('github_pat_');
    window.close();
  });
  it('blocks and recipes found on the server count as yours, labelled "on the server"', async () => {
    const c33 = makeBridge({ server: SERVER });
    const { document, window } = await openPage('main.html', c33, '?tab=recipes');
    await tick();
    expect(document.querySelector(`[data-recipe="${recipes[2].id}"]`).textContent).toMatch(/on the server/i);
    [...document.querySelectorAll('.view-switch button')].find((b) => b.textContent === 'Building blocks').click(); await tick();
    const row = document.querySelector('[data-block="block-hollowhallsblock"]');
    expect(row.querySelector('input.block-have').checked).toBe(true);
    expect(row.textContent).toMatch(/on the server/i);
    window.close();
  });
});
