(function () {
'use strict';
// Gear tab additions: "Swap and compare" (your worn gear vs any item: every stat that changes) and the item
// database (all weapons, armor, shields and rings from enshrouded.tools, searchable).
const SLOT_TYPES = { helmet: ['Head'], chest: ['Chest'], hands: ['Hands'], legs: ['Legs'], boots: ['Feet'], 'ring 1': ['Ring'], 'ring 2': ['Ring'], shield: ['Shield'] };
const SLOTS = Object.keys(SLOT_TYPES);
const st = { slot: 'chest', item: '', rarity: '', level: '', q: '', type: '' };
const G = () => (typeof require === 'function' ? require('../logic/gearstats.js') : globalThis.C33E.gearstats);

function gearItems(ctx) { return ((ctx.data.gear && ctx.data.gear.items) || []).filter((x) => !x.cosmetic); }
function rarities(item) {
  const R = G().RARITIES;
  const have = new Set([...Object.keys(item.armorByRarity || {}), ...(item.perksByRarity || []).map((p) => p.rarity), item.rarity]);
  return R.filter((r) => have.has(r) || R.indexOf(r) <= R.indexOf(item.rarity));
}

// Your worn pieces (from import), matched to the database.
function wornPieces(ctx) {
  const ch = ctx.progress.character;
  const gear = gearItems(ctx);
  return ((ch && ch.equipped) || []).filter((e) => SLOT_TYPES[e.slot]).map((e) => {
    const item = G().matchItem(gear.filter((g) => SLOT_TYPES[e.slot].includes(g.type)), e.name, e.level);
    return { slot: e.slot, name: e.name, item, rarity: e.rarity || (item && item.rarity) || 'Common', level: Number.isFinite(e.level) ? e.level : undefined };
  });
}

function renderSwap(ctx, rr) {
  const { h } = globalThis.C33;
  const g = G();
  const ch = ctx.progress.character;
  const worn = wornPieces(ctx);
  const known = worn.filter((w) => w.item);
  const candidates = gearItems(ctx).filter((x) => SLOT_TYPES[st.slot].includes(x.type));
  const pick = candidates.find((x) => x.name === st.item) || null;
  const rar = pick ? (rarities(pick).includes(st.rarity) ? st.rarity : pick.rarity) : '';
  const lvl = st.level !== '' ? +st.level : pick ? (pick.level[0] === pick.level[1] ? pick.level[0] : Math.min(pick.level[1], Math.max(pick.level[0], (ch && ch.level) || pick.level[1]))) : undefined;
  let result = h('div', { class: 'swap-result dim small' }, 'Pick a slot and an item to see what changes.');
  if (pick) {
    const rows = g.swapDelta(known, st.slot, { item: pick, rarity: rar, level: lvl });
    const est = g.itemStatsAt(pick, { rarity: rar, level: lvl }).estimated;
    result = h('div', { class: 'swap-result' },
      rows.length ? h('table', { class: 'swap-table' }, h('tr', {}, h('th', {}, 'Stat'), h('th', {}, 'Now'), h('th', {}, `With ${pick.name}`), h('th', {}, 'Change')),
        rows.map((r) => h('tr', {}, h('td', {}, r.stat, est.includes(r.stat) ? h('span', { class: 'unverified', title: 'worked out between the two ends of the item level range' }, ' ≈') : null),
          h('td', { class: 'num' }, String(r.before)), h('td', { class: 'num' }, String(r.after)),
          h('td', { class: `num ${r.change > 0 ? 'up' : 'down'}` }, `${r.change > 0 ? '+' : ''}${r.change}`))))
        : h('div', { class: 'dim small' }, 'No stat changes.'),
      g.itemStatsAt(pick, { rarity: rar, level: lvl }).perks.length ? h('div', { class: 'small' }, 'Also: ', g.itemStatsAt(pick, { rarity: rar, level: lvl }).perks.join(', '), h('span', { class: 'dim' }, ' (no number published)')) : null,
      h('div', { class: 'small dim' }, 'Stats from enshrouded.tools. ≈ = between the published values for the lowest and highest item level.'));
  }
  return h('div', { class: 'card gear-swap', 'data-section': 'swap' },
    h('h3', {}, 'Swap and compare'),
    ch && !worn.length ? h('div', { class: 'worn dim small' }, `${ch.name || 'Your character'} has no armor, shield or rings on in the imported save, so swaps start from empty slots.`) :
    ch ? h('table', { class: 'worn small' }, worn.map((w) => h('tr', w.item ? { 'data-gear': w.item.slug, 'data-rarity': w.rarity, 'data-level': Number.isFinite(w.level) ? w.level : '' } : {}, h('td', { class: 'dim' }, w.slot), h('td', {}, w.name), h('td', {}, w.rarity),
      h('td', {}, w.item ? '' : h('span', { class: 'unverified' }, 'not in the item database'))))) :
      h('div', { class: 'dim small' }, 'Import your character (Import tab) to compare against what you wear. Without it, swaps start from empty slots.'),
    h('div', { class: 'row' },
      h('select', { class: 'slot', onchange: (e) => { st.slot = e.target.value; st.item = ''; st.rarity = ''; st.level = ''; rr(); } }, SLOTS.map((s) => h('option', { value: s, selected: s === st.slot }, s))),
      h('input', { class: 'item', list: 'gear-swap-list', placeholder: 'Item to try…', value: st.item, onchange: (e) => { st.item = e.target.value; st.rarity = ''; st.level = ''; rr(); } }),
      h('datalist', { id: 'gear-swap-list' }, candidates.map((x) => h('option', { value: x.name }))),
      pick ? h('select', { class: 'rarity', onchange: (e) => { st.rarity = e.target.value; rr(); } }, rarities(pick).map((r) => h('option', { value: r, selected: r === rar }, r))) : null,
      pick && pick.level[0] !== pick.level[1] ? h('input', { class: 'level', type: 'number', min: pick.level[0], max: pick.level[1], value: lvl, title: `Item level ${pick.level[0]}–${pick.level[1]}`,
        onchange: (e) => { st.level = e.target.value; rr(); } }) : null),
    result);
}

function statLine(x) {
  const g = G(), s = g.itemStatsAt(x, { rarity: x.rarity });
  const bits = [];
  if (s.stats['Physical Armor'] != null) bits.push(`Physical ${s.stats['Physical Armor']}`);
  if (s.stats['Magical Armor'] != null) bits.push(`Magical ${s.stats['Magical Armor']}`);
  if (x.weapon) { const d = Object.entries(x.weapon.damageTypes || {}).map(([k, v]) => `${k}${v !== 1 ? ` ${Math.round(v * 100)}%` : ''}`).join('/'); bits.push([d, x.weapon.multiplier !== 1 ? `x${x.weapon.multiplier}` : '', x.weapon.speed ? `${x.weapon.speed}s` : ''].filter(Boolean).join(' ')); }
  for (const [k, v] of Object.entries(s.stats)) if (!/Armor$/.test(k)) bits.push(`${k} ${v}`);
  const sk = Object.entries(s.skillRanks).map(([k, v]) => `${k} +${v}`);
  return [...bits, ...sk].filter(Boolean).join(' · ');
}

function renderDb(ctx) {
  const { h, clear } = globalThis.C33;
  const all = gearItems(ctx);
  const types = [...new Set(all.map((x) => x.type))].sort();
  const body = h('tbody');
  const more = h('div', { class: 'dim small' });
  const MAX = 300;
  const lv = (x) => (x.level[0] === x.level[1] ? String(x.level[0]) : `${x.level[0]}–${x.level[1]}`);
  const draw = () => {
    const q = st.q.trim().toLowerCase();
    const hits = all.filter((x) => (!st.type || x.type === st.type) && (!q || x.name.toLowerCase().includes(q) || (x.set || '').toLowerCase().includes(q)));
    clear(body).append(...hits.slice(0, MAX).map((x) => {
      const stats = statLine(x);
      return h('tr', { class: 'db-item', 'data-gear': x.slug, 'data-rarity': x.rarity, title: 'Click for its card' },
        h('td', { class: 'name' }, h('b', {}, x.name), x.variant ? h('span', { class: 'dim' }, ` (${x.variant})`) : null, ' ',
          h('a', { class: 'src small', href: '#', title: 'Open the item page', onclick: (e) => { e.preventDefault(); e.stopPropagation(); ctx.openExternal(x.url); } }, '↗')),
        h('td', { class: `rar ${String(x.rarity).toLowerCase()}` }, x.rarity), h('td', {}, x.type), h('td', {}, x.cls || ''), h('td', { class: 'num' }, lv(x)),
        h('td', { class: 'stats', title: stats }, stats));
    }));
    more.textContent = hits.length > MAX ? `${hits.length - MAX} more — type more of the name.` : !hits.length ? 'Nothing matches.' : `${hits.length.toLocaleString('en-US')} shown`;
  };
  const list = h('div', { class: 'db-scroll' }, h('table', { class: 'db-table' },
    h('thead', {}, h('tr', {}, ['Item', 'Rarity', 'Type', 'Class', 'Level', 'Stats (hover for all)'].map((t) => h('th', {}, t)))), body));
  draw();
  return h('div', { class: 'card gear-db', 'data-section': 'gear-db' },
    h('h3', {}, `Item database (${all.length.toLocaleString('en-US')} weapons, armor pieces, shields, rings and tools)`),
    h('div', { class: 'row' },
      h('input', { class: 'search', placeholder: 'Search by name or set…', value: st.q, oninput: (e) => { st.q = e.target.value; draw(); } }),
      h('select', { class: 'type', onchange: (e) => { st.type = e.target.value; draw(); } }, h('option', { value: '' }, 'All types'), types.map((t) => h('option', { value: t, selected: t === st.type }, t)))),
    list, more,
    h('div', { class: 'small dim' }, 'From enshrouded.tools item pages. Shown at each item\'s top rarity and level; rarity bonuses stack.'));
}

const api = { renderSwap, renderDb, wornPieces, SLOT_TYPES };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).gearSwap = api;
})();
