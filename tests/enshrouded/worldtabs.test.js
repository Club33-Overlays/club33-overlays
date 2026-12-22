// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
require('../../app/renderer/ui.js');
const world = require('../../packs/enshrouded/ui/world.js');
const bestiary = require('../../packs/enshrouded/ui/bestiary.js');

const W = { regions: [
  { id: 'springlands', name: 'Springlands', flame: 2, enemyLevels: '3 to 9', questLevels: '1 to 13', area: '8.4 km²', rain: '23.1% of the time',
    bosses: [{ name: 'Direwolf', where: ['140 m east of Ancient Vault (Farmer)'] }], survivors: [{ name: 'Oswald Anders', role: 'Blacksmith', where: 'Ancient Vault (Blacksmith)' }],
    creatures: [{ name: 'Wolf', faction: 'Wildlife', spawns: 210, levels: '1 to 9' }, { name: 'Direwolf', faction: 'Wildlife', spawns: 1, levels: '9', boss: true }],
    totals: { 'Gold chests': 68, 'Flame altars': 13 }, places: ['Rookmore'], source: ['enshrouded.tools'], verified: true },
  { id: 'revelwood', name: 'Revelwood', flame: 3, enemyLevels: '11 to 15', bosses: [], survivors: [], creatures: [{ name: 'Wolf', faction: 'Wildlife', spawns: 40, levels: '11 to 15' }], totals: {}, places: [], source: ['enshrouded.tools'], verified: true }],
places: [
  { id: 'rookmore', name: 'Rookmore', region: 'Springlands', type: 'Village', level: 3, chests: { gold: 1, silver: 3, wooden: 5 }, shrines: 1, quests: ['Forge Weaponry or Armor'],
    ores: ['Flintstone', 'Salt'], plants: ['Penny Bun'], nearby: [{ name: 'Braelyn Bridge', dist: '200 m east' }], url: 'https://www.enshrouded.tools/places/rookmore', source: ['enshrouded.tools'], verified: true },
  { id: 'wolf-cave', name: 'Wolf Cave', region: 'Springlands', type: 'Cave', level: 5, plants: ['Resin'], source: ['enshrouded.tools'], verified: true }] };
const enemies = { enemies: [{ id: 'wolf', name: 'Wolf', faction: 'Wildlife', regions: ['Springlands', 'Revelwood'], xp: 4, taken: { Cutting: 1, Fire: 1.5, Ice: 0.5 }, url: 'https://www.enshrouded.tools/enemies/wolf' },
  { id: 'direwolf', name: 'Direwolf', faction: 'Wildlife', regions: ['Springlands'], xp: 50, taken: { Cutting: 1 } }] };

let root;
const ctx = (over = {}) => ({ data: { world: W, enemies, ...over }, progress: {}, setProgress: () => Promise.resolve({}), openExternal: () => {} });
beforeEach(() => { document.body.innerHTML = '<div id="r"></div>'; root = document.getElementById('r'); });

describe('World tab', () => {
  beforeEach(() => { world.render(root, ctx()); const b = root.querySelector('button.view-places'); if (b && !b.classList.contains('active')) b.click(); });
  it('shows a region with its Flame level, levels, bosses, survivors and totals', () => {
    world.render(root, ctx());
    const t = root.querySelector('[data-region="springlands"]').textContent;
    for (const x of ['Flame level 2', 'Enemies 3 to 9', 'Quests 1 to 13', '8.4 km²', 'Direwolf', '140 m east of Ancient Vault (Farmer)', 'Oswald Anders', 'Blacksmith', 'Gold chests 68']) expect(t).toContain(x);
  });
  it('lists the region\'s places with chests, quests, ores, plants and what is near', () => {
    world.render(root, ctx());
    const t = root.querySelector('[data-place="rookmore"]').textContent;
    for (const x of ['Rookmore', 'Village', 'Lv 3', '1 gold · 3 silver · 5 wooden', 'Forge Weaponry or Armor', 'Flintstone', 'Penny Bun', 'Braelyn Bridge (200 m east)']) expect(t).toContain(x);
  });
  it('switches region and finds places by a resource found there', () => {
    world.render(root, ctx());
    root.querySelector('button[data-pick="revelwood"]').click();
    expect(root.querySelector('[data-region="revelwood"]')).not.toBeNull();
    const box = root.querySelector('input.place-q');
    box.value = 'resin'; box.dispatchEvent(new window.Event('input'));
    expect([...root.querySelectorAll('[data-place]')].map((e) => e.dataset.place)).toEqual(['wolf-cave']);
  });
});

