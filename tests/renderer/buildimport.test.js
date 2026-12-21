import { describe, it, expect } from 'vitest';
const fs = require('fs');
const path = require('path');
const { makeBridge, openPage } = require('./fakeBridge.js');
const L = require('../../packs/enshrouded/logic/linkimport.js');
const tree = require('../../packs/enshrouded/data/tree.json');
const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const GUIDE = 'https://example.com/sample-battlemage';
const guideHtml = () => fs.readFileSync(path.join(__dirname, '../fixtures/pages/guide-sample.html'), 'utf8').replace(/<p>Plan it yourself.*?<\/p>/, '');

async function builds(progress = {}, pages = {}) {
  const c33 = makeBridge({ pages });
  await c33.setProgress('enshrouded', progress);
  const page = await openPage('main.html', c33, '?tab=builds');
  await tick();
  return { c33, ...page };
}
const card = (doc) => doc.querySelector('[data-section="link-import"]');
async function read(doc, url) {
  const c = card(doc); c.querySelector('input.link').value = url;
  c.querySelector('button.read').click(); await tick(120);
  return card(doc);
}

describe('Builds tab: import from a link', () => {
  it('an enshrouded.tools skill tree link comes in exactly, without opening the page', async () => {
    const alloc = L.pathTo(tree, {}, ['Wand Specialization']).alloc;
    const { document, window, c33 } = await builds();
    const c = await read(document, `https://www.enshrouded.tools/skill-tree#t=${L.encodeToolsTree(tree, alloc)}`);
    expect(c.querySelector('.li-preview').textContent).toMatch(/exact/i);
    expect(c33.calls.some(([k]) => k === 'readPage')).toBe(false);
    c.querySelector('button.add').click(); await tick(120);
    const p = await c33.getProgress('enshrouded');
    const b = p.builds.find((x) => x.id === p.activeBuildId);
    expect(b.tree).toEqual(alloc);
    expect(b.treeEstimated).toEqual([]);
    expect(b.source.url).toMatch(/enshrouded\.tools/);
    window.close();
  });

  it('a guide page is read in the app, previewed, and added with its loadout, notes and source', async () => {
    const { document, window, c33 } = await builds({}, { [GUIDE]: guideHtml() });
    const c = await read(document, GUIDE);
    expect(c33.calls).toContainEqual(['readPage', GUIDE]);
    const pv = c.querySelector('.li-preview');
    expect(pv.textContent).toContain('Sample Author');
    expect(pv.textContent).toContain('2026-11-19');
    expect(pv.textContent).toMatch(/skill order table/);
    expect(pv.querySelector('.li-missed').textContent).toContain('Made Up Skill');
    expect(pv.querySelector('[data-gear="candlelight-wand"]')).toBeTruthy();
    expect(pv.textContent).toContain('Gem of Burning');
    expect(pv.querySelector('[data-gear="candlelight-wand"]').textContent).toMatch(/top rarity assumed/);
    c.querySelector('button.add').click(); await tick(150);
    const p = await c33.getProgress('enshrouded');
    const b = p.builds.find((x) => x.id === p.activeBuildId);
    expect(b.name).toBe('Sample Battlemage Build (1.0)');
    expect(b.loadout.map((x) => x.slot)).toContain('wand');
    expect(b.notes.length).toBeGreaterThan(2);
    expect(b.treeEstimated.length).toBeGreaterThan(0);
    expect(b.importNotes.missed).toContain('Made Up Skill');
    // the build view shows the guide's notes and the loadout
    const notes = document.querySelector('[data-section="build-notes"]');
    expect(notes.textContent).toContain('Sample Author');
    expect(notes.textContent).toContain('TLDR Build');
    expect(notes.querySelector('a.src')).toBeTruthy();
    expect(document.querySelector('[data-section="loadout"] [data-gear="candlelight-wand"] .item-icon')).toBeTruthy();
    expect(document.querySelector('select.add-gear')).toBeNull();   // the old Codex picker doesn't sit beside a loadout
    await tick(80);
    const tc = document.querySelector('.tree-card').textContent;
    expect(tc).toMatch(/placed by area or along the cheapest path/);
    expect(tc).not.toMatch(/the save says/);
    window.close();
  });

  it('the build’s character sheet uses its loadout: worn armor counts and the weapon is in hand', async () => {
    const { document, window } = await builds({}, { [GUIDE]: guideHtml() });
    const c = await read(document, GUIDE);
    c.querySelector('button.add').click(); await tick(150);
    const sheet = document.querySelector('[data-section="sheet"]');
    expect(+sheet.querySelector('[data-stat="armor-physical"] .v').textContent).toBeGreaterThan(0);
    expect(sheet.querySelector('input.weapon').value).toBe('Torchlight Staff');
    expect([...sheet.querySelectorAll('.loadout-weapons button')].map((b) => b.textContent)).toEqual(['Torchlight Staff', 'Candlelight Wand']);
    window.close();
  });

  it('a page with several builds lets you pick one', async () => {
    const list = '<html><body><main><h1>All builds</h1><h2>Battlemage</h2><p>Wand.</p><a href="https://metabot.gg/en/enshrouded/skill-tree?b=gAAB">Open in the skill planner</a>'
      + '<h2>Healer</h2><p>Heals.</p><a href="https://metabot.gg/en/enshrouded/skill-tree?b=QAAB">Open in the skill planner</a></main></body></html>';
    const { document, window } = await builds({}, { 'https://metabot.gg/en/enshrouded/builds': list });
    const c = await read(document, 'https://metabot.gg/en/enshrouded/builds');
    const picks = [...c.querySelectorAll('.li-choices button')];
    expect(picks.map((b) => b.textContent)).toEqual(['Battlemage', 'Healer']);
    picks[1].click(); await tick(80);
    expect(card(document).querySelector('.li-preview .li-name').value).toBe('Healer');
    expect(card(document).querySelector('.li-preview').textContent).toMatch(/metabot\.gg/);
    window.close();
  });

  it('says so when the page can’t be read, and adds nothing', async () => {
    const { document, window, c33 } = await builds();
    const c = await read(document, 'https://nowhere.example/build');
    expect(c.querySelector('.error').textContent).toMatch(/couldn’t open/);
    expect(c.querySelector('button.add')).toBeNull();
    expect((await c33.getProgress('enshrouded')).builds || []).toEqual([]);
    window.close();
  });
});
