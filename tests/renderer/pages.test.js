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

describe('update button (alpha manual updates)', () => {
  const update = { version: '0.1.1', url: 'https://github.com/x/y/releases/download/v0.1.1/a.zip', page: 'https://github.com/x/y/releases/tag/v0.1.1', notes: 'Fixes' };
  it('overlay shows an Update button when a newer version is out, and it opens the download', async () => {
    const c33 = makeBridge({ update });
    const { document, window } = await openPage('overlay.html', c33, '?pack=enshrouded');
    const btn = document.querySelector('.update-banner button');
    expect(document.querySelector('.update-banner').textContent).toContain('0.1.1');
    btn.click();
    expect(c33.calls).toContainEqual(['setup', 'download-update', undefined]);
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
