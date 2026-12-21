(function () {
'use strict';
// World tab: each region (Flame level, enemy and quest levels, bosses, survivors, what it holds) and its places
// (chests, shrines, quests, ores, plants, what is near). Data: world.json from enshrouded.tools.
const state = { region: '', q: '', type: '', limit: 60, view: 'map' };
const PAGE = 60;

function regionCard(r) {
  const { h, badge } = globalThis.C33;
  const facts = [r.flame !== undefined ? `Flame level ${r.flame}` : null, r.partOf ? `part of ${r.partOf}` : null, r.enemyLevels ? `Enemies ${r.enemyLevels}` : null,
    r.questLevels ? `Quests ${r.questLevels}` : null, r.shroudLevels ? `Shroud ${r.shroudLevels}` : null, r.area || null, r.altitude ? `altitude ${r.altitude}` : null,
    r.rain ? `rain ${r.rain}` : null].filter(Boolean);
  return h('div', { class: 'card region', 'data-region': r.id },
    h('div', { class: 'row' }, h('h3', {}, r.name), badge(r)),
    h('div', { class: 'small region-facts' }, facts.join(' · ')),
    Object.keys(r.totals || {}).length ? h('div', { class: 'region-totals' }, Object.entries(r.totals).map(([k, v]) => h('span', { class: 'tag' }, `${k} ${v}`))) : null,
    (r.bosses || []).length ? h('div', { class: 'small' }, h('b', {}, 'Bosses: '),
      h('ul', {}, r.bosses.map((b) => h('li', {}, b.name, b.where.length ? h('span', { class: 'dim' }, ` — ${b.where.join('; ')}`) : null)))) : null,
    (r.survivors || []).length ? h('div', { class: 'small' }, h('b', {}, 'Survivors rescued here: '),
      r.survivors.map((s) => `${s.name} (${s.role}, ${s.where})`).join(' · ')) : null);
}

function placeCard(p, ctx) {
  const { h, badge } = globalThis.C33;
  const c = p.chests;
  return h('div', { class: 'card place', 'data-place': p.id },
    h('div', { class: 'row' }, h('b', { class: 'title' }, p.name), p.type ? h('span', { class: 'tag' }, p.type) : null, p.level ? h('span', { class: 'dim' }, `Lv ${p.level}`) : null, badge(p)),
    c ? h('div', { class: 'small' }, `Chests: ${c.gold} gold · ${c.silver} silver · ${c.wooden} wooden${p.shrines ? ` · ${p.shrines} Flame Shrine${p.shrines > 1 ? 's' : ''}` : ''}`) : null,
    (p.quests || []).length ? h('div', { class: 'small' }, `Quests here: ${p.quests.join(', ')}`) : null,
    (p.ores || []).length ? h('div', { class: 'small dim' }, `Ores within 300 m: ${p.ores.join(', ')}`) : null,
    (p.plants || []).length ? h('div', { class: 'small dim' }, `Plants and pickups within 300 m: ${p.plants.join(', ')}`) : null,
    (p.creatures || []).length ? h('div', { class: 'small dim' }, `Creatures: ${p.creatures.join(', ')}`) : null,
    (p.nearby || []).length ? h('div', { class: 'small dim' }, `Near: ${p.nearby.slice(0, 4).map((n) => `${n.name} (${n.dist})`).join(', ')}`) : null,
    p.url ? h('a', { class: 'small link', href: '#', onclick: (e) => { e.preventDefault(); ctx.openExternal && ctx.openExternal(p.url); } }, 'Open on enshrouded.tools (map) ↗') : null);
}

function render(root, ctx) {
  const { h, clear } = globalThis.C33;
  const rr = () => render(root, ctx);
  const mapMod = (typeof require === 'function' ? (() => { try { return require('./map.js'); } catch (e) { return null; } })() : null) || (globalThis.C33Tools && globalThis.C33Tools.map);
  const views = h('div', { class: 'view-switch' }, [['map', 'Map'], ['places', 'Regions & places']].map(([id, label]) =>
    h('button', { class: `view-${id}${state.view === id ? ' active' : ''}`, onclick: () => { state.view = id; rr(); } }, label)));
  if (state.view === 'map' && mapMod) { const box = h('div', {}); clear(root).append(views, box); mapMod.render(box, ctx); return; }
  const w = ctx.data.world || { regions: [], places: [] };
  const regions = [...(w.regions || [])].sort((a, b) => (parseInt(a.flame, 10) || 99) - (parseInt(b.flame, 10) || 99) || a.name.localeCompare(b.name));
  if (!regions.length) { clear(root).append(h('div', { class: 'dim' }, 'No world data loaded.')); return; }
  if (!regions.some((r) => r.id === state.region)) state.region = regions[0].id;
  const region = regions.find((r) => r.id === state.region);
  const q = state.q.toLowerCase();
  const places = w.places || [];
  const inRegion = q ? places : places.filter((p) => p.region === region.name || (region.places || []).includes(p.name));
  const hit = (p) => !q || p.name.toLowerCase().includes(q) || [...(p.ores || []), ...(p.plants || []), ...(p.creatures || []), ...(p.quests || [])].some((x) => String(x).toLowerCase().includes(q));
  const types = [...new Set(inRegion.map((p) => p.type).filter(Boolean))].sort();
  const list = inRegion.filter((p) => hit(p) && (!state.type || p.type === state.type)).sort((a, b) => (a.level || 0) - (b.level || 0) || a.name.localeCompare(b.name));
  clear(root).append(
    views,
    h('div', { class: 'view-switch region-pick' }, regions.map((r) => h('button', { 'data-pick': r.id, class: r.id === state.region ? 'active' : '', onclick: () => { state.region = r.id; state.type = ''; state.limit = PAGE; rr(); } },
      r.partOf ? `${r.name} (${r.partOf})` : r.name))),
    regionCard(region),
    h('div', { class: 'toolbar' },
      h('input', { type: 'search', class: 'place-q', placeholder: 'Find a place, ore, plant, creature or quest (searches every region)…', value: state.q, oninput: (e) => { state.q = e.target.value; state.limit = PAGE; rr(); } }),
      h('select', { onchange: (e) => { state.type = e.target.value; rr(); } }, h('option', { value: '' }, 'All kinds of place'), types.map((t) => h('option', { value: t, selected: t === state.type }, t))),
      h('span', { class: 'dim' }, q ? `${list.length} places in Embervale` : `${list.length} places in ${region.name}`)),
    h('div', { class: 'list places' }, list.slice(0, state.limit).map((p) => placeCard(p, ctx))),
    list.length > state.limit ? h('button', { class: 'more', onclick: () => { state.limit += PAGE; rr(); } }, `Show more (${list.length - state.limit} left)`) : null);
}

const api = { render };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).world = api;
})();
