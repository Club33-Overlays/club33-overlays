(function () {
'use strict';
// Building blocks: the 7 regional sets (collect every block in a set for journal XP).
// A block counts as yours if your save says you picked it up, or you ticked it.
const state = { missingOnly: false, q: '' };
const icon = (kind, e) => (globalThis.C33Tools && globalThis.C33Tools.icons ? globalThis.C33Tools.icons.icon(kind, e) : null);

function render(root, ctx) {
  const { h, badge, clear } = globalThis.C33;
  const rr = () => render(root, ctx);
  const data = ctx.data.blocks || { meta: { sets: [] }, blocks: [] };
  const mine = ctx.progress.blocks || {}, fromGame = ctx.progress.gameBlocks || {};
  const onServer = (ctx.server && ctx.server.marks && ctx.server.marks.blocks) || {};
  const have = (b) => !!(mine[b.id] || fromGame[b.id] || onServer[b.id]);
  const sets = [...data.meta.sets, { set: 0, region: 'No set (decoration)', xp: null }];
  const q = state.q.toLowerCase();
  const shown = (b) => (!state.missingOnly || !have(b)) && (!q || b.name.toLowerCase().includes(q) || String(b.where || '').toLowerCase().includes(q));
  const howTo = (b) => (b.unlock === 'find' ? h('span', { class: 'tag find' }, '🔍 Find')
    : b.unlock === 'material' ? h('span', { class: 'tag mat' }, '⛏ Material') : h('span', { class: 'tag' }, '?'));

  clear(root).append(
    h('div', { class: 'toolbar' },
      h('input', { type: 'search', placeholder: 'Block or place…', value: state.q, oninput: (e) => { state.q = e.target.value; rr(); } }),
      h('label', {}, h('input', { type: 'checkbox', class: 'blocks-missing', checked: state.missingOnly, onchange: (e) => { state.missingOnly = e.target.checked; rr(); } }), ' Still to find only')),
    h('p', { class: 'small dim' }, '🔍 Find = loot a sample block in the world (chest, ruin, tomb) to unlock its recipe. ⛏ Material = unlocks when you first pick up or make its material. Import ticks the blocks your character has picked up.'),
    h('div', { class: 'block-sets' }, sets.map((s) => {
      const all = data.blocks.filter((b) => (b.set || 0) === s.set);
      if (!all.length) return null;
      const got = all.filter(have).length;
      return h('div', { class: 'card block-set', 'data-set': String(s.set) },
        h('h3', {}, `${s.set ? `Set ${s.set}: ` : ''}${s.region} — ${got} / ${all.length}${s.xp ? ` · ${s.xp} XP for the full set` : ''}${got === all.length ? ' ✓' : ''}`),
        h('table', { class: 'blocks' }, all.filter(shown).map((b) => h('tr', { 'data-block': b.id, class: have(b) ? 'done' : '' },
          h('td', {}, h('input', { type: 'checkbox', class: 'block-have', checked: have(b),
            title: fromGame[b.id] ? 'Your save says you have this' : 'Tick when you have it',
            onchange: (e) => ctx.setProgress({ blocks: { [b.id]: e.target.checked } }).then(rr) })),
          h('td', {}, icon('block', b), ' ', h('b', {}, b.name), b.type !== 'Block' ? h('span', { class: 'dim small' }, ` ${b.type}`) : null, ' ', badge(b),
            fromGame[b.id] ? h('span', { class: 'small ok' }, ' ✓ from your save') : null,
            onServer[b.id] && !fromGame[b.id] ? h('span', { class: 'small ok', title: 'Known on your server (shared by the host)' }, ' ✓ on the server') : null),
          h('td', {}, howTo(b), b.where ? h('span', { class: 'small' }, ` ${b.unlock === 'find' ? '' : 'from '}${b.where}`) : null,
            b.note ? h('div', { class: 'small unverified' }, b.note) : null),
          h('td', { class: 'small dim' }, (b.ingredients || []).map((i) => `${i.qty} ${i.name}`).join(', '), ` → ${b.yield}`)))));
    })),
    h('p', { class: 'small dim' }, 'Sources: enshrouded.tools (blocks, tiers, recipes), the Enshrouded Wiki (where to find them), pindrop.gg (set XP). Cinder\'s Cradle blocks can\'t be ticked from saves yet.'));
}

const api = { render };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).blocks = api;
})();