describe('Bestiary tab', () => {
  it('shows damage taken (weak and strong), XP, regions with spawn levels, and boss places', () => {
    bestiary.render(root, ctx());
    const wolf = root.querySelector('[data-enemy="wolf"]').textContent;
    for (const x of ['Wolf', 'Wildlife', '4 XP', 'Fire ×1.5', 'Ice ×0.5', 'Springlands Lv 1 to 9', 'Revelwood Lv 11 to 15']) expect(wolf).toContain(x);
    expect(root.querySelector('[data-enemy="wolf"] .weak').textContent).toContain('Fire');
    expect(root.querySelector('[data-enemy="wolf"] .strong').textContent).toContain('Ice');
    const dw = root.querySelector('[data-enemy="direwolf"]').textContent;
    expect(dw).toContain('Boss'); expect(dw).toContain('140 m east of Ancient Vault (Farmer)');
  });
  it('filters by name and by bosses only', () => {
    bestiary.render(root, ctx());
    const box = root.querySelector('input.enemy-q'); box.value = 'dire'; box.dispatchEvent(new window.Event('input'));
    expect([...root.querySelectorAll('[data-enemy]')].map((e) => e.dataset.enemy)).toEqual(['direwolf']);
    box.value = ''; box.dispatchEvent(new window.Event('input'));
    const cb = root.querySelector('input.bosses-only'); cb.checked = true; cb.dispatchEvent(new window.Event('change'));
    expect([...root.querySelectorAll('[data-enemy]')].map((e) => e.dataset.enemy)).toEqual(['direwolf']);
  });
});

describe('typing in a search box', () => {
  it('keeps the cursor in the box when the page re-renders on each key', () => {
    const quests = require('../../packs/enshrouded/ui/quests.js');
    const c = { data: { quests: [{ id: 'a', name: 'Alpha', steps: [], source: ['s'], verified: true }] }, progress: {}, setProgress: () => Promise.resolve({}) };
    quests.render(root, c);
    let box = root.querySelector('input[type=search]');
    box.focus(); box.value = 'al'; box.setSelectionRange(2, 2);
    box.dispatchEvent(new window.Event('input'));
    box = root.querySelector('input[type=search]');
    expect(document.activeElement).toBe(box);
    expect(box.value).toBe('al');
    expect(box.selectionStart).toBe(2);
  });
});

