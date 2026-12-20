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

const EXTRA_TABS = [{ id: 'import', name: 'Import' }, { id: 'cheatsheet', name: 'Hotkeys' }, { id: 'about', name: 'About' }];
let update = null;

async function loadData() {
  const pack = state.packs.find((p) => p.id === PACK);
  const names = ['quests', 'recipes', 'unlocks', 'flames', 'altars', 'locations', 'survivors', 'bosses', 'skills', 'builds', 'items', 'meta', 'blocks'];
  const out = {};
  for (const n of names) out[n] = await window.c33.packData(PACK, n);
  data = out; return pack;
}

function ctx() {
  return {
    data, lib: window.C33E, progress, server: (state && state.server) || null,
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
    h('p', {}, `Version ${state.version}. Club 33 Overlays never changes game files and never touches game memory. It reads Enshrouded's own text log, its display setting, and — only when you press Import — a temporary copy of your character save.`),
    h('h3', {}, 'Enshrouded data'),
    h('p', {}, `From the Embervale Codex ${m.version || ''} (${m.date || ''}), plus public community sources. Entries marked `, h('span', { class: 'unverified' }, 'unverified'), ' are not confirmed for the current game version.'),
    h('details', {}, h('summary', {}, `Sources (${Object.keys(m.sources || {}).length})`),
      h('ul', { class: 'small' }, Object.values(m.sources || {}).map((s) => h('li', {}, s.title || s.id, s.url ? [' — ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); window.c33.openExternal(s.url); } }, s.url)] : null)))),
    (m.credits || []).length ? h('div', { class: 'small' }, h('h3', {}, 'Credits'), m.credits.map((c) => h('div', {}, c))) : null,
    h('div', { class: 'small' }, h('h3', {}, 'Character import'),
      h('div', {}, 'Save container reading: shroud-reader by ClairLibre (MIT).'),
      h('div', {}, 'Item and skill-tree ids: Kimikozi\'s Enshrouded Save Editor reference data (MIT). Game names belong to Keen Games.'),
      h('div', {}, 'Mapping save ids to this app\'s items and skills is ', h('span', { class: 'unverified' }, 'unverified'), ' after game patches.')),
    h('div', { class: 'small' }, h('h3', {}, 'Building blocks'),
      h('div', {}, 'Block list, tiers and recipes: enshrouded.tools (unofficial fan site, data read from the game). Where to find blocks: the Enshrouded Wiki (wiki.gg). Set XP: pindrop.gg.'))));
}

function renderUpdate() {
  const slot = clear(document.getElementById('update-slot'));
  if (update) slot.append(h('button', { class: 'update-btn', onclick: startUpdate }, upProg && upProg.status !== 'error' ? window.C33.updateStatusText(upProg, update.version) : `⬆ Update to ${update.version}`));
}
let upProg = null, updateMode = null;
async function startUpdate() {
  upProg = { status: 'downloading', pct: 0 }; updateMode = 'auto'; current = 'update'; render(); renderUpdate();
  const r = await window.c33.setup('download-update');
  if (!r || r.mode !== 'auto') { updateMode = 'manual'; upProg = null; }
  render(); renderUpdate();
}

function updatePage(root) {
  const v = update ? update.version : 'the new version';
  if (updateMode === 'auto') {
    const failed = upProg && upProg.status === 'error';
    clear(root).append(h('div', { class: 'card' }, h('h3', {}, `Updating to ${v}`),
      update && update.notes ? h('p', {}, 'What\'s new: ', update.notes) : null,
      h('p', { class: failed ? 'error' : '' }, window.C33.updateStatusText(upProg, v) || 'Starting…'),
      failed ? h('div', { class: 'row' }, h('button', { class: 'primary', onclick: startUpdate }, 'Try again'),
        h('a', { href: '#', class: 'link', onclick: (e) => { e.preventDefault(); updateMode = 'manual'; window.c33.openExternal(update.url); render(); } }, ' Download it myself instead'))
        : h('p', { class: 'small dim' }, 'Nothing to do: the app closes and opens again on its own. Your progress is kept.')));
    return;
  }
  clear(root).append(h('div', { class: 'card' }, h('h3', {}, `Updating to ${v}`),
    update && update.notes ? h('p', {}, 'What\'s new: ', update.notes) : null,
    h('p', {}, 'The new zip is downloading in your web browser. Then:'),
    h('ol', {}, h('li', {}, 'Quit Club 33 Overlays: tray icon → Quit.'), h('li', {}, 'Delete the old Club 33 Overlays folder (your progress is stored elsewhere and is kept).'),
      h('li', {}, 'Extract the new zip to the same place (right-click → Extract All).'), h('li', {}, 'Run "Club 33 Overlays.exe" again.')),
    update ? h('button', { onclick: () => window.c33.setup('download-update') }, 'Download again') : null,
    update ? h('a', { href: '#', class: 'link', onclick: (e) => { e.preventDefault(); window.c33.openExternal(update.page); } }, ' Release page ↗') : null));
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
  if (current === 'update') return updatePage(content);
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
  if (ev.type === 'update' && ev.status === 'available') { update = ev.update; renderUpdate(); return; }
  if (ev.type === 'update' && window.C33.UPDATE_STATES.includes(ev.status)) { if (ev.update) update = ev.update; upProg = ev; updateMode = 'auto'; renderUpdate(); if (current === 'update') render(); return; }
  if (ev.type === 'open-tab') { current = ev.tab; toolOpts = ev.opts || null; render(); }
  else if (ev.type === 'profile-changed' || ev.type === 'settings-changed') refresh();
  else if (ev.type === 'server-changed') { if (window.C33ServerCard) window.C33ServerCard.reset(); window.c33.getState().then((s) => { state = s; if (current !== 'import' || !document.activeElement || document.activeElement === document.body) render(); }); }
  else if (ev.type === 'progress-changed') window.c33.getProgress(PACK).then((p) => { progress = p; if (!document.activeElement || document.activeElement === document.body) render(); });
});

(async () => { state = await window.c33.getState(); await loadData(); await refresh(); if (state.padMode) setPad(true); })();
})();
