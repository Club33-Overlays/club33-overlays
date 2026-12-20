// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
require('../../app/renderer/ui.js');
const lib = require('../../packs/enshrouded/logic/index.js');
const quests = require('../../packs/enshrouded/ui/quests.js');
const recipes = require('../../packs/enshrouded/ui/recipes.js');
const builds = require('../../packs/enshrouded/ui/builds.js');
const gear = require('../../packs/enshrouded/ui/gear.js');
const farming = require('../../packs/enshrouded/ui/farming.js');

const data = {
  quests: [{ id: 'q1', name: 'First Steps', region: 'Springlands', main: true, steps: ['Light the Flame', 'Find the Blacksmith'], source: ['s'], verified: true },
    { id: 'q2', name: 'Side Thing', region: 'Revelwood', main: false, steps: [], source: ['wiki'], verified: false }],
  recipes: [{ id: 'r1', name: 'Wood Acid', station: 'Charcoal Kiln', yield: 10, ingredients: [{ name: 'Any wood', qty: 15 }, { name: 'Resin', qty: 2 }], source: ['k'], verified: true }],
  unlocks: [{ id: 'u1', name: 'Resin', unlock: 'Tap trees in Springlands', source: ['x'], verified: false }],
  locations: [{ id: 'l1', name: 'Longkeep', region: 'Springlands', why: 'Resin trees nearby', source: ['l'], verified: false }],
  survivors: [], bosses: [], flames: [{ level: 2, ingredients: [{ name: 'Resin', qty: 5 }], source: ['f'], verified: false }],
  altars: [{ level: 2, ingredients: [{ name: 'Shroud Core', qty: 1 }], verified: false, source: ['a'] }],
  items: [{ id: 'i1', name: 'Old Sword', slot: 'Weapon', stats: { damage: 10 }, source: ['w'], verified: false },
    { id: 'i2', name: 'New Sword', slot: 'Weapon', stats: { damage: 14 }, source: ['w'], verified: false }],
  skills: [{ id: 'n1', name: 'Unity', cost: 1, detail: 'mana', bonuses: { mana: 5 }, source: ['b'], verified: false }],
};

let root, progress, calls;
function ctx() {
  return {
    data, lib, progress,
    setProgress: (patch) => { calls.push(patch); progress = window.C33.deepMerge(progress, patch); return Promise.resolve(progress); },
    openTool: () => {},
  };
}
beforeEach(() => { document.body.innerHTML = '<div id="root"></div>'; root = document.getElementById('root'); progress = {}; calls = []; });

describe('quests tab', () => {
  it('checking a step saves steps[i]=true and shows the next step', () => {
    quests.render(root, ctx());
    const box = root.querySelector('[data-quest="q1"] input[data-step="0"]');
    box.checked = true; box.dispatchEvent(new window.Event('change'));
    expect(calls[0]).toEqual({ quests: { q1: { steps: [true, false], done: false } } });
    quests.render(root, ctx());
    expect(root.querySelector('[data-quest="q1"] .next').textContent).toContain('Find the Blacksmith');
  });
  it('shows the unverified badge only for unverified entries', () => {
    quests.render(root, ctx());
    expect(root.querySelector('[data-quest="q2"] .unverified')).not.toBeNull();
    expect(root.querySelector('[data-quest="q1"] .unverified')).toBeNull();
  });
});

describe('recipes tab', () => {
  it('pinning a recipe shows its still-needed list', () => {
    progress = { have: { 'Any wood': 5 } };
    recipes.render(root, ctx());
    root.querySelector('[data-recipe="r1"] button.pin').click();
    expect(calls[0]).toEqual({ recipes: { pinned: [{ id: 'r1', crafts: 1 }] } });
    recipes.render(root, ctx());
    const need = root.querySelector('.needs').textContent;
    expect(need).toContain('Any wood'); expect(need).toContain('5 / 15');
  });
});

describe('builds tab', () => {
  it('pasting a bad code shows an error and does not throw', () => {
    builds.render(root, ctx());
    root.querySelector('textarea.paste').value = 'garbage';
    expect(() => root.querySelector('button.import').click()).not.toThrow();
    expect(root.querySelector('.error').textContent).toBe('not a Club 33 build code');
  });
  it('new build with a node shows totals from listed bonuses', () => {
    progress = { builds: [{ id: 'b1', name: 'Mage', nodes: [{ id: 'n1' }], gear: [] }], activeBuildId: 'b1' };
    builds.render(root, ctx());
    expect(root.querySelector('.totals').textContent).toContain('mana');
    expect(root.querySelector('.totals').textContent).toContain('5');
  });
});

describe('gear tab', () => {
  it('compares two items with better side marked', () => {
    gear.render(root, ctx());
    root.querySelector('select.cmp-a').value = 'i1';
    root.querySelector('select.cmp-a').dispatchEvent(new window.Event('change'));
    root.querySelector('select.cmp-b').value = 'i2';
    root.querySelector('select.cmp-b').dispatchEvent(new window.Event('change'));
    const row = root.querySelector('.compare tr[data-stat="damage"]');
    expect(row.className).toContain('better-b');
  });
});

describe('farming tab', () => {
  it('finds where a material comes from across data', () => {
    farming.render(root, ctx(), { material: 'Resin' });
    const t = root.querySelector('.farm-results').textContent;
    expect(t).toContain('Tap trees in Springlands');
    expect(t).toContain('Longkeep');
  });
});
