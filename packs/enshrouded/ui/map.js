(function () {
'use strict';
// World map: our own drawing of Embervale (10,240 m square, 1 km grid A–J × 1–10) with every place, boss and
// survivor rescue start, a search that sets a navigation target, and "I'm here" to mark where you stand.
// Positions: map u/v from enshrouded.tools (see logic/navmap.js). The overlay's nav panel points from you to the target.
const SVGNS = 'http://www.w3.org/2000/svg';
const state = { q: '', pick: null, hereMode: false, zoom: { x: 0, y: 0, w: 1000 }, regionsHl: null, layers: { places: true, bosses: true, survivors: true, picture: true }, align: null };
const LIVE_FRESH_MS = 5000;
const liveMe = (ctx) => (ctx.live && Date.now() - ctx.live.at < LIVE_FRESH_MS ? { u: ctx.live.u, v: ctx.live.v, how: 'live', heading: ctx.live.heading } : null);
const fmtM = (m) => `${Math.round(m).toLocaleString('en-US')} m`;
const nav = () => (globalThis.C33E && globalThis.C33E.navmap) || (typeof require === 'function' ? require('../logic/navmap.js') : null);

function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) el.append(typeof k === 'string' ? document.createTextNode(k) : k);
  return el;
}

function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = []; for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  const upper = []; for (const q of [...p].reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

function regionShapes(world) {
  const places = (world && world.places) || [];
  return ((world && world.regions) || []).filter((r) => !r.partOf).map((r) => {
    const pts = places.filter((p) => p.region === r.name && typeof p.u === 'number' && !p.estimated).map((p) => [p.u * 1000, p.v * 1000]);
    const cx = pts.reduce((a, q) => a + q[0], 0) / (pts.length || 1), cy = pts.reduce((a, q) => a + q[1], 0) / (pts.length || 1);
    const hl = pts.length >= 3 ? hull(pts) : [];
    // too few places for an outline: a small square around them
    return { name: r.name, hull: hl.length >= 3 ? hl : pts.length ? [[cx - 30, cy - 30], [cx + 30, cy - 30], [cx + 30, cy + 30], [cx - 30, cy + 30]] : [], cx, cy };
  }).filter((r) => r.hull.length >= 3);
}

// Everything you can search for, each with a way to get a navigation target.
function searchTargets(ctx, q) {
  const N = nav();
  const d = ctx.data;
  const idx = N.indexPlaces(d.world);
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const out = [];
  for (const sv of d.survivors || []) if (sv.name.toLowerCase().includes(s) || String(sv.role || '').toLowerCase().includes(s)) {
    const t = N.survivorTarget(idx, sv, d.quests);
    out.push({ kind: 'Survivor', name: `${sv.name}${sv.role ? ` (${sv.role})` : ''}`, target: t, note: t ? null : 'no map spot known' });
  }
  for (const qu of d.quests || []) if (qu.name.toLowerCase().includes(s)) {
    const t = N.questStart(idx, qu);
    out.push({ kind: 'Quest', name: qu.name, target: t && { u: t.u, v: t.v, label: t.label, how: t.how }, note: t ? null : 'happens at your base or has no map spot' });
  }
  for (const b of N.bossTargets(idx, d.world)) if (b.boss.toLowerCase().includes(s)) out.push({ kind: 'Boss', name: b.label, target: b });
  for (const p of (d.world && d.world.places) || []) if (p.name.toLowerCase().includes(s) && typeof p.u === 'number') {
    out.push({ kind: p.type || 'Place', name: `${p.name}${p.region ? ` (${p.region})` : ''}`, target: { u: p.u, v: p.v, label: p.name, estimated: !!p.estimated } });
  }
  // materials: ores and plants found within 300 m of a place
  const mats = new Map();
  for (const p of (d.world && d.world.places) || []) {
    if (typeof p.u !== 'number') continue;
    for (const m of [...(p.ores || []), ...(p.plants || [])]) if (String(m).toLowerCase().includes(s)) (mats.get(m) || mats.set(m, []).get(m)).push(p);
  }
  for (const [m, ps] of [...mats.entries()].sort((a, b) => (a[0].toLowerCase() === s ? -1 : 0) - (b[0].toLowerCase() === s ? -1 : 0) || b[1].length - a[1].length).slice(0, 4)) {
    out.unshift({ kind: 'Material', name: m, note: `${ps.length} place${ps.length > 1 ? 's' : ''}: ${[...new Set(ps.map((p) => p.region))].join(', ')}`,
      material: m, spots: ps.map((p) => ({ u: p.u, v: p.v, label: `${m}: ${p.name}${p.level ? ` (Lv ${p.level})` : ''}` })) });
  }
  for (const g of (d.gear && d.gear.items) || []) if (g.name.toLowerCase().includes(s) && g.chests && g.chests.regions) {
    const regs = Object.entries(g.chests.regions).sort((a, b) => b[1] - a[1]);
    out.push({ kind: 'Gear', name: g.name, regions: regs, note: `${g.chests.total} chests: ${regs.map(([r, n]) => `${r} ${n}`).join(', ')}` });
  }
  return out.slice(0, 14);
}

function readout(me, target) {
  const N = nav();
  if (!target) return 'No target yet: search above, or click a pin and press Navigate here.';
  if (!me) return `Target: ${target.label}. Press "I'm here" and click where you stand to get a direction.`;
  const b = N.bearing(me, target);
  return `${N.compass(b)} · ${fmtM(N.distance(me, target))} to ${target.label}${target.estimated ? ' (spot estimated)' : ''}`;
}

// Live position: off until the player turns it on. Reads the game's memory, read-only (agreed exception, see CLAUDE.md).
function liveCard(ctx, live, rr) {
  const { h } = globalThis.C33;
  const on = !!(ctx.settings && ctx.settings.livePosition && ctx.settings.livePosition.enabled);
  const set = (enabled) => ctx.setSettings && ctx.setSettings({ livePosition: { enabled } }).then(rr);
  if (!on) return h('div', { class: 'card live-card small' },
    h('b', {}, 'Live position (off)'),
    h('div', { class: 'dim' }, 'Lets the map and the overlay arrow follow you as you play. While the game runs, the app reads only your position and the camera direction from the game\'s memory. It never writes anything, never injects and never sends input. A game update can stop it until we update the app. Windows only.'),
    h('button', { class: 'live-on', onclick: () => set(true) }, 'Turn on Live position'));
  const st = ctx.liveStatus && ctx.liveStatus.state;
  const msg = live ? `tracking · grid ${nav().gridRef(live)} · heading ${Math.round(live.heading)}°`
    : st === 'no-game' ? 'waiting for Enshrouded to start' : st === 'searching' ? 'looking for your position in the game (load into the world and move a little)'
      : st === 'unavailable' ? 'not available on this computer' : 'starting…';
  return h('div', { class: 'card live-card small' },
    h('b', {}, 'Live position is on'), h('span', { class: 'dim' }, ` · ${msg}`),
    h('div', { class: 'row' },
      live ? h('button', { class: 'live-north', title: 'Face north using the compass at the top of the game screen, then press', onclick: () => window.c33 && window.c33.livePosition && window.c33.livePosition.calibrateNorth().then(rr) }, 'Set north (face north in game first)') : null,
      h('button', { class: 'live-off', onclick: () => set(false) }, 'Turn off')));
}

function render(root, ctx) {
  const { h, clear } = globalThis.C33;
  const N = nav();
  const rr = () => render(root, ctx);
  const world = ctx.data.world || { regions: [], places: [] };
  const navState = (ctx.progress && ctx.progress.nav) || {};
  const setNav = (patch) => ctx.setProgress({ nav: { ...navState, ...patch } }).then(rr);
  const idx = N.indexPlaces(world);
  const z = state.zoom;

  const live = liveMe(ctx);
  const goTo = (r) => {
    if (r.spots) {
      state.spots = r.spots; state.regionsHl = null; state.q = '';
      const me = navState.me || live;
      const t = me ? N.nearest(me, r.spots) : r.spots[0];
      rr();
      return setNav({ target: { u: t.u, v: t.v, label: `${t.label}${me ? ' (nearest)' : ''}` } });
    }
    if (r.regions) {
      state.regionsHl = Object.fromEntries(r.regions);
      state.q = '';
      rr();
      const shapes = regionShapes(world);
      const top = shapes.find((s) => s.name === r.regions[0][0]);
      const me = navState.me;
      const candidates = (world.places || []).filter((p) => typeof p.u === 'number' && r.regions.some(([reg]) => reg === p.region));
      const near = me && candidates.length ? N.nearest(me, candidates) : null;
      const spot = near ? { u: near.u, v: near.v } : top ? { u: top.cx / 1000, v: top.cy / 1000 } : null;
      if (spot) return setNav({ target: { ...spot, label: `${r.name}: chests in ${r.regions.map(([reg]) => reg).join(', ')}${near ? ` (nearest: ${near.name})` : ''}` } });
      return rr();
    }
    state.regionsHl = null;
    if (r.target) setNav({ target: { u: r.target.u, v: r.target.v, label: r.target.label || r.name, estimated: !!r.target.estimated } });
  };

  const pic = ctx.mapPicture || null;
  const frame = pic && pic.url ? N.pictureFrame(pic.align, pic.w, pic.h) : null;
  if (pic && pic.url && !pic.bundled && (!frame || state.align)) return renderAlign(root, ctx, pic, world, rr);
  const map = svg('svg', { class: 'world-map', viewBox: `${z.x} ${z.y} ${z.w} ${z.w}`, role: 'img', 'aria-label': 'Map of Embervale' });
  map.append(svg('rect', { x: 0, y: 0, width: 1000, height: 1000, class: 'map-ground' }));
  if (frame && state.layers.picture) {
    const im = svg('image', { class: 'map-picture', x: frame.x, y: frame.y, width: frame.width, height: frame.height, preserveAspectRatio: 'none' });
    im.setAttribute('href', pic.url);
    map.append(im);
    map.classList.add('has-picture');
  }
  const shapes = regionShapes(world);
  for (const s of shapes) {
    const hl = state.regionsHl && state.regionsHl[s.name];
    map.append(svg('polygon', { points: s.hull.map((p) => p.join(',')).join(' '), class: `map-region${hl ? ' region-hl' : ''}`, 'data-region': s.name }));
  }
  for (let i = 0; i <= 10; i++) {
    map.append(svg('line', { x1: i * 100, y1: 0, x2: i * 100, y2: 1000, class: 'map-grid' }), svg('line', { x1: 0, y1: i * 100, x2: 1000, y2: i * 100, class: 'map-grid' }));
    if (i < 10) map.append(svg('text', { x: i * 100 + 50, y: 14, class: 'map-grid-label' }, String.fromCharCode(65 + i)), svg('text', { x: 6, y: i * 100 + 54, class: 'map-grid-label' }, String(i + 1)));
  }
  for (const s of shapes) {
    const hl = state.regionsHl && state.regionsHl[s.name];
    map.append(svg('text', { x: s.cx, y: s.cy, class: 'map-region-label' }, hl ? `${s.name} (${hl})` : s.name));
  }
  const pinR = Math.max(1.6, 4 * (z.w / 1000));
  const pick = (p) => { state.pick = p; rr(); };
  if (state.layers.places) for (const p of world.places || []) if (typeof p.u === 'number') {
    map.append(svg('circle', { cx: p.u * 1000, cy: p.v * 1000, r: pinR, class: `pin pin-place${p.estimated ? ' est' : ''}`, 'data-place': p.id, onclick: null },
      svg('title', {}, `${p.name}${p.type ? ` · ${p.type}` : ''}${p.level ? ` · Lv ${p.level}` : ''}`)));
  }
  if (state.layers.bosses) for (const b of N.bossTargets(idx, world)) {
    const x = b.u * 1000, y = b.v * 1000, r = pinR * 1.4;
    map.append(svg('polygon', { points: `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`, class: 'pin pin-boss' }, svg('title', {}, b.label)));
  }
  if (state.layers.survivors) for (const sv of ctx.data.survivors || []) {
    const t = N.survivorTarget(idx, sv, ctx.data.quests);
    if (t) map.append(svg('circle', { cx: t.u * 1000, cy: t.v * 1000, r: pinR * 1.2, class: 'pin pin-survivor' }, svg('title', {}, t.label)));
  }

  for (const sp of state.spots || []) map.append(svg('circle', { cx: sp.u * 1000, cy: sp.v * 1000, r: pinR * 2, class: 'pin pin-spot' }, svg('title', {}, sp.label)));
  const me = live || navState.me, target = navState.target;
  if (me && target) map.append(svg('line', { x1: me.u * 1000, y1: me.v * 1000, x2: target.u * 1000, y2: target.v * 1000, class: 'map-route' }));
  if (target) map.append(svg('circle', { cx: target.u * 1000, cy: target.v * 1000, r: pinR * 2.2, class: 'map-target' }, svg('title', {}, target.label)));
  if (me) map.append(svg('circle', { cx: me.u * 1000, cy: me.v * 1000, r: pinR * 1.8, class: 'map-me' }, svg('title', {}, 'You')));

  // pins are picked by the nearest one to the click, so small pins are easy to hit
  map.addEventListener('click', (e) => {
    const r = map.getBoundingClientRect();
    if (!r.width) return;
    const u = (z.x + ((e.clientX - r.left) / r.width) * z.w) / 1000, v = (z.y + ((e.clientY - r.top) / r.height) * z.w) / 1000;
    if (state.hereMode) { state.hereMode = false; setNav({ me: { u, v, at: Date.now(), how: 'clicked' } }); return; }
    const near = N.nearest({ u, v }, (world.places || []).filter((p) => typeof p.u === 'number'));
    if (near && N.distance({ u, v }, near) < 120 * (z.w / 1000) * 4) pick(near);
  });
  map.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = map.getBoundingClientRect();
    const fx = r.width ? (e.clientX - r.left) / r.width : 0.5, fy = r.height ? (e.clientY - r.top) / r.height : 0.5;
    const w = Math.max(80, Math.min(1000, z.w * (e.deltaY > 0 ? 1.25 : 0.8)));
    const cx = z.x + fx * z.w, cy = z.y + fy * z.w;
    state.zoom = { x: Math.max(0, Math.min(1000 - w, cx - fx * w)), y: Math.max(0, Math.min(1000 - w, cy - fy * w)), w };
    rr();
  }, { passive: false });

  const results = searchTargets(ctx, state.q);
  const p = state.pick;
  clear(root).append(
    h('div', { class: 'toolbar' },
      h('input', { type: 'search', class: 'map-q', placeholder: 'Find a survivor, quest, boss, place or weapon…', value: state.q, oninput: (e) => { state.q = e.target.value; rr(); } }),
      h('button', { class: `here${state.hereMode ? ' active' : ''}`, title: 'Then click the map where you stand', onclick: () => { state.hereMode = !state.hereMode; rr(); } }, state.hereMode ? 'Click the map where you are…' : "📍 I'm here"),
      h('button', { class: 'zoom-out', onclick: () => { state.zoom = { x: 0, y: 0, w: 1000 }; rr(); } }, 'Whole map'),
      ['places', 'bosses', 'survivors'].map((k) => h('label', { class: 'small' }, h('input', { type: 'checkbox', checked: state.layers[k], onchange: (e) => { state.layers[k] = e.target.checked; rr(); } }), ` ${k[0].toUpperCase()}${k.slice(1)}`)),
      frame ? h('label', { class: 'small' }, h('input', { type: 'checkbox', class: 'layer-picture', checked: state.layers.picture, onchange: (e) => { state.layers.picture = e.target.checked; rr(); } }), ' Game map') : null,
      frame && !pic.bundled ? h('button', { class: 'small mappic-realign', onclick: () => { state.align = { step: 0 }; rr(); } }, 'Line up again') : null,
      target ? h('button', { class: 'clear-target', onclick: () => { state.regionsHl = null; state.spots = null; setNav({ target: null }); } }, 'Clear target') : null),
    results.length ? h('div', { class: 'map-results' }, results.map((r) => h('div', { class: 'map-result row' },
      h('span', { class: 'tag' }, r.kind), h('span', {}, r.name), r.note ? h('span', { class: 'dim small' }, r.note) : null,
      (r.target || r.regions || r.spots) ? h('button', { class: 'go', onclick: () => goTo(r) }, r.regions ? 'Show where' : r.spots ? 'Show all, go to nearest' : 'Navigate here') : null))) : null,
    h('div', { class: 'nav-readout card small' }, readout(me, target), live ? h('span', { class: 'dim' }, ' · from your live position') : null),
    liveCard(ctx, live, rr),
    h('div', { class: 'map-wrap' }, map,
      p ? h('div', { class: 'card map-pick' }, h('b', {}, p.name), h('div', { class: 'small dim' }, [p.type, p.region, p.level ? `Lv ${p.level}` : null, `grid ${N.gridRef(p)}`, p.estimated ? 'position estimated' : null].filter(Boolean).join(' · ')),
        h('button', { class: 'go', onclick: () => { state.pick = null; setNav({ target: { u: p.u, v: p.v, label: p.name, estimated: !!p.estimated } }); } }, 'Navigate here'),
        h('button', { class: 'small', onclick: () => { state.pick = null; setNav({ me: { u: p.u, v: p.v, at: Date.now(), how: 'place' } }); } }, "I'm here"),
        h('button', { class: 'small', onclick: () => { state.pick = null; rr(); } }, '✕')) : null),
    pic && pic.bundled ? h('div', { class: 'small dim mappic-credit' }, 'Map picture: Embervale map by Keen Games, shared with modders for map mods. ',
      ctx.pickMapPicture ? h('button', { class: 'small mappic-pick', onclick: () => ctx.pickMapPicture() }, 'Use my own picture instead') : null,
      ctx.mapPictureError ? h('div', { class: 'error' }, ctx.mapPictureError) : null) : null,
    !pic && ctx.pickMapPicture ? h('div', { class: 'card small mappic-offer' },
      h('b', {}, 'Want the real game map under the pins? '),
      'The app can\'t include the game\'s map: it belongs to Keen Games. Open the map in Enshrouded (M), zoom out, take a screenshot (Windows + Shift + S or the Steam screenshot key), then pick it here and click two places on it to line it up. The picture stays on this PC. ',
      h('button', { class: 'mappic-pick', onclick: () => ctx.pickMapPicture() }, '🖼 Use my picture of the game map'),
      ctx.mapPictureError ? h('div', { class: 'error' }, ctx.mapPictureError) : null) : null,
    h('div', { class: 'small dim' }, 'Scroll to zoom. Grid squares are 1 km. Pins: places (dots), bosses (diamonds), survivor rescue starts (gold). Positions from enshrouded.tools; hollow pins are estimated from nearby places.'));
}

