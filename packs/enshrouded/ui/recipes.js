(function () {
'use strict';
// Recipe tracker: mark unlocked, pin recipes with a craft count, and see what you still need.
const state = { q: '', station: '', unlockedOnly: false };

function needsBlock(ctx, rerender) {
  const { h } = globalThis.C33;
  const needs = ctx.lib.allNeeds(ctx.data, ctx.progress);
  if (!needs.length) return h('div', { class: 'needs empty dim' }, 'Pin a recipe (or an upgrade on the Gear tab) to see what you still need.');
  const setHave = (name, v) => ctx.setProgress({ have: { [name]: Math.max(0, Math.floor(+v || 0)) } }).then(rerender);
  return h('div', { class: 'needs card' },
    h('h3', {}, 'Still needed'),
    h('table', {}, needs.map((n) => h('tr', { class: n.missing ? 'missing' : 'ok' },
      h('td', {}, n.name, n.unknownQty ? h('span', { class: 'unverified', title: 'Quantity not known; counted as 1' }, '?') : null),
      h('td', { class: 'num' }, `${n.have} / ${n.need}`),
      h('td', {}, h('input', { type: 'number', min: '0', class: 'have', value: String(n.have), title: 'How many you have', onchange: (e) => setHave(n.name, e.target.value) })),
      h('td', {}, n.missing ? h('a', { href: '#', class: 'link', onclick: (e) => { e.preventDefault(); ctx.openTool('farming', { material: n.name }); } }, 'where to farm ▸') : '✓')))));
}

function render(root, ctx) {
  const { h, badge, clear } = globalThis.C33;
  const rr = () => render(root, ctx);
  const rp = ctx.progress.recipes || {};
  const unlocked = rp.unlocked || {}, pinned = rp.pinned || [];
  const all = ctx.data.recipes || [];
  const stations = [...new Set(all.map((r) => r.station).filter(Boolean))].sort();
  const list = all.filter((r) => (!state.station || r.station === state.station) && (!state.unlockedOnly || unlocked[r.id])
    && (!state.q || r.name.toLowerCase().includes(state.q.toLowerCase()) || r.ingredients.some((i) => i.name.toLowerCase().includes(state.q.toLowerCase()))));
  const setPins = (next) => ctx.setProgress({ recipes: { pinned: next } }).then(rr);

  clear(root).append(
    h('div', { class: 'split' },
      h('div', { class: 'col' },
        h('div', { class: 'toolbar' },
          h('input', { type: 'search', placeholder: 'Recipe or ingredient…', value: state.q, oninput: (e) => { state.q = e.target.value; rr(); } }),
          h('select', { onchange: (e) => { state.station = e.target.value; rr(); } }, h('option', { value: '' }, 'All stations'), stations.map((s) => h('option', { value: s, selected: s === state.station }, s))),
          h('label', {}, h('input', { type: 'checkbox', checked: state.unlockedOnly, onchange: (e) => { state.unlockedOnly = e.target.checked; rr(); } }), ' Unlocked only')),
        h('div', { class: 'list' }, list.map((r) => {
          const pin = pinned.find((p) => p.id === r.id);
          return h('div', { class: 'card recipe', 'data-recipe': r.id },
            h('div', { class: 'row' },
              h('label', { class: 'title' }, h('input', { type: 'checkbox', class: 'unlock', title: 'I have this recipe', checked: !!unlocked[r.id],
                onchange: (e) => ctx.setProgress({ recipes: { unlocked: { [r.id]: e.target.checked } } }).then(rr) }), ' ', r.name),
              badge(r), h('span', { class: 'dim' }, `${r.station}${r.yield > 1 ? ` · makes ${r.yield}` : ''}`),
              pin
                ? h('span', { class: 'pinned' }, '× ', h('input', { type: 'number', min: '1', class: 'crafts', value: String(pin.crafts),
                  onchange: (e) => setPins(pinned.map((p) => (p.id === r.id ? { id: r.id, crafts: Math.max(1, Math.floor(+e.target.value || 1)) } : p))) }),
                h('button', { class: 'unpin', onclick: () => setPins(pinned.filter((p) => p.id !== r.id)) }, 'Unpin'))
                : h('button', { class: 'pin', onclick: () => setPins([...pinned, { id: r.id, crafts: 1 }]) }, '📌 Pin')),
            h('div', { class: 'small' }, r.ingredients.map((i) => `${i.qty ?? '?'} × ${i.name}`).join(' · ')));
        }))),
      h('div', { class: 'col side' }, needsBlock(ctx, rr))));
}

const api = { render, needsBlock };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).recipes = api;
})();
