import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

const SAVES = [
  { path: 'C:\\Steam\\userdata\\1\\1203620\\remote\\character1.ksd', account: '1', file: 'character1.ksd', mtimeMs: Date.now() - 3600e3, name: 'Avaline', level: 15, error: null },
  { path: 'C:\\Steam\\userdata\\1\\1203620\\remote\\character0.ksd', account: '1', file: 'character0.ksd', mtimeMs: Date.now() - 86400e3 * 3, name: 'Yomama', level: 25, error: null },
];
const SUMMARY = { name: 'Avaline', level: 15, xp: 715, skills: 30, skillPoints: 32, mappedSkills: 30, gear: 11, itemKinds: 58, itemCount: 1202, warnings: [] };

describe('Import tab', () => {
  it('lists saves, previews one, and only applies after Apply is pressed', async () => {
    const c33 = makeBridge({ setup: { 'char-list': () => SAVES, 'char-preview': () => ({ ok: true, summary: SUMMARY }), 'char-apply': () => ({ ok: true, summary: SUMMARY }) } });
    const { document, window, errors } = await openPage('main.html', c33, '?tab=import');
    await tick();
    const rows = [...document.querySelectorAll('[data-save]')];
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining('Avaline'), expect.stringContaining('Yomama')]);
    expect(rows[0].textContent).toMatch(/Level 15/);
    rows[0].querySelector('button.preview').click(); await tick();
    expect(c33.calls).toContainEqual(['setup', 'char-preview', { path: SAVES[0].path }]);
    expect(c33.calls.some((c) => c[1] === 'char-apply')).toBe(false);
    const sum = document.querySelector('.import-summary').textContent;
    expect(sum).toMatch(/Level 15/); expect(sum).toMatch(/32 skill points/); expect(sum).toMatch(/58 kinds of items/);
    expect(sum).toMatch(/quest/i);   // says quests stay hand-tracked
    document.querySelector('button.apply-import').click(); await tick();
    expect(c33.calls).toContainEqual(['setup', 'char-apply', { path: SAVES[0].path }]);
    expect(document.querySelector('.import-done')).not.toBeNull();
    expect(errors).toEqual([]);
    window.close();
  });
  it('offers to rename a default "Main" profile to the character name', async () => {
    const c33 = makeBridge({ setup: { 'char-list': () => SAVES, 'char-preview': () => ({ ok: true, summary: SUMMARY }), 'char-apply': () => ({ ok: true, summary: SUMMARY }) } });
    const { document, window } = await openPage('main.html', c33, '?tab=import');
    await tick();
    document.querySelector('[data-save] button.preview').click(); await tick();
    const box = document.querySelector('input.rename-profile');
    expect(box.checked).toBe(true);
    document.querySelector('button.apply-import').click(); await tick(60);
    expect(c33.store.activeProfile().name).toBe('Avaline');
    window.close();
  });
  it('shows a plain message when no saves are found or a save cannot be read', async () => {
    const c33 = makeBridge({ setup: { 'char-list': () => [], 'char-preview': () => ({ ok: false, error: "Couldn't read this save (format changed after a game update?). Nothing was changed." }) } });
    const { document, window, errors } = await openPage('main.html', c33, '?tab=import');
    await tick();
    expect(document.querySelector('.import-empty').textContent).toMatch(/No Enshrouded character saves found/);
    expect(document.querySelector('button.pick-save')).not.toBeNull();
    expect(errors).toEqual([]);
    window.close();
  });
  it('the overlay has an Import button and shows the imported level', async () => {
    const c33 = makeBridge();
    c33.store.setProgress('enshrouded', { character: { name: 'Avaline', level: 15, xp: 715 } });
    const { document, window } = await openPage('overlay.html', c33, '?pack=enshrouded');
    expect(document.getElementById('prof').textContent).toMatch(/Lv 15/);
    document.getElementById('import').click();
    expect(c33.calls).toContainEqual(['openMain', 'import', undefined]);
    window.close();
  });
});

