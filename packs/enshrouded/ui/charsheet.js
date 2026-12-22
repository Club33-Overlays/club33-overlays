(function () {
'use strict';
// Character sheet card (Gear tab and Builds tab): attributes, Health/Mana/Stamina, armor, and the weapon in
// hand's damage, worked out by charstats.js from the skill tree, the Flame level and the gear worn. Flame level,
// weapon and target enemy are picked here and kept in progress (flameLevel, sheetWeapon, sheetTarget). The card
// is rebuilt whenever the character, the build or these picks change.
const lib = () => globalThis.C33E;
const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const r0 = (v) => String(Math.round(v));

function compute(ctx, { tree: allocOverride, loadout = null } = {}) {
  const T = ctx.data.tree, gear = (ctx.data.gear && ctx.data.gear.items) || [], enemies = (ctx.data.enemies && ctx.data.enemies.enemies) || [];
  const p = ctx.progress || {}, ch = p.character || null;
  const flame = p.flameLevel || 1;
  const notes = [];
  // skill points: the build's tree, else the imported character's
  // On the Gear tab you choose: your imported character's skills, or one of your builds. By default the active
  // build when it has points (so editing the tree in Builds shows here), else the save.
  let alloc = allocOverride, skillsFrom = null;
  const builds = (p.builds || []).filter((b) => b && b.id);
  const pts = (t) => Object.values(t || {}).reduce((x, y) => x + (+y || 0), 0);
  if (!alloc) {
    const active = builds.find((b) => b.id === p.activeBuildId);
    const valid = (v) => v === 'save' || builds.some((b) => `build:${b.id}` === v);
    skillsFrom = valid(p.sheetSkills) ? p.sheetSkills : active && pts(active.tree) ? `build:${active.id}` : 'save';
    const b = skillsFrom.startsWith('build:') ? builds.find((x) => `build:${x.id}` === skillsFrom) : null;
    alloc = b ? { ...(b.tree || {}) } : ch && (ch.skills || []).length && T ? lib().tree.placeImported(T, ch.skills).alloc : {};
  }
  // worn armor, rings and shield from the save
  const SLOTS = new Set(['helmet', 'chest', 'hands', 'legs', 'boots', 'ring 1', 'ring 2', 'shield']);
  // a build with its own loadout (imported from a link) wears that instead of the save's gear
  const LOADOUT_SLOT = { head: 'helmet', chest: 'chest', hands: 'hands', legs: 'legs', feet: 'boots', ring1: 'ring 1', ring2: 'ring 2', shield: 'shield' };
  const bySlug = (slug) => gear.find((g) => g.slug === slug);
  const lo = Array.isArray(loadout) && loadout.length ? loadout : null;
  const fromLoadout = lo ? lo.filter((x) => LOADOUT_SLOT[x.slot] && bySlug(x.slug)).map((x) => ({ slot: LOADOUT_SLOT[x.slot], item: bySlug(x.slug), rarity: x.rarity })) : null;
  // gear planned on the character screen (progress.gearPlan) replaces the save's piece in that slot:
  // { slot: { slug, name, rarity, level } } a planned piece, 'empty' nothing worn, null back to what the save says
  const plan = p.gearPlan || {};
  const savedWorn = ((ch && ch.equipped) || []).filter((e) => SLOTS.has(e.slot) && plan[e.slot] == null);
  const planned = Object.entries(plan).filter(([slot, x]) => SLOTS.has(slot) && x && typeof x === 'object' && x.name).map(([slot, x]) => ({ slot, ...x }));
  const worn = fromLoadout || [...savedWorn, ...planned].map((e) => {
    const item = (e.slug && gear.find((g) => g.slug === e.slug)) || lib().gearstats.matchItem(gear, e.name, e.level);
    if (!item) notes.push(`${e.name}: not in the item list, so it isn't counted.`);
    return item ? { slot: e.slot, item, rarity: e.rarity || item.rarity, level: Number.isFinite(e.level) ? e.level : undefined } : null;
  }).filter(Boolean);
  // weapon in hand: the one picked here
  const weapons = gear.filter((g) => g.weapon && !g.cosmetic);
  const loWeapons = lo ? lo.filter((x) => ['melee', 'ranged', 'wand'].includes(x.slot)).map((x) => ({ x, g: weapons.find((g) => g.slug === x.slug) })).filter((w) => w.g) : [];
  // a build's sheet holds the picked weapon if it's one of the build's, else the build's first weapon
  const picked = p.sheetWeapon || null;
  const sw = lo ? ((picked && loWeapons.some((w) => w.g.slug === picked.slug)) ? picked : loWeapons[0] ? { slug: loWeapons[0].g.slug, name: loWeapons[0].g.name, rarity: loWeapons[0].x.rarity, level: loWeapons[0].g.level[1] } : null) : picked;
  const witem = sw ? (sw.slug && weapons.find((g) => g.slug === sw.slug)) || lib().gearstats.matchItem(weapons, sw.name, sw.level) : null;
  const held = witem ? { item: witem, rarity: sw.rarity || witem.rarity, level: Number.isFinite(sw.level) ? sw.level : witem.level[1] } : null;
  const tgt = p.sheetTarget ? enemies.find((e) => e.id === p.sheetTarget || e.name === p.sheetTarget) : null;
  const foods = ((ctx.data.consumables && ctx.data.consumables.items) || []).filter((f) => f.kind === 'food' && f.duration).sort((a, b) => a.name.localeCompare(b.name));
  const foodIds = [0, 1, 2].map((i) => (Array.isArray(p.sheetFood) ? p.sheetFood[i] : '') || '');
  const eaten = foodIds.map((id) => foods.find((f) => f.id === id)).filter(Boolean);
  const s = lib().charstats.sheet({ tree: T, alloc, flame, worn, held, damage: ctx.data.damage, target: tgt, food: eaten });
  return { s, T, gear, enemies, p, ch, flame, notes, alloc, skillsFrom, builds, pts, lo, worn, weapons, loWeapons, sw, witem, held, tgt, foods, foodIds };
}

function render(ctx, { tree: allocOverride, loadout = null, title = 'Character sheet', rr } = {}) {
  const { h } = globalThis.C33;
  const { s, T, gear, enemies, p, ch, flame, notes, alloc, skillsFrom, builds, pts, lo, worn, weapons, loWeapons, sw, witem, held, tgt, foods, foodIds } = compute(ctx, { tree: allocOverride, loadout });

  const save = (patch) => ctx.setProgress(patch).then((np) => { if (np) ctx.progress = np; if (rr) rr(); });
  const stat = (key, label, v, sub) => h('div', { class: 'cs-stat', 'data-stat': key }, h('span', { class: 'k' }, label), h('b', { class: 'v' }, v), sub ? h('span', { class: 'small dim' }, ` ${sub}`) : null);
  const a = s.attributes;
  const attrRow = h('div', { class: 'cs-attrs' }, lib().charstats.ATTRS.map((k) => h('div', { class: 'cs-stat', 'data-stat': `attr-${k}`,
    title: `Skill tree ${a[k].tree} + Flame ${a[k].flame}${a[k].flameSkill ? ` + Flame skill ${a[k].flameSkill}` : ''}` }, h('span', { class: 'k' }, k), h('b', { class: 'v' }, String(a[k].total)))));
  const vitals = h('div', { class: 'cs-row' },
    stat('health', 'Health', r0(s.vitals.health.value)), stat('mana', 'Mana', r0(s.vitals.mana.value)), stat('stamina', 'Stamina', r0(s.vitals.stamina.value)),
    stat('armor-physical', 'Physical armor', r0(s.armor.physical)), stat('armor-magical', 'Magical armor', r0(s.armor.magical)));
  const foodRow = foods.length ? h('div', { class: 'cs-food small' }, 'Food ',
    foodIds.map((id, i) => h('select', { class: 'food', title: `Food slot ${i + 1}`, onchange: (e) => { const next = [...foodIds]; next[i] = e.target.value; save({ sheetFood: next }); } },
      h('option', { value: '' }, '— none —'), foods.map((f) => h('option', { value: f.id, selected: f.id === id }, `${f.name} (${(f.stats || []).map((x) => `${x.stat} ${x.value}`).join(', ')})`)))),
    s.food.other.length ? h('div', { class: 'dim' }, `Also from food (not in the numbers above): ${s.food.other.map((o) => `${o.stat} ${o.value > 0 ? '+' : ''}${o.value}`).join(' · ')}`) : null) : null;
  const armorNote = h('div', { class: 'small dim' }, `Armor takes 1 damage per point off a hit, at most 60%: a 100-damage physical hit becomes ${100 - lib().charstats.blocked(s.armor.physical, 100)}.`);

  const wl = 'sheet-weapons';
  const skillsPick = skillsFrom ? h('label', { class: 'small' }, 'Skills from ', h('select', { class: 'skills-from', title: 'Which skill tree the numbers use', onchange: (e) => save({ sheetSkills: e.target.value }) },
    h('option', { value: 'save', selected: skillsFrom === 'save' }, ch ? `Your character (${ch.name || 'save'})` : 'Your character (not imported)'),
    builds.map((b) => h('option', { value: `build:${b.id}`, selected: skillsFrom === `build:${b.id}` }, `Build: ${b.name || b.id} (${pts(b.tree)} points)`)))) : null;
  const pick = h('div', { class: 'row' },
    skillsPick,
    h('label', { class: 'small' }, 'Flame level ', h('select', { class: 'flame', onchange: (e) => save({ flameLevel: +e.target.value }) },
      Array.from({ length: 11 }, (_, i) => i + 1).map((L) => h('option', { value: L, selected: L === flame }, String(L))))),
    h('input', { class: 'weapon', list: wl, placeholder: 'Weapon in hand…', value: witem ? witem.name : '',
      onchange: (e) => { const g = weapons.find((x) => x.name === e.target.value); save({ sheetWeapon: g ? { slug: g.slug, name: g.name, rarity: g.rarity, level: g.level[1] } : null }); } }),
    h('datalist', { id: wl }, [...new Set(weapons.map((g) => g.name))].sort().map((n) => h('option', { value: n }))),
    held && witem.level[0] !== witem.level[1] ? h('input', { class: 'weapon-level', type: 'number', min: witem.level[0], max: witem.level[1], value: held.level, title: 'Item level',
      onchange: (e) => save({ sheetWeapon: { ...sw, level: +e.target.value } }) }) : null,
    h('input', { class: 'target', list: 'sheet-enemies', placeholder: 'Against enemy…', value: tgt ? tgt.name : '',
      onchange: (e) => { const en = enemies.find((x) => x.name === e.target.value); save({ sheetTarget: en ? en.id : null }); } }),
    h('datalist', { id: 'sheet-enemies' }, enemies.map((e) => h('option', { value: e.name }))));
  // action-bar weapons from the save, one click to hold
  const bar = ((ch && ch.items) || []).filter((i) => i.section === 'actionbar1' || i.section === 'actionbar2')
    .map((i) => ({ i, g: lib().gearstats.matchItem(weapons, i.name, i.level) })).filter((x) => x.g);
  const quick = lo ? (loWeapons.length ? h('div', { class: 'row small loadout-weapons' }, 'This build’s weapons: ', loWeapons.map(({ x, g }) => h('button', { class: 'small',
    onclick: () => save({ sheetWeapon: { slug: g.slug, name: g.name, rarity: x.rarity, level: g.level[1] } }) }, g.name))) : null)
    : bar.length ? h('div', { class: 'row small' }, 'Your weapons: ', bar.map(({ i, g }) => h('button', { class: 'small',
    onclick: () => save({ sheetWeapon: { slug: g.slug, name: g.name, rarity: i.rarity || g.rarity, level: Number.isFinite(i.level) ? i.level : g.level[1] } }) }, i.name))) : null;

  let weaponBlock = h('div', { class: 'small dim' }, 'Pick the weapon in your hand to see its damage.');
  const w = s.weapon;
  if (w) {
    weaponBlock = h('div', { class: 'cs-weapon' },
      h('div', {}, h('b', { 'data-gear': witem.slug, 'data-rarity': held.rarity, 'data-level': held.level }, w.name), h('span', { class: 'small dim' }, ` ${w.type}, item level ${w.level}`)),
      h('div', { class: 'cs-row' },
        stat('shown', 'Weapon damage', w.shown ? `${w.shown.exact ? '' : '≈ '}${w.shown.value}` : '—', 'as the game shows it'),
        stat('hit', 'Your hit', w.hit ? r0(w.hit.total) : '—', w.hit ? Object.entries(w.hit.byType).map(([t, v]) => `${t} ${r0(v)}`).join(' · ') : ''),
        stat('crit', 'Crit chance', pct(w.crit.chance), `crits deal ${pct(w.crit.multiplier)}`),
        stat('expected', 'Average hit', w.expected != null ? r0(w.expected) : '—', 'crits included'),
        stat('dps', 'Damage per second', w.dps != null ? r0(w.dps) : '—', w.speed ? `${w.speed}s per attack` : ''),
        tgt ? stat('vs', `Hit vs ${tgt.name}`, w.vsTarget ? r0(w.vsTarget.total) : '—', w.vsTarget ? Object.entries(w.vsTarget.byType).map(([t, v]) => `${t} ${r0(v)} (×${tgt.taken[t] ?? 1})`).join(' · ') : '') : null),
      h('div', { class: 'small dim' }, `Bonuses on this weapon: ${pct(w.bonus.general)} for all of it${Object.entries(w.bonus.byType).filter(([, v]) => v).map(([t, v]) => `, +${pct(v)} ${t}`).join('')}.`));
  }
  const cond = s.conditional.length ? h('div', { class: 'small' }, 'Only in some situations (not in the numbers above): ',
    s.conditional.map((c) => `${c.stat.replace(/^vs:/, 'vs ')} +${pct(c.value)}${c.when !== c.stat ? ` (${c.when})` : ''}`).join(' · ')) : null;
  const allNotes = [...notes, ...s.notes, 'Bonuses of one hit add up before they multiply the weapon damage (community testing, not official). Heavy attacks and weak points are not counted.'];
  return h('div', { class: 'card char-sheet', 'data-section': 'sheet' },
    h('h3', {}, title),
    !ch ? h('div', { class: 'small dim' }, 'Import your character (Import tab) to fill this from your save; until then it uses only what you pick here.') : null,
    pick, quick, attrRow, vitals, foodRow, armorNote, weaponBlock, cond,
    h('details', { class: 'small dim' }, h('summary', {}, `How this is worked out (${allNotes.length} notes)`), h('ul', {}, allNotes.map((n) => h('li', {}, n))),
      h('div', {}, 'Rules: enshrouded.tools (attributes, Flame, crit, armor, enemies). Weapon damage per item level: wikily.gg.')));
}

(globalThis.C33Tools = globalThis.C33Tools || {}).charSheet = { render, compute };
})();
