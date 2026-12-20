import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');

describe('overlay page (real data)', () => {
  it('loads without errors and shows the default panels', async () => {
    const c33 = makeBridge();
    const { document, errors, window } = await openPage('overlay.html', c33, '?pack=enshrouded');
    expect(errors).toEqual([]);
    const ids = [...document.querySelectorAll('[data-panel]')].map((e) => e.dataset.panel);
    expect(ids).toEqual(['chasing', 'nextQuest', 'search']);
    expect(document.getElementById('prof').textContent).toContain('Main');
    document.getElementById('lock').click();
    expect(c33.calls).toContainEqual(['overlay', 'lock']);
    window.close();
  });
});

describe('main window page (real data)', () => {
  it('loads every tab without errors', async () => {
    const c33 = makeBridge();
    const { document, errors, window } = await openPage('main.html', c33);
    expect(errors).toEqual([]);
    const tabs = [...document.querySelectorAll('#tabs button')].map((b) => b.textContent);
    expect(tabs).toEqual(['Quests', 'Recipes', 'Farming', 'Gear', 'Builds', 'Import', 'Hotkeys', 'About']);
    for (const b of document.querySelectorAll('#tabs button')) {
      const label = b.textContent;
      [...document.querySelectorAll('#tabs button')].find((x) => x.textContent === label).click();
      await new Promise((r) => setTimeout(r, 20));
      expect(document.getElementById('content').children.length).toBeGreaterThan(0);
    }
    expect(document.querySelectorAll('#content').length).toBe(1);
    expect(errors).toEqual([]);
    window.close();
  });
  it('quests tab lists all 159 Codex quests', async () => {
    const c33 = makeBridge();
    const { document, window } = await openPage('main.html', c33);
    expect(document.querySelectorAll('[data-quest]').length).toBe(159);
    window.close();
  });
});

describe('one-click update', () => {
  const update = { version: '0.1.2', url: 'https://github.com/x/y/releases/download/v0.1.2/a-win-x64.zip', page: 'https://github.com/x/y/releases/tag/v0.1.2', notes: 'Fixes', zip: true, sha256: 'a'.repeat(64) };
  const tick = () => new Promise((r) => setTimeout(r, 30));
  it('overlay: Update now starts it and shows progress, installing and restarting', async () => {
    const c33 = makeBridge({ update, setup: { 'download-update': () => ({ mode: 'auto' }) } });
    const { document, window, errors } = await openPage('overlay.html', c33, '?pack=enshrouded');
    const btn = document.querySelector('.update-banner button');
    expect(btn.textContent).toBe('Update now');
    btn.click(); await tick();
    expect(c33.calls).toContainEqual(['setup', 'download-update', undefined]);
    expect(c33.calls.some((c) => c[0] === 'openMain')).toBe(false);   // nothing else for the player to do
    c33.emit({ type: 'update', status: 'downloading', pct: 42, update }); await tick();
    expect(document.querySelector('.update-banner').textContent).toContain('42%');
    c33.emit({ type: 'update', status: 'restarting', update }); await tick();
    expect(document.querySelector('.update-banner').textContent).toMatch(/Restarting/);
    expect(errors).toEqual([]);
    window.close();
  });
  it('overlay: a failed update says so and offers to try again', async () => {
    const c33 = makeBridge({ update, setup: { 'download-update': () => ({ mode: 'auto' }) } });
    const { document, window } = await openPage('overlay.html', c33, '?pack=enshrouded');
    document.querySelector('.update-banner button').click(); await tick();
    c33.emit({ type: 'update', status: 'error', message: 'download checksum does not match; not installing', update }); await tick();
    expect(document.querySelector('.update-banner').textContent).toMatch(/checksum/);
    expect(document.querySelector('.update-banner button').textContent).toMatch(/Try again/);
    window.close();
  });
  it('main window: one-click mode shows progress instead of manual steps', async () => {
    const c33 = makeBridge({ update, setup: { 'download-update': () => ({ mode: 'auto' }) } });
    const { document, window } = await openPage('main.html', c33);
    document.querySelector('button.update-btn').click(); await tick();
    c33.emit({ type: 'update', status: 'installing', update }); await tick();
    const t = document.getElementById('content').textContent;
    expect(t).toMatch(/Installing/);
    expect(t).not.toContain('Extract');
    window.close();
  });
});

describe('update button (manual fallback)', () => {
  const update = { version: '0.1.1', url: 'https://github.com/x/y/releases/download/v0.1.1/a.zip', page: 'https://github.com/x/y/releases/tag/v0.1.1', notes: 'Fixes' };
  it('overlay shows an Update button when a newer version is out, and it opens the download', async () => {
    const c33 = makeBridge({ update });
    const { document, window } = await openPage('overlay.html', c33, '?pack=enshrouded');
    const btn = document.querySelector('.update-banner button');
    expect(document.querySelector('.update-banner').textContent).toContain('0.1.1');
    btn.click();
    expect(c33.calls).toContainEqual(['setup', 'download-update', undefined]);
    await new Promise((r) => setTimeout(r, 30));   // let the click finish before closing the page
    window.close();
  });
  it('main window shows the Update button and steps after clicking', async () => {
    const c33 = makeBridge({ update });
    const { document, window } = await openPage('main.html', c33);
    const btn = document.querySelector('button.update-btn');
    expect(btn.textContent).toContain('0.1.1');
    btn.click(); await new Promise((r) => setTimeout(r, 30));
    expect(c33.calls).toContainEqual(['setup', 'download-update', undefined]);
    expect(document.getElementById('content').textContent).toContain('Extract');
    window.close();
  });
  it('no banner when up to date', async () => {
    const c33 = makeBridge();
    const { document, window } = await openPage('overlay.html', c33, '?pack=enshrouded');
    expect(document.querySelector('.update-banner')).toBeNull();
    window.close();
  });
  it('banner appears live when an update event arrives', async () => {
    const c33 = makeBridge();
    const { document, window } = await openPage('overlay.html', c33, '?pack=enshrouded');
    c33.emit({ type: 'update', status: 'available', update });
    await new Promise((r) => setTimeout(r, 30));
    expect(document.querySelector('.update-banner').textContent).toContain('0.1.1');
    window.close();
  });
});