describe('World map', () => {
  const map = require('../../packs/enshrouded/ui/map.js');
  globalThis.C33E = { ...(globalThis.C33E || {}), navmap: require('../../packs/enshrouded/logic/navmap.js') };
  const world = { regions: [{ id: 'springlands', name: 'Springlands', places: ['Rookmore', 'Wolf Cave'], bosses: [{ name: 'Direwolf', where: ['At Wolf Cave'] }] }],
    places: [{ id: 'rookmore', name: 'Rookmore', region: 'Springlands', type: 'Village', level: 3, u: 0.33, v: 0.83 },
      { id: 'wolf-cave', name: 'Wolf Cave', region: 'Springlands', type: 'Cave', level: 5, u: 0.36, v: 0.80 }] };
  const quests = [{ id: 'find', name: 'Find the Sleeping Survivor', steps: [{ title: 'Travel', at: 'Rookmore' }] }];
  const survivors = [{ id: 'npc-oswald', name: 'Oswald Anders', role: 'Blacksmith', rescueQuest: 'Find the Sleeping Survivor' }];
  const gear = { items: [{ slug: 'axe', name: 'Abyssal Wing Axe', chests: { total: 10, regions: { Springlands: 8 } } }] };
  let progress, patches;
  const c = () => ({ data: { world, quests, survivors, gear }, progress, setProgress: (p) => { patches.push(p); progress = { ...progress, ...p, nav: { ...(progress.nav || {}), ...(p.nav || {}) } }; return Promise.resolve(progress); }, openExternal: () => {} });
  beforeEach(() => { progress = {}; patches = []; });

  it('draws a pin for every place with a position, a boss pin and a grid', () => {
    map.render(root, c());
    expect(root.querySelectorAll('svg .pin-place').length).toBe(2);
    expect(root.querySelectorAll('svg .pin-boss').length).toBe(1);
    expect(root.querySelector('svg').textContent).toContain('A');
  });
  it('finds a survivor and navigates to the start of their rescue quest', () => {
    map.render(root, c());
    const box = root.querySelector('input.map-q'); box.value = 'oswald'; box.dispatchEvent(new window.Event('input'));
    root.querySelector('.map-results button.go').click();
    expect(patches.at(-1).nav.target).toMatchObject({ label: 'Oswald Anders: start of Find the Sleeping Survivor', u: 0.33, v: 0.83 });
  });
  it('"I\'m here" then clicking the map sets your spot, and the arrow shows distance and direction', () => {
    progress = { nav: { target: { u: 0.33, v: 0.73, label: 'Somewhere north' } } };
    map.render(root, c());
    root.querySelector('button.here').click();
    const svg = root.querySelector('svg');
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000 });
    svg.dispatchEvent(new window.MouseEvent('click', { clientX: 330, clientY: 830, bubbles: true }));
    expect(patches.at(-1).nav.me.u).toBeCloseTo(0.33, 3);
    map.render(root, c());
    const t = root.querySelector('.nav-readout').textContent;
    expect(t).toContain('N'); expect(t).toContain('1,024 m'); expect(t).toContain('Somewhere north');
  });
  it('a weapon shows the regions whose chests can roll it', () => {
    map.render(root, c());
    const box = root.querySelector('input.map-q'); box.value = 'abyssal'; box.dispatchEvent(new window.Event('input'));
    root.querySelector('.map-results button.go').click();
    expect(root.querySelector('.region-hl[data-region="Springlands"]')).not.toBeNull();
    expect(patches.at(-1).nav.target.label).toContain('Abyssal Wing Axe');
  });
});

describe('overlay navigation panel', () => {
  const { PANELS } = require('../../packs/enshrouded/ui/panels.js');
  globalThis.C33E = { ...(globalThis.C33E || {}), navmap: require('../../packs/enshrouded/logic/navmap.js') };
  it('shows an arrow toward the target with distance and compass direction', () => {
    const out = PANELS.nav({ data: {}, progress: { nav: { me: { u: 0.5, v: 0.5 }, target: { u: 0.6, v: 0.5, label: 'Rookmore' } } } });
    root.append(...[].concat(out).filter(Boolean));
    expect(root.textContent).toContain('Rookmore'); expect(root.textContent).toContain('E'); expect(root.textContent).toContain('1,024 m');
    expect(root.querySelector('.nav-arrow').style.transform).toBe('rotate(90deg)');
  });
  it('asks for a target or your spot when it has none', () => {
    const out = PANELS.nav({ data: {}, progress: {} });
    root.append(...[].concat(out).filter(Boolean));
    expect(root.textContent).toContain('Pick a target on the World map');
  });
});

