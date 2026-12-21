(function () {
'use strict';
// Character screen: worn gear in the same places as the game's Character page.
const icon = (kind, e) => (globalThis.C33Tools && globalThis.C33Tools.icons ? globalThis.C33Tools.icons.icon(kind, e) : null);
const RIGHT = [['helmet', 'Helmet'], ['chest', 'Chest'], ['hands', 'Gloves'], ['legs', 'Legs'], ['boots', 'Boots']];
const LEFT = [['shield', 'Shield'], ['backpack', 'Backpack'], ['hook', 'Grappling hook'], ['glider', 'Glider'], ['ring 1', 'Ring'], ['ring 2', 'Ring']];

function render(ctx) {
  const { h } = globalThis.C33;
  const c = ctx.progress.character;
  if (!c || !Array.isArray(c.equipped)) {
    return h('div', { class: 'card char-screen empty-screen' }, h('h3', {}, 'Your character'),
      h('p', { class: 'dim' }, 'Import your character (Import tab, or ⬇ on the overlay) to see the gear you\'re wearing here.'),
      h('button', { onclick: () => ctx.openTool('import') }, 'Import character'));
  }
  const bySlot = Object.fromEntries(c.equipped.map((e) => [e.slot, e]));
  const tile = ([slot, label]) => {
    const e = bySlot[slot];
    const rarity = e && e.rarity ? `rarity-${e.rarity.toLowerCase()}` : '';
    const up = e && e.upgrades ? `${e.upgrades.applied}/${e.upgrades.unlocked}` : '';
    const meta = [e && e.level ? `Lv ${e.level}` : '', up].filter(Boolean).join(' · ');
    const gemText = e && e.gem ? `💎 ${e.gem.name || e.gem.id}${e.gem.level ? ` Lv ${e.gem.level}` : ''}` : '';
    const title = e
      ? [e.name + (e.rarity ? ` (${e.rarity})` : ''), meta, gemText].filter(Boolean).join(' — ')
      : `${label}: empty`;
    return h('div', { class: `slot ${e ? rarity : 'empty'}`, 'data-slot': slot, title, ...(e && (globalThis.C33Tools || {}).itemCard ? globalThis.C33Tools.itemCard.attrs(e) : {}),
      onclick: e ? () => ctx.openTool('gear', { compare: e.name }) : null },
    h('div', { class: 'slot-label' }, e ? [icon('gear', e), ' '] : null, label),
    e ? h('div', { class: 'slot-name' }, e.name) : h('div', { class: 'slot-name dim' }, '—'),
    meta ? h('div', { class: 'slot-level' }, meta) : null,
    gemText ? h('div', { class: 'slot-gem' }, gemText) : null);
  };
  const when = c.importedAt ? new Date(c.importedAt) : null;
  return h('div', { class: 'card char-screen' },
    h('div', { class: 'left' }, LEFT.map(tile)),
    h('div', { class: 'middle' },
      h('div', { class: 'char-name' }, c.name || ''),
      h('div', { class: 'char-level' }, `Level ${c.level}`),
      h('div', { class: 'small dim' }, `${(c.xp || 0).toLocaleString('en-US')} XP`),
      when ? h('div', { class: 'small dim' }, `Imported ${when.toLocaleString()}`) : null,
      h('button', { class: 'small', onclick: () => ctx.openTool('import') }, 'Import again')),
    h('div', { class: 'right' }, RIGHT.map(tile)));
}

const api = { render };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).charscreen = api;
})();
