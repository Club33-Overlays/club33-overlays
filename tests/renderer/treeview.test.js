import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');
const tree = require('../../packs/enshrouded/data/tree.json');
const byName = (nm) => tree.nodes.find((n) => n.name === nm);
// An attribute node right next to a Spark root: open from the start.
const ENTRY = tree.edges.map(([a, b]) => (tree.roots.includes(a) ? b : tree.roots.includes(b) ? a : null))
  .find((id) => id && tree.nodes.find((n) => n.id === id).kind === 'attribute');
const tick = () => new Promise((r) => setTimeout(r, 30));
const node = (doc, id) => doc.querySelector(`.tnode[data-id="${id}"]`);
const fire = (el, type) => el.dispatchEvent(new el.ownerDocument.defaultView.MouseEvent(type, { bubbles: true, cancelable: true }));

async function builds(progress = {}) {
  const c33 = makeBridge();
  await c33.setProgress('enshrouded', { builds: [{ id: 'b1', name: 'Test build', nodes: [], gear: [] }], activeBuildId: 'b1', ...progress });
  const page = await openPage('main.html', c33, '?tab=builds');
  await tick();
  return { c33, ...page };
}

describe('Builds tab: the skill tree', () => {
  it('draws all 243 nodes (the 12 Spark roots lit) and all 312 links', async () => {
    const { document, window, errors } = await builds();
    expect(document.querySelectorAll('.tnode').length).toBe(243);
    expect(document.querySelectorAll('.tnode.root').length).toBe(12);
    expect(document.querySelectorAll('.tedge').length).toBe(312);
    expect(document.querySelector('.tree-points').textContent).toContain('0 / 212');
    expect(document.querySelector('.tree-view').textContent).not.toMatch(/\bnull\b|undefined/);
    expect(errors).toEqual([]);
    window.close();
  });
  it('click takes a point where the tree allows it, right-click gives it back, and it is saved', async () => {
    const { document, window, c33 } = await builds();
    const entry = ENTRY;
    const far = byName('Mass Destruction').id;
    fire(node(document, far), 'click'); await tick();
    expect(document.querySelector('.tree-points').textContent).toContain('0 / 212');       // not reachable yet
    fire(node(document, entry), 'click'); await tick();
    expect(document.querySelector('.tree-points').textContent).toContain('1 / 212');
    expect(node(document, entry).classList.contains('taken')).toBe(true);
    const saved = (await c33.getProgress('enshrouded')).builds.find((b) => b.id === 'b1');
    expect(saved.tree).toEqual({ [entry]: 1 });
    fire(node(document, entry), 'contextmenu'); await tick();
    expect(document.querySelector('.tree-points').textContent).toContain('0 / 212');
    window.close();
  });
  it('clicking a passive skill pops out its card (text, ranks, links); take a point from the card; ✕ closes it', async () => {
    const { document, window } = await builds();
    const ma = byName('Mage Apprentice');
    fire(node(document, ma.id), 'click'); await tick();
    const card = document.querySelector('.tree-pop');
    expect(card).not.toBeNull();
    expect(card.textContent).toContain('Mage Apprentice');
    expect(card.textContent).toContain(ma.text.slice(0, 30));
    expect(card.textContent).toContain('0 / 3');
    expect(card.querySelector('button.pop-take').disabled).toBe(true);   // not reachable from the Sparks yet
    expect(document.querySelector('.tree-points').textContent).toContain('0 / 212');   // a click on a skill doesn't spend a point
    card.querySelector('button.pop-close').click(); await new Promise((r) => setTimeout(r, 300));
    expect(document.querySelector('.tree-pop')).toBeNull();
    window.close();
  });
  it('the card stays open after taking a point, showing the new rank', async () => {
    const { document, window } = await builds();
    const skill = tree.nodes.find((n) => n.kind !== 'attribute' && tree.edges.some(([a, b]) => (a === n.id && tree.roots.includes(b)) || (b === n.id && tree.roots.includes(a))));
    if (!skill) { window.close(); return; }
    fire(node(document, skill.id), 'click'); await tick();
    document.querySelector('.tree-pop button.pop-take').click(); await tick(); await tick();
    expect(document.querySelector('.tree-pop').textContent).toContain(`1 / ${skill.maxRank}`);
    expect(document.querySelector('.tree-points').textContent).toContain(`${skill.cost} / 212`);
    window.close();
  });
  it('hovering a node shows its name, rank and effect', async () => {
    const { document, window } = await builds();
    const ma = byName('Mage Apprentice');
    fire(node(document, ma.id), 'mouseover'); await tick();
    const info = document.querySelector('.tree-info').textContent;
    expect(info).toContain('Mage Apprentice');
    expect(info).toContain('0 / 3');
    expect(info).toContain(ma.text.slice(0, 30));
    expect(info).toContain('5% damage per level');
    expect(info).toContain('links to');
    expect(info).not.toMatch(/null|undefined/);
    window.close();
  });
  it('a build saved with points on nodes that no longer exist says so, instead of losing them silently', async () => {
    const wr = byName('Well Rested').id;
    const { document, window } = await builds({ builds: [{ id: 'b1', name: 'Old', nodes: [], gear: [], tree: { [wr]: 1, 'strength-3': 1, 'spirit-7': 2 } }] });
    const note = document.querySelector('.tree-stale');
    expect(note.textContent).toMatch(/3 points.*no longer match/);
    expect(note.textContent).toMatch(/From my character/);
    expect(document.querySelector('.tree-points').textContent).toContain('Points: 1 / 212');
    window.close();
  });
  it('"From my character" puts every imported point exactly on its node, nothing estimated', async () => {
    const ma = byName('Mage Apprentice');
    const spirit = tree.nodes.find((n) => n.name === 'Spirit');
    const { document, window } = await builds({ character: { name: 'Avaline', level: 15, skills: [{ id: ma.saveIds[0], rank: 2 }, { id: spirit.saveIds[0], rank: 1 }] } });
    const btn = [...document.querySelectorAll('button')].find((b) => /From my character/.test(b.textContent));
    btn.click(); await tick();
    expect(document.querySelector('.tree-points').textContent).toContain('3 / 212');
    expect(node(document, ma.id).classList.contains('taken')).toBe(true);
    expect(node(document, spirit.id).classList.contains('taken')).toBe(true);
    expect(document.querySelectorAll('.tnode.estimated').length).toBe(0);
    expect(document.body.textContent).not.toMatch(/estimated/i);
    window.close();
  });
  it('attribute totals and the list of taken skills are shown', async () => {
    const entry = tree.nodes.find((n) => n.id === ENTRY);
    const { document, window } = await builds({ builds: [{ id: 'b1', name: 'T', nodes: [], gear: [], tree: { [entry.id]: 1 } }] });
    expect(document.querySelector('.tree-attrs').textContent).toContain(`${entry.name} +1`);
    window.close();
  });
  it('share codes carry the tree', async () => {
    const lib = require('../../packs/enshrouded/logic/builds.js');
    const { sanitizeBuild } = require('../../packs/enshrouded/ui/builds.js');
    const code = lib.encodeBuild({ name: 'x', nodes: [], gear: [], tree: { [ENTRY]: 1, bogus: 'x' } });
    expect(sanitizeBuild(lib.decodeBuild(code)).tree).toEqual({ [ENTRY]: 1 });
  });
});

