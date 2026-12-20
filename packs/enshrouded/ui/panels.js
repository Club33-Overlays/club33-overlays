(function () {
'use strict';
// Overlay panels for Enshrouded. opts: { data, lib, progress, panels, events, openMain(tab, opts), now? }
// events: { sessionStart: ms|null, screen: 'skilltree'|'crafting'|... |null } — filled by the log follower.
const state = { q: '' };
const KIND_TAB = { quest: 'quests', recipe: 'recipes', item: 'gear', location: 'farming', unlock: 'farming' };

function nextQuest(data, progress) {
  const Q = (typeof require === 'function') ? require('./quests.js') : globalThis.C33Tools.quests;
  const byOrder = (a, b) => (a.order ?? 1e9) - (b.order ?? 1e9);
  const main = (data.quests || []).filter((q) => q.main).sort(byOrder);
  const started = (data.quests || []).filter((q) => !q.main && ((progress.quests || {})[q.id])).sort(byOrder);
  for (const q of [...main, ...started]) {
    const qp = Q.questProgress(progress, q);
    if (qp.done) continue;
    const step = Q.nextStep(q, qp);
    if (step || !q.steps.length) return { q, step };
  }
  return null;
}

function needsList(o, limit) {
  const { h } = globalThis.C33;
  const needs = o.lib.allNeeds(o.data, o.progress).filter((n) => n.missing > 0);
  if (!needs.length) return null;
  return h('ul', { class: 'needs' }, needs.slice(0, limit).map((n) => h('li', {},
    `${n.have}/${n.need} ${n.name}`, n.unknownQty ? ' ?' : '', ' ',
    h('a', { href: '#', class: 'farm', title: 'Where to farm it', onclick: (e) => { e.preventDefault(); o.openMain('farming', { material: n.name }); } }, '▸ farm'))),
  needs.length > limit ? h('li', { class: 'dim' }, `+${needs.length - limit} more`) : null);
}

const PANELS = {
  chasing(o) {
    const { h } = globalThis.C33;
    const pins = ((o.progress.recipes || {}).pinned || []).map((p) => (o.data.recipes || []).find((r) => r.id === p.id)).filter(Boolean);
    const ups = (o.progress.upgrades || []).length;
    const list = needsList(o, 8);
    return [h('div', { class: 'ph' }, '🎯 Chasing'),
      pins.length || ups ? h('div', { class: 'dim small' }, [...pins.map((r) => r.name), ups ? `${ups} upgrade plan${ups > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')) : null,
      list || h('div', { class: 'dim small' }, pins.length || ups ? 'You have everything for your pinned items ✓' : 'Pin a recipe or upgrade in the main window.')];
  },
  nextQuest(o) {
    const { h } = globalThis.C33;
    const nq = nextQuest(o.data, o.progress);
    return [h('div', { class: 'ph' }, '📜 Next quest'),
      nq ? h('div', {}, h('a', { href: '#', onclick: (e) => { e.preventDefault(); o.openMain('quests'); } }, nq.q.name), nq.step ? h('div', { class: 'small' }, '▸ ', nq.step) : null)
        : h('div', { class: 'dim small' }, 'All tracked quests done.')];
  },
  search(o) {
    const { h, clear } = globalThis.C33;
    const index = o.lib.buildIndex(o.data);
    const hits = h('div', { class: 'hits small' });
    const open = (hit) => o.openMain(KIND_TAB[hit.kind] || 'quests', hit.kind === 'unlock' || hit.kind === 'location' ? { material: hit.name } : { focus: hit.id });
    const fill = () => {
      const r = o.lib.search(index, state.q, 6);
      clear(hits).append(...r.map((x) => h('div', { class: 'hit' }, h('a', { href: '#', onclick: (e) => { e.preventDefault(); open(x); } }, x.name), ' ', h('span', { class: 'dim' }, x.kind))));
      return r;
    };
    const box = h('input', { type: 'search', placeholder: '🔍 item, recipe, quest…', value: state.q,
      oninput: (e) => { state.q = e.target.value; fill(); },
      onkeydown: (e) => { if (e.key === 'Enter') { const r = o.lib.search(index, state.q, 1); if (r[0]) open(r[0]); } } });
    fill();
    return [box, hits];
  },
  session(o) {
    const { h, fmtTime } = globalThis.C33;
    const s = (o.events || {}).sessionStart;
    return [h('div', { class: 'ph' }, '⏱ Session'), s ? h('div', { class: 'timer' }, fmtTime(((o.now || Date.now()) - s) / 1000)) : h('div', { class: 'dim small' }, 'Not in a world')];
  },
  context(o) {
    const { h } = globalThis.C33;
    const scr = (o.events || {}).screen;
    if (!scr || scr === 'ingame') return null;
    if (scr === 'crafting' || scr === 'upgrade') {
      return [h('div', { class: 'ph' }, scr === 'crafting' ? '⚒ Crafting: still needed' : '⬆ Upgrade plans'), needsList(o, 10) || h('div', { class: 'dim small' }, 'Nothing pinned.')];
    }
    if (scr === 'map') {
      const needs = o.lib.allNeeds(o.data, o.progress).filter((n) => n.missing > 0).slice(0, 5);
      return [h('div', { class: 'ph' }, '🗺 Farm for'), needs.length ? h('ul', {}, needs.map((n) => h('li', {}, h('a', { href: '#', onclick: (e) => { e.preventDefault(); o.openMain('farming', { material: n.name }); } }, n.name)))) : h('div', { class: 'dim small' }, 'Nothing missing.')];
    }
    if (scr === 'questlog') return PANELS.nextQuest(o);
    if (scr === 'flame') {
      const plan = (o.progress.upgrades || []).filter((u) => u.itemId === 'flame').sort((a, b) => a.from - b.from)[0];
      if (!plan) return [h('div', { class: 'ph' }, '🔥 Next Flame level'), h('div', { class: 'dim small' }, 'Plan a Flame upgrade on the Gear tab (your current level → next) to see what it needs here.')];
      const next = (o.data.flames || []).find((f) => f.level === +plan.from + 1);
      return [h('div', { class: 'ph' }, '🔥 Next Flame level'), next ? h('div', { class: 'small' }, `Level ${next.level}: `, next.ingredients.map((i) => `${i.qty ?? '?'} × ${i.name}`).join(' · ')) : h('div', { class: 'dim small' }, 'No data for the next level.')];
    }
    if (scr === 'skilltree' || scr === 'equipment') {
      const b = (o.progress.builds || []).find((x) => x.id === o.progress.activeBuildId) || (o.progress.builds || [])[0];
      if (!b) return [h('div', { class: 'ph' }, '🌳 Build'), h('div', { class: 'dim small' }, 'No build planned yet.')];
      const B = (typeof require === 'function') ? require('./builds.js') : globalThis.C33Tools.builds;
      const t = o.lib.buildTotals(B.resolve({ data: o.data, progress: o.progress }, b));
      const names = (B.resolve({ data: o.data, progress: o.progress }, b).nodes || []).map((n) => n.name).filter(Boolean);
      return [h('div', { class: 'ph' }, `🌳 ${b.name}`), names.length ? h('div', { class: 'small' }, 'Nodes: ', names.join(', ')) : null,
        Object.keys(t).length ? h('div', { class: 'small dim' }, Object.entries(t).map(([k, v]) => `${k} ${v}`).join(' · ')) : null];
    }
    return null;
  },
};

function renderPanels(root, o) {
  const { h, clear } = globalThis.C33;
  clear(root);
  for (const id of o.panels || []) {
    const fn = PANELS[id];
    if (!fn) continue;
    const content = fn(o);
    if (!content) continue;
    root.append(h('section', { class: `panel panel-${id}`, 'data-panel': id }, content));
  }
  if (!root.children.length) root.append(h('div', { class: 'dim small' }, 'No panels turned on. Choose panels in setup.'));
}

const api = { renderPanels, nextQuest, PANELS };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).panels = api;
})();
