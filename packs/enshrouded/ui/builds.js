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
  return { name: String(b.name || 'Imported build').slice(0, 80), nodes, gear, tree, treeEstimated };
}

function resolve(ctx, build) {
  const skills = ctx.data.skills || [];
  const items = [...(ctx.data.items || []), ...(ctx.progress.customItems || [])];
  return {
    nodes: (build.nodes || []).filter(isObj).map((n) => { const s = skills.find((x) => x.id === n.id) || {}; return { ...s, ...n, bonuses: { ...(s.bonuses || {}), ...(n.bonuses || {}) } }; }),
    gear: (build.gear || []).filter(isObj).map((g) => { const it = items.find((x) => x.id === g.id) || {}; return { ...it, ...g, stats: { ...(it.stats || {}), ...(g.stats || {}) } }; }),
  };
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
          h('button', { class: 'danger small', onclick: () => ctx.setProgress({ builds: list.filter((b) => b.id !== active.id), activeBuildId: null }).then(rr) }, 'Delete')),
        h('div', { class: 'card tree-card' }, h('h3', {}, 'Skill tree'), treeEl),
        ...((globalThis.C33Tools || {}).buildImport ? globalThis.C33Tools.buildImport.renderBuildExtras(ctx, active) : []),
        (active.loadout || []).length ? null : h('div', { class: 'card' }, h('h3', {}, 'Codex gear (older list)'),
          h('select', { class: 'add-gear', onchange: (e) => { if (e.target.value) saveBuild({ ...active, gear: [...(active.gear || []), { id: e.target.value }] }); } },
            h('option', { value: '' }, '+ add gear…'), items.map((it) => h('option', { value: it.id }, `${it.name}${it.slot ? ` (${it.slot})` : ''}`))),
          h('ul', {}, r.gear.map((g, i) => h('li', {}, h('b', {}, g.name || g.id), ' ', badge(g), ' ', h('button', { class: 'small', onclick: () => saveBuild({ ...active, gear: active.gear.filter((_, j) => j !== i) }) }, '✕')))))),
      h('div', { class: 'col side' },
        (globalThis.C33Tools || {}).charSheet ? globalThis.C33Tools.charSheet.render(ctx, { tree: active.tree || {}, loadout: active.loadout || null, title: `${active.name}: character sheet`, rr }) : null,
        h('div', { class: 'card totals' }, h('h3', {}, 'Gear totals (listed bonuses)'),
          tKeys.length ? h('table', {}, tKeys.map((k) => h('tr', {}, h('td', {}, k), h('td', { class: 'num' }, String(totals[k])))))
            : h('div', { class: 'dim' }, 'Add nodes or gear with bonuses to see totals.'),
          h('div', { class: 'small dim' }, 'Sums of the bonuses written on nodes and gear. The character sheet above turns them into Health, armor and damage.')),
        h('div', { class: 'card' }, h('h3', {}, 'Share'),
          h('button', { class: 'copy', onclick: () => { const code = ctx.lib.encodeBuild({ name: active.name, nodes: active.nodes, gear: active.gear, tree: active.tree || {}, treeEstimated: active.treeEstimated || [] }); if (navigator.clipboard) navigator.clipboard.writeText(code); root.querySelector('textarea.paste').value = code; } }, 'Copy code'))));
  }

  clear(root).append(...[
    h('div', { class: 'toolbar' },
      h('select', { onchange: (e) => ctx.setProgress({ activeBuildId: e.target.value }).then(rr) }, list.map((b) => h('option', { value: b.id, selected: active && b.id === active.id }, b.name))),
      h('button', { onclick: () => { const b = { id: uid(), name: `Build ${list.length + 1}`, nodes: [], gear: [] }; ctx.setProgress({ builds: [...list, b], activeBuildId: b.id }).then(rr); } }, 'New build')),
    (globalThis.C33Tools || {}).buildImport ? globalThis.C33Tools.buildImport.renderImportCard(ctx, { rr, onAdd: (r) => {
      const nb = globalThis.C33Tools.buildImport.toBuild(r, uid());
      ctx.setProgress({ builds: [...list, nb], activeBuildId: nb.id }).then((p) => { if (p) ctx.progress = p; rr(); });
    } }) : null,
    body,
    h('div', { class: 'card' }, h('h3', {}, 'Paste a build code'),
      h('textarea', { class: 'paste', rows: '2', placeholder: 'C33E1:…' }),
      h('button', { class: 'import', onclick: () => {
        state.error = '';
        try {
          const b = sanitizeBuild(ctx.lib.decodeBuild(root.querySelector('textarea.paste').value));
          const nb = { id: uid(), ...b };
          ctx.setProgress({ builds: [...list, nb], activeBuildId: nb.id }).then(rr);
        } catch (e) { state.error = e.message; root.querySelector('.paste-error').textContent = state.error; }
      } }, 'Import'),
      h('div', { class: 'error paste-error' }, state.error))].filter(Boolean));
}

const api = { render, resolve, sanitizeBuild };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).builds = api;
})();
