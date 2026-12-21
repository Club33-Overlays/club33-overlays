(function () {
'use strict';
// Server progress card (Import tab): who you follow, shared Server Chasing goals, and the host's upload settings.
let st = null, msg = '';

function ago(iso) {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!(m >= 0)) return iso;
  if (m < 2) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 36 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

function render(box, refresh) {
  const { h, clear } = globalThis.C33;
  const rr = () => render(box, refresh);
  if (!st) {
    clear(box).append(h('div', { class: 'card server-card' }, h('h3', {}, 'Server progress'), h('p', { class: 'dim' }, 'Loading…')));
    Promise.resolve(window.c33.setup('server-status')).then((s) => { st = s || {}; rr(); });
    return;
  }
  const set = (name, arg) => Promise.resolve(window.c33.setup(name, arg)).then((s) => { msg = (s && s.error) || ''; if (s) st = s; rr(); if (refresh) refresh(); });
  const d = st.data, hs = (st.settings && st.settings.host) || {};
  const follow = d
    ? h('p', {}, 'Following ', h('b', {}, d.server.name), ` — last change on the server ${ago(d.savedAt)}`, d.uploadedBy ? ` (shared by ${d.uploadedBy})` : '', `. Checks every 5 minutes.`)
    : h('p', { class: 'dim' }, 'No server progress yet. When your host turns on sharing, it shows up here by itself (checked every 5 minutes).');
  const servers = (st.servers || []).length > 1 ? h('p', {}, 'Server: ', h('select', { class: 'follow-server', onchange: (e) => set('server-follow', e.target.value) },
    st.servers.map((id) => h('option', { value: id, selected: (st.settings || {}).follow === id }, id)))) : null;

  // Shared group goals ("Server Chasing")
  let goalsPart = null;
  if (d) {
    const goals = d.groupGoals || [];
    const nameIn = h('input', { type: 'text', class: 'server-goal-name', placeholder: 'e.g. Spark, Iron Ore, Flame 6…' });
    const qtyIn = h('input', { type: 'number', class: 'server-goal-qty', min: '1', value: '10', style: 'width:70px' });
    const kindSel = h('select', { class: 'server-goal-kind' },
      ['material', 'recipe', 'flame', 'boss', 'other'].map((k) => h('option', { value: k }, k)));
    const addGoal = () => {
      const name = nameIn.value.trim();
      if (!name) return;
      const qty = Math.max(1, Math.floor(Number(qtyIn.value) || 1));
      nameIn.value = '';
      set('server-goal-add', { name, qty, kind: kindSel.value });
    };
    goalsPart = h('div', { class: 'server-goals-box' },
      h('h4', {}, '🤝 Server Chasing (shared group goals)'),
      goals.length
        ? h('ul', { class: 'small server-goals-list' }, goals.map((g) => h('li', {},
          h('span', { class: 'tag' }, g.kind), ' ',
          h('b', {}, `${g.qty} × ${g.name}`),
          g.addedBy ? h('span', { class: 'dim' }, ` · by ${g.addedBy}`) : null, ' ',
          st.hasKey ? h('button', { class: 'small server-goal-remove', onclick: () => set('server-goal-remove', g.id) }, 'Remove') : null)))
        : h('p', { class: 'dim small' }, 'No group goals yet.'),
      st.hasKey
        ? h('div', { class: 'row' }, nameIn, qtyIn, kindSel, h('button', { class: 'small server-goal-add', onclick: addGoal }, '+ Add goal'))
        : h('p', { class: 'dim small' }, 'Read-only: anyone with the server upload key can add or remove group goals.'));
  }

  const hostStatus = st.host
    ? (st.host.ok ? h('p', { class: 'small ok' }, `✓ Sharing ${st.host.server ? st.host.server.name : ''}: checked ${ago(st.host.at)}${st.host.uploaded ? ', uploaded changes' : ', no changes'}.`)
      : h('p', { class: 'small error' }, `Not sharing: ${st.host.error}`))
    : null;
  const keyBox = h('input', { type: 'password', class: 'host-key', placeholder: st.hasKey ? 'Key saved — paste a new one to replace it' : 'Paste the upload key (github_pat_…)', autocomplete: 'off' });
  const hostPart = h('div', { class: 'host-part' },
    h('label', {}, h('input', { type: 'checkbox', class: 'host-enabled', checked: !!hs.enabled, onchange: (e) => set('server-host', { enabled: e.target.checked }) }),
      ' I host the server on this PC — share its progress with everyone'),
    hs.enabled ? h('div', { class: 'host-setup' },
      h('p', { class: 'small' }, 'Every 5 minutes this app reads a copy of the server\'s world save (never changes it) and uploads what changed: the server\'s shared recipes and items, the base chest inventory (which base and chest each item is in), plus data for quest research. Building layouts, chest and base coordinates, and player ids are never uploaded.'),
      h('div', { class: 'row' }, keyBox, h('button', { class: 'save-key', onclick: () => { const v = keyBox.value; keyBox.value = ''; set('server-key', v); } }, 'Save key')),
      h('div', { class: 'row small' }, `World save folder: ${hs.folder || 'found automatically'} `, h('button', { class: 'small pick-folder', onclick: () => set('server-pick-folder') }, 'Pick folder…'),
        h('button', { class: 'small sync-now', onclick: () => set('server-sync-now') }, 'Share now')),
      hostStatus) : null);

  clear(box).append(h('div', { class: 'card server-card' }, h('h3', {}, 'Server progress (shared)'), follow, servers,
    d && st.marks ? h('p', { class: 'small' }, `${Object.keys(st.marks.blocks || {}).length} building blocks, ${Object.keys(st.marks.recipes || {}).length} recipes, and ${Object.keys(st.marks.quests || {}).length} quests are tracked on the server.`) : null,
    goalsPart,
    msg ? h('p', { class: 'error small' }, msg) : null, hostPart));
}

function reset() { st = null; msg = ''; }
const api = { render, reset };
globalThis.C33ServerCard = api;
if (typeof module === 'object' && module.exports) module.exports = api;
})();
