(function () {
'use strict';
// Bestiary tab: every enemy with its faction, XP, damage taken per type (weak and strong), the regions it spawns
// in with levels and spawn counts, and where bosses stand. Data: enemies.json and world.json (enshrouded.tools).
const state = { q: '', faction: '', bossesOnly: false, limit: 60 };
const PAGE = 60;

function spawnsOf(world) {
  const by = {};
  for (const r of (world && world.regions) || []) {
    for (const c of r.creatures || []) (by[c.name.toLowerCase()] = by[c.name.toLowerCase()] || []).push({ region: r.name, levels: c.levels, spawns: c.spawns, boss: !!c.boss, onlyHere: !!c.onlyHere });
    for (const b of r.bosses || []) {
      const k = b.name.toLowerCase();
      (by[`boss:${k}`] = by[`boss:${k}`] || []).push(...b.where.map((w) => `${w} (${r.name})`));
    }
  }
  return by;
}

function card(e, sp, ctx) {
  const { h } = globalThis.C33;
  const taken = Object.entries(e.taken || {});
  const spawns = sp[e.name.toLowerCase()] || [];
  const where = sp[`boss:${e.name.toLowerCase()}`] || [];
  const boss = !!e.boss || where.length > 0 || spawns.some((s) => s.boss);
  return h('div', { class: 'card enemy', 'data-enemy': e.id },
    h('div', { class: 'row' }, h('b', { class: 'title' }, e.name), boss ? h('span', { class: 'tag warn' }, 'Boss') : null,
      h('span', { class: 'dim' }, [e.faction, e.xp !== undefined ? `${e.xp} XP` : null].filter(Boolean).join(' · '))),
    taken.length ? h('div', { class: 'small taken' }, 'Damage taken: ',
      taken.map(([t, m], i) => h('span', { class: m > 1 ? 'weak' : m < 1 ? 'strong' : 'even' }, `${i ? ' · ' : ''}${t} ×${m}`))) : null,
    spawns.length ? h('div', { class: 'small dim' }, 'Spawns: ', spawns.map((s) => `${s.region} Lv ${s.levels} (${s.spawns} spawn point${s.spawns === 1 ? '' : 's'}${s.onlyHere ? ', only here' : ''})`).join(' · '))
      : (e.regions || []).length ? h('div', { class: 'small dim' }, `Regions: ${e.regions.join(', ')}`) : null,
    where.length ? h('div', { class: 'small' }, `Where the boss stands: ${where.join('; ')}`) : null,
    e.url ? h('a', { class: 'small link', href: '#', onclick: (ev) => { ev.preventDefault(); ctx.openExternal && ctx.openExternal(e.url); } }, 'Open on enshrouded.tools ↗') : null);
}

function render(root, ctx) {
  const { h, clear } = globalThis.C33;
  const rr = () => render(root, ctx);
  const enemies = (ctx.data.enemies && ctx.data.enemies.enemies) || [];
  const sp = spawnsOf(ctx.data.world);
  const isBoss = (e) => !!e.boss || (sp[`boss:${e.name.toLowerCase()}`] || []).length > 0 || (sp[e.name.toLowerCase()] || []).some((s) => s.boss);
  const factions = [...new Set(enemies.map((e) => e.faction).filter(Boolean))].sort();
  const q = state.q.toLowerCase();
  const list = enemies.filter((e) => (!q || e.name.toLowerCase().includes(q)) && (!state.faction || e.faction === state.faction) && (!state.bossesOnly || isBoss(e)))
    .sort((a, b) => a.name.localeCompare(b.name));
  clear(root).append(
    h('div', { class: 'toolbar' },
      h('input', { type: 'search', class: 'enemy-q', placeholder: 'Find an enemy…', value: state.q, oninput: (e) => { state.q = e.target.value; state.limit = PAGE; rr(); } }),
      h('select', { onchange: (e) => { state.faction = e.target.value; rr(); } }, h('option', { value: '' }, 'All factions'), factions.map((f) => h('option', { value: f, selected: f === state.faction }, f))),
      h('label', {}, h('input', { type: 'checkbox', class: 'bosses-only', checked: state.bossesOnly, onchange: (e) => { state.bossesOnly = e.target.checked; rr(); } }), ' Bosses only'),
      h('span', { class: 'dim' }, `${list.length} of ${enemies.length}`)),
    h('div', { class: 'small dim' }, 'Damage taken: above ×1 hurts it more (shown warm), below ×1 hurts it less.'),
    enemies.length ? h('div', { class: 'list' }, list.slice(0, state.limit).map((e) => card(e, sp, ctx))) : h('div', { class: 'dim' }, 'No enemy data loaded.'),
    list.length > state.limit ? h('button', { class: 'more', onclick: () => { state.limit += PAGE; rr(); } }, `Show more (${list.length - state.limit} left)`) : null);
}

const api = { render, spawnsOf };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).bestiary = api;
})();