describe('Live position on the map and in the overlay', () => {
  const map = require('../../packs/enshrouded/ui/map.js');
  const { PANELS } = require('../../packs/enshrouded/ui/panels.js');
  const world = { regions: [], places: [{ id: 'rookmore', name: 'Rookmore', region: 'Springlands', u: 0.5, v: 0.4 }] };
  it('uses a fresh live position as "you" and says so', () => {
    const c = { data: { world, quests: [], survivors: [] }, progress: { nav: { target: { u: 0.5, v: 0.4, label: 'Rookmore' } } }, live: { u: 0.5, v: 0.5, heading: 0, at: Date.now() },
      setProgress: () => Promise.resolve({}), settings: { livePosition: { enabled: true } } };
    map.render(root, c);
    expect(root.querySelector('.nav-readout').textContent).toContain('N · 1,024 m to Rookmore');
    expect(root.querySelector('.live-card').textContent).toContain('Live position is on');
  });
  it('the live card turns it on only when pressed, and explains what it reads', () => {
    const calls = [];
    const c = { data: { world, quests: [], survivors: [] }, progress: {}, setProgress: () => Promise.resolve({}), settings: { livePosition: { enabled: false } }, setSettings: (p) => { calls.push(p); return Promise.resolve({}); } };
    map.render(root, c);
    const t = root.querySelector('.live-card').textContent;
    expect(t).toContain('reads only your position and the camera direction'); expect(t).toContain('never writes');
    root.querySelector('.live-card button.live-on').click();
    expect(calls).toEqual([{ livePosition: { enabled: true } }]);
  });
  it('overlay arrow turns with your camera: target north, facing east, arrow points left', () => {
    const out = PANELS.nav({ data: {}, progress: { nav: { target: { u: 0.5, v: 0.4, label: 'Rookmore' } } }, live: { u: 0.5, v: 0.5, heading: 90, at: Date.now() } });
    root.append(...[].concat(out).filter(Boolean));
    expect(root.querySelector('.nav-arrow').style.transform).toBe('rotate(270deg)');
    expect(root.textContent).toContain('from your live position');
  });
  it('an old live reading is ignored', () => {
    const out = PANELS.nav({ data: {}, progress: { nav: { target: { u: 0.5, v: 0.4, label: 'Rookmore' } } }, live: { u: 0.5, v: 0.5, heading: 90, at: Date.now() - 60000 } });
    root.append(...[].concat(out).filter(Boolean));
    expect(root.textContent).toContain('Mark where you are');
  });
});

describe('materials on the map', () => {
  const map = require('../../packs/enshrouded/ui/map.js');
  const world = { regions: [], places: [
    { id: 'a', name: 'Rookmore', region: 'Springlands', level: 3, u: 0.3, v: 0.8, ores: ['Salt', 'Flintstone'] },
    { id: 'b', name: 'Big Mine', region: 'Revelwood', level: 15, u: 0.5, v: 0.5, ores: ['Salt'] },
    { id: 'c', name: 'Pond', region: 'Springlands', level: 2, u: 0.2, v: 0.9, plants: ['Penny Bun'] }] };
  it('search a material: every place it is found lights up, and Navigate goes to the nearest one to you', () => {
    let progress = { nav: { me: { u: 0.52, v: 0.5 } } }; const patches = [];
    const c = () => ({ data: { world, quests: [], survivors: [] }, progress, setProgress: (p) => { patches.push(p); progress = { ...progress, ...p }; return Promise.resolve(progress); } });
    map.render(root, c());
    const box = root.querySelector('input.map-q'); box.value = 'salt'; box.dispatchEvent(new window.Event('input'));
    const row = [...root.querySelectorAll('.map-result')].find((r) => r.textContent.includes('Material'));
    expect(row.textContent).toContain('Salt'); expect(row.textContent).toContain('2 places');
    row.querySelector('button.go').click();
    expect(patches.at(-1).nav.target).toMatchObject({ u: 0.5, v: 0.5 });
    expect(patches.at(-1).nav.target.label).toContain('Big Mine');
    map.render(root, c());
    expect(root.querySelectorAll('svg .pin-spot').length).toBe(2);
  });
});