// Lining up the player's own picture of the game map: name a place, click it on the picture; twice.
function renderAlign(root, ctx, pic, world, rr) {
  const { h, clear } = globalThis.C33;
  const al = state.align || (state.align = { step: 0 });
  const known = (world.places || []).filter((p) => typeof p.u === 'number' && !p.estimated && !p.shared);
  const listId = 'align-places';
  const chosen = al.place || null;
  const img = h('img', { src: pic.url, alt: 'Your picture of the game map', draggable: 'false' });
  img.addEventListener('click', (e) => {
    if (!al.place) { al.msg = 'First type the name of a place you can see on your picture.'; rr(); return; }
    const r = img.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const pt = { px: Math.round(((e.clientX - r.left) / r.width) * pic.w), py: Math.round(((e.clientY - r.top) / r.height) * pic.h), u: al.place.u, v: al.place.v, name: al.place.name };
    if (al.step === 0) { state.align = { step: 1, a: pt }; rr(); return; }
    const align = { a: al.a, b: pt };
    if (!nav().pictureFrame(align, pic.w, pic.h)) { state.align = { step: 1, a: al.a, msg: 'Pick a second place further away from the first, up or down and left or right of it.' }; rr(); return; }
    state.align = null;
    Promise.resolve(ctx.setMapAlign && ctx.setMapAlign(align)).then(rr);
  });
  clear(root).append(h('div', { class: 'card mappic-align' },
    h('h3', {}, `Line up your map picture: place ${al.step + 1} of 2`),
    h('p', { class: 'small' }, al.step === 0 ? 'If your picture is the whole map square with nothing around it, press "It shows the whole map, edge to edge". Otherwise type a place you can see on the picture (a town, an Ancient Spire, a Flame Altar), then click exactly where it is on the picture.'
      : `Got ${al.a.name}. Now a second place far from it (another corner of the map works best), then click it on the picture.`),
    h('div', { class: 'row' },
      h('input', { class: 'align-place', list: listId, placeholder: 'Place name…', value: chosen ? chosen.name : '', onchange: (e) => {
        const p = known.find((x) => x.name.toLowerCase() === e.target.value.trim().toLowerCase());
        al.place = p || null; al.msg = p ? '' : 'That place has no known position. Pick one from the list.'; rr();
      } }),
      h('datalist', { id: listId }, known.map((p) => h('option', { value: p.name }))),
      al.step === 0 ? h('button', { class: 'mappic-whole', title: 'The picture is the whole world square: its corners are the map\'s corners', onclick: () => {
        state.align = null;
        Promise.resolve(ctx.setMapAlign && ctx.setMapAlign({ a: { px: 0, py: 0, u: 0, v: 0, name: 'top-left corner' }, b: { px: pic.w, py: pic.h, u: 1, v: 1, name: 'bottom-right corner' } })).then(rr);
      } }, 'It shows the whole map, edge to edge') : null,
      ctx.pickMapPicture ? h('button', { class: 'small', onclick: () => ctx.pickMapPicture() }, 'Use another picture') : null,
      ctx.removeMapPicture ? h('button', { class: 'small danger', onclick: () => { state.align = null; ctx.removeMapPicture(); } }, 'Remove picture') : null,
      pic.align ? h('button', { class: 'small', onclick: () => { state.align = null; rr(); } }, 'Cancel') : null),
    al.msg ? h('div', { class: 'unverified small' }, al.msg) : null,
    h('div', { class: 'mappic-frame' }, img)));
}

// Other tabs (item card, farming) point the map at something: regions to light up and/or pins to show.
function focus({ regions = null, spots = null, q = '' } = {}) { state.regionsHl = regions && regions.length ? Object.fromEntries(regions) : null; state.spots = spots || null; state.q = q; state.zoom = { x: 0, y: 0, w: 1000 }; }

const api = { render, searchTargets, regionShapes, hull, focus };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).map = api;
})();
