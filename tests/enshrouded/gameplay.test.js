// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
require('../../app/renderer/ui.js');
const lib = require('../../packs/enshrouded/logic/index.js');
const { renderPanels, farmHintsFor, currentFlameLevel, resetState } = require('../../packs/enshrouded/ui/panels.js');
const realFlames = require('../../packs/enshrouded/data/flames.json');
const realAltars = require('../../packs/enshrouded/data/altars.json');
const realBosses = require('../../packs/enshrouded/data/bosses.json');
const realLocations = require('../../packs/enshrouded/data/locations.json');

const data = {
  quests: [
    { id: 'q1', name: 'First Steps', steps: ['Light the Flame', 'Find the Blacksmith'], main: true, order: 1 },
    { id: 'q2', name: 'No Steps Quest', steps: [], main: true, order: 2 },
  ],
  recipes: [
    { id: 'r1', name: 'Iron Sword', station: 'Blacksmith', ingredients: [{ name: 'Iron Bars', qty: 10 }, { name: 'Resin', qty: 4 }] },
    { id: 'r2', name: 'Torch', station: 'Manual', ingredients: [{ name: 'Resin', qty: 2 }] },
  ],
  flames: realFlames,
  altars: realAltars,
  bosses: realBosses,
  locations: [
    ...realLocations,
    { id: 'loc-resin', name: 'Springlands Forest', region: 'Springlands', kind: 'Resource', where: 'Chop red trees for Resin', why: 'Best early Resin farm' },
  ],
  unlocks: [
    { id: 'u-iron', name: 'Iron Bars', unlock: 'Smelt Iron Ore in the Smelter' },
  ],
  survivors: [],
  items: [],
  skills: [],
};

let root, opened, patches;
const base = (over = {}) => ({
  data,
  lib,
  progress: {},
  panels: ['chasing', 'nextQuest', 'flame', 'bosses', 'serverChasing', 'search'],
  events: {},
  openMain: (tab, opts) => opened.push([tab, opts]),
  setProgress: async (p) => { patches.push(p); return p; },
  ...over,
});

beforeEach(() => {
  resetState();
  document.body.innerHTML = '<div id="r"></div>';
  root = document.getElementById('r');
  opened = [];
  patches = [];
});

describe('Feature 1: Next Flame Upgrade & Shroud status panel', () => {
  it('defaults to Flame Lv 1, shows Shroud tier, altar size, and Lv 2 missing mats', () => {
    renderPanels(root, base({ panels: ['flame'], progress: { have: { Spark: 1, Resin: 2 } } }));
    const txt = root.querySelector('[data-panel="flame"]').textContent;
    expect(txt).toContain('Flame Lv 1');
    expect(txt).toContain('Shroud Tier 1');
    expect(txt).toContain('Altar size: up to 80m');
    expect(txt).toContain('Next: Flame Lv 2 (4 altars)');
    expect(txt).toContain('2/5 Resin');
    expect(txt).toContain('Have: ✓ Spark');
  });

  it('uses explicit progress.flameLevel and allows +/- adjustments', () => {
    renderPanels(root, base({ panels: ['flame'], progress: { flameLevel: 3, have: { Spark: 4 } } }));
    const panel = root.querySelector('[data-panel="flame"]');
    expect(panel.textContent).toContain('Flame Lv 3');
    expect(panel.textContent).toContain('Max altars: 6');
    expect(panel.textContent).toContain('Altar size: up to 160m');
    expect(panel.textContent).toContain('Next: Flame Lv 4 (8 altars)');
    expect(panel.textContent).toContain('4/10 Spark');
    panel.querySelector('button.flame-inc').click();
    expect(patches[0]).toEqual({ flameLevel: 4 });
    panel.querySelector('button.flame-dec').click();
    expect(patches[1]).toEqual({ flameLevel: 2 });
  });

  it('falls back to flame upgrade plan when flameLevel is unset, and shows max reached at Lv 11', () => {
    expect(currentFlameLevel(data, { upgrades: [{ itemId: 'flame', from: 5, to: 6 }] })).toBe(5);
    renderPanels(root, base({ panels: ['flame'], progress: { flameLevel: 11 } }));
    expect(root.querySelector('[data-panel="flame"]').textContent).toContain('Max Flame level reached ✓');
  });
});

describe('Feature 2: Inline farm hints & quick actions', () => {
  it('expands top 1-2 inline farm hints and keeps full Farming tab link', () => {
    const hints = farmHintsFor(data, 'Resin', 2);
    expect(hints.length).toBeGreaterThan(0);
    expect(hints.every((x) => x.kind !== 'Used in')).toBe(true);

    renderPanels(root, base({ panels: ['chasing'], progress: { recipes: { pinned: [{ id: 'r1', crafts: 1 }] }, have: {} } }));
    const btn = root.querySelector('[data-panel="chasing"] button.farm-inline');
    expect(root.querySelector('.farm-hints')).toBeNull();
    btn.click();
    const box = root.querySelector('[data-panel="chasing"] .farm-hints');
    expect(box).not.toBeNull();
    expect(box.textContent).toContain('Open Farming tab');
    box.querySelector('a.farm-full').click();
    expect(opened[0][0]).toBe('farming');
    // Collapse again
    root.querySelector('[data-panel="chasing"] button.farm-inline').click();
    expect(root.querySelector('[data-panel="chasing"] .farm-hints')).toBeNull();
  });

  it('checks off the current next quest step inline without leaving the overlay', () => {
    renderPanels(root, base({ panels: ['nextQuest'], progress: { quests: { q1: { steps: [false, false] } } } }));
    root.querySelector('[data-panel="nextQuest"] button.quest-step-done').click();
    expect(patches[0]).toEqual({ quests: { q1: { steps: [true, false], done: false } } });
    expect(opened).toHaveLength(0);

    // Final step marks quest done
    renderPanels(root, base({ panels: ['nextQuest'], progress: { quests: { q1: { steps: [true, false] } } } }));
    root.querySelector('[data-panel="nextQuest"] button.quest-step-done').click();
    expect(patches[1]).toEqual({ quests: { q1: { steps: [true, true], done: true } } });
  });

  it('pins and unpins recipe search hits inline without opening the main window', async () => {
    renderPanels(root, base({ panels: ['search'], progress: { recipes: { pinned: [] } } }));
    const box = root.querySelector('[data-panel="search"] input');
    box.value = 'iron';
    box.dispatchEvent(new window.Event('input'));
    const pinBtn = root.querySelector('[data-panel="search"] button.pin-hit');
    expect(pinBtn).not.toBeNull();
    pinBtn.click();
    expect(patches[0]).toEqual({ recipes: { pinned: [{ id: 'r1', crafts: 1 }] } });
    expect(opened).toHaveLength(0);

    // Click again to unpin
    root.querySelector('[data-panel="search"] button.pin-hit').click();
    expect(patches[1]).toEqual({ recipes: { pinned: [] } });
  });
});