describe('places: navigate, or share the spot once you get there', () => {
  const { PANELS } = require('../../packs/enshrouded/ui/panels.js');
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const places = [
    { id: 'rookmore', name: 'Rookmore', region: 'Springlands', type: 'Village', u: 0.5, v: 0.4 },
    { id: 'hidden-hall', name: 'Hidden Hall', region: 'Springlands', type: 'Hollow Halls' },
    { id: 'zac-cave', name: 'Zac Cave', region: 'Springlands', type: 'Cave', u: 0.2, v: 0.2, shared: { by: 'Zac', at: '2026-12-21T00:00:00Z' } }];
  const W2 = { regions: [{ ...W.regions[0], places: [] }], places };
  const mk = (over = {}) => {
    const c = { data: { world: W2, enemies }, progress: {}, opened: null, saved: null,
      setProgress: (p) => { c.progress = { ...c.progress, ...p }; return Promise.resolve(c.progress); },
      openTool: (t) => { c.opened = t; }, saveSpot: (s) => { c.saved = s; return Promise.resolve({ ok: true, shared: true }); }, openExternal: () => {}, ...over };
    return c;
  };
  const open = (c) => {
    world.render(root, c); const b = root.querySelector('button.view-places'); if (!b.classList.contains('active')) b.click();
    const q = root.querySelector('input.place-q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true }));
  };
  it('a place with a known spot has Navigate there: it sets the arrow and opens the map', async () => {
    const c = mk(); open(c);
    root.querySelector('[data-place="rookmore"] button.nav-go').click(); await tick();
    expect(c.progress.nav.target).toMatchObject({ u: 0.5, v: 0.4, label: 'Rookmore' });
    expect(root.querySelector('.world-map')).not.toBeNull();
  });
  it('a place nobody has located says so, and takes typed coordinates', async () => {
    const c = mk(); open(c);
    const card = root.querySelector('[data-place="hidden-hall"]');
    expect(card.querySelector('button.nav-go')).toBeNull();
    expect(card.textContent).toMatch(/Location not known yet/);
    card.querySelector('input.spot-xz').value = 'X 5,120 · Z 2,560';
    card.querySelector('button.spot-save').click(); await tick();
    expect(c.saved).toEqual({ id: 'hidden-hall', name: 'Hidden Hall', u: 0.5, v: 0.75 });
  });
  it('bad coordinates are refused with a hint', async () => {
    const c = mk(); open(c);
    const card = root.querySelector('[data-place="hidden-hall"]');
    card.querySelector('input.spot-xz').value = 'over there';
    card.querySelector('button.spot-save').click(); await tick();
    expect(c.saved).toBeNull();
    expect(root.querySelector('[data-place="hidden-hall"]').textContent).toMatch(/X and Z/);
  });
  it('with Live position on, one press saves where you stand', async () => {
    const c = mk({ live: { u: 0.31, v: 0.62, heading: 0, at: Date.now() } }); open(c);
    root.querySelector('[data-place="hidden-hall"] button.spot-here').click(); await tick();
    expect(c.saved).toEqual({ id: 'hidden-hall', name: 'Hidden Hall', u: 0.31, v: 0.62 });
  });
  it('a spot a player shared can be navigated to and says who added it, not checked', () => {
    const c = mk(); open(c);
    const card = root.querySelector('[data-place="zac-cave"]');
    expect(card.querySelector('button.nav-go')).not.toBeNull();
    expect(card.textContent).toMatch(/Spot added by Zac.*not checked/);
  });
  it('the overlay always shows your coordinates', () => {
    let out = PANELS.nav({ data: {}, progress: {}, live: { u: 0.5, v: 0.75, heading: 45, at: Date.now() } });
    root.append(...[].concat(out).filter(Boolean));
    expect(root.querySelector('.nav-coords').textContent).toContain('X 5,120 · Z 2,560 · F8');
    expect(root.querySelector('.nav-coords').textContent).toContain('facing NE');
    root.innerHTML = '';
    out = PANELS.nav({ data: {}, progress: { nav: { target: { u: 0.5, v: 0.4, label: 'R' } } } });
    root.append(...[].concat(out).filter(Boolean));
    expect(root.querySelector('.nav-coords').textContent).toMatch(/Live position/);
  });
});

describe('the game\'s own map picture', () => {
  const map = require('../../packs/enshrouded/ui/map.js');
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const world = { regions: [], places: [{ id: 'rookmore', name: 'Rookmore', region: 'Springlands', u: 0.1, v: 0.2 }, { id: 'kindlewastes-spire', name: 'Far Spire', region: 'Kindlewastes', u: 0.8, v: 0.9 }] };
  const base = (over = {}) => ({ data: { world, survivors: [], quests: [] }, progress: {}, setProgress: () => Promise.resolve({}), ...over });
  it('without a picture it offers to use one, saying the app cannot ship the game\'s map', () => {
    map.render(root, base({ pickMapPicture: () => {} }));
    expect(root.querySelector('button.mappic-pick')).not.toBeNull();
    expect(root.textContent).toMatch(/Keen Games/);
  });
  it('a lined-up picture is drawn under the pins', () => {
    map.render(root, base({ mapPicture: { url: 'data:image/png;base64,AAAA', w: 2000, h: 2000, align: { a: { px: 200, py: 400, u: 0.1, v: 0.2 }, b: { px: 1600, py: 1800, u: 0.8, v: 0.9 } } } }));
    const img = root.querySelector('svg.world-map image.map-picture');
    expect(img).not.toBeNull();
    expect([img.getAttribute('x'), img.getAttribute('y'), img.getAttribute('width'), img.getAttribute('height')]).toEqual(['0', '0', '1000', '1000']);
    root.querySelector('input.layer-picture').click();
    expect(root.querySelector('image.map-picture')).toBeNull();
    root.querySelector('input.layer-picture').click();
  });
  it('lining up: name a place, click it on the picture, twice; then it is saved', async () => {
    let saved = null;
    const c = base({ mapPicture: { url: 'data:image/png;base64,AAAA', w: 2000, h: 1000, align: null }, setMapAlign: (a) => { saved = a; return Promise.resolve(); } });
    map.render(root, c);
    const img = root.querySelector('.mappic-align img');
    img.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 });
    const choose = (name) => { const q = root.querySelector('input.align-place'); q.value = name; q.dispatchEvent(new Event('change', { bubbles: true })); };
    const clickAt = (x, y) => { const im = root.querySelector('.mappic-align img'); im.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 }); im.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })); };
    choose('Rookmore'); clickAt(100, 50);
    root.querySelector('.mappic-align img').getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 });
    choose('Far Spire'); clickAt(800, 450);
    await tick();
    expect(saved).toEqual({ a: { px: 200, py: 100, u: 0.1, v: 0.2, name: 'Rookmore' }, b: { px: 1600, py: 900, u: 0.8, v: 0.9, name: 'Far Spire' } });
  });
});

