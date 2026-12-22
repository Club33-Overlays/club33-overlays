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
    expect(document.querySelector('.bar .mark').textContent).toBe('33');   // the brand mark can't be cut off like a long title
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
    expect(tabs).toEqual(['Quests', 'Recipes', 'Farming', 'World', 'Bestiary', 'Gear', 'Builds', 'Import', 'Hotkeys', 'About']);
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
  it('quests tab lists all 170 quests', async () => {
    const c33 = makeBridge();
    const { document, window } = await openPage('main.html', c33);
    expect(document.querySelectorAll('[data-quest]').length).toBe(170);
    window.close();
  });
});

describe('automatic updates', () => {
  const tick = () => new Promise((r) => setTimeout(r, 30));
  const ready = { status: 'ready', version: '0.3.1', failure: null };
  it('overlay: a downloaded update offers Restart, and clicking it installs', async () => {
    const c33 = makeBridge({ update: ready, setup: { 'download-update': () => ({ mode: 'auto' }) } });
    const { document, window } = await openPage('overlay.html', c33, '?pack=enshrouded');
    expect(document.querySelector('.update-banner').textContent).toContain('0.3.1');
    const btn = document.querySelector('.update-banner button');
    expect(btn.textContent).toMatch(/Restart/);
    btn.click(); await tick();
    expect(c33.calls).toContainEqual(['setup', 'download-update', undefined]);
    c33.emit({ type: 'update', status: 'restarting', version: '0.3.1' }); await tick();
    expect(document.querySelector('.update-banner').textContent).toMatch(/Restarting/);
    window.close();
  });
  it('overlay: downloading shows progress live, with no button to press', async () => {
    const c33 = makeBridge();
    const { document, window } = await openPage('overlay.html', c33, '?pack=enshrouded');
    expect(document.querySelector('.update-banner')).toBeNull();
    c33.emit({ type: 'update', status: 'downloading', version: '0.3.1', pct: 42 }); await tick();
    expect(document.querySelector('.update-banner').textContent).toContain('42%');
    expect(document.querySelector('.update-banner button')).toBeNull();
    c33.emit({ type: 'update', status: 'ready', version: '0.3.1' }); await tick();
    expect(document.querySelector('.update-banner button').textContent).toMatch(/Restart/);
    window.close();
  });
  it('main window: Restart button, no zip or manual steps anywhere', async () => {
    const c33 = makeBridge({ update: ready, setup: { 'download-update': () => ({ mode: 'auto' }) } });
    const { document, window } = await openPage('main.html', c33);
    const btn = document.querySelector('button.update-btn');
    expect(btn.textContent).toMatch(/Restart to update to 0\.3\.1/);
    btn.click(); await tick();
    expect(c33.calls).toContainEqual(['setup', 'download-update', undefined]);
    expect(document.body.textContent).not.toMatch(/Extract|zip/i);
    window.close();
  });
  it('main window: a failed update says so and offers the report and dismiss', async () => {
    const failure = { from: '0.3.0', to: '0.3.1', stage: 'startup', error: 'boom', rolledBackTo: '0.3.0' };
    const c33 = makeBridge({ update: { status: 'idle', version: null, failure }, setup: { 'update-report': () => ({ saved: true, path: 'C:/x.md' }) } });
    const { document, window } = await openPage('main.html', c33);
    const box = document.querySelector('.update-failed');
    expect(box.textContent).toMatch(/0\.3\.1/);
    expect(box.textContent).toMatch(/0\.3\.0/);
    const [report, dismiss] = box.querySelectorAll('button');
    expect(report.textContent).toMatch(/report/i);
    report.click(); await tick();
    expect(c33.calls).toContainEqual(['setup', 'update-report', undefined]);
    expect(box.textContent).toContain('C:/x.md');
    dismiss.click(); await tick();
    expect(c33.calls).toContainEqual(['setup', 'update-dismiss', undefined]);
    expect(document.querySelector('.update-failed')).toBeNull();
    window.close();
  });
  it('main window: a failure reported live appears without reopening', async () => {
    const c33 = makeBridge();
    const { document, window } = await openPage('main.html', c33);
    expect(document.querySelector('.update-failed')).toBeNull();
    c33.emit({ type: 'update', status: 'failed', failure: { from: '0.3.0', to: '0.3.1', stage: 'install', error: 'x' } }); await tick();
    expect(document.querySelector('.update-failed').textContent).toMatch(/0\.3\.1/);
    window.close();
  });
});

