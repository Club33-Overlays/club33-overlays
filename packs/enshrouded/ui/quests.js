(function () {
'use strict';
// Quest tracker: filter by region / main / done, tick steps, see the next step.
const state = { region: '', mainOnly: false, hideDone: false, q: '' };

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
function nextStep(q, qp) {
  if (qp.done) return null;
  const i = qp.steps.findIndex((s) => !s);
  return i >= 0 ? q.steps[i] : null;
}

function render(root, ctx) {
  const { h, badge, clear } = globalThis.C33;
  const quests = ctx.data.quests || [];
  const regions = [...new Set(quests.map((q) => q.region).filter(Boolean))].sort();
  const save = (q, qp) => ctx.setProgress({ quests: { [q.id]: { steps: qp.steps, done: qp.done } } }).then(() => render(root, ctx));

  const list = [...quests].sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9)).filter((q) => {
    const qp = questProgress(ctx.progress, q, ctx.server);
    return (!state.region || q.region === state.region) && (!state.mainOnly || q.main) && (!state.hideDone || !qp.done)
      && (!state.q || q.name.toLowerCase().includes(state.q.toLowerCase()));
  });
  const doneCount = quests.filter((q) => questProgress(ctx.progress, q, ctx.server).done).length;

  clear(root).append(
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
      return h('div', { class: `card quest${qp.done ? ' done' : ''}`, 'data-quest': q.id },
        h('div', { class: 'row' },
          h('label', { class: 'title' }, h('input', { type: 'checkbox', class: 'quest-done', checked: qp.done,
            onchange: (e) => { qp.done = e.target.checked; if (qp.done) qp.steps = qp.steps.map(() => true); save(q, qp); } }), ' ', q.name),
          q.main ? h('span', { class: 'tag' }, 'Main') : null,
          qp.source === 'world' ? h('span', { class: 'tag ok', title: 'Completed on the shared server world save' }, 'on the server') : null,
          qp.source === 'character' ? h('span', { class: 'tag ok', title: 'Completed in your imported character save' }, 'from save') : null,
          badge(q),
          h('span', { class: 'dim' }, [q.region, q.giver].filter(Boolean).join(' · '))),
        nx ? h('div', { class: 'next' }, '▸ Next: ', nx) : null,
        q.steps.length ? h('ol', { class: 'steps' }, q.steps.map((s, i) => h('li', {},
          h('label', {}, h('input', { type: 'checkbox', 'data-step': String(i), checked: qp.steps[i],
            onchange: (e) => { qp.steps[i] = e.target.checked; qp.done = qp.steps.length > 0 && qp.steps.every(Boolean); save(q, qp); } }), ' ', s))))
          : h('div', { class: 'dim small' }, 'No step-by-step notes for this quest yet.'),
        q.reward ? h('div', { class: 'small' }, 'Reward: ', q.reward) : null,
        q.url ? h('a', { class: 'small link', href: '#', onclick: (e) => { e.preventDefault(); ctx.openExternal && ctx.openExternal(q.url); } }, 'Open guide page ↗') : null);
    })));
}

const api = { render, questProgress, nextStep };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).quests = api;
})();
