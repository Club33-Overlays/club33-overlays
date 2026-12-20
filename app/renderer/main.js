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

const EXTRA_TABS = [{ id: 'cheatsheet', name: 'Hotkeys' }, { id: 'about', name: 'About' }];

async function loadData() {
  const pack = state.packs.find((p) => p.id === PACK);
  const names = ['quests', 'recipes', 'unlocks', 'flames', 'altars', 'locations', 'survivors', 'bosses', 'skills', 'builds', 'items', 'meta'];
  const out = {};
  for (const n of names) out[n] = await window.c33.packData(PACK, n);
  data = out; return pack;
}

function ctx() {
  return {
    data, lib: window.C33E, progress,
    setProgress: async (patch) => { progress = await window.c33.setProgress(PACK, patch); return progress; },
    openTool: (id, opts) => { current = id; toolOpts = opts || null; render(); },
    openExternal: (url) => window.c33.openExternal(url),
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
  clear(root).append(h('div', { class: 'card' }, h('h3', {}, 'About Club 33 Overlays'),
    h('p', {}, `Version ${state.version}. Club 33 Overlays never reads or changes game files or memory. It only reads Enshrouded's own text log and its display setting.`),
    h('h3', {}, 'Enshrouded data'),
    h('p', {}, `From the Embervale Codex ${m.version || ''} (${m.date || ''}), plus public community sources. Entries marked `, h('span', { class: 'unverified' }, 'unverified'), ' are not confirmed for the current game version.'),
    h('details', {}, h('summary', {}, `Sources (${Object.keys(m.sources || {}).length})`),
      h('ul', { class: 'small' }, Object.values(m.sources || {}).map((s) => h('li', {}, s.title || s.id, s.url ? [' — ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); window.c33.openExternal(s.url); } }, s.url)] : null)))),
    (m.credits || []).length ? h('div', { class: 'small' }, h('h3', {}, 'Credits'), m.credits.map((c) => h('div', {}, c))) : null));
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
  const tool = window.C33Tools[current] || window.C33Tools.quests;
  tool.render(content, ctx(), toolOpts);
}

async function refresh() {
  state = await window.c33.getState();
  progress = await window.c33.getProgress(PACK);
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
window.c33.onEvent((ev) => {
  if (ev.type === 'open-tab') { current = ev.tab; toolOpts = ev.opts || null; render(); }
  else if (ev.type === 'profile-changed' || ev.type === 'settings-changed') refresh();
  else if (ev.type === 'progress-changed') window.c33.getProgress(PACK).then((p) => { progress = p; if (!document.activeElement || document.activeElement === document.body) render(); });
});

(async () => { state = await window.c33.getState(); await loadData(); await refresh(); })();
})();
