(function () {
'use strict';
// Skill tree view for the Builds tab: the full tree from enshrouded.tools (its own layout and link data), drawn as SVG.
// Click a skill = its card pops out (take / give back points there); click an attribute = take a point; right-click = give one
// back; drag = move, wheel = zoom. Hover shows the node.
const SVGNS = 'http://www.w3.org/2000/svg';
const R = { active: 70, passive: 42, attribute: 24, root: 30 };
const lib = () => (typeof require === 'function' ? require('../logic/tree.js') : globalThis.C33E.tree);
const view = { x: 0, y: 0, k: 1, ready: false };
const pop = { id: null };   // the node whose card is open; kept across re-renders so the card stays while you take points

function svgEl(tag, attrs) { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); return e; }

// el: container; tree: tree.json; build: the active build; save(tree) stores the new allocation.
function render(el, ctx, build, saveRaw) {
  const { h, clear } = globalThis.C33;
  const T = lib();
  const tree = ctx.data.tree;
  if (!tree) { clear(el).append(h('div', { class: 'dim' }, 'Skill tree data is missing.')); return; }
  // Every change to the points keeps the build's first points as its original (never changed again) and the last
  // 30 states for Undo, so a Clear or a mistake can always be taken back.
  const snap = () => ({ tree: { ...(build.tree || {}) }, treeEstimated: [...(build.treeEstimated || [])], treeFrom: build.treeFrom || null });
  const ptsOf = (t) => T.pointsUsed(tree, t || {});
  const save = (patch) => {
    if (!('tree' in patch) || JSON.stringify(patch.tree || {}) === JSON.stringify(build.tree || {})) return saveRaw(patch);
    const before = snap();
    const original = build.original || (!ptsOf(before.tree) && build.treeBackup && ptsOf(build.treeBackup.tree) ? build.treeBackup : before);
    return saveRaw({ ...patch, original, treeHistory: [...(build.treeHistory || []), before].slice(-30) });
  };
  const undo = () => {
    const hist = build.treeHistory || [];
    const last = hist[hist.length - 1];
    if (last) saveRaw({ tree: { ...last.tree }, treeEstimated: last.treeEstimated || [], treeFrom: last.treeFrom || null, treeHistory: hist.slice(0, -1) });
  };
  const alloc = { ...(build.tree || {}) };
  const estimated = new Set(build.treeEstimated || []);
  const byId = new Map(tree.nodes.map((n) => [n.id, n]));
  const used = T.pointsUsed(tree, alloc);
  const attrs = T.attributeTotals(tree, alloc);
  const commit = (next, extra = {}) => save({ tree: next, treeEstimated: [...estimated].filter((id) => next[id]), ...extra });

  const info = h('div', { class: 'tree-info small' }, 'Hover a node to see it. Click a skill to open its card; click an attribute to take a point, right-click to give one back.');
  const show = (n) => {
    clear(info).append(...[h('b', {}, n.name), ` — ${n.kind}, ${alloc[n.id] || 0} / ${n.maxRank}`, n.cost > 1 ? `, ${n.cost} points per rank` : '',
      n.group ? h('span', { class: 'dim' }, ` · ${n.group}`) : null, estimated.has(n.id) ? h('span', { class: 'unverified' }, ' · position estimated') : null,
      h('div', { class: 'tree-text' }, n.text || ''), n.perLevel ? h('div', { class: 'dim' }, n.perLevel) : null,
      h('div', { class: 'dim' }, 'links to: ', (T.graph(tree).get(n.id) || []).map((m) => byId.get(m).name).join(', ')),
      n.textSource && n.textSource !== 'enshrouded.tools' ? h('div', { class: 'unverified small' }, `Text from ${n.textSource}`) : null].filter(Boolean));
  };

  // Pop-out card for a skill: slides in over the tree, slides out when closed.
  const wrap = h('div', { class: 'tree-wrap' });
  const closePop = () => {
    pop.id = null;
    const c = wrap.querySelector('.tree-pop');
    if (!c) return;
    c.classList.remove('in'); c.classList.add('out');
    setTimeout(() => c.remove(), 220);
  };
  const openPop = (n, animate = true) => {
    pop.id = n.id;
    const old = wrap.querySelector('.tree-pop'); if (old) old.remove();
    const r = alloc[n.id] || 0;
    const links = (T.graph(tree).get(n.id) || []).map((m) => byId.get(m)).filter(Boolean);
    const card = h('div', { class: `tree-pop ${n.kind}${animate ? '' : ' in'}`, role: 'dialog', 'aria-label': n.name },
      h('button', { class: 'pop-close', 'aria-label': 'Close', onclick: closePop }, '✕'),
      h('div', { class: 'pop-kind small' }, [n.kind === 'active' ? 'Active skill' : n.kind === 'passive' ? 'Passive skill' : n.kind, n.group && n.group !== 'Neutral' ? n.group : null].filter(Boolean).join(' · ')),
      h('h3', { class: 'pop-name' }, n.name),
      h('div', { class: 'pop-rank' }, h('b', {}, `${r} / ${n.maxRank}`), h('span', { class: 'dim small' }, n.cost > 1 ? ` · ${n.cost} points per rank` : ' · 1 point per rank')),
      h('p', { class: 'pop-text' }, n.text || ''),
      n.perLevel ? h('div', { class: 'pop-per small' }, n.perLevel) : null,
      estimated.has(n.id) ? h('div', { class: 'unverified small' }, 'Position estimated') : null,
      links.length ? h('div', { class: 'small dim' }, 'Links to: ', links.map((m) => m.name).join(', ')) : null,
      n.textSource && n.textSource !== 'enshrouded.tools' ? h('div', { class: 'unverified small' }, `Text from ${n.textSource}`) : null,
      h('div', { class: 'row pop-actions' },
        h('button', { class: 'pop-take', disabled: !T.canAdd(tree, alloc, n.id), title: T.canAdd(tree, alloc, n.id) ? '' : r >= n.maxRank ? 'Maxed' : 'Connect it to a Spark or a taken node first',
          onclick: () => { if (T.canAdd(tree, alloc, n.id)) commit(T.add(tree, alloc, n.id)); } }, '+ Take a point'),
        h('button', { class: 'pop-give', disabled: !T.canRemove(tree, alloc, n.id), onclick: () => { if (T.canRemove(tree, alloc, n.id)) commit(T.remove(tree, alloc, n.id)); } }, '− Give one back')));
    wrap.append(card);
    if (animate) requestAnimationFrame(() => card.classList.add('in'));
  };

  const arch = tree.archetypes || [];
  const xs = [...tree.nodes, ...arch].map((n) => n.x), ys = [...tree.nodes, ...arch].map((n) => n.y);
  const pad = 120, minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad, W = Math.max(...xs) + pad - minX, H = Math.max(...ys) + pad - minY;
  if (!view.ready) { Object.assign(view, { x: minX, y: minY, k: 1, ready: true }); }
  const svg = svgEl('svg', { class: 'tree-svg', viewBox: `${view.x} ${view.y} ${W / view.k} ${H / view.k}`, preserveAspectRatio: 'xMidYMid meet' });
  const gE = svgEl('g', { class: 'tree-edges' }), gN = svgEl('g', { class: 'tree-nodes' });
  for (const e of tree.edges) {
    const a = byId.get(e[0]), b = byId.get(e[1]);
    if (!a || !b) continue;
    gE.append(svgEl('line', { class: `tedge${(alloc[a.id] || T.isRoot(tree, a.id)) && (alloc[b.id] || T.isRoot(tree, b.id)) ? ' on' : ''}${e[2] ? ' unsure' : ''}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
  }
  for (const n of tree.nodes) {
    const r = alloc[n.id] || 0;
    const cls = ['tnode', n.kind, T.isRoot(tree, n.id) ? 'lit' : r ? 'taken' : T.canAdd(tree, alloc, n.id) ? 'open' : 'locked', estimated.has(n.id) ? 'estimated' : '', T.isRoot(tree, n.id) ? 'start' : ''].filter(Boolean).join(' ');
    const g = svgEl('g', { class: cls, 'data-id': n.id, transform: `translate(${n.x} ${n.y})` });
    g.append(svgEl('circle', { r: R[n.kind] }));
    if (n.maxRank > 1 || r) { const t = svgEl('text', { y: R[n.kind] + 34, 'text-anchor': 'middle' }); t.textContent = `${r}/${n.maxRank}`; g.append(t); }
    const title = svgEl('title'); title.textContent = n.name; g.append(title);
    g.addEventListener('mouseover', () => show(n));
    // skills open their card; attributes and Sparks take a point straight away
    g.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (n.kind === 'active' || n.kind === 'passive') { openPop(n); return; }
      if (T.canAdd(tree, alloc, n.id)) commit(T.add(tree, alloc, n.id));
    });
    g.addEventListener('contextmenu', (ev) => { ev.preventDefault(); if (T.canRemove(tree, alloc, n.id)) commit(T.remove(tree, alloc, n.id)); });
    gN.append(g);
  }
  // archetype names where the game writes them (enshrouded.tools layout data), under the nodes
  const gA = svgEl('g', { class: 'tree-archetypes' });
  for (const a of arch) {
    const t = svgEl('text', { class: `tree-arch g-${String(a.group).toLowerCase()}`, x: a.x, y: a.y, 'text-anchor': 'middle', 'dominant-baseline': 'middle' });
    t.textContent = a.name; gA.append(t);
  }
  svg.append(gA, gE, gN);
  // zoom (wheel) and move (drag) without re-rendering
  const setVB = () => svg.setAttribute('viewBox', `${view.x} ${view.y} ${W / view.k} ${H / view.k}`);
  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const rect = svg.getBoundingClientRect();
    const fx = rect.width ? (ev.clientX - rect.left) / rect.width : 0.5, fy = rect.height ? (ev.clientY - rect.top) / rect.height : 0.5;
    const cx = view.x + fx * W / view.k, cy = view.y + fy * H / view.k;
    view.k = Math.min(8, Math.max(1, view.k * (ev.deltaY < 0 ? 1.25 : 0.8)));
    view.x = cx - fx * W / view.k; view.y = cy - fy * H / view.k; setVB();
  }, { passive: false });
  let drag = null;
  svg.addEventListener('pointerdown', (ev) => { if (ev.button === 0) drag = { x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y, moved: false }; });
  svg.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const rect = svg.getBoundingClientRect(), s = rect.width ? (W / view.k) / rect.width : 1;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    view.x = drag.vx - dx * s; view.y = drag.vy - dy * s; setVB();
  });
  const endDrag = (ev) => { if (drag && drag.moved) { ev.stopPropagation(); svg.addEventListener('click', (e) => e.stopPropagation(), { capture: true, once: true }); } drag = null; };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointerleave', () => { drag = null; });

  // "Load points from…": undo a Clear, or take the points of any other saved build (this build's points are kept for undo).
  const loadList = () => {
    const pts = (t) => T.pointsUsed(tree, t || {});
    const plural = (n) => `${n} point${n === 1 ? '' : 's'}`;
    const opts = [];
    const same = (t) => JSON.stringify(t || {}) === JSON.stringify(build.tree || {});
    if (build.original && pts(build.original.tree) && !same(build.original.tree)) opts.push(['orig', `Original (${plural(pts(build.original.tree))})`]);
    if (build.treeBackup && pts(build.treeBackup.tree) && !same(build.treeBackup.tree)) opts.push(['undo', `Before you cleared it (${plural(pts(build.treeBackup.tree))})`]);
    for (const b of (ctx.progress.builds || [])) if (b.id !== build.id && pts(b.tree)) opts.push([`b:${b.id}`, `${b.name} (${plural(pts(b.tree))})`]);
    if (!opts.length) return null;
    return h('select', { class: 'tree-load small', 'aria-label': 'Load points from', onchange: (e) => {
      const v = e.target.value; if (!v) return;
      const keep = used ? { tree: alloc, treeEstimated: [...estimated], treeFrom: build.treeFrom || null } : null;
      if (v === 'orig') { const b = build.original; save({ tree: { ...b.tree }, treeEstimated: b.treeEstimated || [], treeFrom: b.treeFrom || null, treeBackup: keep || build.treeBackup || null }); return; }
      if (v === 'undo') { const b = build.treeBackup; save({ tree: { ...b.tree }, treeEstimated: b.treeEstimated || [], treeFrom: b.treeFrom || null, treeBackup: keep }); return; }
      const src = (ctx.progress.builds || []).find((b) => `b:${b.id}` === v);
      if (src) save({ tree: { ...src.tree }, treeEstimated: [...(src.treeEstimated || [])], treeFrom: null, treeBackup: keep || build.treeBackup || null });
    } }, h('option', { value: '' }, 'Load points from…'), opts.map(([v, t]) => h('option', { value: v }, t)));
  };
  const ch = ctx.progress.character;
  const fromChar = () => {
    const r = T.placeImported(tree, ch.skills || []);
    estimated.clear(); r.estimated.forEach((id) => estimated.add(id));
    save({ tree: r.alloc, treeEstimated: r.estimated, treeFrom: { name: ch.name, level: ch.level, unplaced: r.unplaced } });
  };
  const taken = tree.nodes.filter((n) => alloc[n.id] && n.kind !== 'attribute');
  // Points saved on node ids this tree no longer has (attribute nodes before 0.3.7 shared ids).
  const stale = Object.entries(build.tree || {}).filter(([id]) => !byId.has(id)).reduce((t, [, r]) => t + (+r || 0), 0);
  clear(el).append(...[
    h('div', { class: 'toolbar' },
      h('span', { class: 'tree-points' }, `Points: ${used} / ${tree.totalPoints}`),
      loadList(),
      (build.treeHistory || []).length ? h('button', { class: 'small tree-undo', title: 'Take back the last change to the points', onclick: undo }, `↶ Undo (${build.treeHistory.length})`) : null,
      ch && (ch.skills || []).length ? h('button', { onclick: fromChar }, `From my character (${ch.name || 'imported'}${ch.level ? `, level ${ch.level}` : ''})`) : null,
      h('button', { onclick: () => { view.ready = false; render(el, ctx, build, save); } }, 'Fit'),
      h('button', { class: 'danger small', onclick: () => {
        const backup = used ? { tree: alloc, treeEstimated: [...estimated], treeFrom: build.treeFrom || null } : build.treeBackup || null;
        estimated.clear(); commit({}, { treeFrom: null, treeBackup: backup });
      } }, 'Clear tree')),
    build.treeFrom ? h('div', { class: 'small dim' }, `From ${build.treeFrom.name || 'your character'}${build.treeFrom.level ? ` (level ${build.treeFrom.level})` : ''}. `,
      estimated.size ? h('span', { class: 'unverified' }, `${estimated.size} attribute node${estimated.size > 1 ? 's' : ''} estimated: the save says which attributes you took, not where — placed where they connect your skills.`) : null,
      (build.treeFrom.unplaced || []).length ? h('span', { class: 'error' }, ` Not on the tree: ${build.treeFrom.unplaced.join(', ')}.`) : null) : null,
    !build.treeFrom && build.importNotes && estimated.size ? h('div', { class: 'unverified small' },
      `${estimated.size} node${estimated.size > 1 ? 's' : ''} estimated (≈): placed by area or along the cheapest path when reading the ${build.importNotes.from}. Check them against the original.`) : null,
    stale ? h('div', { class: 'tree-stale unverified small' }, `${stale} point${stale > 1 ? 's' : ''} in this build no longer match a node (the tree was corrected in 0.3.7).${ch && (ch.skills || []).length ? ' Press "From my character" to place your points again exactly.' : ' Import your character (Import tab), then press "From my character" to place them again exactly.'}`) : null,
    (wrap.prepend(svg), wrap),
    info,
    h('div', { class: 'tree-attrs small' }, 'Attributes: ', Object.keys(attrs).length ? Object.entries(attrs).map(([k, v]) => `${k} +${v}`).join(' · ') : 'none yet'),
    taken.length ? h('details', { class: 'tree-taken small' }, h('summary', {}, `Skills taken (${taken.length})`),
      h('ul', {}, taken.map((n) => h('li', {}, h('b', {}, n.name), ` ${alloc[n.id]}/${n.maxRank} — ${n.text}`)))) : null,
    h('div', { class: 'small dim' }, `Tree layout, links and effects from enshrouded.tools${tree.fetchedAt ? ` (taken ${tree.fetchedAt.slice(0, 10)})` : ''}. The 12 Sparks on the inner ring are where every path starts.`)].filter(Boolean));
  if (pop.id && byId.get(pop.id)) openPop(byId.get(pop.id), false);
  if (!render.keyBound) { render.keyBound = true; document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const c = document.querySelector('.tree-pop .pop-close'); if (c) c.click(); } }); }
}

const api = { render };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).treeView = api;
})();
