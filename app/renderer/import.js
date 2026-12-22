(function () {
'use strict';
// Import tab: pick a character save → see what it holds → Apply fills the active profile.
// The app reads a temporary copy of the save; the game's file is never changed.
const ui = { saves: null, chosen: null, preview: null, done: null, error: '', chars: [], confirmDel: null, busy: '' };
const PACK = 'enshrouded';
const baseName = (f) => String(f || '').split(/[\\/]/).pop();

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

  // Characters (profiles): refreshed each render; re-render only when they changed.
  if (window.c33.profileSummaries) Promise.resolve(window.c33.profileSummaries(PACK)).then((list) => {
    if (Array.isArray(list) && JSON.stringify(list) !== JSON.stringify(ui.chars)) { ui.chars = list; rr(); }
  }).catch(() => {});
  const linkOf = (save) => ui.chars.find((c) => c.saveFile && c.saveFile === save.path) || null;
  const applyTo = async (save) => {
    const r = await window.c33.setup('char-apply', { path: save.path });
    if (!r || !r.ok) { ui.error = (r && r.error) || 'Import failed. Nothing was changed.'; rr(); return null; }
    await window.c33.setProgress(PACK, { saveFile: save.path });
    ui.done = r.summary; ui.preview = null; ui.chosen = save; rr();
    if (deps.onApplied) deps.onApplied();
    return r;
  };
  const asNew = async (save) => {
    ui.busy = save.path; rr();
    const p = await window.c33.addProfile(save.name || baseName(save.file || save.path).replace(/\.ksd$/i, ''));
    await window.c33.switchProfile(p.id);
    await applyTo(save);
    ui.busy = ''; rr();
  };
  const switchUpdate = async (save, c) => { await window.c33.switchProfile(c.id); await applyTo(save); };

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
      h('td', { class: 'small' }, (() => { const c = linkOf(s); return c ? (c.active ? '→ this character' : `→ ${c.name}`) : h('span', { class: 'dim' }, 'not a character here yet'); })()),
      h('td', { class: 'row' }, s.error ? h('span', { class: 'error small' }, s.error) : (() => {
        const c = linkOf(s);
        if (c && !c.active) return h('button', { class: 'switch-update', onclick: () => switchUpdate(s, c) }, `Switch to ${c.name} and update`);
        return [h('button', { class: 'preview', onclick: () => choose(s) }, c ? 'Update' : 'Preview'),
          c ? null : h('button', { class: 'as-new', disabled: ui.busy === s.path, onclick: () => asNew(s) }, 'Import as a new character')];
      })()))))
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
          if (renameBox.checked && deps.profileId) await window.c33.renameProfile(deps.profileId, s.name);
          await applyTo(ui.chosen);
        } }, `Apply to profile "${deps.profileName}"`),
        h('button', { onclick: () => { ui.preview = null; ui.chosen = null; rr(); } }, 'Cancel')));
  }

  const characters = h('div', { class: 'card characters' }, h('h3', {}, 'Your characters'),
    h('p', { class: 'small dim' }, 'Each character keeps its own progress, builds and imported save. Switch here, at the top of the window, or by clicking 👤 on the overlay.'),
    h('table', { class: 'char-list' }, ui.chars.map((c) => h('tr', { 'data-profile': c.id, class: c.active ? 'sel' : '' },
      h('td', {}, h('input', { class: 'rename', value: c.name, 'aria-label': 'Character name', onchange: async (e) => { if (e.target.value.trim()) await window.c33.renameProfile(c.id, e.target.value.trim()); } })),
      h('td', { class: 'small' }, [c.level ? `Level ${c.level}` : 'not imported', c.saveFile ? ` · ${baseName(c.saveFile)}` : '', ` · ${c.builds} build${c.builds === 1 ? '' : 's'}`].join('')),
      h('td', { class: 'row' }, c.active ? h('span', { class: 'tag' }, 'playing') : h('button', { class: 'switch', onclick: () => window.c33.switchProfile(c.id) }, 'Switch'),
        ui.chars.length > 1 ? h('button', { class: `delete danger small${ui.confirmDel === c.id ? ' confirm' : ''}`, onclick: async () => {
          if (ui.confirmDel !== c.id) { ui.confirmDel = c.id; rr(); return; }
          ui.confirmDel = null; await window.c33.deleteProfile(c.id);
        } }, ui.confirmDel === c.id ? `Sure? Delete ${c.name} and its progress` : 'Delete') : null)))),
    h('button', { class: 'add-character', onclick: async () => { const p = await window.c33.addProfile(`Character ${ui.chars.length + 1}`); await window.c33.switchProfile(p.id); } }, '+ New empty character'));
  const serverBox = h('div', {});
  if (globalThis.C33ServerCard) globalThis.C33ServerCard.render(serverBox, deps.onApplied);
  clear(root).append(window.c33.profileSummaries ? characters : null, h('div', { class: 'card' }, h('h3', {}, 'Import your character'),
    h('p', {}, 'Reads a copy of your character save (read-only — the game\'s file is never changed) and fills in the character you are playing, or a new one. Import again any time; the game saves every few minutes.'),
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
