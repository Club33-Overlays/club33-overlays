(function () {
'use strict';
// Map coordinates and navigation. Embervale is 10,240 m square (the MIT Enshrouded minimap mod uses the same size):
// map u = x / 10240 runs west → east, v = 1 − z / 10240 runs north → south. enshrouded.tools gives every place as u, v.
// Quest steps and boss spots are placed by their place, else by notes like "140 m east of X".
const WORLD = 10240;
const DIRS = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0], 'north-east': [1, -1], 'north-west': [-1, -1], 'south-east': [1, 1], 'south-west': [-1, 1],
  N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0], NE: [1, -1], NW: [-1, -1], SE: [1, 1], SW: [-1, 1] };
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const toWorld = (p) => ({ x: Math.round(p.u * WORLD * 100) / 100, z: Math.round((1 - p.v) * WORLD * 100) / 100 });
const toMap = (w) => ({ u: w.x / WORLD, v: 1 - w.z / WORLD });
const gridRef = (p) => `${String.fromCharCode(65 + Math.min(9, Math.max(0, Math.floor(p.u * 10))))}${Math.min(9, Math.max(0, Math.floor(p.v * 10))) + 1}`;
const key = (s) => String(s || '').toLowerCase().replace(/[—–]/g, '-').replace(/["'’]/g, '').replace(/^(the|at)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();

function indexPlaces(world) {
  const idx = new Map();
  for (const p of (world && world.places) || []) {
    if (typeof p.u !== 'number') continue;
    idx.set(key(p.name), p);
    // "Ancient Vault (Farmer)" is also written "Ancient Vault — Farmer" and "Ancient Vault - Farmer"
    const m = /^(.*)\((.*)\)$/.exec(p.name);
    if (m) idx.set(key(`${m[1]} ${m[2]}`), p);
  }
  return idx;
}
// Typed coordinates, as the overlay shows them ("X 5,120 · Z 2,560") or as two numbers ("5120, 2560") → { u, v }.
function parseCoords(text) {
  const t = String(text || '');
  const num = (x) => +String(x).replace(/,(?=\d{3}(?!\d))/g, '');
  let m = /X\s*:?\s*(-?[\d,.]+).*?Z\s*:?\s*(-?[\d,.]+)/i.exec(t);
  if (!m) m = /^\s*(-?[\d,]*\d(?:\.\d+)?)\s*(?:[,;]\s*|\s+)(-?[\d,]*\d(?:\.\d+)?)\s*$/.exec(t.replace(/,(?=\d{3}(?!\d))/g, ''));
  if (!m) return null;
  const x = num(m[1]), z = num(m[2]);
  if (!Number.isFinite(x) || !Number.isFinite(z) || x < 0 || z < 0 || x > WORLD || z > WORLD) return null;
  return toMap({ x, z });
}
const coordsText = (p) => { const w = toWorld(p); return `X ${Math.round(w.x).toLocaleString('en-US')} · Z ${Math.round(w.z).toLocaleString('en-US')} · ${gridRef(p)}`; };
// A picture of the game's own map, lined up by two places clicked on it (a, b: { px, py } picture pixels → { u, v }).
// Returns where the picture sits in map units (0–1000), or null when the two points can't fix it.
function pictureFrame(align, w, h) {
  if (!align || !align.a || !align.b || !w || !h) return null;
  const { a, b } = align;
  if (Math.abs(b.px - a.px) < 5 || Math.abs(b.py - a.py) < 5) return null;
  const sx = ((b.u - a.u) * 1000) / (b.px - a.px), sy = ((b.v - a.v) * 1000) / (b.py - a.py);
  if (!(sx > 0) || !(sy > 0)) return null;
  const r = (n) => Math.round(n * 100) / 100 + 0;
  return { x: r(a.u * 1000 - a.px * sx), y: r(a.v * 1000 - a.py * sy), width: r(w * sx), height: r(h * sy) };
}
// Places with no published position get the spot players shared (marked shared: { by, at }); the data itself is not changed.
function withSpots(world, spots) {
  if (!world || !spots || !Object.keys(spots).length) return world;
  return { ...world, places: (world.places || []).map((p) => (typeof p.u === 'number' || !spots[p.id] ? p
    : { ...p, u: spots[p.id].u, v: spots[p.id].v, shared: { by: spots[p.id].by || '', at: spots[p.id].at || '' } })) };
}
function placeAt(idx, name) { return idx.get(key(name)) || null; }

function move(p, m, dir) {
  const d = DIRS[dir];
  if (!d) return null;
  const f = d[0] && d[1] ? Math.SQRT1_2 : 1;
  return { u: p.u + (d[0] * f * m) / WORLD, v: p.v + (d[1] * f * m) / WORLD };
}

// "140 m east of Ancient Vault (Farmer)", "about 100 m north-west of the X", "At Rookmore"
function offsetFrom(idx, text) {
  const t = String(text || '').trim();
  const at = /^At\s+(.+)$/i.exec(t);
  if (at) { const p = placeAt(idx, at[1]); return p ? { u: p.u, v: p.v } : null; }
  const m = /(\d[\d,]*)\s*m\s+(north-east|north-west|south-east|south-west|north|south|east|west)\s+of\s+(?:the\s+)?(.+?)\.?$/i.exec(t);
  if (!m) return null;
  const p = placeAt(idx, m[3]);
  return p ? move(p, +m[1].replace(/,/g, ''), m[2].toLowerCase()) : null;
}

function stepSpot(idx, step) {
  if (!step || typeof step === 'string') return null;
  const p = step.at && placeAt(idx, step.at);
  if (p) return { u: p.u, v: p.v, how: 'place' };
  for (const n of step.near || []) {
    const q = placeAt(idx, n.of);
    if (q) { const s = move(q, n.m, n.dir); if (s) return { ...s, how: 'distance' }; }
  }
  return null;
}

function questStart(idx, quest) {
  for (const [i, s] of (quest.steps || []).entries()) {
    const spot = stepSpot(idx, s);
    if (spot) return { ...spot, step: i, label: `${quest.name}: ${typeof s === 'string' ? s : s.title}` };
  }
  return null;
}

// Where to go for a quest from the step you're on: the first step from `from` on that has a spot, else the quest start.
function questTarget(idx, quest, from = 0) {
  const steps = quest.steps || [];
  for (let i = Math.max(0, from); i < steps.length; i++) {
    const spot = stepSpot(idx, steps[i]);
    if (spot) return { ...spot, step: i, label: `${quest.name}: ${typeof steps[i] === 'string' ? steps[i] : steps[i].title}` };
  }
  return questStart(idx, quest);
}

function survivorTarget(idx, survivor, quests) {
  const q = (quests || []).find((x) => String(x.name).toLowerCase() === String(survivor.rescueQuest || '').toLowerCase());
  const s = q && questStart(idx, q);
  if (s) return { u: s.u, v: s.v, how: s.how, label: `${survivor.name}: start of ${q.name}` };
  const p = survivor.rescuedAt && placeAt(idx, survivor.rescuedAt);
  return p ? { u: p.u, v: p.v, how: 'place', label: `${survivor.name}: ${survivor.rescuedAt}` } : null;
}

function bossTargets(idx, world) {
  const out = [];
  for (const r of (world && world.regions) || []) for (const b of r.bosses || []) for (const w of b.where || []) {
    const s = offsetFrom(idx, w);
    if (s) out.push({ ...s, label: `${b.name} (${w})`, boss: b.name, region: r.name });
  }
  return out;
}

function bearing(a, b) {
  const dx = b.u - a.u, dy = a.v - b.v; // dy > 0 means north
  return (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
}
const distance = (a, b) => Math.hypot(b.u - a.u, b.v - a.v) * WORLD;
const compass = (deg) => COMPASS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
const nearest = (me, spots) => spots.reduce((best, s) => (!best || distance(me, s) < distance(me, best) ? s : best), null);

const api = { WORLD, toWorld, toMap, gridRef, indexPlaces, placeAt, offsetFrom, stepSpot, questStart, survivorTarget, bossTargets, bearing, distance, compass, nearest, parseCoords, coordsText, withSpots, pictureFrame, questTarget };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), { navmap: api });
})();