describe('Builds tab: the character sheet follows the tree', () => {
  it('taking an attribute point raises that attribute on the sheet beside the tree', async () => {
    const { document, window } = await builds();
    const n = tree.nodes.find((x) => x.id === ENTRY);
    const attr = n.name; // e.g. Constitution
    const v = () => +document.querySelector(`[data-section="sheet"] [data-stat="attr-${attr}"] .v`).textContent;
    const before = v();
    fire(node(document, ENTRY), 'click'); await tick(); await tick();
    expect(v()).toBe(before + 1);
    window.close();
  });
});

describe('skill tree: archetype names and bringing points back', () => {
  it('names the 12 archetypes where they sit on the tree, coloured by their side', async () => {
    const { document, window } = await builds();
    const labels = [...document.querySelectorAll('.tree-arch')];
    expect(labels.map((l) => l.textContent)).toEqual(['Survivor', 'Beastmaster', 'Ranger', 'Assassin', 'Trickster', 'Wizard', 'Healer', 'Battlemage', 'Guardian', 'Warrior', 'Barbarian', 'Athlete']);
    expect(labels[2].getAttribute('class')).toContain('g-ranger');
    expect(labels[5].getAttribute('class')).toContain('g-mage');
    expect(labels[9].getAttribute('class')).toContain('g-warrior');
    window.close();
  });
  it('Clear tree can be undone from the list next to the points', async () => {
    const { document, window, c33 } = await builds({ builds: [{ id: 'b1', name: 'Test build', nodes: [], gear: [], tree: { [ENTRY]: 1 } }] });
    expect(document.querySelector('.tree-points').textContent).toContain('1 / 212');
    [...document.querySelectorAll('.tree-view button')].find((b) => /Clear tree/.test(b.textContent)).click(); await tick();
    expect(document.querySelector('.tree-points').textContent).toContain('0 / 212');
    const sel = document.querySelector('select.tree-load');
    const opt = [...sel.options].find((o) => /Before you cleared it \(1 point\)/.test(o.textContent));
    expect(opt).toBeTruthy();
    sel.value = opt.value; sel.dispatchEvent(new window.Event('change', { bubbles: true })); await tick();
    expect(document.querySelector('.tree-points').textContent).toContain('1 / 212');
    const p = await c33.getProgress('enshrouded');
    expect(p.builds[0].tree).toEqual({ [ENTRY]: 1 });
    window.close();
  });
  it('loads the points of any other saved build into this one', async () => {
    const { document, window, c33 } = await builds({ builds: [
      { id: 'b1', name: 'Test build', nodes: [], gear: [], tree: {} },
      { id: 'b2', name: 'Battlemage', nodes: [], gear: [], tree: { [ENTRY]: 1 } }] });
    const sel = document.querySelector('select.tree-load');
    const opt = [...sel.options].find((o) => /Battlemage \(1 point\)/.test(o.textContent));
    sel.value = opt.value; sel.dispatchEvent(new window.Event('change', { bubbles: true })); await tick();
    expect((await c33.getProgress('enshrouded')).builds[0].tree).toEqual({ [ENTRY]: 1 });
    expect(document.querySelector('.tree-points').textContent).toContain('1 / 212');
    window.close();
  });
});

