(function () {
'use strict';
// Character screen (Gear tab), laid out like the game's Character page: weapon, shield, backpack, hook, glider and
// rings on the left; helmet to boots on the right with the armor and vitals panel; each slot shows the item's
// picture with its key number beside it. Click a piece for its card (where to get it, Replace…); an empty slot opens
// the list of everything that fits. Planned pieces (progress.gearPlan) replace the save's piece in that slot and
// feed the character sheet; "Back to what I wear" undoes them.
const icon = (kind, e) => (globalThis.C33Tools && globalThis.C33Tools.icons ? globalThis.C33Tools.icons.icon(kind, e) : null);
const lib = () => globalThis.C33E;
const LEFT = [['weapon', 'Weapon in hand'], ['shield', 'Shield'], ['backpack', 'Backpack']];
const LEFT_PAIRS = [[['hook', 'Grappling hook'], ['glider', 'Glider']], [['ring 1', 'Ring'], ['ring 2', 'Ring']]];
const RIGHT = [['helmet', 'Helmet'], ['chest', 'Chest'], ['hands', 'Gloves'], ['legs', 'Legs'], ['boots', 'Boots']];
const FITS = {
  helmet: (g) => g.category === 'Armor' && g.type === 'Head', chest: (g) => g.category === 'Armor' && g.type === 'Chest',
  hands: (g) => g.category === 'Armor' && g.type === 'Hands', legs: (g) => g.category === 'Armor' && g.type === 'Legs',
  boots: (g) => g.category === 'Armor' && g.type === 'Feet', 'ring 1': (g) => g.category === 'Rings', 'ring 2': (g) => g.category === 'Rings',
  shield: (g) => g.category === 'Shields', weapon: (g) => g.category === 'Weapons' && !!g.weapon,
  backpack: (g) => g.type === 'Backpacks' || /backpack/i.test(g.name), glider: (g) => /glider/i.test(g.name) && g.category === 'Tools and gear',
  hook: (g) => /grappling hook/i.test(g.name) && g.category === 'Tools and gear',
};
const LABEL = Object.fromEntries([...LEFT, ...LEFT_PAIRS.flat(), ...RIGHT]);
let last = { ctx: null, rr: null };

const gearList = (ctx) => ((ctx.data.gear && ctx.data.gear.items) || []).filter((g) => !g.cosmetic && g.variant !== 'outdated');
function itemOf(ctx, piece) {
  if (!piece) return null;
  const gear = (ctx.data.gear && ctx.data.gear.items) || [];
  const gs = lib() && lib().gearstats;
  return (piece.slug && gear.find((g) => g.slug === piece.slug)) || (gs ? gs.matchItem(gear, piece.name, piece.level) : null) || null;
}
// The key number the game shows beside a slot.
function keyStat(ctx, item, piece) {
  if (!item) return '';
  const lv = Number.isFinite(piece.level) ? piece.level : (item.level || [1, 1])[1];
  if (item.weapon) {
    const d = lib().charstats && ctx.data.damage ? lib().charstats.shownDamage(item, lv, ctx.data.damage) : null;
    return d ? `Damage ${d.exact ? '' : '≈ '}${d.value}` : 'Damage not published';
  }
  if (item.block != null) return `Block ${item.block}`;
  if (!lib().gearstats) return '';
  const st = lib().gearstats.itemStatsAt(item, { rarity: piece.rarity || item.rarity, level: lv }).stats;
  if (st['Physical Armor'] != null) return `Physical armor ${Math.round(st['Physical Armor'])}`;
  const first = Object.entries(st)[0];
  return first ? `${first[0].replace(/\s*%$/, '')} ${first[1]}${/%$/.test(first[0]) ? '%' : ''}` : '';
}

// What each slot holds: a planned piece, or the save's, or nothing.
function pieces(ctx) {
  const p = ctx.progress || {}, c = p.character || {}, plan = p.gearPlan || {};
  const bySlot = Object.fromEntries(((c.equipped) || []).map((e) => [e.slot, e]));
  const out = {};
  for (const slot of Object.keys(FITS)) {
    if (slot === 'weapon') { out.weapon = p.sheetWeapon ? { ...p.sheetWeapon, planned: false } : null; continue; }
    const pl = plan[slot];
    if (pl === 'empty') out[slot] = { empty: true, planned: true };
    else if (pl && typeof pl === 'object') out[slot] = { ...pl, planned: true };
    else out[slot] = bySlot[slot] ? { ...bySlot[slot], planned: false } : null;
  }
  return out;
}

function closePicker() { const w = document.querySelector('.equip-picker-wrap'); if (w) w.remove(); }

function openPicker(slot) {
  const { ctx, rr } = last;
  if (!ctx) return;
  const { h } = globalThis.C33;
  const fits = FITS[slot];
  if (!fits) return;
  const all = gearList(ctx).filter(fits).sort((a, b) => (b.level || [0, 0])[1] - (a.level || [0, 0])[1] || a.name.localeCompare(b.name));
  const cur = pieces(ctx)[slot];
  const curItem = cur && !cur.empty ? itemOf(ctx, cur) : null;
  const curKey = curItem ? keyStat(ctx, curItem, cur) : '';
  const num = (t) => { const m = /(-?\d+(?:\.\d+)?)/.exec(t || ''); return m ? +m[1] : null; };
  let q = '';
  const save = (patch) => ctx.setProgress(patch).then((np) => { if (np) ctx.progress = np; closePicker(); if (rr) rr(); });
  const choose = (g) => {
    const piece = { slug: g.slug, name: g.name, rarity: g.rarity, level: (g.level || [1, 1])[1] };
    if (slot === 'weapon') return save({ sheetWeapon: piece });
    return save({ gearPlan: { [slot]: piece } });
  };
  const list = h('div', { class: 'ep-list' });
  const draw = () => {
    const shown = all.filter((g) => !q || g.name.toLowerCase().includes(q)).slice(0, 150);
    list.replaceChildren(...shown.map((g) => {
      const k = keyStat(ctx, g, { rarity: g.rarity });
      const d = num(k) != null && num(curKey) != null ? num(k) - num(curKey) : null;
      return h('button', { class: `ep-item rarity-${String(g.rarity).toLowerCase()}`, 'data-type': g.type, onclick: () => choose(g) },
        icon('gear', { name: g.name, slot: g.type }),
        h('span', { class: 'ep-name' }, h('b', {}, g.name), h('span', { class: 'dim small' }, ` ${g.rarity} · Lv ${(g.level || []).join('–')}`)),
        h('span', { class: 'ep-stat small' }, k, d ? h('span', { class: d > 0 ? 'ok' : 'error' }, ` ${d > 0 ? '+' : ''}${Math.round(d)}`) : null));
    }));
  };
  draw();
  const body = h('div', { class: 'equip-picker', role: 'dialog', 'aria-label': `Replace ${LABEL[slot]}` },
    h('button', { class: 'ic-close', 'aria-label': 'Close', onclick: closePicker }, '✕'),
    h('h3', {}, `${cur && !cur.empty ? 'Replace' : 'Choose'}: ${LABEL[slot]}`),
    curItem ? h('div', { class: 'small dim' }, `Now: ${curItem.name}${curKey ? ` (${curKey})` : ''}. Numbers below are each item at its own rarity and top level.`) : null,
    h('input', { type: 'search', class: 'ep-q', placeholder: `Find ${LABEL[slot].toLowerCase()}…`, oninput: (e) => { q = e.target.value.toLowerCase(); draw(); } }),
    list,
    h('div', { class: 'row small' },
      slot !== 'weapon' && cur && cur.planned ? h('button', { class: 'ep-save', onclick: () => save({ gearPlan: { [slot]: null } }) }, 'Back to what I wear') : null,
      slot !== 'weapon' && cur && !cur.empty ? h('button', { class: 'ep-off', onclick: () => save({ gearPlan: { [slot]: 'empty' } }) }, 'Take it off') : null,
      slot === 'weapon' && cur ? h('button', { class: 'ep-off', onclick: () => save({ sheetWeapon: null }) }, 'Empty hand') : null));
  closePicker();
  const wrap = h('div', { class: 'equip-picker-wrap', onclick: (e) => { if (e.target === wrap) closePicker(); } }, body);
  document.body.append(wrap);
  const box = body.querySelector('input.ep-q'); if (box && box.focus) box.focus();
}

function render(ctx, rr) {
  const { h } = globalThis.C33;
  last = { ctx, rr };
  const c = (ctx.progress || {}).character;
  const P = pieces(ctx);
  const tile = ([slot, label]) => {
    const pc = P[slot];
    const empty = !pc || pc.empty;
    const item = empty ? null : itemOf(ctx, pc);
    const rarity = !empty && (pc.rarity || (item && item.rarity)) ? `rarity-${String(pc.rarity || item.rarity).toLowerCase()}` : '';
    const meta = !empty ? [Number.isFinite(pc.level) ? `Lv ${pc.level}` : '', pc.upgrades ? `${pc.upgrades.applied}/${pc.upgrades.unlocked}` : ''].filter(Boolean).join(' · ') : '';
    const gemText = !empty && pc.gem ? `💎 ${pc.gem.name || pc.gem.id}${pc.gem.level ? ` Lv ${pc.gem.level}` : ''}` : '';
    const cardAttrs = !empty && (globalThis.C33Tools || {}).itemCard ? { ...globalThis.C33Tools.itemCard.attrs(pc), 'data-equip-slot': slot } : {};
    return h('div', { class: `slot ${empty ? 'empty' : rarity}${pc && pc.planned ? ' planned' : ''}`, 'data-slot': slot, ...cardAttrs, onclick: empty ? () => openPicker(slot) : null, title: empty ? `${label}: empty — click to choose` : `${pc.name} — click for its card` },
      h('div', { class: 'slot-pic' }, empty ? h('span', { class: 'slot-plus' }, '+') : icon('gear', { name: pc.name, slot: item ? item.type : slot })),
      h('div', { class: 'slot-side' },
        h('div', { class: 'slot-label' }, label, pc && pc.planned ? h('span', { class: 'tag small' }, 'planned') : null),
        empty ? h('div', { class: 'slot-name dim' }, '—') : h('div', { class: 'slot-name' }, pc.name),
        !empty && item ? h('div', { class: 'slot-stat' }, keyStat(ctx, item, pc)) : null,
        meta ? h('div', { class: 'slot-level' }, meta) : null,
        gemText ? h('div', { class: 'slot-gem' }, gemText) : null));
  };
  const sc = (globalThis.C33Tools || {}).charSheet && globalThis.C33Tools.charSheet.compute ? globalThis.C33Tools.charSheet.compute(ctx) : null;
  const s = sc && sc.s;
  const stat = (k, v) => h('div', { class: 'es-row' }, h('span', {}, k), h('b', {}, v));
  const plan = (ctx.progress || {}).gearPlan || {};
  const plannedCount = Object.values(plan).filter((x) => x != null).length;
  const when = c && c.importedAt ? new Date(c.importedAt) : null;
  return h('div', { class: 'card char-screen equip' },
    h('div', { class: 'left' }, LEFT.map(tile), LEFT_PAIRS.map((pair) => h('div', { class: 'slot-pair' }, pair.map(tile)))),
    h('div', { class: 'middle' },
      h('div', { class: 'crest' }, h('div', { class: 'char-level' }, c ? `Level ${c.level}` : 'No character yet')),
      h('div', { class: 'char-name' }, (c && c.name) || ''),
      c ? h('div', { class: 'small dim' }, `${(c.xp || 0).toLocaleString('en-US')} XP`) : h('p', { class: 'dim small' }, 'Import your character (Import tab, or ⬇ on the overlay) to fill this with the gear you wear. Until then, click a slot to plan gear.'),
      when ? h('div', { class: 'small dim' }, `Imported ${when.toLocaleString()}`) : null,
      plannedCount ? h('button', { class: 'plan-reset small', onclick: () => ctx.setProgress({ gearPlan: Object.fromEntries(Object.keys(plan).map((k) => [k, null])) }).then((np) => { if (np) ctx.progress = np; if (rr) rr(); }) },
        `Back to what I wear (${plannedCount} planned)`) : null,
      h('button', { class: 'small', onclick: () => ctx.openTool('import') }, c ? 'Import again' : 'Import character')),
    h('div', { class: 'right' }, RIGHT.map(tile),
      s ? h('div', { class: 'equip-stats' },
        stat('Physical Armor', String(Math.round(s.armor.physical))), stat('Magical Armor', String(Math.round(s.armor.magical))),
        h('div', { class: 'es-sep' }),
        stat('Health', String(s.vitals.health.value)), stat('Mana', String(s.vitals.mana.value)), stat('Stamina', String(s.vitals.stamina.value)),
        s.weapon && s.weapon.expected ? stat('Hit (expected)', String(Math.round(s.weapon.expected))) : null) : null));
}

const api = { render, openPicker, pieces, FITS };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).charscreen = api;
})();
