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
    expect(tabs).toEqual(['Quests', 'Recipes', 'Farming', 'Gear', 'Builds', 'Hotkeys', 'About']);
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
