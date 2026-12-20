(function () {
'use strict';
// The in-game overlay: bar (move, character, pin, lock, hide), panels, corner resize grip.
const PACK = new URLSearchParams(location.search).get('pack') || 'enshrouded';
const $ = (id) => document.getElementById(id);
let data = null, progress = {}, st = null, game = { sessionStart: null, screen: null }, update = null;

async function loadData() {
  const out = {};
  for (const n of ['quests', 'recipes', 'unlocks', 'flames', 'altars', 'locations', 'survivors', 'bosses', 'skills', 'items']) out[n] = await window.c33.packData(PACK, n);
  data = out;
}

function render() {
  if (!data || !st) return;
  const ov = st.overlays[PACK] || {};
  const searchFocused = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-panel="search"]');
  if (searchFocused) return;   // don't yank the search box while typing
  window.C33Tools.panels.renderPanels($('body'), {
    data, lib: window.C33E, progress, panels: ov.panels || [], events: game,
    openMain: (tab, opts) => window.c33.openMain(tab, opts),
  });
}

let upProg = null;
async function startUpdate() {
  upProg = { status: 'downloading', pct: 0 }; renderUpdate();
  const r = await window.c33.setup('download-update');
  if (!r || r.mode !== 'auto') { upProg = null; renderUpdate(); window.c33.openMain('update'); }   // can't self-update: show the manual steps
}
function renderUpdate() {
  const { h, clear, updateStatusText } = window.C33;
  const slot = clear($('update-slot'));
  if (!update) return;
  const busy = upProg && upProg.status !== 'error';
  slot.append(h('div', { class: 'update-banner' }, upProg ? updateStatusText(upProg, update.version) : `⬆ Update ${update.version} is out`, h('span', { class: 'spacer' }),
    busy ? null : h('button', { onclick: startUpdate }, upProg ? 'Try again' : 'Update now')));
}

function applyOverlayState(s) {
  $('ov').classList.toggle('locked', !!s.locked);
  $('lock').textContent = s.locked ? '🔒' : '🔓';
  $('pin').classList.toggle('off', !s.pinned);
  $('pin').title = s.pinned ? 'Always on top: ON (click to turn off)' : 'Always on top: OFF (click to turn on)';
  $('locked-hint').textContent = `Locked — clicks go to the game. Press ${st ? st.settings.hotkeys.lock : 'the lock hotkey'} to unlock.`;
}

async function refresh() {
  st = await window.c33.getState();
  progress = await window.c33.getProgress(PACK);
  game = Object.assign({ sessionStart: null, screen: null }, (st.game || {})[PACK] || {});
  $('app-version').textContent = `v${st.version}`;
  $('prof').textContent = `👤 ${st.profile.name}${progress.character && progress.character.level ? ` · Lv ${progress.character.level}` : ''}`;
  applyOverlayState(st.overlays[PACK] || {});
  update = st.update || null; renderUpdate();
  render();
}

$('import').onclick = () => window.c33.openMain('import');
$('pin').onclick = () => window.c33.overlay.pin();
$('lock').onclick = () => window.c33.overlay.lock();
$('hide').onclick = () => window.c33.overlay.hide();
$('prof').onclick = async () => {
  const { profiles, active } = await window.c33.listProfiles();
  if (profiles.length < 2) { window.c33.openMain('quests'); return; }
  const i = profiles.findIndex((p) => p.id === active.id);
  await window.c33.switchProfile(profiles[(i + 1) % profiles.length].id);
};

// Corner grip: resize by dragging (works even where the OS edge-resize of transparent windows doesn't).
(() => {
  let start = null;
  $('resize').addEventListener('mousedown', (e) => { start = { x: e.screenX, y: e.screenY, w: window.innerWidth, h: window.innerHeight }; e.preventDefault(); });
  window.addEventListener('mousemove', (e) => { if (start) window.c33.setup('resize-overlay', { packId: PACK, width: start.w + e.screenX - start.x, height: start.h + e.screenY - start.y }); });
  window.addEventListener('mouseup', () => { if (start) { start = null; window.c33.setup('resize-overlay', { packId: PACK, done: true }); } });
})();

const pad = window.C33.createPadNav($('ov'));
function setPad(on) { $('ov').classList.toggle('pad-mode', !!on); pad.setActive(on); }

window.c33.onOverlayState((s) => applyOverlayState(s));
window.c33.onEvent((ev) => {
  if (ev.type === 'pad-mode') { setPad(ev.on); return; }
  if (ev.type === 'pad') { pad.press(ev.button); return; }
  if (ev.type === 'game' && ev.packId === PACK) { game = Object.assign(game, ev.state); render(); }
  else if (ev.type === 'update' && ev.status === 'available') { update = ev.update; renderUpdate(); }
  else if (ev.type === 'update' && window.C33.UPDATE_STATES.includes(ev.status)) { if (ev.update) update = ev.update; upProg = ev; renderUpdate(); }
  else if (['progress-changed', 'profile-changed', 'settings-changed'].includes(ev.type)) refresh();
});
setInterval(() => { if (game.sessionStart) render(); }, 1000);

(async () => { await loadData(); await refresh(); if (st && st.padMode) setPad(true); })();
})();
