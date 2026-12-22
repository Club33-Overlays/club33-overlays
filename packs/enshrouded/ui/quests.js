(function () {
'use strict';
// Quest tracker: filter by region / main / done, tick steps, see the next step.
const state = { region: '', mainOnly: false, hideDone: false, q: '', view: 'quests' };

function questProgress(progress, q, server) {
  const p = ((progress && progress.quests) || {})[q.id] || {};
  const manualSteps = (q.steps || []).map((_, i) => !!(p.steps || [])[i]);
  if (p.done) return { done: true, steps: manualSteps, source: 'manual' };
  const serverMark = server && server.marks && server.marks.quests && server.marks.quests[q.id];
  if (serverMark) return { done: true, steps: (q.steps || []).map(() => true), source: 'world' };
  const gameMark = progress && progress.gameQuests && progress.gameQuests[q.id];
  if (gameMark) return { done: true, steps: (q.steps || []).map(() => true), source: gameMark === 'world' ? 'world' : 'character' };
  return { done: false, steps: manualSteps, source: null };
}
// Steps are plain text (older data) or { title, at, near: [{ m, dir, of }] } from enshrouded.tools.
function stepText(s) {
  if (!s || typeof s === 'string') return s || '';
  const near = (s.near || []).map((n) => `${n.m} m ${n.dir} of ${n.of}`).join(', ');
  return `${s.title}${s.at ? ` — at ${s.at}` : ''}${near ? ` (${near})` : ''}`;
}
function nextStep(q, qp) {
  if (qp.done) return null;
  const i = qp.steps.findIndex((s) => !s);
  return i >= 0 ? stepText(q.steps[i]) : null;
}

function viewSwitch(root, ctx) {
  const { h } = globalThis.C33;
  const go = (v) => { state.view = v; render(root, ctx); };
  return h('div', { class: 'view-switch' },
    h('button', { class: `view-quests${state.view === 'quests' ? ' active' : ''}`, onclick: () => go('quests') }, 'Quests'),
    h('button', { class: `view-survivors${state.view === 'survivors' ? ' active' : ''}`, onclick: () => go('survivors') }, 'Survivors'));
}

function renderSurvivors(root, ctx) {
  const { h, badge, clear } = globalThis.C33;
  const list = [...(ctx.data.survivors || [])].filter((s) => !state.q || `${s.name} ${s.role || ''}`.toLowerCase().includes(state.q.toLowerCase()))
    .sort((a, b) => String(a.type || '').localeCompare(String(b.type || '')) || String(a.name).localeCompare(String(b.name)));
  const row = (k, v) => (v ? h('div', { class: 'sv-row' }, h('span', { class: 'dim' }, k), ' ', v) : null);
  clear(root).append(
    viewSwitch(root, ctx),
    h('div', { class: 'toolbar' }, h('input', { type: 'search', placeholder: 'Find a survivor…', value: state.q, oninput: (e) => { state.q = e.target.value; renderSurvivors(root, ctx); } }),
      h('span', { class: 'dim' }, `${list.length} survivors`)),
    h('div', { class: 'list survivors' }, list.map((s) => h('div', { class: 'card survivor', 'data-survivor': s.id },
      h('div', { class: 'row' }, h('b', { class: 'title' }, s.name), s.role ? h('span', { class: 'tag' }, s.role) : null, badge(s), h('span', { class: 'dim' }, [s.type, s.region].filter(Boolean).join(' · '))),
      row('Rescued at', s.rescuedAt || s.where),
      row('Rescue quest', s.rescueQuest),
      row('Assistants', (s.assistants || []).join(', ')),
      (s.up || s.bed) ? row('Day', [s.up ? `up ${s.up}` : null, s.bed ? `bed ${s.bed}` : null].filter(Boolean).join(' · ')) : null,
      row('Crafts', [s.recipes ? `${s.recipes} recipes` : null, (s.stations || []).length ? `builds ${s.stations.join(', ')}` : null].filter(Boolean).join(' · ')),
      (s.quests || []).length ? h('details', {}, h('summary', { class: 'small' }, `${s.quests.length} quests`),
        h('ul', { class: 'small' }, s.quests.map((q) => h('li', {}, q.name, h('span', { class: 'dim' }, [q.level ? ` · Lv ${q.level}` : '', q.xp ? ` · ${q.xp} XP` : '', q.rescues ? ` · rescues ${q.rescues}` : ''].join('')))))) : null,
      s.url ? h('a', { class: 'small link', href: '#', onclick: (e) => { e.preventDefault(); ctx.openExternal && ctx.openExternal(s.url); } }, 'Open on enshrouded.tools ↗') : null))));
}

function render(root, ctx) {
  if (state.view === 'survivors') return renderSurvivors(root, ctx);
  const { h, badge, clear } = globalThis.C33;
  const quests = ctx.data.quests || [];
  const regions = [...new Set(quests.map((q) => q.region).filter(Boolean))].sort();
  const N = (globalThis.C33E && globalThis.C33E.navmap) || (typeof require === 'function' ? require('../logic/navmap.js') : null);
  const idx = N && ctx.data.world ? N.indexPlaces(ctx.data.world) : null;
  const go = (t) => ctx.setProgress({ nav: { ...((ctx.progress || {}).nav || {}), target: { u: t.u, v: t.v, label: t.label, ...(t.how === 'distance' ? { estimated: true } : {}) } } })
    .then((np) => { if (np) ctx.progress = np; render(root, ctx); });
  const save = (q, qp) => ctx.setProgress({ quests: { [q.id]: { steps: qp.steps, done: qp.done } } }).then(() => render(root, ctx));

  const list = [...quests].sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9)).filter((q) => {
    const qp = questProgress(ctx.progress, q, ctx.server);
    return (!state.region || q.region === state.region) && (!state.mainOnly || q.main) && (!state.hideDone || !qp.done)
      && (!state.q || q.name.toLowerCase().includes(state.q.toLowerCase()));
  });
  const doneCount = quests.filter((q) => questProgress(ctx.progress, q, ctx.server).done).length;

  clear(root).append(
    viewSwitch(root, ctx),
    h('div', { class: 'toolbar' },
      h('input', { type: 'search', placeholder: 'Find a quest…', value: state.q, oninput: (e) => { state.q = e.target.value; render(root, ctx); } }),
      h('select', { onchange: (e) => { state.region = e.target.value; render(root, ctx); } },
        h('option', { value: '' }, 'All regions'), regions.map((r) => h('option', { value: r, selected: r === state.region }, r))),
      h('label', {}, h('input', { type: 'checkbox', checked: state.mainOnly, onchange: (e) => { state.mainOnly = e.target.checked; render(root, ctx); } }), ' Main story only'),
      h('label', {}, h('input', { type: 'checkbox', checked: state.hideDone, onchange: (e) => { state.hideDone = e.target.checked; render(root, ctx); } }), ' Hide done'),
      h('span', { class: 'dim' }, `${doneCount} / ${quests.length} done`)),
    h('div', { class: 'list' }, list.map((q) => {
      const qp = questProgress(ctx.progress, q, ctx.server);
      const nx = nextStep(q, qp);
      const at = qp.steps.findIndex((x) => !x);
      const target = N && idx && !qp.done ? N.questTarget(idx, q, at < 0 ? 0 : at) : null;
      return h('div', { class: `card quest${qp.done ? ' done' : ''}`, 'data-quest': q.id },
        h('div', { class: 'row' },
          h('label', { class: 'title' }, h('input', { type: 'checkbox', class: 'quest-done', checked: qp.done,
            onchange: (e) => { qp.done = e.target.checked; if (qp.done) qp.steps = qp.steps.map(() => true); save(q, qp); } }), ' ', q.name),
          q.main ? h('span', { class: 'tag' }, 'Main') : null,
          qp.source === 'world' ? h('span', { class: 'tag ok', title: 'Completed on the shared server world save' }, 'on the server') : null,
          qp.source === 'character' ? h('span', { class: 'tag ok', title: 'Completed in your imported character save' }, 'from save') : null,
          badge(q),
          h('span', { class: 'dim' }, [q.region, q.giver && (q.survivor && q.survivor !== q.giver ? `${q.giver} (${q.survivor})` : q.giver)].filter(Boolean).join(' · '))),
        (q.level || q.xp || q.rescues) ? h('div', { class: 'quest-facts small' },
          [q.level ? `Level ${q.level}` : null, q.xp ? `${q.xp} XP` : null, q.rescues ? `Rescues ${q.rescues}` : null].filter(Boolean).join(' · ')) : null,
        nx || target ? h('div', { class: 'next row' }, nx ? h('span', {}, '▸ Next: ', nx) : null,
          target ? h('button', { class: 'quest-nav small', title: 'Point the overlay arrow and the World map here', onclick: () => go(target) }, '🧭 Navigate here') : null) : null,
        q.steps.length ? h('ol', { class: 'steps' }, q.steps.map((s, i) => h('li', {},
          h('label', {}, h('input', { type: 'checkbox', 'data-step': String(i), checked: qp.steps[i],
            onchange: (e) => { qp.steps[i] = e.target.checked; qp.done = qp.steps.length > 0 && qp.steps.every(Boolean); save(q, qp); } }), ' ',
          typeof s === 'string' ? s : h('span', {}, h('b', {}, s.title), s.at ? h('span', { class: 'step-at' }, ` — at ${s.at}`) : null,
            (s.near || []).length ? h('span', { class: 'dim' }, ` (${s.near.map((n) => `${n.m} m ${n.dir} of ${n.of}`).join(', ')})`) : null)),
          (() => { const sp = N && idx ? N.stepSpot(idx, s) : null; return sp ? h('button', { class: 'step-nav btn-mini', title: 'Navigate to this step', onclick: () => go({ ...sp, label: `${q.name}: ${typeof s === 'string' ? s : s.title}` }) }, '🧭') : null; })())))
          : h('div', { class: 'dim small' }, 'No step-by-step notes for this quest yet.'),
        q.reward ? h('div', { class: 'small' }, 'Reward: ', q.reward) : null,
        q.url ? h('a', { class: 'small link', href: '#', onclick: (e) => { e.preventDefault(); ctx.openExternal && ctx.openExternal(q.url); } }, /enshrouded\.tools/.test(q.url) ? 'Open on enshrouded.tools ↗' : 'Open guide page ↗') : null);
    })));
}

const api = { render, questProgress, nextStep, stepText };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).quests = api;
})();
