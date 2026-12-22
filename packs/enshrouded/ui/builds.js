(function () {
'use strict';
// Build planner: pick skill nodes and gear, see totals of the listed bonuses, share by code.
const state = { error: '' };
const gearLib = () => (typeof require === 'function' ? require('./gear.js') : globalThis.C33Tools.gear);

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function numbersOnly(o) { const out = {}; if (isObj(o)) for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && Number.isFinite(v)) out[String(k)] = v; return out; }
// Codes come from other people: keep only well-formed entries.
function sanitizeBuild(b) {
  const nodes = (Array.isArray(b.nodes) ? b.nodes : []).filter((n) => isObj(n) && n.id !== undefined && n.id !== null).map((n) => ({ id: String(n.id), bonuses: numbersOnly(n.bonuses) }));
  const gear = (Array.isArray(b.gear) ? b.gear : []).filter((g) => isObj(g) && g.id !== undefined && g.id !== null).map((g) => ({ id: String(g.id), ...(isObj(g.stats) ? { stats: numbersOnly(g.stats) } : {}) }));
  const tree = {};
  if (isObj(b.tree)) for (const [k, v] of Object.entries(b.tree)) if (Number.isInteger(v) && v > 0 && v < 10 && /^[a-z0-9-]{1,60}$/.test(k)) tree[k] = v;
  const treeEstimated = (Array.isArray(b.treeEstimated) ? b.treeEstimated : []).filter((x) => typeof x === 'string' && tree[x]);
  const SLOTNAMES = ['head', 'chest', 'hands', 'legs', 'feet', 'ring1', 'ring2', 'melee', 'shield', 'ranged', 'wand'];
  const loadout = (Array.isArray(b.loadout) ? b.loadout : []).filter((x) => isObj(x) && SLOTNAMES.includes(x.slot) && typeof x.name === 'string' && x.name.length < 100)
    .map((x) => ({ slot: x.slot, ...(typeof x.slug === 'string' && /^[a-z0-9-]{1,100}$/.test(x.slug) ? { slug: x.slug } : {}), name: x.name,
      rarity: ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'].includes(x.rarity) ? x.rarity : 'Common' }));
  return { name: String(b.name || 'Imported build').slice(0, 80), nodes, gear, tree, treeEstimated, loadout };
}

function resolve(ctx, build) {
  const skills = ctx.data.skills || [];
  const items = [...(ctx.data.items || []), ...(ctx.progress.customItems || [])];
  return {
    nodes: (build.nodes || []).filter(isObj).map((n) => { const s = skills.find((x) => x.id === n.id) || {}; return { ...s, ...n, bonuses: { ...(s.bonuses || {}), ...(n.bonuses || {}) } }; }),
    gear: (build.gear || []).filter(isObj).map((g) => { const it = items.find((x) => x.id === g.id) || {}; return { ...it, ...g, stats: { ...(it.stats || {}), ...(g.stats || {}) } }; }),
  };
}

// A build's gear, one item per slot, from the gear catalog (enshrouded.tools). Same shape as an imported build's loadout.
const SLOTS = [['head', 'Head', (g) => g.category === 'Armor' && g.type === 'Head'], ['chest', 'Chest', (g) => g.category === 'Armor' && g.type === 'Chest'],
  ['hands', 'Hands', (g) => g.category === 'Armor' && g.type === 'Hands'], ['legs', 'Legs', (g) => g.category === 'Armor' && g.type === 'Legs'],
  ['feet', 'Feet', (g) => g.category === 'Armor' && g.type === 'Feet'], ['ring1', 'Ring', (g) => g.category === 'Rings'], ['ring2', 'Ring', (g) => g.category === 'Rings'],
  ['melee', 'Melee', (g) => g.category === 'Weapons' && !/Bow|Wand|Staff|Throwable/.test(g.type)], ['shield', 'Shield', (g) => g.category === 'Shields'],
  ['ranged', 'Bow', (g) => g.category === 'Weapons' && /Bow/.test(g.type)], ['wand', 'Wand or staff', (g) => g.category === 'Weapons' && /Wand|Staff/.test(g.type)]];
const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];

function loadoutEditor(ctx, active, saveBuild) {
  const { h } = globalThis.C33;
  const catalog = ((ctx.data.gear && ctx.data.gear.items) || []).filter((g) => !g.cosmetic && g.variant !== 'outdated');
  const lo = active.loadout || [];
  const put = (next) => saveBuild({ ...active, loadout: next });
  return h('div', { class: 'card', 'data-section': 'loadout-edit' }, h('h3', {}, 'Gear'),
    h('div', { class: 'small dim' }, 'Type to pick from the gear list. The character sheet uses these pieces.'),
    h('div', { class: 'lo-grid' }, SLOTS.map(([slot, label, fits]) => {
      const cur = lo.find((x) => x.slot === slot);
      const listId = `lo-${active.id}-${slot}`;
      return h('div', { class: 'lo-row row' },
        h('span', { class: 'small dim lo-slot' }, label),
        h('input', { 'data-slot': slot, list: listId, value: cur ? cur.name : '', placeholder: '— empty —', onchange: (e) => {
          const g = catalog.find((x) => fits(x) && x.name.toLowerCase() === e.target.value.trim().toLowerCase());
          if (!g) return;
          put([...lo.filter((x) => x.slot !== slot), { slot, slug: g.slug, name: g.name, rarity: cur && cur.slug === g.slug ? cur.rarity : g.rarity }]);
        } }),
        h('datalist', { id: listId }, catalog.filter(fits).map((g) => h('option', { value: g.name }, g.name))),
        cur ? h('select', { 'data-rarity-slot': slot, onchange: (e) => put(lo.map((x) => (x.slot === slot ? { ...x, rarity: e.target.value } : x))) },
          RARITIES.map((r) => h('option', { value: r, selected: r === cur.rarity }, r))) : null,
        cur ? h('button', { class: 'small', 'data-remove': slot, onclick: () => put(lo.filter((x) => x.slot !== slot)) }, '✕') : null);
    })));
}

const lib = { confirmDel: null };
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
function fromText(b) {
  if (b.fromGame) return 'your save';
  if (b.from) return b.from;
  if (b.source) return hostOf(b.source) || 'a link';
  return 'made here';
}
const when = (iso) => { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(+d) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''; };

// Every build saved on this character: open one, keep a copy, copy it to another character, delete.
function library(ctx, list, active, rr) {
  const { h, uid } = globalThis.C33;
  if (!list.length) return null;
  const others = (ctx.profiles || []).filter((p) => !ctx.profile || p.id !== ctx.profile.id);
  const set = (patch) => ctx.setProgress(patch).then((p) => { if (p) ctx.progress = p; rr(); });
  return h('div', { class: 'card build-library' }, h('h3', {}, `Saved builds (${list.length})`),
    h('table', {}, list.map((b) => h('tr', { 'data-build': b.id, class: active && b.id === active.id ? 'open' : '' },
      h('td', {}, h('b', {}, b.name)),
      h('td', { class: 'small dim' }, `from ${fromText(b)}${when(b.savedAt) ? ` · saved ${when(b.savedAt)}` : ''}`),
      h('td', { class: 'row' },
        active && b.id === active.id ? h('span', { class: 'tag' }, 'open') : h('button', { class: 'open-build small', onclick: () => set({ activeBuildId: b.id }) }, 'Open'),
        h('button', { class: 'dup-build small', title: 'Keep a copy you can change; importing from your save again never replaces it', onclick: () => {
          const copy = { ...JSON.parse(JSON.stringify(b)), id: uid(), name: `${b.name} (copy)`, from: fromText(b), savedAt: new Date().toISOString() };
          if (!copy.original) copy.original = { tree: { ...(b.tree || {}) }, treeEstimated: [...(b.treeEstimated || [])] };
          delete copy.treeHistory;
          delete copy.fromGame;
          set({ builds: [...list, copy], activeBuildId: copy.id });
        } }, 'Duplicate'),
        others.length && ctx.copyBuild ? h('select', { class: 'copy-to small', 'aria-label': 'Copy to another character', onchange: (e) => {
          const id = e.target.value; if (!id) return;
          Promise.resolve(ctx.copyBuild(id, b)).then(() => { e.target.value = ''; });
        } }, h('option', { value: '' }, 'Copy to…'), others.map((p) => h('option', { value: p.id }, p.name))) : null,
        h('button', { class: 'del-build danger small', onclick: () => {
          if (lib.confirmDel !== b.id) { lib.confirmDel = b.id; rr(); return; }
          lib.confirmDel = null;
          set({ builds: list.filter((x) => x.id !== b.id), activeBuildId: active && active.id === b.id ? null : ctx.progress.activeBuildId });
        } }, lib.confirmDel === b.id ? 'Sure? Delete' : 'Delete'))))));
}

function render(root, ctx) {
  const { h, badge, clear, uid } = globalThis.C33;
  const rr = () => render(root, ctx);
  const list = ctx.progress.builds || [];
  const active = list.find((b) => b.id === ctx.progress.activeBuildId) || list[0] || null;
  const saveBuild = (b) => ctx.setProgress({ builds: list.map((x) => (x.id === b.id ? b : x)) }).then(rr);
  const skills = ctx.data.skills || [];
  const items = [...(ctx.data.items || []), ...(ctx.progress.customItems || [])];

  let body;
  if (!active) body = h('div', { class: 'dim' }, 'No builds yet. Press "New build" or paste a code from a friend.');
  else {
    const r = resolve(ctx, active);
    const treeEl = h('div', { class: 'tree-view' });
    const tv = typeof require === 'function' ? require('./tree.js') : globalThis.C33Tools.treeView;
    const saveTree = (patch) => { const nb = { ...active, ...patch }; ctx.setProgress({ builds: list.map((x) => (x.id === nb.id ? nb : x)) }).then((p) => { if (p) ctx.progress = p; rr(); }); };
    setTimeout(() => tv.render(treeEl, ctx, active, saveTree), 0);
    const totals = ctx.lib.buildTotals(r);
    const tKeys = Object.keys(totals).sort();
    body = h('div', { class: 'split' },
      h('div', { class: 'col' },
        h('div', { class: 'row' }, h('input', { class: 'build-name', value: active.name, onchange: (e) => saveBuild({ ...active, name: e.target.value || 'Build' }) }),
          null),
        h('div', { class: 'card tree-card' }, h('h3', {}, 'Skill tree'), treeEl),
        ...((globalThis.C33Tools || {}).buildImport ? globalThis.C33Tools.buildImport.renderBuildExtras(ctx, active) : []),
        loadoutEditor(ctx, active, saveBuild)),
      h('div', { class: 'col side' },
        (globalThis.C33Tools || {}).charSheet ? globalThis.C33Tools.charSheet.render(ctx, { tree: active.tree || {}, loadout: active.loadout || null, title: `${active.name}: character sheet`, rr }) : null,
        h('div', { class: 'card' }, h('h3', {}, 'Share'),
          h('button', { class: 'copy', onclick: () => { const code = ctx.lib.encodeBuild({ name: active.name, nodes: active.nodes, gear: active.gear, tree: active.tree || {}, treeEstimated: active.treeEstimated || [], loadout: (active.loadout || []).map(({ slot, slug, name, rarity }) => ({ slot, slug, name, rarity })) }); if (navigator.clipboard) navigator.clipboard.writeText(code); root.querySelector('textarea.paste').value = code; } }, 'Copy code'))));
  }

  clear(root).append(...[
    h('div', { class: 'toolbar' },
      h('select', { onchange: (e) => ctx.setProgress({ activeBuildId: e.target.value }).then(rr) }, list.map((b) => h('option', { value: b.id, selected: active && b.id === active.id }, b.name))),
      h('button', { onclick: () => { const b = { id: uid(), name: `Build ${list.length + 1}`, nodes: [], gear: [], from: 'made here', savedAt: new Date().toISOString() }; ctx.setProgress({ builds: [...list, b], activeBuildId: b.id }).then(rr); } }, 'New build')),
    library(ctx, list, active, rr),
    (globalThis.C33Tools || {}).buildImport ? globalThis.C33Tools.buildImport.renderImportCard(ctx, { rr, onAdd: (r) => {
      const nb0 = globalThis.C33Tools.buildImport.toBuild(r, uid());
      const nb = { ...nb0, savedAt: new Date().toISOString(), original: { tree: { ...(nb0.tree || {}) }, treeEstimated: [...(nb0.treeEstimated || [])] } };
      ctx.setProgress({ builds: [...list, nb], activeBuildId: nb.id }).then((p) => { if (p) ctx.progress = p; rr(); });
    } }) : null,
    body,
    h('div', { class: 'card' }, h('h3', {}, 'Paste a build code'),
      h('textarea', { class: 'paste', rows: '2', placeholder: 'C33E1:…' }),
      h('button', { class: 'import', onclick: () => {
        state.error = '';
        try {
          const b = sanitizeBuild(ctx.lib.decodeBuild(root.querySelector('textarea.paste').value));
          const nb = { id: uid(), ...b, from: 'a build code', savedAt: new Date().toISOString(), original: { tree: { ...(b.tree || {}) }, treeEstimated: [...(b.treeEstimated || [])] } };
          ctx.setProgress({ builds: [...list, nb], activeBuildId: nb.id }).then(rr);
        } catch (e) { state.error = e.message; root.querySelector('.paste-error').textContent = state.error; }
      } }, 'Import'),
      h('div', { class: 'error paste-error' }, state.error))].filter(Boolean));
}

const api = { render, resolve, sanitizeBuild };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).builds = api;
})();
