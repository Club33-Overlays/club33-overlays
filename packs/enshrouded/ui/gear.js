(function () {
'use strict';
// Gear: compare two items, keep a chasing list, add your own items, plan upgrade levels.
const state = { a: '', b: '' };
const icon = (kind, e) => (globalThis.C33Tools && globalThis.C33Tools.icons ? globalThis.C33Tools.icons.icon(kind, e) : null);

function allItems(ctx) { return [...(ctx.data.items || []), ...((ctx.progress.customItems) || []).map((i) => ({ ...i, custom: true }))]; }

function parseStats(text) {
  const stats = {};
  for (const part of String(text).split(/[,\n]/)) {
    const m = /^\s*([^:=]+?)\s*[:=]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(part);
    if (m) stats[m[1].trim()] = +m[2];
  }
  return stats;
}

function render(root, ctx) {
  const { h, badge, clear, uid } = globalThis.C33;
  const rr = () => render(root, ctx);
  const items = allItems(ctx);
  const byId = (id) => items.find((i) => i.id === id);
  const chasing = ctx.progress.chasing || [];
  const upgrades = ctx.progress.upgrades || [];
  const pick = (cls, key) => h('select', { class: cls, onchange: (e) => { state[key] = e.target.value; rr(); } },
    h('option', { value: '' }, '— choose item —'), items.map((i) => h('option', { value: i.id, selected: state[key] === i.id }, `${i.name}${i.slot ? ` (${i.slot})` : ''}`)));
  const a = byId(state.a), b = byId(state.b);
  const rows = a && b ? ctx.lib.compareItems(a, b) : [];

  const mine = ctx.progress.itemUpgrades || {};
  const tracks = [{ id: 'flame', name: 'Flame Altar (Flame level)', levels: ctx.data.flames || [] }, { id: 'altar', name: 'Altar size', levels: ctx.data.altars || [] },
    ...items.filter((i) => (mine[i.id] || i.upgradeLevels || []).length).map((i) => ({ id: i.id, name: i.name, levels: (mine[i.id] && mine[i.id].length) ? mine[i.id] : i.upgradeLevels }))];
  const parseIngs = (text) => String(text).split(/[,\n]/).map((part) => /^\s*([^:=]+?)\s*[:=]\s*(\d+)\s*$/.exec(part)).filter(Boolean).map((m) => ({ name: m[1].trim(), qty: +m[2] }));
  const nu = { itemId: tracks[0].id, from: 1, to: 2 };

  const cs = globalThis.C33Tools && globalThis.C33Tools.charscreen;
  clear(root).append(
    cs ? cs.render(ctx) : null,
    h('div', { class: 'split' },
      h('div', { class: 'col' },
        h('div', { class: 'card' }, h('h3', {}, 'Compare'),
          h('div', { class: 'row' }, pick('cmp-a', 'a'), h('span', {}, 'vs'), pick('cmp-b', 'b')),
          a && b ? (rows.length ? h('table', { class: 'compare' }, h('tr', {}, h('th', {}, 'Stat'), h('th', {}, icon('gear', a), ' ', a.name), h('th', {}, icon('gear', b), ' ', b.name), h('th', {}, 'Δ')),
            rows.map((r) => h('tr', { 'data-stat': r.stat, class: `better-${r.better}` }, h('td', {}, r.stat), h('td', { class: 'num' }, r.a), h('td', { class: 'num' }, r.b), h('td', { class: 'num' }, r.better === 'same' ? '=' : `${r.better === 'b' ? '▲' : '▼'} ${r.diff}`))))
            : h('div', { class: 'dim' }, 'No stats recorded for these items yet. Add your own item below with its stats.'))
            : h('div', { class: 'dim' }, 'Pick two items to compare.'),
          a && b ? h('div', { class: 'row' }, badge(a), badge(b),
            h('button', { onclick: () => ctx.setProgress({ chasing: [...new Set([...chasing, b.id])] }).then(rr) }, `Chase ${b.name}`)) : null),
        h('div', { class: 'card' }, h('h3', {}, 'Add your own item'),
          h('div', { class: 'small dim' }, 'Copy the stats from the game tooltip, one per line, like "damage: 42".'),
          h('input', { class: 'ci-name', placeholder: 'Item name' }), h('input', { class: 'ci-slot', placeholder: 'Slot (Weapon, Head…)' }),
          h('textarea', { class: 'ci-stats', rows: '4', placeholder: 'damage: 42\narmor: 10' }),
          h('button', { onclick: () => {
            const name = root.querySelector('.ci-name').value.trim(); if (!name) return;
            const item = { id: `custom-${uid()}`, name, slot: root.querySelector('.ci-slot').value.trim(), stats: parseStats(root.querySelector('.ci-stats').value), source: ['you'], verified: true };
            ctx.setProgress({ customItems: [...(ctx.progress.customItems || []), item] }).then(rr);
          } }, 'Add item'))),
      h('div', { class: 'col side' },
        h('div', { class: 'card' }, h('h3', {}, 'Chasing'),
          chasing.length ? h('ul', {}, chasing.map((id) => { const it = byId(id); return h('li', {}, it ? icon('gear', it) : null, ' ', it ? it.name : id, ' ', h('button', { class: 'small', onclick: () => ctx.setProgress({ chasing: chasing.filter((x) => x !== id) }).then(rr) }, '✕')); }))
            : h('div', { class: 'dim' }, 'Compare items and press "Chase" to add one.')),
        h('div', { class: 'card' }, h('h3', {}, 'Upgrade plans'),
          upgrades.map((u, idx) => {
            const t = tracks.find((x) => x.id === u.itemId);
            let cost = []; try { cost = ctx.lib.upgradeCost(t ? t.levels : [], +u.from, +u.to); } catch { cost = null; }
            return h('div', { class: 'upgrade' }, t && byId(t.id) ? [icon('gear', t), ' '] : null, h('b', {}, t ? t.name : u.itemId), ` ${u.from} → ${u.to}: `,
              cost ? cost.map((c) => `${c.qty} × ${c.name}`).join(' · ') : h('span', { class: 'unverified' }, 'no data for those levels'),
              ' ', h('button', { class: 'small', onclick: () => ctx.setProgress({ upgrades: upgrades.filter((_, i) => i !== idx) }).then(rr) }, '✕'));
          }),
          h('div', { class: 'row' },
            h('select', { onchange: (e) => { nu.itemId = e.target.value; } }, tracks.map((t) => h('option', { value: t.id }, t.name))),
            h('input', { type: 'number', min: '0', value: '1', class: 'up-from', onchange: (e) => { nu.from = +e.target.value; } }), '→',
            h('input', { type: 'number', min: '1', value: '2', class: 'up-to', onchange: (e) => { nu.to = +e.target.value; } }),
            h('button', { onclick: () => ctx.setProgress({ upgrades: [...upgrades, { ...nu }] }).then(rr) }, 'Plan upgrade')),
          h('div', { class: 'small dim' }, 'Planned upgrades add their materials to "Still needed" and the overlay.')),
        h('div', { class: 'card' }, h('h3', {}, 'Add upgrade levels to an item'),
          h('div', { class: 'small dim' }, 'Open the Item Upgrade menu in the game and copy what each level costs. Then plan the upgrade above.'),
          h('select', { class: 'ul-item' }, items.map((i) => h('option', { value: i.id }, i.name))),
          h('div', { class: 'row' }, 'Level', h('input', { type: 'number', min: '1', value: '2', class: 'ul-level' })),
          h('input', { class: 'ul-ings', placeholder: 'Iron Bars: 4, Resin: 1' }),
          h('button', { class: 'ul-add', onclick: () => {
            const id = root.querySelector('select.ul-item').value, level = Math.floor(+root.querySelector('input.ul-level').value);
            const ingredients = parseIngs(root.querySelector('input.ul-ings').value);
            if (!id || !(level >= 1) || !ingredients.length) return;
            const levels = [...(mine[id] || []).filter((l) => l.level !== level), { level, ingredients }].sort((a, b) => a.level - b.level);
            ctx.setProgress({ itemUpgrades: { [id]: levels } }).then(rr);
          } }, 'Save level'),
          Object.keys(mine).length ? h('ul', { class: 'small' }, Object.entries(mine).map(([id, lv]) => h('li', {}, `${(byId(id) || {}).name || id}: levels ${lv.map((l) => l.level).join(', ')}`))) : null))));
  // Every gear item in the database, with its icon (compare picks two of these).
  root.append(h('div', { class: 'card gear-list' }, h('h3', {}, `All gear (${items.length})`),
    h('div', { class: 'gear-grid' }, [...items].sort((x, y) => x.name.localeCompare(y.name)).map((i) => h('div', { class: 'gear-item', 'data-item': i.id },
      icon('gear', i), h('span', { class: 'gear-name' }, i.name), i.slot ? h('span', { class: 'small dim' }, i.slot) : null, i.custom ? h('span', { class: 'tag' }, 'yours') : null)))));

}

const api = { render, parseStats };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).gear = api;
})();
