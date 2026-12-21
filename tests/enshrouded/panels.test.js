// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
require('../../app/renderer/ui.js');
const lib = require('../../packs/enshrouded/logic/index.js');
const { renderPanels } = require('../../packs/enshrouded/ui/panels.js');

const data = {
  quests: [{ id: 'q1', name: 'First Steps', steps: ['Light the Flame', 'Find the Blacksmith'], main: true }],
  recipes: [{ id: 'r1', name: 'Iron Sword', ingredients: [{ name: 'Iron Bars', qty: 10 }] }],
  flames: [], altars: [], items: [], unlocks: [], locations: [], skills: [],
};
let root, opened;
const base = (over) => ({ data, lib, progress: {}, panels: ['chasing', 'nextQuest', 'search'], events: {}, openMain: (tab, opts) => opened.push([tab, opts]), ...over });
beforeEach(() => { document.body.innerHTML = '<div id="r"></div>'; root = document.getElementById('r'); opened = []; });

describe('renderPanels', () => {
  it('renders only enabled panels, in settings order', () => {
    renderPanels(root, base({ panels: ['search', 'nextQuest'] }));
    expect([...root.querySelectorAll('[data-panel]')].map((e) => e.dataset.panel)).toEqual(['search', 'nextQuest']);
  });
  it('chasing shows have/need for missing materials with a farm link', () => {
    renderPanels(root, base({ progress: { recipes: { pinned: [{ id: 'r1', crafts: 1 }] }, have: { 'Iron Bars': 6 } } }));
    const t = root.querySelector('[data-panel="chasing"]').textContent;
    expect(t).toContain('6/10 Iron Bars');
    root.querySelector('[data-panel="chasing"] a.farm').click();
    expect(opened[0]).toEqual(['farming', { material: 'Iron Bars' }]);
  });
  it('chasing shows an empty-state hint when nothing is pinned', () => {
    renderPanels(root, base());
    expect(root.querySelector('[data-panel="chasing"]').textContent).toContain('Pin a recipe or upgrade in the main window');
  });
  it('next quest picks the first main quest that is not done', () => {
    renderPanels(root, base({ progress: { quests: { q1: { steps: [true, false] } } } }));
    expect(root.querySelector('[data-panel="nextQuest"]').textContent).toContain('Find the Blacksmith');
  });
  it('search lists hits and Enter opens the first one in the main window', () => {
    renderPanels(root, base());
    const box = root.querySelector('[data-panel="search"] input');
    box.value = 'iron'; box.dispatchEvent(new window.Event('input'));
    expect(root.querySelector('[data-panel="search"] .hits').textContent).toContain('Iron Sword');
    box.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter' }));
    expect(opened[0][0]).toBe('recipes');
  });
  it('session panel shows a running timer only during a session', () => {
    renderPanels(root, base({ panels: ['session'], events: { sessionStart: null } }));
    expect(root.querySelector('[data-panel="session"]').textContent).toContain('Not in a world');
    renderPanels(root, base({ panels: ['session'], events: { sessionStart: Date.now() - 65000 }, now: Date.now() }));
    expect(root.querySelector('[data-panel="session"]').textContent).toContain('1:05');
  });
});

describe('context panel (fed by the log follower)', () => {
  const pinned = { recipes: { pinned: [{ id: 'r1', crafts: 1 }] }, have: { 'Iron Bars': 2 } };
  it('is hidden in normal play', () => {
    renderPanels(root, base({ panels: ['context'], events: { screen: null } }));
    expect(root.querySelector('[data-panel="context"]')).toBeNull();
  });
  it('crafting screen shows still-needed materials', () => {
    renderPanels(root, base({ panels: ['context'], progress: pinned, events: { screen: 'crafting' } }));
    expect(root.querySelector('[data-panel="context"]').textContent).toContain('2/10 Iron Bars');
  });
  it('map screen lists materials to farm', () => {
    renderPanels(root, base({ panels: ['context'], progress: pinned, events: { screen: 'map' } }));
    expect(root.querySelector('[data-panel="context"]').textContent).toContain('Iron Bars');
  });
  it('skill tree screen shows the active build', () => {
    const progress = { builds: [{ id: 'b', name: 'Battlemage', nodes: [], gear: [] }], activeBuildId: 'b' };
    renderPanels(root, base({ panels: ['context'], progress, events: { screen: 'skilltree' } }));
    expect(root.querySelector('[data-panel="context"]').textContent).toContain('Battlemage');
  });
  it('quest log screen shows the next quest', () => {
    renderPanels(root, base({ panels: ['context'], events: { screen: 'questlog' } }));
    expect(root.querySelector('[data-panel="context"]').textContent).toContain('Light the Flame');
  });
});

describe('review fixes: panels', () => {
  it('next quest follows story order, not the alphabet (finding 7)', () => {
    const d2 = { ...data, quests: [{ id: 'a', name: 'A Beehive Smoker', main: true, steps: [], order: 5 }, { id: 'z', name: 'Zeal of the Flame', main: true, steps: ['Go'], order: 0 }] };
    renderPanels(root, base({ data: d2, panels: ['nextQuest'] }));
    expect(root.querySelector('[data-panel="nextQuest"]').textContent).toContain('Zeal of the Flame');
  });
  it('flame panel uses the level from your Flame upgrade plan', () => {
    const d2 = { ...data, flames: [{ level: 4, ingredients: [{ name: 'Shroud Core', qty: 9 }] }, { level: 2, ingredients: [{ name: 'Resin', qty: 5 }] }] };
    renderPanels(root, base({ data: d2, panels: ['context'], events: { screen: 'flame' }, progress: { upgrades: [{ itemId: 'flame', from: 3, to: 4 }] } }));
    expect(root.querySelector('[data-panel="context"]').textContent).toContain('Level 4');
  });
  it('flame panel shows what the next level needs and gives: survivors, Shroud time, attribute point, region', () => {
    const d2 = { ...data, flames: [{ level: 2, opens: 'Springlands', survivors: 0, shroudTime: '6:00', attributePoints: 1, ingredients: [{ name: 'Resin', qty: 5 }] },
      { level: 3, opens: 'Revelwood', survivors: 2, shroudTime: '7:00', attributePoints: 2, ingredients: [{ name: 'Wax', qty: 10 }] }] };
    renderPanels(root, base({ data: d2, panels: ['flame'], progress: { flameLevel: 2 } }));
    const t = root.querySelector('[data-panel="flame"]').textContent;
    expect(t).toContain('2 happy survivors');
    expect(t).toContain('Shroud time 7:00');
    expect(t).toContain('+1 attribute point');
    expect(t).toContain('Opens Revelwood');
  });
  it('flame panel asks for your level when it is unknown instead of guessing', () => {
    renderPanels(root, base({ panels: ['context'], events: { screen: 'flame' } }));
    expect(root.querySelector('[data-panel="context"]').textContent).toContain('Plan a Flame upgrade');
  });
});