describe('a picture that shows the whole map edge to edge', () => {
  const map = require('../../packs/enshrouded/ui/map.js');
  it('lines up in one press, corners to corners', async () => {
    let saved = null;
    map.render(root, { data: { world: { regions: [], places: [] }, survivors: [], quests: [] }, progress: {}, setProgress: () => Promise.resolve({}),
      mapPicture: { url: 'data:image/png;base64,AAAA', w: 700, h: 699, align: null }, setMapAlign: (a) => { saved = a; return Promise.resolve(); } });
    if (!root.querySelector('button.mappic-whole')) throw new Error(root.innerHTML.slice(0, 600));
    root.querySelector('button.mappic-whole').click();
    await new Promise((r) => setTimeout(r, 0));
    expect(saved.a).toMatchObject({ px: 0, py: 0, u: 0, v: 0 });
    expect(saved.b).toMatchObject({ px: 700, py: 699, u: 1, v: 1 });
  });
});

describe('navigate to quests and pick targets on the overlay', () => {
  const N = require('../../packs/enshrouded/logic/navmap.js');
  const quests = require('../../packs/enshrouded/ui/quests.js');
  const { PANELS } = require('../../packs/enshrouded/ui/panels.js');
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const world = { regions: [], places: [
    { id: 'rookmore', name: 'Rookmore', region: 'Springlands', u: 0.3, v: 0.7, ores: ['Copper Ore'] },
    { id: 'braelyn-bridge', name: 'Braelyn Bridge', region: 'Springlands', u: 0.32, v: 0.71 },
    { id: 'far-mine', name: 'Far Mine', region: 'Revelwood', u: 0.6, v: 0.3, ores: ['Copper Ore'] }] };
  const Q = { id: 'q1', name: 'The Blacksmith', region: 'Springlands', source: ['x'], verified: true, steps: [
    { title: 'Talk to Oswald' }, { title: 'Find the anvil', at: 'Rookmore' }, { title: 'Cross the bridge', near: [{ m: 100, dir: 'east', of: 'Braelyn Bridge' }] }] };
  it('questTarget: the first step from the one you are on that has a spot', () => {
    const idx = N.indexPlaces(world);
    expect(N.questTarget(idx, Q, 0)).toMatchObject({ u: 0.3, v: 0.7, step: 1 });
    const t = N.questTarget(idx, Q, 2);
    expect(t.step).toBe(2); expect(t.u).toBeCloseTo(0.32 + 100 / 10240);
    expect(t.label).toBe('The Blacksmith: Cross the bridge');
  });
  it('Quests tab: Navigate here goes to your next step; each step with a spot has its own button', async () => {
    let prog = { quests: { q1: { steps: [true, false, false] } } };
    const c = { data: { quests: [Q], world }, progress: prog, server: null, setProgress: (p) => { prog = { ...prog, ...p }; c.progress = prog; return Promise.resolve(prog); }, openExternal: () => {} };
    quests.render(root, c);
    const qs = root.querySelector('input[placeholder="Find a quest…"]'); qs.value = ''; qs.dispatchEvent(new Event('input', { bubbles: true }));
    if (!root.querySelector('[data-quest="q1"] button.quest-nav')) throw new Error(root.innerHTML.slice(0, 900));
    root.querySelector('[data-quest="q1"] button.quest-nav').click(); await tick();
    expect(prog.nav.target).toMatchObject({ u: 0.3, v: 0.7, label: 'The Blacksmith: Find the anvil' });
    expect(root.querySelectorAll('[data-quest="q1"] button.step-nav')).toHaveLength(2);
    root.querySelectorAll('[data-quest="q1"] button.step-nav')[1].click(); await tick();
    expect(prog.nav.target.label).toBe('The Blacksmith: Cross the bridge');
  });
  it('overlay Navigate panel: search a place, a quest or a material and go, without opening the app', async () => {
    let prog = { nav: { me: { u: 0.59, v: 0.31 } } };
    const o = { data: { world, quests: [Q], survivors: [], gear: { items: [] } }, progress: prog, setProgress: (p) => { prog = { ...prog, ...p }; o.progress = prog; return Promise.resolve(prog); } };
    const draw = () => { root.innerHTML = ''; root.append(...[].concat(PANELS.nav(o)).filter(Boolean)); };
    o._rerender = draw; draw();
    const q = root.querySelector('input.nav-q');
    q.value = 'copper'; q.dispatchEvent(new Event('input', { bubbles: true }));
    const r = [...root.querySelectorAll('.nav-result')];
    expect(r[0].textContent).toMatch(/Copper Ore/);
    r[0].querySelector('button').click(); await tick();
    expect(prog.nav.target).toMatchObject({ u: 0.6, v: 0.3 });                   // nearest to you
    expect(prog.nav.target.label).toMatch(/Far Mine/);
    draw();
    const q2 = root.querySelector('input.nav-q');
    expect(q2.value).toBe('');
    q2.value = 'blacksmith'; q2.dispatchEvent(new Event('input', { bubbles: true }));
    root.querySelector('.nav-result button').click(); await tick();
    expect(prog.nav.target.label).toMatch(/The Blacksmith/);
    draw();
    root.querySelector('button.nav-clear').click(); await tick();
    expect(prog.nav.target).toBeNull();
  });
});