describe('no page ever shows "null" or "undefined"', () => {
  it('every tab of the main window, with and without a character, prints no stray values', async () => {
    for (const progress of [{}, { character: { name: 'Avaline', level: 15, skills: [], items: [], equipped: [{ slot: 'shield', name: 'Ethereal Plane', rarity: 'Rare', level: 21 }] } }]) {
      const c33 = makeBridge();
      await c33.setProgress('enshrouded', progress);
      const { document, window } = await openPage('main.html', c33);
      for (const b of document.querySelectorAll('#tabs button')) {
        b.click(); await new Promise((r) => setTimeout(r, 80));
        const text = document.getElementById('content').textContent;
        expect(text, `tab ${b.textContent}`).not.toMatch(/\bnull\b|\bundefined\b|NaN|\[object Object\]/);
      }
      window.close();
    }
  });
});

describe('clear() + append: empty slots never become text', () => {
  it('drops null, undefined and false, keeps text and elements', async () => {
    const { window } = await openPage('main.html', makeBridge());
    const el = window.document.createElement('div');
    window.C33.clear(el).append(null, 'a', undefined, false, window.document.createElement('b'), 'c');
    expect(el.textContent).toBe('ac');
    expect(el.querySelector('b')).toBeTruthy();
    window.close();
  });
});

describe('About tab', () => {
  it('credits every source the app uses now, and says it is unofficial', async () => {
    const { document, window } = await openPage('main.html', makeBridge(), '?tab=about');
    await new Promise((r) => setTimeout(r, 80));
    const t = document.getElementById('content').textContent;
    for (const s of ['enshrouded.tools', 'wikily.gg', 'metabot.gg', 'Enshrouded Wiki', 'Embervale Codex', 'Keen Games']) expect(t).toContain(s);
    expect(t).toMatch(/unofficial fan tool/i);
    expect(t).not.toMatch(/Skill tree \(1\.0\): allthings\.how/);
    window.close();
  });
});

describe('shared place spots in the app', () => {
  const { makeBridge, openPage } = require('./fakeBridge');
  it('a spot players shared fills in a place with no published position, and Save spot reaches the app', async () => {
    const world = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../../packs/enshrouded/data/world.json'), 'utf8'));
    const unknown = world.places.find((p) => typeof p.u !== 'number');
    const other = world.places.filter((p) => typeof p.u !== 'number')[1];
    const c33 = makeBridge({ spots: { [unknown.id]: { name: unknown.name, u: 0.4, v: 0.6, by: 'Zac', at: 't' } } });
    const { document, window } = await openPage('main.html', c33, '?tab=world');
    await new Promise((r) => setTimeout(r, 50));
    document.querySelector('button.view-places').click();
    const q = document.querySelector('input.place-q');
    q.value = unknown.name; q.dispatchEvent(new window.Event('input', { bubbles: true }));
    const card = document.querySelector(`[data-place="${unknown.id}"]`);
    expect(card.querySelector('button.nav-go')).not.toBeNull();
    expect(card.textContent).toMatch(/added by Zac/);
    q.value = other.name; q.dispatchEvent(new window.Event('input', { bubbles: true }));
    const c2 = document.querySelector(`[data-place="${other.id}"]`);
    c2.querySelector('input.spot-xz').value = '1000, 2000';
    c2.querySelector('button.spot-save').click();
    await new Promise((r) => setTimeout(r, 20));
    expect(c33.calls.find((c) => c[0] === 'saveSpot')[1]).toMatchObject({ id: other.id, u: 1000 / 10240 });
    window.close();
  });
});

describe('the Embervale map that ships with the app', () => {
  const { makeBridge, openPage } = require('./fakeBridge');
  it('is under the pins when the player has not picked their own picture, credited', async () => {
    const fs = require('fs'), path = require('path');
    expect(fs.existsSync(path.join(__dirname, '../../packs/enshrouded/assets/embervale-map.png'))).toBe(true);
    const c33 = makeBridge();
    c33.mapPicture = { get: async () => null };
    const { document, window } = await openPage('main.html', c33, '?tab=world');
    await new Promise((r) => setTimeout(r, 80));
    const img = document.querySelector('svg.world-map image.map-picture');
    expect(img).not.toBeNull();
    expect(img.getAttribute('href')).toContain('packs/enshrouded/assets/embervale-map.png');
    expect([img.getAttribute('width'), img.getAttribute('height')]).toEqual(['1000', '1000']);
    expect(document.querySelector('.mappic-credit').textContent).toMatch(/Keen Games/);
    expect(document.querySelector('button.mappic-pick')).not.toBeNull();     // can still use their own
    window.close();
  });
});