describe('several characters', () => {
  const setup = { 'char-list': () => SAVES, 'char-preview': () => ({ ok: true, summary: SUMMARY }), 'char-apply': () => ({ ok: true, summary: SUMMARY }) };
  it('each save can become its own character in one press, and the app switches to it', async () => {
    const c33 = makeBridge({ setup });
    c33.store.setProgress('enshrouded', { saveFile: SAVES[0].path, character: { name: 'Avaline', level: 15 } });
    c33.store.renameProfile(c33.store.activeProfile().id, 'Avaline');
    const { document, window } = await openPage('main.html', c33, '?tab=import');
    await tick();
    const rows = [...document.querySelectorAll('[data-save]')];
    expect(rows[0].textContent).toMatch(/Avaline/);
    expect(rows[0].querySelector('button.as-new')).toBeNull();          // already a character here
    rows[1].querySelector('button.as-new').click(); await tick(80);
    expect(c33.store.profiles().map((p) => p.name)).toEqual(['Avaline', 'Yomama']);
    expect(c33.store.activeProfile().name).toBe('Yomama');
    expect(c33.calls).toContainEqual(['setup', 'char-apply', { path: SAVES[1].path }]);
    window.close();
  });
  it('a save linked to another character switches to it and updates it', async () => {
    const c33 = makeBridge({ setup });
    const main = c33.store.activeProfile();
    const y = c33.store.addProfile('Yomama');
    c33.store.setActiveProfile(y.id); c33.store.setProgress('enshrouded', { saveFile: SAVES[1].path }); c33.store.setActiveProfile(main.id);
    const { document, window } = await openPage('main.html', c33, '?tab=import');
    await tick();
    document.querySelectorAll('[data-save]')[1].querySelector('button.switch-update').click(); await tick(80);
    expect(c33.store.activeProfile().id).toBe(y.id);
    expect(c33.calls).toContainEqual(['setup', 'char-apply', { path: SAVES[1].path }]);
    window.close();
  });
  it('Your characters: switch, rename, delete (asks twice), with level and linked save', async () => {
    const c33 = makeBridge({ setup });
    c33.store.setProgress('enshrouded', { saveFile: SAVES[0].path, character: { name: 'Avaline', level: 15 } });
    const alt = c33.store.addProfile('Alt');
    const { document, window } = await openPage('main.html', c33, '?tab=import');
    await tick();
    const card = () => document.querySelector('.characters');
    expect(card().querySelector(`[data-profile="${c33.store.profiles()[0].id}"]`).textContent).toMatch(/Level 15.*character1\.ksd/);
    card().querySelector(`[data-profile="${alt.id}"] button.switch`).click(); await tick(60);
    expect(c33.store.activeProfile().id).toBe(alt.id);
    const row = () => card().querySelector(`[data-profile="${alt.id}"]`);
    row().querySelector('input.rename').value = 'Battlemage alt';
    row().querySelector('input.rename').dispatchEvent(new window.Event('change', { bubbles: true })); await tick(60);
    expect(c33.store.profiles()[1].name).toBe('Battlemage alt');
    row().querySelector('button.delete').click(); await tick();
    expect(c33.store.profiles()).toHaveLength(2);
    expect(row().querySelector('button.delete').textContent).toMatch(/sure/i);
    row().querySelector('button.delete').click(); await tick(60);
    expect(c33.store.profiles()).toHaveLength(1);
    window.close();
  });
  it('importing links the save to the character', async () => {
    const c33 = makeBridge({ setup });
    const { document, window } = await openPage('main.html', c33, '?tab=import');
    await tick();
    document.querySelector('[data-save] button.preview').click(); await tick();
    document.querySelector('button.apply-import').click(); await tick(60);
    expect(c33.store.progress('enshrouded').saveFile).toBe(SAVES[0].path);
    window.close();
  });
});