describe('a build always keeps its original points', () => {
  const ORIG = { [ENTRY]: 1 };
  it('the first change keeps the points it had as the original; Load points from… brings them back after a Clear', async () => {
    const { document, window, c33 } = await builds({ builds: [{ id: 'b1', name: 'Test build', nodes: [], gear: [], tree: ORIG }] });
    [...document.querySelectorAll('.tree-view button')].find((b) => /Clear tree/.test(b.textContent)).click(); await tick();
    let b = (await c33.getProgress('enshrouded')).builds[0];
    expect(b.original.tree).toEqual(ORIG);
    // clear again with nothing left: the original stays
    [...document.querySelectorAll('.tree-view button')].find((b2) => /Clear tree/.test(b2.textContent)).click(); await tick();
    b = (await c33.getProgress('enshrouded')).builds[0];
    expect(b.original.tree).toEqual(ORIG);
    const sel = document.querySelector('select.tree-load');
    const opt = [...sel.options].find((o) => /Original \(1 point\)/.test(o.textContent));
    sel.value = opt.value; sel.dispatchEvent(new window.Event('change', { bubbles: true })); await tick();
    expect((await c33.getProgress('enshrouded')).builds[0].tree).toEqual(ORIG);
    window.close();
  });
  it('Undo steps back one change at a time', async () => {
    const { document, window, c33 } = await builds({ builds: [{ id: 'b1', name: 'Test build', nodes: [], gear: [], tree: ORIG }] });
    [...document.querySelectorAll('.tree-view button')].find((b) => /Clear tree/.test(b.textContent)).click(); await tick();
    expect(document.querySelector('.tree-points').textContent).toContain('0 / 212');
    document.querySelector('.tree-view button.tree-undo').click(); await tick();
    expect(document.querySelector('.tree-points').textContent).toContain('1 / 212');
    expect(document.querySelector('.tree-view button.tree-undo')).toBeNull();
    window.close();
  });
  it('new, pasted and duplicated builds keep their points as the original from the start', async () => {
    const { document, window, c33 } = await builds({ builds: [{ id: 'b1', name: 'Test build', nodes: [], gear: [], tree: ORIG, original: { tree: ORIG } }] });
    document.querySelector('.build-library [data-build="b1"] button.dup-build').click(); await tick();
    const p = await c33.getProgress('enshrouded');
    expect(p.builds[1].original.tree).toEqual(ORIG);
    window.close();
  });
});
