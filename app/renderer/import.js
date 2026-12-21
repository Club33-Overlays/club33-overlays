(function () {
'use strict';
// Import tab: pick a character save → see what it holds → Apply fills the active profile.
// The app reads a temporary copy of the save; the game's file is never changed.
const ui = { saves: null, chosen: null, preview: null, done: null, error: '' };

function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 2) return 'just now';
  if (m < 60) return `${m} min ago`;
  const hrs = Math.round(m / 60);
  if (hrs < 36) return `${hrs} h ago`;
  return `${Math.round(hrs / 24)} days ago`;
}
const num = (n) => Number(n || 0).toLocaleString('en-US');

function render(root, deps) {
  const { h, clear } = globalThis.C33;
  const rr = () => render(root, deps);
  if (ui.saves === null) {
    ui.saves = [];
    clear(root).append(h('div', { class: 'card' }, h('h3', {}, 'Import your character'), h('p', { class: 'dim' }, 'Looking for your Enshrouded saves…')));
    Promise.resolve(window.c33.setup('char-list')).then((list) => { ui.saves = Array.isArray(list) ? list : []; rr(); });
    return;
  }

  const choose = async (save) => {
    ui.chosen = save; ui.preview = null; ui.done = null; ui.error = '';
    const r = await window.c33.setup('char-preview', { path: save.path });
    if (r && r.ok) ui.preview = r.summary; else ui.error = (r && r.error) || 'Couldn\'t read this save.';
    rr();
  };
  const pick = async () => { const s = await window.c33.setup('char-pick'); if (s) { ui.saves = [s, ...ui.saves.filter((x) => x.path !== s.path)]; choose(s); } };

  const list = ui.saves.length
    ? h('table', { class: 'saves' }, ui.saves.map((s) => h('tr', { 'data-save': s.path, class: ui.chosen && ui.chosen.path === s.path ? 'sel' : '' },
      h('td', {}, h('b', {}, s.name || s.file)), h('td', {}, s.level ? `Level ${s.level}` : ''),
      h('td', { class: 'dim small' }, `saved ${ago(s.mtimeMs)}`),
      h('td', {}, s.error ? h('span', { class: 'error small' }, s.error) : h('button', { class: 'preview', onclick: () => choose(s) }, 'Preview')))))
    : h('p', { class: 'import-empty' }, 'No Enshrouded character saves found in Steam. If your saves are somewhere else, pick the file (characterN.ksd).');

  let detail = null;
  if (ui.error) detail = h('div', { class: 'error' }, ui.error);
  else if (ui.done) {
    detail = h('div', { class: 'card import-done' }, h('h3', {}, `✓ Imported ${ui.done.name}`),
      h('p', {}, 'Your build is in the Builds tab as "From game", and carried items now count toward "Still needed".'),
      h('button', { onclick: () => deps.openTool('builds') }, 'Open Builds'));
  } else if (ui.preview) {
    const s = ui.preview;
    const renameDefault = /^main$/i.test(deps.profileName || '') && s.name;
    const renameBox = h('input', { type: 'checkbox', class: 'rename-profile', checked: !!renameDefault });
    detail = h('div', { class: 'card import-summary' },
      h('h3', {}, `${s.name}: Level ${s.level} (${num(s.xp)} XP)`),
      h('ul', {},
        h('li', {}, `${s.skillPoints} skill points (${s.skills} skills) → a build named "From game" in Builds`),
        h('li', {}, `${s.gear} gear slots worn → added to that build`),
        h('li', {}, `${s.itemKinds} kinds of items (${num(s.itemCount)} total) in your bags → "have" counts for recipes and upgrades`),
        s.quests ? h('li', {}, `${s.quests} completed quests auto-checked from save`) : null),
      h('p', { class: 'small dim' }, 'Manual ticks are always kept; 10 base/shelter live-check quests stay hand-tracked, and chest contents live in the world save.'),
      (s.warnings || []).length ? h('p', { class: 'small unverified' }, s.warnings.join(' · ')) : null,
      h('p', { class: 'small' }, 'Re-importing replaces the previous "From game" build and refreshes counts it set. Counts you typed for other items stay.'),
      s.name && deps.profileName !== s.name ? h('label', { class: 'small' }, renameBox, ` Rename this profile ("${deps.profileName}") to "${s.name}"`) : null,
      h('div', { class: 'row' },
        h('button', { class: 'primary apply-import', onclick: async () => {
          const r = await window.c33.setup('char-apply', { path: ui.chosen.path });
          if (!r || !r.ok) { ui.error = (r && r.error) || 'Import failed. Nothing was changed.'; rr(); return; }
          if (renameBox.checked && deps.profileId) await window.c33.renameProfile(deps.profileId, s.name);
          ui.done = r.summary; ui.preview = null; rr();
          if (deps.onApplied) deps.onApplied();
        } }, `Apply to profile "${deps.profileName}"`),
        h('button', { onclick: () => { ui.preview = null; ui.chosen = null; rr(); } }, 'Cancel')));
  }

  const serverBox = h('div', {});
  if (globalThis.C33ServerCard) globalThis.C33ServerCard.render(serverBox, deps.onApplied);
  clear(root).append(h('div', { class: 'card' }, h('h3', {}, 'Import your character'),
    h('p', {}, 'Reads a copy of your character save (read-only — the game\'s file is never changed) and fills in this profile. Import again any time; the game saves every few minutes.'),
    list,
    h('div', { class: 'row' }, h('button', { class: 'pick-save', onclick: pick }, 'Pick a save file…'),
      h('button', { onclick: () => { ui.saves = null; ui.chosen = null; ui.preview = null; ui.done = null; ui.error = ''; rr(); } }, 'Refresh list'))),
  detail, serverBox);
}

function reset() { ui.saves = null; ui.chosen = null; ui.preview = null; ui.done = null; ui.error = ''; }

const api = { render, reset };
globalThis.C33Import = api;
if (typeof module === 'object' && module.exports) module.exports = api;
})();
