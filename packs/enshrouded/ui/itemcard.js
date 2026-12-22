(function () {
'use strict';
// Item card: click any piece of gear in the app (anything carrying data-gear="<slug>", or data-gear-name with
// data-level / data-rarity for items from your save) and its card opens, laid out like enshrouded.tools'.
// Stats from enshrouded.tools item pages; the damage number per item level from wikily.gg.
const RAR = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
let getCtx = null;
let state = null;   // { item, rarity, level }

const lib = () => globalThis.C33E;
const gearList = (ctx) => (ctx.data.gear && ctx.data.gear.items) || [];
function rarities(item) {
  const have = new Set([...Object.keys(item.armorByRarity || {}), ...(item.perksByRarity || []).map((p) => p.rarity), item.rarity]);
  return RAR.filter((r) => RAR.indexOf(r) <= RAR.indexOf(item.rarity) && (have.has(r) || r === item.rarity || (item.perksByRarity || []).length > 1));
}
const pctName = (n) => n.replace(/\s*%$/, '');
function perkText(p) {
  if (p.skill) return `${p.name} +${p.value || 1} skill level`;
  if (p.value == null) return p.name;
  return /%$/.test(p.name) ? `${pctName(p.name)} +${p.value}%` : `${p.name} +${p.value}`;
}

function close() { const w = document.querySelector('.item-card-wrap'); if (w) w.remove(); state = null; }

function render() {
  const { h } = globalThis.C33;
  const ctx = getCtx();
  const { item, rarity } = state;
  const [lo, hi] = item.level || [0, 0];
  const level = Math.min(hi || 1, Math.max(lo || 1, state.level));
  const s = lib().gearstats.itemStatsAt(item, { rarity, level });
  const rows = [];
  const row = (k, v, cls) => rows.push(h('div', { class: `ic-row ${cls || ''}` }, h('span', {}, k), h('b', {}, v)));
  if (hi) {
    rows.push(h('div', { class: 'ic-row' }, h('span', {}, 'Item level'), lo !== hi
      ? h('span', {}, h('input', { class: 'ic-level', type: 'number', min: lo, max: hi, value: level, 'aria-label': 'Item level',
        onchange: (e) => { state.level = +e.target.value || lo; render(); } }), h('span', { class: 'dim small' }, ` of ${lo}–${hi}`))
      : h('b', {}, String(lo))));
  }
  if (item.weapon) {
    const w = item.weapon;
    const shown = lib().charstats && ctx.data.damage ? lib().charstats.shownDamage(item, level, ctx.data.damage) : null;
    rows.push(h('div', { class: 'ic-row ic-damage' }, h('span', {}, 'Damage'), shown
      ? h('b', { title: shown.exact ? 'The number the game shows at this item level (wikily.gg)' : 'Between two published levels: worked out, may be 1 off' }, `${shown.exact ? '' : '≈ '}${shown.value}`)
      : h('span', { class: 'dim' }, 'not published')));
    const types = Object.entries(w.damageTypes || {});
    if (types.length) row('Damage type', types.map(([t, v]) => `${t} ${Math.round(v * 100)}%`).join(', '));
    if (w.multiplier != null) row('Damage multiplier', `x${w.multiplier}`);
    if (w.speed != null) row('Attack Speed', `${w.speed}s`);
    if (w.parry != null) row('Parry Power', `x${w.parry}`);
  }
  if (item.block != null) row('Block', String(item.block));
  if (s.stats['Physical Armor'] != null) row('Physical armor', `${s.estimated.includes('Physical Armor') ? '≈ ' : ''}${s.stats['Physical Armor']}`);
  if (s.stats['Magical Armor'] != null) row('Magical armor', `${s.estimated.includes('Magical Armor') ? '≈ ' : ''}${s.stats['Magical Armor']}`);
  for (const [k, v] of Object.entries(item.base || {})) row(pctName(k), /%$/.test(k) ? `${v}%` : String(v));

  const perks = (item.perksByRarity || []).map((p) => h('div', { class: `ic-perk${RAR.indexOf(p.rarity) > RAR.indexOf(rarity) ? ' off' : ''}`, title: `${p.rarity} bonus` }, perkText(p)));
  const gsrc = lib().gearsource && !item.missing ? lib().gearsource.whereToGet(item, ctx.data) : null;
  const showOnMap = () => {
    const N = lib().navmap, me = (ctx.live && Date.now() - ctx.live.at < 5000 ? ctx.live : null) || ((ctx.progress || {}).nav || {}).me;
    const t = gsrc.targets.length ? (me ? N.nearest(me, gsrc.targets) : gsrc.targets[0]) : null;
    const mapMod = globalThis.C33Tools && globalThis.C33Tools.map;
    if (mapMod) mapMod.focus({ regions: gsrc.regions, spots: gsrc.targets });
    const go = () => { close(); ctx.openTool('world'); };
    if (t) ctx.setProgress({ nav: { ...((ctx.progress || {}).nav || {}), target: { u: t.u, v: t.v, label: t.label } } }).then(go); else go();
  };
  const rarColor = `rar-${rarity.toLowerCase()}`;
  const body = h('div', { class: `item-card ${rarColor}`, role: 'dialog', 'aria-label': item.name },
    h('button', { class: 'ic-close', 'aria-label': 'Close', onclick: close }, '✕'),
    h('div', { class: 'ic-head' },
      globalThis.C33Tools && globalThis.C33Tools.icons ? globalThis.C33Tools.icons.icon('gear', { name: item.name, slot: item.type || item.slot }) : null,
      h('h2', { class: 'ic-name' }, item.name, item.variant ? h('span', { class: 'dim small' }, ` (${item.variant})`) : null)),
    h('div', { class: 'ic-sub' },
      h('select', { class: 'ic-rarity', 'aria-label': 'Rarity', onchange: (e) => { state.rarity = e.target.value; render(); } },
        rarities(item).map((r) => h('option', { value: r, selected: r === rarity }, r))),
      ` ${item.type || item.category}`, item.cls ? h('div', { class: 'ic-class' }, item.cls) : null),
    h('div', { class: 'ic-rows' }, rows),
    item.missing ? h('p', { class: 'ic-missing unverified' }, `${item.name} is not in the item lists for 1.0 (enshrouded.tools, wikily.gg), so its stats aren't published. It may have been renamed or removed since your save was made. The name, rarity and level shown come from your save.`) : null,
    perks.length ? h('div', { class: 'ic-perks' }, perks) : null,
    item.inGameText ? h('p', { class: 'ic-flavor' }, item.inGameText) : null,
    gsrc ? h('div', { class: 'ic-source small' }, h('b', { class: 'ic-where' }, 'Where to get it'), gsrc.lines.map((t) => h('div', {}, t)),
      (gsrc.targets.length || gsrc.regions.length) ? h('button', { class: 'ic-map', onclick: showOnMap }, gsrc.targets.length ? '🧭 Navigate there' : '🗺 Show the regions on the map') : null) : null,
    state.equipSlot && globalThis.C33Tools && globalThis.C33Tools.charscreen
      ? h('button', { class: 'ic-replace', onclick: () => { const slot = state.equipSlot; close(); globalThis.C33Tools.charscreen.openPicker(slot); } }, '⇄ Replace with something else')
      : null,
    h('div', { class: 'ic-foot small dim' },
      item.url ? h('a', { class: 'ic-src', href: '#', onclick: (e) => { e.preventDefault(); ctx.openExternal(item.url); } }, 'Open on enshrouded.tools') : null,
      item.weapon ? ' · damage per level: wikily.gg' : ''));
  const old = document.querySelector('.item-card-wrap');
  const wrap = h('div', { class: 'item-card-wrap', onclick: (e) => { if (e.target === wrap) close(); } }, body);
  if (old) old.replaceWith(wrap); else document.body.append(wrap);
}

function open(ref) {
  const ctx = getCtx && getCtx();
  if (!ctx) return;
  const gear = gearList(ctx);
  let item = ref.slug ? gear.find((g) => g.slug === ref.slug) : null;
  if (!item && ref.name) item = lib().gearstats.matchItem(gear, ref.name, ref.level);
  // not in the 1.0 item lists (renamed or removed items in an older save): a card from what the save says
  if (!item && ref.name) {
    const lv = Number.isFinite(ref.level) ? ref.level : 0;
    item = { name: ref.name, rarity: RAR.includes(ref.rarity) ? ref.rarity : 'Common', level: [lv, lv], missing: true, category: 'Item from your save' };
  }
  if (!item) return;
  const rs = rarities(item);
  const rarity = rs.includes(ref.rarity) ? ref.rarity : item.rarity;
  const [lo, hi] = item.level || [1, 1];
  state = { item, rarity, level: Number.isFinite(ref.level) ? ref.level : hi || lo, equipSlot: ref.equipSlot || null };
  render();
}

function install(ctxFn) {
  getCtx = ctxFn;
  if (install.done) return;
  install.done = true;
  document.addEventListener('click', (e) => {
    if (e.target.closest('.item-card-wrap')) return;
    const el = e.target.closest('[data-gear],[data-gear-name]');
    if (!el || e.target.closest('button,select,input,a')) return;
    const num = (v) => (v != null && v !== '' && Number.isFinite(+v) ? +v : undefined);
    open({ slug: el.dataset.gear, name: el.dataset.gearName, rarity: el.dataset.rarity, level: num(el.dataset.level), equipSlot: el.dataset.equipSlot });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.querySelector('.item-card-wrap')) close(); });
}
// Attributes for anything that shows a piece of gear from your save.
const attrs = (x) => (x && x.name ? { 'data-gear-name': x.name, 'data-rarity': x.rarity || '', 'data-level': Number.isFinite(x.level) ? x.level : '' } : {});

const api = { install, open, close, attrs };
(globalThis.C33Tools = globalThis.C33Tools || {}).itemCard = api;
})();
