(function () {
'use strict';
// Gear: your gear & upgrade recommendations, compare two items, chasing list, custom items, upgrade plans.
const state = { a: '', b: '', archetype: '', storageQuery: '', storageBase: '', storageGearOnly: true, editingChest: '', storageMsg: '' };
const icon = (kind, e) => (globalThis.C33Tools && globalThis.C33Tools.icons ? globalThis.C33Tools.icons.icon(kind, e) : null);

// Base storage source: the local world0.ksd copy and/or storage shared by the followed server.
// Use whichever is newer by savedAt; local wins ties or when a time is missing.
function pickStorage(ctx) {
  const local = ctx.progress && ctx.progress.worldStorage;
  const sd = ctx.server && ctx.server.data;
  const shared = sd && sd.storage;
  const has = (s) => !!(s && Array.isArray(s.chests) && s.chests.length);
  const t = (s) => { const n = Date.parse((s && s.savedAt) || ''); return Number.isFinite(n) ? n : null; };
  if (has(local) && has(shared)) {
    const lt = t(local), st = t(shared);
    if (lt != null && st != null && st > lt) return { storage: shared, source: 'shared', serverName: (sd.server && sd.server.name) || 'server' };
    return { storage: local, source: 'local' };
  }
  if (has(local)) return { storage: local, source: 'local' };
  if (has(shared)) return { storage: shared, source: 'shared', serverName: (sd.server && sd.server.name) || 'server' };
  return { storage: null, source: null };
}


// Items to compare and chase: the gear catalog (enshrouded.tools) at each piece's own rarity and top level, plus your own items.
function catalogItems(ctx) {
  const G = (globalThis.C33E && globalThis.C33E.gearstats) || (typeof require === 'function' ? require('../logic/gearstats.js') : null);
  const list = ((ctx.data.gear && ctx.data.gear.items) || []).filter((g) => !g.cosmetic && g.variant !== 'outdated' && /^(Weapons|Armor|Rings|Shields)$/.test(g.category));
  return list.map((g) => ({ id: `gear:${g.slug}`, name: g.name, slot: g.type, rarity: g.rarity, stats: G ? G.itemStatsAt(g, { rarity: g.rarity }).stats : { ...(g.base || {}) },
    source: ['enshrouded.tools'], verified: true }));
}
function allItems(ctx) { return [...(ctx.data.items || []), ...catalogItems(ctx), ...((ctx.progress.customItems) || []).map((i) => ({ ...i, custom: true }))]; }

function parseStats(text) {
  const stats = {};
  for (const part of String(text).split(/[,\n]/)) {
    const m = /^\s*([^:=]+?)\s*[:=]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(part);
    if (m) stats[m[1].trim()] = +m[2];
  }
  return stats;
}

function renderRecommendations(ctx, rr) {
  const { h } = globalThis.C33;
  const c = ctx.progress.character;
  const lib = ctx.lib || globalThis.C33E || {};
  if (!c || !Array.isArray(c.equipped) || !lib.recommendGear) return null;

  const selectedArch = state.archetype || ctx.progress.gearArchetype || 'auto';
  const rec = lib.recommendGear(c, ctx.data, { archetype: selectedArch, storage: pickStorage(ctx).storage, chestLabels: ctx.progress.chestLabels || {} });
  const archetypes = lib.ARCHETYPES || [
    { id: 'auto', label: 'Auto (from skills)' },
    { id: 'warrior', label: 'Warrior / Tank' },
    { id: 'ranger', label: 'Ranger / Assassin' },
    { id: 'mage', label: 'Mage / Healer' },
    { id: 'balanced', label: 'Balanced / Hybrid' },
  ];

  const kindMeta = {
    'equip-now': { label: 'Equip now', cls: 'sug-equip' },
    'upgrade-candidate': { label: 'Upgrade & equip', cls: 'sug-upgrade-cand' },
    'upgrade-equipped': { label: 'Upgrade equipped', cls: 'sug-upgrade-eq' },
  };

  const weaponTile = (w) => {
    const rar = w.rarity ? `rarity-${w.rarity.toLowerCase()}` : '';
    const up = w.upgrades ? `${w.upgrades.applied}/${w.upgrades.unlocked}` : '';
    const dmg = w.stats && w.stats.weaponDamage ? `${w.stats.weaponDamage} dmg` : '';
    const sub = [w.level ? `Lv ${w.level}` : '', up, dmg].filter(Boolean).join(' · ');
    const gem = w.gem ? `💎 ${w.gem.name || w.gem.id}${w.gem.level ? ` Lv ${w.gem.level}` : ''}` : '';
    return h('div', { class: `gear-weapon ${rar}`, 'data-bar': `${w.bar}-${w.barSlot}`, ...((globalThis.C33Tools || {}).itemCard ? globalThis.C33Tools.itemCard.attrs(w) : {}) },
      h('div', { class: 'slot-label' }, `Bar ${w.bar} · #${w.barSlot}`),
      h('div', { class: 'slot-name' }, icon('gear', w), ' ', w.name),
      sub ? h('div', { class: 'slot-level' }, sub) : null,
      gem ? h('div', { class: 'slot-gem' }, gem) : null);
  };

  const sugRow = (s) => {
    const km = kindMeta[s.kind] || { label: s.kind, cls: '' };
    const candMeta = [
      s.candidate.level ? `Lv ${s.candidate.level}` : '',
      s.candidate.upgrades ? `${s.candidate.upgrades.applied}/${s.candidate.upgrades.unlocked}` : '',
    ].filter(Boolean).join(' · ');
    const vs = s.kind !== 'upgrade-equipped' && s.current ? ` (over ${s.current.name})` : '';
    return h('li', { class: 'gear-sug', 'data-sug-kind': s.kind, 'data-sug-slot': s.slot },
      h('span', { class: `tag sug-tag ${km.cls}` }, km.label), ' ',
      h('span', { class: 'small dim' }, `[${s.slot}]`), ' ',
      h('b', {}, s.candidate.name),
      candMeta ? h('span', { class: 'small dim' }, ` (${candMeta})`) : null,
      vs ? h('span', { class: 'small dim' }, vs) : null,
      s.source === 'storage' && s.location ? [' ', h('span', { class: 'tag sug-loc' }, '📦 ' + s.location)] : null,
      h('div', { class: 'small dim sug-reason' }, s.reason));
  };

  return h('div', { class: 'card gear-rec', 'data-section': 'gear-rec' },
    h('div', { class: 'row gear-rec-head' },
      h('h3', {}, 'Your Gear & Upgrade Suggestions'),
      h('span', { class: 'spacer' }),
      h('label', { class: 'small dim' }, 'Playstyle '),
      h('select', {
        class: 'gear-archetype',
        onchange: (e) => {
          state.archetype = e.target.value;
          if (ctx.setProgress) ctx.setProgress({ gearArchetype: state.archetype }).then(rr);
          else rr();
        },
      }, archetypes.map((a) => h('option', { value: a.id, selected: selectedArch === a.id }, a.label)))),
    h('div', { class: 'small dim gear-arch-reason' },
      rec.archetypeReason, ' · ',
      h('span', { class: 'unverified', title: 'Item stats come from community save-editor data (MIT) and may drift after game patches.' }, 'unverified stats')),
    rec.yourGear.actionBar.length
      ? h('div', { class: 'gear-weapons-wrap' },
          h('div', { class: 'small dim gear-subhead' }, `Action Bar Weapons & Tools (${rec.yourGear.actionBar.length})`),
          h('div', { class: 'gear-weapons' }, rec.yourGear.actionBar.map(weaponTile)))
      : null,
    h('div', { class: 'gear-sugs-wrap' },
      h('div', { class: 'small dim gear-subhead' }, 'Upgrade Suggestions'),
      rec.suggestions.length
        ? h('ul', { class: 'gear-sugs' }, rec.suggestions.map(sugRow))
        : h('div', { class: 'dim small' }, 'Your equipped gear is already the strongest on your character for this playstyle.')));
}


function isGearItem(it, itemstats) {
  const meta = itemstats && itemstats.items && itemstats.items[it.id];
  if (!meta || !meta.s) return !!(it.level || it.upgrades || it.gem);
  return meta.s !== 'consumable' && meta.s !== 'ammo' && meta.s !== 'spell';
}

function renderBaseStorage(ctx, rr) {
  const { h } = globalThis.C33;
  const picked = pickStorage(ctx);
  const storage = picked.storage;
  const sourceNote = picked.source === 'shared' ? `Synced from ${picked.serverName}` : 'Local world0.ksd';
  const labels = ctx.progress.chestLabels || {};
  const itemstats = ctx.data && ctx.data.itemstats;
  const hasBridge = typeof window !== 'undefined' && window.c33 && typeof window.c33.setup === 'function';

  const doRefresh = async (action) => {
    if (!hasBridge) return;
    state.storageMsg = 'Reading world0.ksd…';
    rr();
    const r = await window.c33.setup(action);
    if (r && r.ok) {
      state.storageMsg = '';
      if (ctx.setProgress) await ctx.setProgress({ worldStorage: r.worldStorage });
    } else if (r && !r.canceled) {
      state.storageMsg = r.error || 'Could not read world0.ksd.';
    } else {
      state.storageMsg = '';
    }
    rr();
  };

  if (!storage || !Array.isArray(storage.chests) || !storage.chests.length) {
    return h('div', { class: 'card base-storage', 'data-section': 'base-storage' },
      h('div', { class: 'row gear-rec-head' },
        h('h3', {}, 'Base Storage'),
        h('span', { class: 'spacer' }),
        hasBridge ? h('button', { class: 'small', onclick: () => doRefresh('storage-pick') }, 'Load world0.ksd') : null),
      h('div', { class: 'small dim' }, 'Load your synced world0.ksd save to browse base storage chests and include stored gear in upgrade recommendations.'),
      state.storageMsg ? h('div', { class: 'small dim' }, state.storageMsg) : null);
  }

  const baseNames = [...new Set(storage.chests.map((c) => c.base || 'Unassigned'))].sort();
  const q = state.storageQuery.trim().toLowerCase();
  const filteredChests = storage.chests.map((ch) => {
    const displayLabel = (labels[ch.id] && labels[ch.id].trim()) || ch.label || ch.type;
    const baseKey = ch.base || 'Unassigned';
    if (state.storageBase && baseKey !== state.storageBase) return null;
    const chestMatch = q && displayLabel.toLowerCase().includes(q);
    const items = (ch.items || []).filter((it) => {
      if (state.storageGearOnly && !isGearItem(it, itemstats)) return false;
      if (!q || chestMatch) return true;
      return String(it.name || '').toLowerCase().includes(q) || (it.gem && String(it.gem.name || '').toLowerCase().includes(q));
    });
    if (!items.length && (q || state.storageGearOnly)) return null;
    return { ...ch, displayLabel, items };
  }).filter(Boolean);

  const savedLabel = storage.savedAt ? new Date(storage.savedAt).toLocaleString() : 'latest snapshot';

  return h('div', { class: 'card base-storage', 'data-section': 'base-storage' },
    h('div', { class: 'row gear-rec-head' },
      h('h3', {}, `Base Storage (${storage.chests.length} chests)`),
      h('span', { class: 'spacer' }),
      hasBridge ? h('button', { class: 'small', onclick: () => doRefresh('storage-refresh') }, 'Refresh') : null,
      hasBridge ? h('button', { class: 'small', onclick: () => doRefresh('storage-pick') }, 'Pick world0.ksd') : null),
    h('div', { class: 'small dim storage-note' },
      `${sourceNote} (${savedLabel}) · ${storage.gearItems || 0} gear pieces across ${storage.chests.length} chests. OneDrive copies may lag ~30 min behind live moves.`),
    state.storageMsg ? h('div', { class: 'small dim' }, state.storageMsg) : null,
    h('div', { class: 'row storage-filters' },
      h('input', {
        class: 'storage-search',
        placeholder: 'Search stored items or chests…',
        value: state.storageQuery,
        oninput: (e) => { state.storageQuery = e.target.value; rr(); },
      }),
      h('select', {
        class: 'storage-base-filter',
        onchange: (e) => { state.storageBase = e.target.value; rr(); },
      },
      h('option', { value: '', selected: !state.storageBase }, 'All bases'),
      baseNames.map((bn) => h('option', { value: bn, selected: state.storageBase === bn }, bn))),
      h('label', { class: 'small' },
        h('input', {
          type: 'checkbox',
          class: 'storage-gear-only',
          checked: state.storageGearOnly,
          onchange: (e) => { state.storageGearOnly = e.target.checked; rr(); },
        }), ' Gear only')),
    filteredChests.length
      ? h('div', { class: 'storage-chests' }, filteredChests.map((ch) => {
          const isEditing = state.editingChest === ch.id;
          return h('div', { class: 'storage-chest', 'data-chest': ch.id },
            h('div', { class: 'row storage-chest-head' },
              isEditing
                ? [
                    h('input', { class: 'chest-label-input', value: labels[ch.id] || ch.label || '', placeholder: ch.label }),
                    h('button', { class: 'small', onclick: (ev) => {
                      const inp = ev.target.parentNode.querySelector('.chest-label-input');
                      const next = { ...(ctx.progress.chestLabels || {}), [ch.id]: inp ? inp.value.trim() : '' };
                      if (!next[ch.id]) delete next[ch.id];
                      state.editingChest = '';
                      ctx.setProgress({ chestLabels: next }).then(rr);
                    } }, 'Save'),
                    h('button', { class: 'small', onclick: () => { state.editingChest = ''; rr(); } }, 'Cancel'),
                  ]
                : [
                    h('b', {}, ch.displayLabel),
                    ch.isMagic ? h('span', { class: 'tag magic-tag' }, '✨ Magic') : null,
                    h('span', { class: 'small dim' }, `${ch.items.length} shown`),
                    h('span', { class: 'spacer' }),
                    h('button', { class: 'small chest-edit-btn', onclick: () => { state.editingChest = ch.id; rr(); } }, 'Label'),
                  ]),
            h('div', { class: 'storage-items' }, ch.items.map((it) => {
              const rar = it.rarity ? `rarity-${it.rarity.toLowerCase()}` : '';
              const meta = [
                it.count > 1 ? `×${it.count}` : '',
                it.level ? `Lv ${it.level}` : '',
                it.upgrades ? `${it.upgrades.applied}/${it.upgrades.unlocked}` : '',
              ].filter(Boolean).join(' · ');
              const gem = it.gem ? ` 💎 ${it.gem.name || it.gem.id}${it.gem.level ? ` L${it.gem.level}` : ''}` : '';
              return h('span', { class: `storage-item ${rar}`, title: `${it.name}${meta ? ' (' + meta + ')' : ''}${gem}` },
                it.name,
                meta ? h('span', { class: 'small dim' }, ` ${meta}`) : null,
                gem ? h('span', { class: 'slot-gem' }, gem) : null);
            })));
        }))
      : h('div', { class: 'small dim' }, 'No stored items match the current filter.'));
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
  const gs = typeof require === 'function' ? require('./gearswap.js') : globalThis.C33Tools.gearSwap;
  clear(root).append(
    cs ? cs.render(ctx, rr) : null,
    (globalThis.C33Tools || {}).charSheet ? globalThis.C33Tools.charSheet.render(ctx, { rr }) : null,
    gs ? gs.renderSwap(ctx, rr) : null,
    renderRecommendations(ctx, rr),
    renderBaseStorage(ctx, rr),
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
  root.append(renderAllGear(ctx));
  if (gs) root.append(gs.renderDb(ctx));   // compact reference table, last on the tab

}

// Every item in the catalog (enshrouded.tools: weapons, armor, shields, rings, tools and gear) as icon tiles,
// plus your own custom items. Each tile opens its item card.
const allSt = { q: '', type: '', cls: '', rarity: '', effects: [], more: 0 };
function renderAllGear(ctx) {
  const { h, clear } = globalThis.C33;
  const F = (globalThis.C33E && globalThis.C33E.gearfilter) || (typeof require === 'function' ? require('../logic/gearfilter.js') : null);
  const items = (ctx.data.gear && ctx.data.gear.items) || [];
  const own = ((ctx.progress && ctx.progress.customItems) || []).map((i) => ({ ...i, custom: true }));
  const PAGE = 120;
  const grid = h('div', { class: 'gear-grid' });
  const controls = h('div', { class: 'gear-filters' });
  const count = h('span', { class: 'gear-count small dim' });
  const filtered = () => !!(allSt.type || allSt.cls || allSt.rarity || allSt.effects.length);
  const draw = () => {
    const f = { type: allSt.type, cls: allSt.cls, rarity: allSt.rarity, effects: allSt.effects, q: allSt.q };
    const q = allSt.q.trim().toLowerCase();
    const hits = [...F.filter(items, f), ...(filtered() ? [] : own.filter((x) => !q || x.name.toLowerCase().includes(q) || String(x.slot || '').toLowerCase().includes(q)))]
      .sort((a, b) => a.name.localeCompare(b.name));
    const fc = F.facets(items, f);
    const set = (k, v) => { allSt[k] = v; allSt.more = 0; draw(); };
    clear(controls).append(
      h('select', { class: 'type', 'aria-label': 'Type', onchange: (e) => { allSt.type = e.target.value; allSt.effects = []; allSt.more = 0; draw(); } },
        h('option', { value: '' }, 'All types'),
        fc.types.map((c) => h('optgroup', { label: c.category }, c.types.map((t) => h('option', { value: t.key, selected: t.key === allSt.type }, `${t.type} (${t.count})`))))),
      h('select', { class: 'effect-add', 'aria-label': 'Add an effect', onchange: (e) => { if (e.target.value && !allSt.effects.includes(e.target.value)) set('effects', [...allSt.effects, e.target.value]); } },
        h('option', { value: '' }, allSt.effects.length ? 'And also has…' : 'Has effect…'),
        F.GROUPS.map((g) => { const es = fc.effects.filter((x) => x.group === g && !allSt.effects.includes(x.name)); return es.length ? h('optgroup', { label: g }, es.map((x) => h('option', { value: x.name }, `${x.name} (${x.count})`))) : null; })),
      h('select', { class: 'cls', 'aria-label': 'Class', onchange: (e) => set('cls', e.target.value) }, h('option', { value: '' }, 'Any class'), fc.classes.map((c) => h('option', { value: c, selected: c === allSt.cls }, c))),
      h('select', { class: 'rarity', 'aria-label': 'Rarity', onchange: (e) => set('rarity', e.target.value) }, h('option', { value: '' }, 'Any rarity'),
        ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'].map((r) => h('option', { value: r, selected: r === allSt.rarity }, r))),
      allSt.effects.map((x) => h('span', { class: 'effect-chip tag' }, x, ' ', h('button', { class: 'btn-mini', title: `Remove ${x}`, onclick: () => set('effects', allSt.effects.filter((y) => y !== x)) }, '✕'))),
      filtered() ? h('button', { class: 'small clear-filters', onclick: () => { Object.assign(allSt, { type: '', cls: '', rarity: '', effects: [], more: 0 }); draw(); } }, 'Clear filters') : null);
    count.textContent = `${hits.length.toLocaleString('en-US')} item${hits.length === 1 ? '' : 's'}`;
    const shown = hits.slice(0, PAGE * (allSt.more + 1));
    clear(grid).append(...[...shown.map((i) => h('div', { class: 'gear-item', ...(i.custom ? { 'data-item': i.id, 'data-gear-name': i.name } : { 'data-gear': i.slug, 'data-rarity': i.rarity }), title: 'Click for its stats' },
      icon('gear', { name: i.name, slot: i.slot || i.type }), h('span', { class: 'gear-name' }, i.name),
      h('span', { class: 'small dim' }, i.custom ? (i.slot || '') : `${i.rarity || ''} ${i.type || ''}`.trim()), i.custom ? h('span', { class: 'tag' }, 'yours') : null)),
      hits.length > shown.length ? h('button', { class: 'small more', onclick: () => { allSt.more++; draw(); } }, `Show ${Math.min(PAGE, hits.length - shown.length)} more of ${hits.length - shown.length}`) : null,
      !hits.length ? h('div', { class: 'dim small' }, 'Nothing matches. Remove a filter.') : null].filter(Boolean));
  };
  draw();
  return h('div', { class: 'card gear-list', 'data-section': 'all-gear' },
    h('h3', {}, `All gear (${(items.filter((x) => x.variant !== 'outdated').length + own.length).toLocaleString('en-US')})`),
    h('div', { class: 'row' },
      h('input', { class: 'search', placeholder: 'Search by name or set…', value: allSt.q, oninput: (e) => { allSt.q = e.target.value; allSt.more = 0; draw(); } }), count),
    controls,
    grid,
    h('div', { class: 'small dim' }, 'Every weapon, armor piece, shield, ring and tool on enshrouded.tools. Effects are the item\'s stats and the perks it gets at each rarity; Element is the damage the weapon deals (bows have none: the arrow decides). Click any item for its card.'));
}

const api = { render, parseStats };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).gear = api;
})();
