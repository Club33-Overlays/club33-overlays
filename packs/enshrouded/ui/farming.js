(function () {
'use strict';
// Farming locations: for a material or item, every place the data mentions it.
const state = { material: '' };
const TEXT_FIELDS = ['name', 'unlock', 'why', 'where', 'procedure', 'note', 'detail', 'role', 'method'];

function sourcesFor(data, material) {
  const m = material.trim().toLowerCase();
  if (!m) return [];
  const hits = [];
  const mentions = (x) => TEXT_FIELDS.some((f) => typeof x[f] === 'string' && x[f].toLowerCase().includes(m));
  for (const r of data.recipes || []) if (r.name.toLowerCase() === m) hits.push({ kind: 'Craft it', title: `${r.name} at ${r.station}`, text: r.ingredients.map((i) => `${i.qty ?? '?'} × ${i.name}`).join(' · '), x: r });
  for (const u of data.unlocks || []) if (mentions(u)) hits.push({ kind: 'How to get / unlock', title: u.name, text: u.unlock, x: u });
  for (const l of data.locations || []) if (mentions(l)) hits.push({ kind: 'Location', title: `${l.name}${l.region ? ` (${l.region})` : ''}`, text: l.why || l.where || '', x: l });
  for (const s of data.survivors || []) if (mentions(s)) hits.push({ kind: 'Survivor / vendor', title: `${s.name} — ${s.role || ''}`, text: s.where || s.why || '', x: s });
  for (const b of data.bosses || []) if (mentions(b)) hits.push({ kind: 'Boss', title: `${b.name}${b.region ? ` (${b.region})` : ''}`, text: b.why || '', x: b });
  for (const r of data.recipes || []) if (r.name.toLowerCase() !== m && r.ingredients.some((i) => i.name.toLowerCase() === m)) hits.push({ kind: 'Used in', title: r.name, text: r.station, x: r });
  return hits;
}

function render(root, ctx, opts) {
  const { h, badge, clear } = globalThis.C33;
  if (opts && opts.material) state.material = opts.material;
  const rr = () => render(root, ctx);
  const needs = ctx.lib.allNeeds(ctx.data, ctx.progress).filter((n) => n.missing > 0);
  const hits = sourcesFor(ctx.data, state.material);
  clear(root).append(
    h('div', { class: 'toolbar' },
      h('input', { type: 'search', class: 'material', placeholder: 'Material or item (e.g. Resin)…', value: state.material, oninput: (e) => { state.material = e.target.value; rr(); } }),
      needs.length ? h('span', { class: 'dim' }, 'Missing now: ', needs.map((n) => h('a', { href: '#', class: 'chip', onclick: (e) => { e.preventDefault(); state.material = n.name; rr(); } }, n.name))) : null),
    h('div', { class: 'farm-results list' },
      !state.material ? h('div', { class: 'dim' }, 'Type a material, or click one you are missing.')
        : !hits.length ? h('div', { class: 'dim' }, `Nothing in the data mentions "${state.material}" yet.`)
          : hits.map((x) => h('div', { class: 'card' }, h('div', { class: 'row' }, h('span', { class: 'tag' }, x.kind), h('b', {}, x.title), badge(x.x)), x.text ? h('div', { class: 'small' }, x.text) : null))));
}

const api = { render, sourcesFor };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).farming = api;
})();
