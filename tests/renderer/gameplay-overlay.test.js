import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');

const tick = () => new Promise((r) => setTimeout(r, 40));

describe('overlay.html bonus fixes & Feature 3 (opacity + compact HUD)', () => {
  it('includes img-src data: in CSP and loads icons.js + farming.js cleanly', async () => {
    const c33 = makeBridge();
    const { document, window, errors } = await openPage('overlay.html', c33, '?pack=enshrouded');
    expect(errors).toEqual([]);
    const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("img-src 'self' data:");
    expect(window.C33Tools.icons).toBeTruthy();
    expect(window.C33Tools.farming).toBeTruthy();
    window.close();
  });

  it('persists opacity slider and compact HUD mode across restarts', async () => {
    const c33 = makeBridge({
      settings: { overlay: { enshrouded: { panels: ['chasing', 'nextQuest', 'flame', 'search'] } } },
    });
    const p1 = await openPage('overlay.html', c33, '?pack=enshrouded');
    const slider = p1.document.getElementById('opacity');
    const compactBtn = p1.document.getElementById('compact');
    expect(p1.document.querySelectorAll('[data-panel]').length).toBe(4);

    // Adjust opacity
    slider.value = '65';
    slider.dispatchEvent(new p1.window.Event('input'));
    expect(p1.document.getElementById('ov').style.opacity).toBe('0.65');
    slider.dispatchEvent(new p1.window.Event('change'));
    await tick();
    expect(c33.store.get().overlay.enshrouded.opacity).toBe(0.65);

    // Toggle compact HUD mode
    compactBtn.click();
    await tick();
    expect(p1.document.getElementById('ov').classList.contains('compact')).toBe(true);
    expect([...p1.document.querySelectorAll('[data-panel]')].map((e) => e.dataset.panel)).toEqual(['chasing', 'nextQuest']);
    expect(c33.store.get().overlay.enshrouded.compact).toBe(true);
    p1.window.close();

    // Reopen overlay with the same store -> restores opacity & compact HUD
    const p2 = await openPage('overlay.html', c33, '?pack=enshrouded');
    expect(p2.document.getElementById('ov').style.opacity).toBe('0.65');
    expect(p2.document.getElementById('opacity').value).toBe('65');
    expect(p2.document.getElementById('ov').classList.contains('compact')).toBe(true);
    expect([...p2.document.querySelectorAll('[data-panel]')].map((e) => e.dataset.panel)).toEqual(['chasing', 'nextQuest']);
    p2.window.close();
  });
});

describe('Feature 5: Server Card group goals UI in main window', () => {
  it('shows read-only goals without key, and add/remove controls with key', async () => {
    let srvState = {
      hasKey: false,
      servers: ['193293f8'],
      settings: { follow: '193293f8', host: { enabled: false } },
      data: {
        server: { id: '193293f8', name: 'Club 33' },
        savedAt: '2026-12-20T19:00:00.000Z',
        uploadedAt: '2026-12-20T19:05:00.000Z',
        uploadedBy: 'Zac',
        entries: 10,
        groupGoals: [{ id: 'g-1', kind: 'material', name: 'Spark', qty: 20, addedBy: 'Zac', addedAt: '2026-12-20T19:00:00Z' }],
      },
      marks: { blocks: {}, recipes: {} },
    };

    const c33Ro = makeBridge({ server: srvState, setup: { 'server-status': () => srvState } });
    const pRo = await openPage('main.html', c33Ro, '?tab=import');
    expect(pRo.document.querySelector('.server-goals-box').textContent).toContain('20 × Spark');
    expect(pRo.document.querySelector('.server-goals-box').textContent).toContain('Read-only');
    expect(pRo.document.querySelector('.server-goal-add')).toBeNull();
    pRo.window.close();

    // Now with write key
    srvState = { ...srvState, hasKey: true };
    const c33Rw = makeBridge({
      server: srvState,
      setup: {
        'server-status': () => srvState,
        'server-goal-add': (g) => {
          srvState = { ...srvState, data: { ...srvState.data, groupGoals: [...srvState.data.groupGoals, { id: 'g-2', ...g, addedBy: 'Zac' }] } };
          return srvState;
        },
        'server-goal-remove': (id) => {
          srvState = { ...srvState, data: { ...srvState.data, groupGoals: srvState.data.groupGoals.filter((x) => x.id !== id) } };
          return srvState;
        },
      },
    });
    const pRw = await openPage('main.html', c33Rw, '?tab=import');
    pRw.document.querySelector('.server-goal-name').value = 'Iron Ore';
    pRw.document.querySelector('.server-goal-qty').value = '30';
    pRw.document.querySelector('.server-goal-add').click();
    await tick();
    expect(pRw.document.querySelector('.server-goals-list').textContent).toContain('30 × Iron Ore');
    pRw.document.querySelector('.server-goal-remove').click();
    await tick();
    expect(pRw.document.querySelector('.server-goals-list').textContent).not.toContain('20 × Spark');
    pRw.window.close();
  });
});