describe('Feature 4: Boss & biome quick-prep card', () => {
  it('displays real boss fields, Flame offering cross-ref, and guards spoiler bosses', () => {
    renderPanels(root, base({ panels: ['bosses'] }));
    const sel = root.querySelector('[data-panel="bosses"] select.boss-picker');
    expect(sel).not.toBeNull();

    // Pick Fell Wispwyvern
    sel.value = 'boss:boss-wispwyvern';
    sel.dispatchEvent(new window.Event('change'));
    const cardText = root.querySelector('[data-panel="bosses"] .boss-card').textContent;
    expect(cardText).toContain('Fell Wispwyvern');
    expect(cardText).toContain('Revelwood');
    expect(cardText).toContain('Flame Lv 4');

    // Pick spoiler boss
    const sel2 = root.querySelector('[data-panel="bosses"] select.boss-picker');
    sel2.value = 'boss:boss-finale';
    sel2.dispatchEvent(new window.Event('change'));
    expect(root.querySelector('[data-panel="bosses"]').textContent).toContain('story spoiler');
    root.querySelector('[data-panel="bosses"] button.reveal-spoiler').click();
    expect(root.querySelector('[data-panel="bosses"] .boss-card').textContent).toContain('Fire is his only weakness');
  });

  it('displays biome/region view with clickable boss links and region locations', () => {
    renderPanels(root, base({ panels: ['bosses'] }));
    const sel = root.querySelector('[data-panel="bosses"] select.boss-picker');
    sel.value = 'region:Albaneve Summits';
    sel.dispatchEvent(new window.Event('change'));
    const card = root.querySelector('[data-panel="bosses"] .boss-card');
    expect(card.textContent).toContain('Albaneve Summits');
    expect(card.textContent).toContain('Fell Cyclops');
    card.querySelector('a').click();
    expect(root.querySelector('[data-panel="bosses"] .boss-card').textContent).toContain('Coldest Elixir Well');
  });
});

describe('Feature 5: Server Chasing overlay panel', () => {
  it('shows setup prompt when no server is connected', () => {
    renderPanels(root, base({ panels: ['serverChasing'], server: null }));
    expect(root.querySelector('[data-panel="serverChasing"]').textContent).toContain('No shared server connected');
  });

  it('shows shared goals to read-only teammates without edit controls', () => {
    const server = {
      hasKey: false,
      data: {
        server: { id: '193293f8', name: 'Club 33' },
        groupGoals: [{ id: 'g-1', kind: 'material', name: 'Spark', qty: 30, addedBy: 'Zac', addedAt: '2026-12-20T00:00:00Z' }],
      },
    };
    renderPanels(root, base({ panels: ['serverChasing'], server, progress: { have: { Spark: 12 } } }));
    const panel = root.querySelector('[data-panel="serverChasing"]');
    expect(panel.textContent).toContain('Club 33');
    expect(panel.textContent).toContain('12/30 Spark');
    expect(panel.textContent).toContain('Zac');
    expect(panel.querySelector('button.goal-toggle')).toBeNull();
    expect(panel.querySelector('button.goal-remove')).toBeNull();
  });

  it('allows adding and removing goals when user has write access', async () => {
    const added = [], removed = [];
    const server = {
      hasKey: true,
      data: {
        server: { id: '193293f8', name: 'Club 33' },
        groupGoals: [{ id: 'g-1', kind: 'material', name: 'Iron Ore', qty: 30, addedBy: 'Zac', addedAt: '2026-12-20T00:00:00Z' }],
      },
    };
    renderPanels(root, base({
      panels: ['serverChasing'],
      server,
      addServerGoal: async (g) => { added.push(g); return server; },
      removeServerGoal: async (id) => { removed.push(id); return server; },
    }));
    const panel = root.querySelector('[data-panel="serverChasing"]');
    panel.querySelector('button.goal-remove').click();
    expect(removed).toEqual(['g-1']);

    panel.querySelector('button.goal-toggle').click();
    const form = root.querySelector('[data-panel="serverChasing"] .goal-form');
    form.querySelector('.goal-name').value = 'Saffron';
    form.querySelector('.goal-qty').value = '30';
    form.querySelector('.goal-submit').click();
    expect(added).toEqual([{ name: 'Saffron', qty: 30, kind: 'material' }]);
  });
});
