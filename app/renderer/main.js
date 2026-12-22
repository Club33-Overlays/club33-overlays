(function () {
'use strict';
// Main window: one tab per pack tool, plus Hotkeys and About. v1 has one pack (Enshrouded).
const { h, clear } = window.C33;
const PACK = 'enshrouded';
const content = document.getElementById('content');
const tabsEl = document.getElementById('tabs');
let data = null, progress = {}, state = null;
let current = new URLSearchParams(location.search).get('tab') || 'quests';
let toolOpts = null;
let live = null, liveStatus = null, liveDrawn = 0;

const EXTRA_TABS = [{ id: 'import', name: 'Import' }, { id: 'cheatsheet', name: 'Hotkeys' }, { id: 'about', name: 'About' }];
let update = null;

async function loadData() {
  const pack = state.packs.find((p) => p.id === PACK);
  const names = ['quests', 'recipes', 'unlocks', 'flames', 'altars', 'locations', 'survivors', 'bosses', 'builds', 'meta', 'blocks', 'itemstats', 'tree', 'gear', 'damage', 'enemies', 'names', 'linkcodes', 'consumables', 'world'];
  const out = {};
  for (const n of names) { try { out[n] = await window.c33.packData(PACK, n); } catch { out[n] = null; } }
  rawWorld = out.world;
  data = out; await loadSpots(); loadMapPicture().then(() => { if (current === 'world') render(); }); return pack;
}
// The player's own picture of the game map (World → Map), with its size so it can be lined up.
let mapPicture = null, mapPictureError = '';
const BUNDLED_MAP = { url: '../../packs/enshrouded/assets/embervale-map.png', w: 700, h: 699 };
async function loadMapPicture() {
  let p = null; try { p = window.c33.mapPicture ? await window.c33.mapPicture.get() : null; } catch { p = null; }
  // no picture of their own: the Embervale map Keen Games shared with modders, which ships with the app (whole map, edge to edge)
  if (!p || !p.url) { mapPicture = { url: BUNDLED_MAP.url, w: BUNDLED_MAP.w, h: BUNDLED_MAP.h, bundled: true, align: { a: { px: 0, py: 0, u: 0, v: 0 }, b: { px: BUNDLED_MAP.w, py: BUNDLED_MAP.h, u: 1, v: 1 } } }; return; }
  const size = await new Promise((res) => { const im = new Image(); im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => res(null); im.src = p.url; });
  mapPicture = size && size.w ? { ...p, ...size } : null;
}
// Spots players shared fill in places with no published position (marked shared, not checked).
let rawWorld = null;
async function loadSpots() {
  if (!data || !window.c33.spots || !window.C33E || !window.C33E.navmap) return;
  try { const v = await window.c33.spots.get(); data.world = window.C33E.navmap.withSpots(rawWorld, v.spots || {}); } catch { /* keep what we have */ }
}

function ctx() {
  return {
    data, lib: window.C33E, progress, server: (state && state.server) || null,
    setProgress: async (patch) => { progress = await window.c33.setProgress(PACK, patch); return progress; },
    openTool: (id, opts) => { current = id; toolOpts = opts || null; render(); },
    openExternal: (url) => window.c33.openExternal(url),
    live, liveStatus, settings: (state && state.settings) || {},
    setSettings: (patch) => window.c33.setSettings(patch),
    profiles: (state && state.profiles) || [], profile: (state && state.profile) || null,
    copyBuild: window.c33.copyBuild ? (id, b) => window.c33.copyBuild(id, PACK, b) : null,
    mapPicture, mapPictureError,
    pickMapPicture: window.c33.mapPicture ? () => window.c33.mapPicture.pick().then((r) => { mapPictureError = r && !r.ok && r.error ? r.error : ''; render(); }) : null,
    setMapAlign: window.c33.mapPicture ? (a) => window.c33.mapPicture.align(a) : null,
    removeMapPicture: window.c33.mapPicture ? () => window.c33.mapPicture.remove() : null,
    saveSpot: window.c33.spots ? (sp) => window.c33.spots.save(sp) : null,
  };
}

function cheatsheet(root) {
  const hk = state.settings.hotkeys;
  clear(root).append(h('div', { class: 'card' }, h('h3', {}, 'Hotkeys'),
    h('table', {}, [['Show / hide the overlay', hk.toggle], ['Lock (clicks pass through to the game)', hk.lock], ['Always on top on/off', hk.pin], ['Open this window', hk.main]]
      .map(([a, k]) => h('tr', {}, h('td', {}, a), h('td', {}, h('b', {}, k || '(none)'))))),
    (state.hotkeys.failed || []).length ? h('div', { class: 'error' }, `Couldn't register: ${state.hotkeys.failed.map((f) => f.accel).join(', ')} (another app is using them). Change them in setup.`) : null,
    h('p', { class: 'small dim' }, 'Drag the overlay by its top bar. Resize from any edge or corner. The tray icon has all of these too.'),
    h('button', { onclick: () => window.c33.setup('open') }, 'Run setup again')));
}

function about(root) {
  const m = data.meta || {};
  const link = (url, text) => h('a', { href: '#', onclick: (e) => { e.preventDefault(); window.c33.openExternal(url); } }, text || url);
  const credit = (what, ...who) => h('div', { class: 'credit' }, h('span', { class: 'credit-what' }, what), h('span', { class: 'credit-who' }, ...who));
  clear(root).append(h('div', { class: 'card about' }, h('h3', {}, 'About Club 33 Overlays'),
    h('p', {}, `Version ${state.version}. An unofficial fan tool for Enshrouded, made by Club 33. It is not made by or affiliated with Keen Games; Enshrouded, its names and its item icons belong to Keen Games.`),
    h('p', {}, 'It never changes game files or game memory. It reads Enshrouded\'s own text log, its display setting, and — only when you press Import — a temporary copy of your character save. Only if you turn on Live position (World map) does it read your position and camera direction from the game\'s memory, read-only.'),
    h('p', {}, 'Entries marked ', h('span', { class: 'unverified' }, 'unverified'), ' are not confirmed for the current game version.')),
  h('div', { class: 'card about' }, h('h3', {}, 'Where the data comes from'),
    credit('Skill tree, gear catalog, enemies, gems, food and spell names', link('https://www.enshrouded.tools', 'enshrouded.tools'), ' (fan site, data read from the game)'),
    credit('Weapon damage per item level', link('https://wikily.gg/enshrouded', 'wikily.gg')),
    credit('Build links', link('https://www.enshrouded.tools/skill-tree', 'enshrouded.tools'), ' and ', link('https://metabot.gg/en/enshrouded/skill-tree', 'metabot.gg'), ' planner link formats'),
    credit('Item icons', link('https://enshrouded.wiki.gg', 'Enshrouded Wiki'), ' (fetched on your PC and cached there)'),
    credit('Quest steps, survivors, Flame Altar levels, recipes, food, gems, spells, regions, places and spawns', 'enshrouded.tools (facts only: names, places, distances, levels, XP, rewards)'),
    credit('Unlocks, locations, bosses', `The Embervale Codex ${m.version || ''} (${m.date || ''}) and its listed sources`),
    credit('Building blocks', link('https://www.enshrouded.tools', 'enshrouded.tools'), '; where to find them: ', link('https://enshrouded.wiki.gg', 'Enshrouded Wiki'), '; set XP: pindrop.gg'),
    h('details', {}, h('summary', {}, `Embervale Codex sources (${Object.keys(m.sources || {}).length})`),
      h('ul', { class: 'small' }, Object.values(m.sources || {}).map((s) => h('li', {}, s.title || s.id, s.url ? [' — ', link(s.url)] : null))))),
  h('div', { class: 'card about' }, h('h3', {}, 'Character import'),
    credit('Embervale map picture', 'Keen Games (the map shared with modders for map mods; used with permission)'),
    credit('Map size and coordinates', 'Enshrouded Minimap by Miguel Oppermann (MIT); place positions from enshrouded.tools'),
    credit('Save container reading', 'shroud-reader by ClairLibre (MIT)'),
    credit('Item and skill-tree ids', 'Kimikozi\'s Enshrouded Save Editor reference data (MIT)'),
    credit('Extended item ids and per-upgrade stats', 'Enshrouded Save Editor by Nicolas Ferreira (MIT)'),
    h('p', { class: 'small dim' }, 'Matching save ids to this app\'s items and skills is ', h('span', { class: 'unverified' }, 'unverified'), ' after game patches.')));
}

function renderUpdate() {
  const slot = clear(document.getElementById('update-slot'));
  if (!update) return;
  const f = update.failure;
  if (f) {
    const msg = h('span', { class: 'small dim report-msg' });
    slot.append(h('div', { class: 'update-failed' },
      h('span', {}, `⚠ Update to ${f.to || 'the new version'} didn't work — ${f.rolledBackTo ? `you're back on ${f.rolledBackTo}` : `still on ${f.from || (state && state.version) || 'the last version'}`}. `),
      h('button', { onclick: async () => { const r = await window.c33.setup('update-report'); msg.textContent = r && r.saved ? ` Saved to ${r.path}` : ''; } }, 'Download report'),
      h('button', { onclick: async () => { await window.c33.setup('update-dismiss'); update = { ...update, failure: null }; renderUpdate(); } }, 'Dismiss'), msg));
  }
  if (update.status === 'ready') slot.append(h('button', { class: 'update-btn', onclick: () => window.c33.setup('download-update') }, `⟳ Restart to update to ${update.version}`));
  else if (update.status === 'downloading' || update.status === 'restarting') slot.append(h('span', { class: 'update-btn busy' }, window.C33.updateStatusText(update)));
}

function renderTabs(pack) {
  clear(tabsEl).append(...[...pack.tools, ...EXTRA_TABS].map((t) => h('button', { class: t.id === current ? 'active' : '', onclick: () => { current = t.id; toolOpts = null; render(); } }, t.name)));
}

async function renderProfiles() {
  const { profiles, active } = await window.c33.listProfiles();
  const sel = document.getElementById('profile-switch');
  clear(sel).append(...profiles.map((p) => h('option', { value: p.id, selected: p.id === active.id }, p.name)));
  document.getElementById('profile').textContent = 'Character:';
}

function render() {
  const pack = state.packs.find((p) => p.id === PACK);
  renderTabs(pack);
  if (current === 'cheatsheet') return cheatsheet(content);
  if (current === 'about') return about(content);
  if (current === 'import') return window.C33Import.render(content, { ...ctx(), profileName: state.profile.name, profileId: state.profile.id });
  const tool = window.C33Tools[current] || window.C33Tools.quests;
  tool.render(content, ctx(), toolOpts);
}

async function refresh() {
  state = await window.c33.getState();
  progress = await window.c33.getProgress(PACK);
  update = state.update || null; renderUpdate();
  document.getElementById('app-version').textContent = `v${state.version}`;
  await renderProfiles();
  render();
}

document.getElementById('profile-switch').addEventListener('change', async (e) => { await window.c33.switchProfile(e.target.value); });
document.getElementById('add-profile').addEventListener('click', () => {
  const box = h('input', { placeholder: 'Character name', class: 'new-profile' });
  const done = async () => { if (box.value.trim()) { const p = await window.c33.addProfile(box.value.trim()); await window.c33.switchProfile(p.id); } box.remove(); };
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') box.remove(); });
  document.getElementById('add-profile').before(box); box.focus();
});
const pad = window.C33.createPadNav(document.querySelector('.app'));
function setPad(on) { document.body.classList.toggle('pad-mode', !!on); pad.setActive(on); }
function stepTab(d) {
  const btns = [...document.querySelectorAll('#tabs button')];
  const i = btns.findIndex((b) => b.classList.contains('active'));
  if (btns.length) btns[(i + d + btns.length) % btns.length].click();
}
window.c33.onEvent((ev) => {
  if (ev.type === 'pad-mode') { setPad(ev.on); return; }
  if (ev.type === 'pad') { if (ev.button === 'RB') stepTab(1); else if (ev.button === 'LB') stepTab(-1); else pad.press(ev.button); return; }
  if (ev.type === 'update' && window.C33.UPDATE_STATES.includes(ev.status)) { update = window.C33.applyUpdateEvent(update, ev); renderUpdate(); return; }
  if (ev.type === 'map-picture-changed') { loadMapPicture().then(() => { if (current === 'world') render(); }); return; }
  if (ev.type === 'spots-changed') { loadSpots().then(() => { if (current === 'world') render(); }); return; }
  if (ev.type === 'live-pos') { live = ev; if (current === 'world' && Date.now() - liveDrawn > 1000) { liveDrawn = Date.now(); render(); } return; }
  if (ev.type === 'live-status') { const ch = !liveStatus || liveStatus.state !== ev.state; liveStatus = ev; if (ch && current === 'world') render(); return; }
  if (ev.type === 'open-tab') { current = ev.tab; toolOpts = ev.opts || null; render(); }
  else if (ev.type === 'profile-changed' || ev.type === 'settings-changed') refresh();
  else if (ev.type === 'server-changed') { if (window.C33ServerCard) window.C33ServerCard.reset(); window.c33.getState().then((s) => { state = s; if (current !== 'import' || !document.activeElement || document.activeElement === document.body) render(); }); }
  else if (ev.type === 'progress-changed') window.c33.getProgress(PACK).then((p) => { progress = p; if (!document.activeElement || document.activeElement === document.body) render(); });
});

(async () => { state = await window.c33.getState(); await loadData(); if (window.C33Tools && window.C33Tools.itemCard) window.C33Tools.itemCard.install(ctx); await refresh(); if (state.padMode) setPad(true); })();
})();
