// Builds quest, survivor and Flame Altar facts from enshrouded.tools pages (text lines captured by the in-browser
// crawl; input: tools/input/c33-et-world.json). Only facts are kept: names, places, distances, levels, XP, rewards,
// schedules and counts. Journal text and the site's descriptions are not copied.
const fs = require('fs');
const path = require('path');

const SITE = 'https://www.enshrouded.tools';
const FOOTER = new Set(['Given by', 'Survivor', 'Rescues', 'Starts in', 'XP', 'Recommended level', 'Rewards']);
const DIRS = { 'north-east': 'NE', 'north-west': 'NW', 'south-east': 'SE', 'south-west': 'SW', north: 'N', south: 'S', east: 'E', west: 'W' };
const num = (s) => Number(String(s).replace(/,/g, ''));
const slugOf = (url) => String(url).replace(/\/+$/, '').split('/').pop();
const join = (lines) => lines.join(' ').replace(/\s+([,.;:!?)])/g, '$1').replace(/\(\s+/g, '(').replace(/\s+/g, ' ').trim();
const placeKey = (s) => String(s || '').toLowerCase().replace(/[—–]/g, '-').replace(/["'’]/g, '').replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();

function parseNear(text) {
  const out = [];
  const re = /(\d[\d,]*)\s*m\s+(north-east|north-west|south-east|south-west|north|south|east|west)\s+of\s+(?:the(?=\s))?\s*(.+?)(?=,\s*(?:about\s+)?\d|\s+and\s+(?:about\s+)?\d|[.;]\s|[.;]?$|\.\s*$)/gi;
  let m;
  while ((m = re.exec(text))) out.push({ m: num(m[1]), dir: DIRS[m[2].toLowerCase()], of: m[3].replace(/[.,;]+$/, '').trim() });
  return out;
}

function parseQuest(page) {
  const L = page.lines || [];
  const id = slugOf(page.url);
  const name = L[0] === 'Quests' ? L[4] : L[0];
  const category = L[0] === 'Quests' ? L[2] : '';
  const si = L.indexOf('Steps');
  const summary = L.slice(6, si < 0 ? L.length : si);
  const unlocks = [];
  summary.forEach((x, i) => { if (/\bunlocks(?: the)?$/.test(x) && summary[i + 1]) unlocks.push(summary[i + 1].trim()); });
  const lastJournal = L.lastIndexOf('Journal');
  let fi = L.findIndex((x, i) => i > Math.max(lastJournal, si) && FOOTER.has(x));
  if (fi < 0) fi = L.length;
  const steps = [];
  if (si >= 0) {
    const count = num(L[si + 1]) || 0;
    const starts = [];
    let from = si + 2;
    for (let n = 1; n <= count; n++) {
      const at = L.findIndex((x, i) => i >= from && i < fi && x === String(n) && L[i + 2] === 'Done');
      if (at < 0) break;
      starts.push(at); from = at + 3;
    }
    starts.forEach((s, k) => {
      const end = k + 1 < starts.length ? starts[k + 1] : fi;
      const body = L.slice(s + 3, end);
      const step = { title: L[s + 1] };
      let b = 0;
      if (body[0] === 'At') { step.at = body[1]; b = 2; }
      const j = body.indexOf('Journal', b);
      const near = parseNear(join(body.slice(b, j < 0 ? body.length : j)));
      if (near.length) step.near = near;
      steps.push(step);
    });
  }
  const q = { id, name, category, steps };
  for (let i = fi; i < L.length; i++) {
    const k = L[i];
    if (k === 'Given by') q.giver = L[++i];
    else if (k === 'Survivor') q.survivor = L[++i];
    else if (k === 'Rescues') q.rescues = L[++i];
    else if (k === 'Starts in') q.startsIn = L[++i];
    else if (k === 'XP') q.xp = num(L[++i]);
    else if (k === 'Recommended level') q.level = num(L[++i]);
    else if (k === 'Rewards') { const n = num(L[i + 1]) || 0; q.rewards = L.slice(i + 2, i + 2 + n).map((r) => ({ name: r, qty: 1 })); i += 1 + n; }
  }
  if (!q.rewards) q.rewards = [];
  q.unlocks = unlocks;
  return q;
}

function after(L, label) { const i = L.indexOf(label); return i < 0 ? undefined : L[i + 1]; }

function parseSurvivor(page, questNames = null) {
  const L = page.lines || [];
  const s = { id: slugOf(page.url), name: L[4] && L[1] === '/' ? L[4] : L[2] };
  s.role = after(L, 'Role'); s.type = after(L, 'Type'); s.region = after(L, 'Region');
  s.rescuedAt = after(L, 'Rescued at'); s.rescueQuest = after(L, 'Rescue quest');
  const ai = L.indexOf('Assistants');
  if (ai >= 0) { s.assistants = []; for (let i = ai + 1; i < L.length && !['Goes to bed', 'Gets up', 'Wanders up to'].includes(L[i]) && L[i] !== s.name; i++) if (L[i] !== ',') s.assistants.push(L[i]); }
  s.bed = after(L, 'Goes to bed'); s.up = after(L, 'Gets up'); s.wanders = after(L, 'Wanders up to');
  const ri = L.indexOf('Recipes');
  if (ri >= 0) { const m = /^(\d[\d,]*)/.exec(L[ri + 1] || ''); if (m) s.recipes = num(m[1]); }
  const st = L.indexOf('Stations they build');
  if (st >= 0) { s.stations = []; for (let i = st + 1; i + 1 < L.length && /recipes? of its own$/.test(L[i + 1]); i += 2) s.stations.push(L[i]); }
  const qi = L.indexOf('Quests they give');
  if (qi >= 0) {
    const n = num(L[qi + 1]) || 0;
    let i = L.indexOf('Rescues', qi) + 1;
    s.quests = [];
    while (s.quests.length < n && i < L.length) {
      const q = { name: L[i++] };
      const vals = [];
      while (i < L.length && /^\d[\d,]*$/.test(L[i])) vals.push(num(L[i++]));
      if (vals.length === 2) { q.level = vals[0]; q.xp = vals[1]; } else if (vals.length === 1) { if (vals[0] < 60) q.level = vals[0]; else q.xp = vals[0]; }
      if (i < L.length && (questNames ? !questNames.has(L[i].toLowerCase()) : !quickQuest(L, i))) { q.rescues = L[i++]; }
      s.quests.push(q);
    }
  }
  for (const k of Object.keys(s)) if (s[k] === undefined) delete s[k];
  return s;
}
// A quest row starts a name that is followed by numbers or by the next name; a rescued survivor's name ends the row.
function quickQuest(L, i) { return /^\d/.test(L[i + 1] || '') || i + 1 >= L.length; }

function regionOf(q, places) {
  if (q.startsIn) return q.startsIn;
  if (!places) return '';
  for (const s of q.steps || []) {
    const r = places[placeKey(s.at)] || (s.near || []).map((n) => places[placeKey(n.of)]).find(Boolean);
    if (r) return r;
  }
  return '';
}

function buildQuests(pages, old = [], survivors = [], places = null) {
  const levels = new Map();
  for (const s of survivors || []) for (const q of s.quests || []) if (q.level) levels.set(q.name.toLowerCase(), q.level);
  const byId = new Map(old.map((q) => [q.id, { ...q }]));
  let order = old.reduce((m, q) => Math.max(m, q.order || 0), 0);
  for (const p of pages) {
    if (!/\/quests\/[^/]+$/.test(p.url)) continue;
    const q = parseQuest(p);
    const prev = byId.get(q.id) || { id: q.id, order: ++order, main: q.category === 'The Flame', prereq: '' };
    const rw = [...q.rewards.map((r) => r.name).filter((n) => n !== q.rescues), ...q.unlocks.filter((u) => !q.rewards.some((r) => r.name === u)).map((u) => `unlocks ${u}`)];
    const next = { ...prev, name: q.name, category: q.category, giver: q.giver || q.category || prev.giver || '', steps: q.steps, rewards: q.rewards, unlocks: q.unlocks,
      reward: rw.join('; '), url: `${SITE}/quests/${q.id}`, source: ['enshrouded.tools'], verified: true };
    for (const k of ['survivor', 'rescues', 'xp', 'level']) if (q[k] !== undefined) next[k] = q[k];
    next.region = regionOf(q, places) || (prev.region && !/see journal/i.test(prev.region) ? prev.region : '');
    delete next.note;
    byId.set(q.id, next);
  }
  const out = [...byId.values()];
  for (const q of out) if (q.level === undefined && levels.has(String(q.name).toLowerCase())) q.level = levels.get(String(q.name).toLowerCase());
  return out.sort((a, b) => (a.order || 0) - (b.order || 0));
}

function buildSurvivors(pages, old = [], questNames = null) {
  const out = old.map((s) => ({ ...s }));
  const norm = (n) => String(n).toLowerCase().replace(/^the\s+/, '');
  const find = (name) => out.find((s) => norm(s.name) === norm(name));
  for (const p of pages) {
    if (!/\/survivors\/[^/]+$/.test(p.url)) continue;
    const s = parseSurvivor(p, questNames);
    let cur = find(s.name);
    if (!cur) { cur = { id: `npc-${s.id}`, name: s.name, where: '', why: '', spoiler: false }; out.push(cur); }
    Object.assign(cur, { ...s, id: cur.id, url: `${SITE}/survivors/${s.id}`, source: ['enshrouded.tools'], verified: true });
    if (s.rescuedAt && !cur.where) cur.where = s.rescuedAt;
  }
  return out;
}

function placeRegions(pages) {
  const map = {};
  for (const p of pages) {
    if (!/\/(places|locations)\/[^/]+$/.test(p.url)) continue;
    const L = p.lines || [];
    const r = after(L, 'Region');
    const name = L[0] === 'Places' || L[0] === 'Locations' ? L[2] : L[0];
    if (r && name) map[placeKey(name)] = r;
  }
  return map;
}

function parseFlames(page) {
  const L = page.lines || [];
  const out = { levels: [], altars: [] };
  const ui = L.indexOf('Flame Altar upgrades');
  if (ui >= 0) {
    for (let i = ui + 1; i < L.length && L[i] !== 'Every Flame level'; i++) {
      if (!(L[i] === 'Claim' || /^Upgrade \d+$/.test(L[i])) || L[i + 2] !== 'm') continue;
      const a = { size: num(L[i + 1]), ingredients: [{ name: L[i + 3], qty: num(L[i + 4]) }] };
      const need = /^Needs Flame Level (\d+)$/.exec(L[i + 5] || '');
      a.flame = need ? num(need[1]) : 1;
      out.altars.push(a); i += 4;
    }
  }
  const ti = L.indexOf('Every Flame level');
  if (ti < 0) return out;
  let i = ti + 2;
  while (i < L.length && !/^\d+$/.test(L[i])) i++;
  while (i + 3 < L.length && /^\d+$/.test(L[i]) && /^\d+:\d\d$/.test(L[i + 3])) {
    const level = num(L[i]);
    const row = { level, opens: L[i + 1], survivors: num(L[i + 2]), shroudTime: L[i + 3], attributePoints: level - 1, ingredients: [] };
    i += 4;
    while (i + 1 < L.length && /^\d+$/.test(L[i])) {
      row.ingredients.push({ name: L[i + 1], qty: num(L[i]) });
      i += 2;
      if (L[i] === ',') i++; else break;
    }
    out.levels.push(row);
  }
  const rule = L.find((x) => /each level adds 60 seconds/.test(x) && /1 attribute point/.test(x));
  if (!rule) for (const r of out.levels) delete r.attributePoints;
  return out;
}

function buildFlames(page, old = []) {
  const f = parseFlames(page);
  return f.levels.map((r) => {
    const prev = old.find((o) => o.level === r.level) || {};
    const next = { ...prev, ...r, url: `${SITE}/flame-altar`, source: ['enshrouded.tools'], verified: true };
    delete next.note;
    return next;
  });
}

function buildAltars(page, old = []) {
  const f = parseFlames(page);
  return old.map((a) => {
    const site = f.altars.find((x) => x.size === a.size);
    const core = site && site.ingredients[0];
    const mine = core && (a.ingredients || []).find((x) => x.name === core.name);
    const ok = site && site.size === a.size && site.flame === a.flame && mine && mine.qty === core.qty;
    return ok ? { ...a, source: [...new Set([...(a.source || []), 'enshrouded.tools'])], verified: true } : a;
  });
}

const val = (L, label) => { const i = L.indexOf(label); return i < 0 ? undefined : L[i + 1]; };
const between = (L, from, stops) => { const i = L.indexOf(from); if (i < 0) return []; const out = []; for (let k = i + 1; k < L.length && !stops.includes(L[k]); k++) out.push(L[k]); return out; };

function parseRegion(page) {
  const L = page.lines || [];
  const r = { id: slugOf(page.url), name: L[3] === '/' ? L[4] : L[2] };
  if (L[3] === '/') r.partOf = L[2];
  const flame = val(L, 'Opened at Flame level'); if (flame) r.flame = /^\d+$/.test(flame) ? num(flame) : flame;
  const set = (k, label) => { const v = val(L, label); if (v) r[k] = v; };
  set('enemyLevels', 'Typical enemy levels'); set('allEnemyLevels', 'All enemy levels'); set('questLevels', 'Quest levels'); set('shroudLevels', 'Shroud levels');
  set('area', 'Area'); set('share', 'Share of the map'); set('altitude', 'Altitude'); set('rain', 'Rain');
  const bi = L.indexOf('Bosses');
  r.bosses = [];
  if (bi >= 0) {
    for (let i = L.indexOf('Where', bi) + 1; i < L.length && L[i] !== 'Creatures'; i++) {
      if (/^(At |\d[\d,]* m )/.test(L[i]) && r.bosses.length) r.bosses[r.bosses.length - 1].where.push(L[i]);
      else r.bosses.push({ name: L[i], where: [] });
    }
  }
  const ci = L.indexOf('by spawn points in this region');
  r.creatures = [];
  if (ci >= 0) {
    for (let i = L.indexOf('Levels', ci) + 1; i < L.length && L[i] !== 'Survivors rescued here' && L[i] !== 'Quests that lead here'; ) {
      const c = { name: L[i++] };
      while (L[i] === 'boss' || L[i] === 'only here') { if (L[i] === 'boss') c.boss = true; else c.onlyHere = true; i++; }
      c.faction = L[i++]; c.spawns = num(L[i++]); c.levels = L[i++];
      r.creatures.push(c);
    }
  }
  const si = L.indexOf('Survivors rescued here');
  r.survivors = [];
  if (si >= 0) { const n = num(L[si + 1]) || 0; for (let k = 0; k < n; k++) r.survivors.push({ name: L[si + 2 + k * 3], role: L[si + 3 + k * 3], where: L[si + 4 + k * 3] }); }
  const pi = L.lastIndexOf('Places');
  r.places = [];
  if (pi >= 0) { const n = num(L[pi + 1]) || 0; r.places = L.slice(pi + 2, pi + 2 + n); }
  const ti = L.indexOf('What the region holds');
  r.totals = {};
  if (ti >= 0) for (let i = ti + 1; i + 1 < L.length && L[i] !== 'Resources'; i += 2) { if (!/^\d[\d,]*$/.test(L[i + 1])) break; r.totals[L[i]] = num(L[i + 1]); }
  return r;
}

function namesUntil(L, label, step, stops) {
  const i = L.indexOf(label);
  if (i < 0) return undefined;
  const out = [];
  for (let k = i + 2; k < L.length && !stops.includes(L[k]); k += step) out.push(L[k]);
  return out;
}

function parsePlace(page) {
  const L = page.lines || [];
  const crumbs = L[1] === '/' && L[3] === '/' ? 4 : 2;
  const p = { id: slugOf(page.url), name: L[crumbs], region: val(L, 'Region'), type: val(L, 'Type') };
  const lv = [val(L, 'Level'), val(L, 'Area level')].find((x) => x && /^\d+$/.test(x)); if (lv) p.level = num(lv);
  const g = val(L, 'Gold chests'), sv = val(L, 'Silver chests'), w = val(L, 'Wooden chests');
  if (g || sv || w) p.chests = { gold: num(g || 0), silver: num(sv || 0), wooden: num(w || 0) };
  const gsw = val(L, 'Gold, silver, wooden');
  if (gsw) { const [a, b, c] = gsw.split(',').map((x) => num(x.trim())); p.chests = { gold: a, silver: b, wooden: c }; }
  const sh = val(L, 'Flame Shrines'); if (sh) p.shrines = num(sh);
  const SECT = ['Lore notes', 'Creatures', 'Ores and minerals', 'Plants and resources', 'Nearby places', 'Survivors rescued here', 'Always in its chests', 'Loot found only here', 'Where it is'];
  const qi = L.indexOf('Quests here');
  if (qi >= 0) { const n = num(L[qi + 1]) || 0; p.quests = []; for (let k = qi + 2; k < L.length && p.quests.length < n; k++) { if (L[k] === ':') { k++; continue; } if (L[k + 1] === ':' || !SECT.includes(L[k])) { p.quests.push(L[k]); if (L[k + 1] === ':') k += 2; } else break; } }
  const cr = L.indexOf('Creatures');
  if (cr >= 0) {
    p.creatures = [];
    let k = cr + 1;
    while (k < L.length && !(L[k + 1] && /spawn points?$/.test(L[k + 1])) && !(L[k] === 'Spawn points')) k++;
    if (L[k] === 'Spawn points') k++;
    for (; k + 1 < L.length && !SECT.includes(L[k]); k += 2) p.creatures.push(L[k]);
  }
  const ores = namesUntil(L, 'Ores and minerals', 2, SECT); if (ores) p.ores = ores;
  const plants = namesUntil(L, 'Plants and resources', 2, SECT); if (plants) p.plants = plants;
  const ni = L.indexOf('Nearby places');
  if (ni >= 0) { p.nearby = []; for (let k = ni + 1; k + 1 < L.length && /^\d[\d,]* m/.test(L[k + 1]); k += 2) p.nearby.push({ name: L[k], dist: L[k + 1] }); }
  for (const k of Object.keys(p)) if (p[k] === undefined) delete p[k];
  return p;
}

function buildWorld(pages) {
  const mark = (x, url) => ({ ...x, url, source: ['enshrouded.tools'], verified: true });
  const regions = pages.filter((p) => /\/regions\/[^/]+$/.test(p.url)).map((p) => mark(parseRegion(p), p.url));
  const places = pages.filter((p) => /\/(places|locations)\/[^/]+$/.test(p.url) && (p.lines || []).includes('Region')).map((p) => mark(parsePlace(p), p.url))
    .filter((p) => p.region);
  return { source: SITE, note: 'Facts from enshrouded.tools region, place and location pages.', regions, places };
}

// The place's own map position is the first map link that carries a pin: "/map#…&pin=0.33412,0.8334" (u east, v south, 0–1).
function pinOf(rec) {
  for (const p of (rec && rec.pins) || []) {
    const m = /[#&]pin=(-?[\d.]+),(-?[\d.]+)/.exec(p.map || '');
    if (m) return { u: +m[1], v: +m[2] };
  }
  return null;
}
function addPins(world, pinRecs) {
  const by = new Map((pinRecs || []).map((r) => [r.path, r]));
  for (const p of world.places || []) {
    const path = String(p.url || '').replace(/^https?:\/\/[^/]+/, '');
    const pin = pinOf(by.get(path));
    if (pin) Object.assign(p, pin);
  }
  return world;
}

const STEP = { 'north-east': [1, -1], 'north-west': [-1, -1], 'south-east': [1, 1], 'south-west': [-1, 1], north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
// A place with no pin gets the average of where its neighbours' "N m <direction>" notes put it.
function fillFromNearby(world) {
  const places = world.places || [];
  for (const p of places) {
    if (typeof p.u === 'number') continue;
    const guesses = [];
    for (const q of places) {
      if (typeof q.u !== 'number' || q.estimated) continue;
      for (const n of q.nearby || []) {
        if (placeKey(n.name) !== placeKey(p.name)) continue;
        const m = /^(\d[\d,]*) m (north-east|north-west|south-east|south-west|north|south|east|west)$/.exec(n.dist || '');
        if (!m) continue;
        const d = STEP[m[2]], f = d[0] && d[1] ? Math.SQRT1_2 : 1, metres = num(m[1]);
        guesses.push({ u: q.u + (d[0] * f * metres) / 10240, v: q.v + (d[1] * f * metres) / 10240 });
      }
    }
    if (guesses.length) {
      p.u = Math.round((guesses.reduce((a, g) => a + g.u, 0) / guesses.length) * 1e5) / 1e5;
      p.v = Math.round((guesses.reduce((a, g) => a + g.v, 0) / guesses.length) * 1e5) / 1e5;
      p.estimated = true;
    }
  }
  return world;
}

// Places added by hand (tools/manual/*.json): { source, places: [{ type, u, v }] }. Named "<type> (<region> <n>)",
// region from the nearest place that has one; unverified and marked estimated (positions read off a picture).
function addManualPlaces(world, file) {
  const regions = new Set((world.regions || []).map((r) => r.name));
  const known = world.places.filter((p) => typeof p.u === 'number' && p.region && (!regions.size || regions.has(p.region)));
  const count = {};
  for (const m of file.places || []) {
    let best = null, bd = Infinity;
    for (const p of known) { const d = (p.u - m.u) ** 2 + (p.v - m.v) ** 2; if (d < bd) { bd = d; best = p; } }
    const region = best ? best.region : 'Embervale';
    const n = (count[`${m.type}|${region}`] = (count[`${m.type}|${region}`] || 0) + 1);
    const slug = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    world.places.push({ id: `${slug(m.type)}-${slug(region)}-${n}`, name: `${m.type} (${region} ${n})`, region, type: m.type, u: m.u, v: m.v,
      estimated: true, source: [file.source], verified: false });
  }
  return world;
}

if (require.main === module) {
  const dir = path.join(__dirname, '..', 'packs', 'enshrouded', 'data');
  const pages = JSON.parse(fs.readFileSync(path.join(__dirname, 'input', 'c33-et-world.json'), 'utf8')).items;
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const questNames = new Set(pages.filter((p) => /\/quests\/[^/]+$/.test(p.url)).map((p) => parseQuest(p).name.toLowerCase()));
  const survivors = buildSurvivors(pages, read('survivors.json'), questNames);
  const quests = buildQuests(pages, read('quests.json'), survivors, placeRegions(pages));
  const fa = pages.find((p) => /\/flame-altar$/.test(p.url));
  if (fa) {
    fs.writeFileSync(path.join(dir, 'flames.json'), JSON.stringify(buildFlames(fa, read('flames.json')), null, 2));
    fs.writeFileSync(path.join(dir, 'altars.json'), JSON.stringify(buildAltars(fa, read('altars.json')), null, 2));
  }
  const world = buildWorld(pages);
  const pinFile = path.join(__dirname, 'input', 'c33-et-mappins.json');
  if (fs.existsSync(pinFile)) { addPins(world, JSON.parse(fs.readFileSync(pinFile, 'utf8'))); fillFromNearby(world); }
  for (const f of fs.readdirSync(path.join(__dirname, 'manual')).filter((x) => x.endsWith('.json'))) addManualPlaces(world, JSON.parse(fs.readFileSync(path.join(__dirname, 'manual', f), 'utf8')));
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify(world));
  console.log(`world.json: ${world.regions.length} regions, ${world.places.length} places`);
  fs.writeFileSync(path.join(dir, 'survivors.json'), JSON.stringify(survivors, null, 2));
  fs.writeFileSync(path.join(dir, 'quests.json'), JSON.stringify(quests, null, 2));
  console.log(`quests.json: ${quests.length} (${quests.filter((q) => q.steps.length).length} with steps); survivors.json: ${survivors.length}`);
}
module.exports = { addManualPlaces, fillFromNearby, pinOf, addPins, parseRegion, parsePlace, buildWorld, parseFlames, buildFlames, buildAltars, parseQuest, parseSurvivor, parseNear, buildQuests, buildSurvivors, placeRegions, placeKey };