describe('overlay Next quest: navigate to it', () => {
  const { PANELS } = require('../../packs/enshrouded/ui/panels.js');
  it('has a 🧭 button that points the arrow at the step you are on', async () => {
    const world = { regions: [], places: [{ id: 'rookmore', name: 'Rookmore', region: 'Springlands', u: 0.3, v: 0.7 }] };
    const Q = { id: 'q1', name: 'The Blacksmith', region: 'Springlands', main: true, order: 1, steps: [{ title: 'Find the anvil', at: 'Rookmore' }] };
    let prog = {};
    const o = { data: { world, quests: [Q] }, progress: prog, setProgress: (p) => { prog = { ...prog, ...p }; return Promise.resolve(prog); }, openMain: () => {} };
    root.append(...[].concat(PANELS.nextQuest(o)).filter(Boolean));
    root.querySelector('button.quest-nav').click();
    await new Promise((r) => setTimeout(r, 0));
    expect(prog.nav.target).toMatchObject({ u: 0.3, v: 0.7, label: 'The Blacksmith: Find the anvil' });
  });
});

describe('your own markers (Home Base and so on), favourites on the overlay', () => {
  const map = require('../../packs/enshrouded/ui/map.js');
  const { PANELS } = require('../../packs/enshrouded/ui/panels.js');
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const world = { regions: [], places: [{ id: 'rookmore', name: 'Rookmore', region: 'Springlands', u: 0.3, v: 0.7 }] };
  const mk = (prog = {}) => {
    const c = { data: { world, survivors: [], quests: [] }, progress: prog,
      setProgress: (p) => { c.progress = { ...c.progress, ...p }; return Promise.resolve(c.progress); } };
    return c;
  };
  const rect = () => { const m = root.querySelector('svg.world-map'); m.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000 }); return m; };
  it('Add marker, click the map, name it: it is saved, drawn and listed', async () => {
    const c = mk(); map.render(root, c);
    root.querySelector('button.marker-add').click();
    rect().dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 400, clientY: 600 }));
    const name = root.querySelector('input.marker-name'); name.value = 'Home Base';
    root.querySelector('button.marker-save').click(); await tick();
    expect(c.progress.markers).toEqual([expect.objectContaining({ name: 'Home Base', u: 0.4, v: 0.6, fav: false })]);
    map.render(root, c);
    expect(root.querySelector('svg.world-map .pin-marker')).not.toBeNull();
    expect(root.querySelector('.marker-list [data-marker] input.marker-rename').value).toBe('Home Base');
  });
  it('a marker can be added where you stand, by typed coordinates, favourited, navigated to and deleted', async () => {
    const c = mk({ nav: { me: { u: 0.25, v: 0.5 } } }); c.live = null; map.render(root, c);
    root.querySelector('button.marker-add').click();
    root.querySelector('button.marker-here').click();
    root.querySelector('input.marker-name').value = 'Copper vein';
    root.querySelector('button.marker-save').click(); await tick();
    expect(c.progress.markers[0]).toMatchObject({ name: 'Copper vein', u: 0.25, v: 0.5 });
    map.render(root, c);
    root.querySelector('button.marker-add').click();
    root.querySelector('input.marker-xz').value = 'X 5,120 · Z 2,560';
    root.querySelector('input.marker-name').value = 'Lake';
    root.querySelector('button.marker-save').click(); await tick();
    expect(c.progress.markers[1]).toMatchObject({ name: 'Lake', u: 0.5, v: 0.75 });
    map.render(root, c);
    const row = () => root.querySelector(`.marker-list [data-marker="${c.progress.markers[1].id}"]`);
    row().querySelector('button.marker-fav').click(); await tick(); map.render(root, c);
    expect(c.progress.markers[1].fav).toBe(true);
    row().querySelector('button.marker-go').click(); await tick();
    expect(c.progress.nav.target).toMatchObject({ u: 0.5, v: 0.75, label: 'Lake' });
    map.render(root, c);
    row().querySelector('button.marker-del').click(); await tick(); map.render(root, c);
    expect(c.progress.markers).toHaveLength(2);           // asks first
    row().querySelector('button.marker-del').click(); await tick();
    expect(c.progress.markers.map((m) => m.name)).toEqual(['Copper vein']);
  });
  it('the overlay shows favourite markers as one-press buttons, and finds every marker in Go to…', async () => {
    let prog = { markers: [{ id: 'm1', name: 'Home Base', u: 0.4, v: 0.6, fav: true }, { id: 'm2', name: 'Copper vein', u: 0.2, v: 0.2, fav: false }] };
    const o = { data: { world, quests: [], survivors: [] }, progress: prog, setProgress: (p) => { prog = { ...prog, ...p }; o.progress = prog; return Promise.resolve(prog); } };
    const draw = () => { root.innerHTML = ''; root.append(...[].concat(PANELS.nav(o)).filter(Boolean)); };
    o._rerender = draw; draw();
    const favs = [...root.querySelectorAll('button.nav-fav')];
    expect(favs.map((b) => b.textContent)).toEqual(['⭐ Home Base']);
    favs[0].click(); await tick();
    expect(prog.nav.target).toMatchObject({ u: 0.4, v: 0.6, label: 'Home Base' });
    draw();
    const q = root.querySelector('input.nav-q'); q.value = 'copper'; q.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector('.nav-result').textContent).toMatch(/Marker.*Copper vein/);
  });
});
