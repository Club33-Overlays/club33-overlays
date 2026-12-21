(function () {
'use strict';
// Food, potions, weapon gems, spells, arrows and fishing bait (from enshrouded.tools item pages): buffs and numbers,
// the recipe, what unlocks it and where it is found. Shown as a view on the Recipes tab.
const state = { q: '', kind: '', limit: 80 };
const PAGE = 80;
const KINDS = [['food', 'Food'], ['potion', 'Potions'], ['gem', 'Weapon gems'], ['spell', 'Spells'], ['arrow', 'Arrows'], ['bait', 'Fishing bait']];
const fmtTime = (s) => (!s ? 'instant' : s < 60 ? `${s}s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60}s` : `${s / 60} min`);

function card(x, ctx) {
  const { h, badge } = globalThis.C33;
  const r = x.recipe;
  const where = [
    x.found ? `${x.found.places > 1 ? `${x.found.places} places in the world` : 'One in the world'}${x.found.firstPlace ? ` (e.g. ${x.found.firstPlace})` : ''}` : null,
    x.chests ? `${x.chests} chests can roll it` : null,
    (x.droppedBy || []).length ? `dropped by ${x.droppedBy.join(', ')}` : null,
    x.fishing ? 'caught while fishing' : null,
    (x.from || []).length && !r ? `from ${x.from.join(', ')}` : null].filter(Boolean);
  return h('div', { class: `card consumable rarity-${String(x.rarity || '').toLowerCase()}`, 'data-consumable': x.id },
    h('div', { class: 'row' }, h('b', { class: 'title' }, x.name), h('span', { class: 'tag' }, x.rarity || ''), badge(x),
      h('span', { class: 'dim' }, [x.foodType, x.duration, x.forClass, x.damageType, x.itemLevel ? `item level ${x.itemLevel}` : null].filter(Boolean).join(' · '))),
    (x.stats || []).length ? h('div', { class: 'small cs-stats' }, x.stats.map((s) => `${s.stat} ${s.value}`).join(' · ')) : null,
    (x.perks || []).length ? h('div', { class: 'small dim' }, `Upgrade slots: ${x.perks.join(', ')}`) : null,
    r ? h('div', { class: 'small' }, `${r.station}${(r.needs || []).length ? `, needs ${r.needs.join(' and ')}` : ''} · ${fmtTime(r.seconds)}${r.water ? ` · ${r.water} water` : ''}${r.makes > 1 ? ` · makes ${r.makes}` : ''}: `,
      r.ingredients.map((i) => `${i.qty} × ${i.name}`).join(', ')) : null,
    x.unlock ? h('div', { class: 'small dim' }, `Unlocks: ${x.unlock}`) : null,
    where.length ? h('div', { class: 'small dim' }, `Where: ${where.join(' · ')}`) : (!r ? h('div', { class: 'small dim' }, 'Where: not listed on the source page') : null),
    x.url ? h('a', { class: 'small link', href: '#', onclick: (e) => { e.preventDefault(); ctx.openExternal && ctx.openExternal(x.url); } }, 'Open on enshrouded.tools ↗') : null);
}

function render(root, ctx) {
  const { h, clear } = globalThis.C33;
  const rr = () => render(root, ctx);
  const all = (ctx.data.consumables && ctx.data.consumables.items) || [];
  const q = state.q.toLowerCase();
  const list = all.filter((x) => (!state.kind || x.kind === state.kind)
    && (!q || x.name.toLowerCase().includes(q) || (x.stats || []).some((s) => s.stat.toLowerCase().includes(q))));
  clear(root).append(
    h('div', { class: 'toolbar' },
      h('input', { type: 'search', placeholder: 'Name or effect (e.g. Health, Frost)…', value: state.q, oninput: (e) => { state.q = e.target.value; state.limit = PAGE; rr(); } }),
      h('select', { class: 'kind', onchange: (e) => { state.kind = e.target.value; state.limit = PAGE; rr(); } },
        h('option', { value: '' }, 'Everything'), KINDS.map(([k, label]) => h('option', { value: k, selected: state.kind === k }, label))),
      h('span', { class: 'dim' }, `${list.length} of ${all.length}`)),
    all.length ? h('div', { class: 'list' }, list.slice(0, state.limit).map((x) => card(x, ctx))) : h('div', { class: 'dim' }, 'No item data loaded.'),
    list.length > state.limit ? h('button', { class: 'more', onclick: () => { state.limit += PAGE; rr(); } }, `Show more (${list.length - state.limit} left)`) : null);
}

const api = { render };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).consumables = api;
})();
