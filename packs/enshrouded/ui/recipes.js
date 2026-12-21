(function () {
'use strict';
// Recipe tracker: mark unlocked, pin recipes with a craft count, and see what you still need.
const state = { q: '', station: '', unlockedOnly: false, view: 'recipes', limit: 120 };
const PAGE = 120;
const fmtTime = (s) => (!s ? 'instant' : s < 60 ? `${s}s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60}s` : `${s / 60} min`);
const icon = (kind, e) => (globalThis.C33Tools && globalThis.C33Tools.icons ? globalThis.C33Tools.icons.icon(kind, e) : null);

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
  const views = h('div', { class: 'view-switch' }, [['recipes', 'Recipes'], ['items', 'Food, gems & spells'], ['blocks', 'Building blocks']].map(([id, label]) =>
    h('button', { class: `view-${id}${state.view === id ? ' active' : ''}`, onclick: () => { state.view = id; rr(); } }, label)));
  const cons = (typeof require === 'function' ? (() => { try { return require('./consumables.js'); } catch (e) { return null; } })() : null) || (globalThis.C33Tools && globalThis.C33Tools.consumables);
  if (state.view === 'items' && cons) {
    const box = h('div', {});
    clear(root).append(views, box);
    cons.render(box, ctx);
    return;
  }
  if (state.view === 'blocks' && globalThis.C33Tools && globalThis.C33Tools.blocks) {
    const box = h('div', {});
    clear(root).append(views, box);
    globalThis.C33Tools.blocks.render(box, { ...ctx, setProgress: (p) => ctx.setProgress(p).then((x) => { rr(); return x; }) });
    return;
  }
  const game = ctx.progress.gameRecipes || {};
  const onServer = (ctx.server && ctx.server.marks && ctx.server.marks.recipes) || {};
  const rp = ctx.progress.recipes || {};
  const unlocked = rp.unlocked || {}, pinned = rp.pinned || [];
  const all = ctx.data.recipes || [];
  const stations = [...new Set(all.map((r) => r.station).filter(Boolean))].sort();
  const list = all.filter((r) => (!state.station || r.station === state.station) && (!state.unlockedOnly || unlocked[r.id] || game[r.id] || onServer[r.id])
    && (!state.q || r.name.toLowerCase().includes(state.q.toLowerCase()) || r.ingredients.some((i) => i.name.toLowerCase().includes(state.q.toLowerCase()))));
  const setPins = (next) => ctx.setProgress({ recipes: { pinned: next } }).then(rr);

  clear(root).append(
    views,
    h('div', { class: 'split' },
      h('div', { class: 'col' },
        h('div', { class: 'toolbar' },
          h('input', { type: 'search', placeholder: 'Recipe or ingredient…', value: state.q, oninput: (e) => { state.q = e.target.value; state.limit = PAGE; rr(); } }),
          h('select', { onchange: (e) => { state.station = e.target.value; state.limit = PAGE; rr(); } }, h('option', { value: '' }, 'All stations'), stations.map((s) => h('option', { value: s, selected: s === state.station }, s))),
          h('label', {}, h('input', { type: 'checkbox', checked: state.unlockedOnly, onchange: (e) => { state.unlockedOnly = e.target.checked; rr(); } }), ' Unlocked only'),
          h('span', { class: 'dim' }, `${list.length} recipes`)),
        h('div', { class: 'list' }, list.slice(0, state.limit).map((r) => {
          const pin = pinned.find((p) => p.id === r.id);
          return h('div', { class: 'card recipe', 'data-recipe': r.id },
            h('div', { class: 'row' },
              h('label', { class: 'title' }, h('input', { type: 'checkbox', class: 'unlock', title: 'I have this recipe', checked: !!unlocked[r.id],
                onchange: (e) => ctx.setProgress({ recipes: { unlocked: { [r.id]: e.target.checked } } }).then(rr) }), ' ', icon('recipe', r), ' ', r.name),
              badge(r), h('span', { class: 'dim' }, `${r.station}${r.yield > 1 ? ` · makes ${r.yield}` : ''}`),
              game[r.id] === 'crafted' ? h('span', { class: 'small ok', title: 'Your save says you have crafted this' }, '✓ crafted')
                : game[r.id] === 'known' ? h('span', { class: 'small unverified', title: 'Your save says you picked one up; that probably means the recipe is unlocked' }, 'picked up')
                : onServer[r.id] ? h('span', { class: 'small ok', title: 'Known on your server (shared by the host)' }, '✓ on the server') : null,
              pin
                ? h('span', { class: 'pinned' }, '× ', h('input', { type: 'number', min: '1', class: 'crafts', value: String(pin.crafts),
                  onchange: (e) => setPins(pinned.map((p) => (p.id === r.id ? { id: r.id, crafts: Math.max(1, Math.floor(+e.target.value || 1)) } : p))) }),
                h('button', { class: 'unpin', onclick: () => setPins(pinned.filter((p) => p.id !== r.id)) }, 'Unpin'))
                : h('button', { class: 'pin', onclick: () => setPins([...pinned, { id: r.id, crafts: 1 }]) }, '📌 Pin')),
            h('div', { class: 'small' }, r.ingredients.map((i) => `${i.qty ?? '?'} × ${i.name}`).join(' · ')),
            (r.seconds !== undefined || r.needs || r.water || r.level) ? h('div', { class: 'small dim recipe-facts' }, [
              r.seconds !== undefined ? fmtTime(r.seconds) : null, (r.needs || []).length ? `needs ${r.needs.join(' and ')}` : null,
              r.water ? `${r.water} water` : null, r.level ? `Lv ${r.level}` : null, r.category || null].filter(Boolean).join(' · ')) : null);
        })),
        list.length > state.limit ? h('button', { class: 'more', onclick: () => { state.limit += PAGE; rr(); } }, `Show more (${list.length - state.limit} left)`) : null),
      h('div', { class: 'col side' }, needsBlock(ctx, rr))));
}

const api = { render, needsBlock };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).recipes = api;
})();
