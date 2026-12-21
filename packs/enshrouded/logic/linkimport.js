(function () {
'use strict';
// Import a build from a link (pure, apart from pageToDoc, which needs a DOMParser).
//  - enshrouded.tools: /skill-tree#t=<idx36[.level]-…>, /build-planner#g=<slot.slug.rarity.perks36~…~st.<tree>>
//  - metabot.gg: /enshrouded/skill-tree?b=<2 bits per node, 6 bits per char>&lvl=&fl=
//  - any other page: planner links inside it, a skill-order table, or skills it names; gear, gems, food, spells;
//    its sections as the author's notes.
// Allocation = { nodeId: level }, as in tree.js.
const T = () => (typeof require === 'function' ? require('./tree.js') : globalThis.C33E.tree);

const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const SLOTS = ['head', 'chest', 'hands', 'legs', 'feet', 'ring1', 'ring2', 'melee', 'shield', 'ranged', 'wand'];
// enshrouded.tools' area labels around the tree (angle from the centre, y pointing down); "Center" = inside the ring of Sparks
const AREAS = [['Survivor', 225], ['Beastmaster', 255], ['Ranger', 285], ['Assassin', 315], ['Trickster', 345], ['Wizard', 15],
  ['Healer', 45], ['Battlemage', 75], ['Guardian', 105], ['Warrior', 135], ['Barbarian', 165], ['Athlete', 195]];
const PLAIN_WORDS = new Set(['axe', 'hatchet', 'torch', 'camera', 'flute', 'glider', 'handpan', 'harp', 'lockpick', 'lute', 'pickaxe', 'rake', 'snowball', 'headscarf', 'tricorn', 'swimfins', 'shivs', 'club', 'bow', 'daggers', 'staff', 'wand']);
const firstAt = (text, name) => { const i = norm(text).indexOf(norm(name)); return i < 0 ? 1e9 : i; };
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const norm = (s) => String(s || '').replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
const nodeOf = (tree, id) => tree.nodes.find((n) => n.id === id);

// keep only points that connect back to a Spark (what both planners do on load)
function keepConnected(tree, alloc) {
  const r = T().reachable(tree, alloc), out = {}, dropped = [];
  for (const [id, v] of Object.entries(alloc)) (r.has(id) ? (out[id] = v) : dropped.push(id));
  return { alloc: out, dropped };
}

// ---- enshrouded.tools ----
function encodeToolsTree(tree, alloc) {
  return tree.nodes.map((n, i) => [n, i]).filter(([n]) => (alloc[n.id] || 0) > 0 && n.kind !== 'root')
    .map(([n, i]) => `${i.toString(36)}${alloc[n.id] > 1 ? `.${alloc[n.id]}` : ''}`).join('-');
}
function decodeToolsTree(tree, code) {
  const alloc = {};
  for (const part of String(code || '').split('-').filter(Boolean)) {
    const [a, b] = part.split('.'); const n = tree.nodes[parseInt(a, 36)];
    if (!n || n.kind === 'root') continue;
    alloc[n.id] = Math.min(n.maxRank || 1, Math.max(1, parseInt(b || '1', 10) || 1));
  }
  return alloc;
}
function decodeToolsBuild(data, body) {
  const bySlug = new Map((data.gear || []).map((g) => [g.slug, g]));
  const loadout = [], unknown = []; let alloc = {};
  for (const e of String(body || '').split('~')) {
    if (/^s[kt]\./.test(e)) { alloc = decodeToolsTree(data.tree, e.slice(3).replace(/[^0-9a-z.-]/g, '')); continue; }
    const [slot, slug, ri, pk] = e.split('.');
    if (!SLOTS.includes(slot) || !slug) continue;
    const g = bySlug.get(slug);
    if (!g) { unknown.push(slug); continue; }
    const rarity = RARITIES[Number(ri)] || g.rarity, mask = parseInt(pk, 36) || 0;
    loadout.push({ slot, slug, name: g.name, rarity, perks: RARITIES.filter((_, i) => mask & (1 << i)) });
  }
  loadout.sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  return { alloc, loadout, unknown };
}

// ---- metabot.gg ----
function decodeMetabot(data, b) {
  const order = (data.codes && data.codes.metabot && data.codes.metabot.order) || [];
  const alloc = {};
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(String(b || ''))) return alloc;
  const bits = [];
  for (const ch of b) { const v = B64.indexOf(ch); for (let k = 5; k >= 0; k--) bits.push((v >> k) & 1); }
  order.forEach((id, i) => {
    const v = ((bits[2 * i] || 0) << 1) | (bits[2 * i + 1] || 0); const n = nodeOf(data.tree, id);
    if (v > 0 && n && n.kind !== 'root') alloc[id] = Math.min(v, n.maxRank || 1);
  });
  return alloc;
}

// One planner link → { site, exact, alloc, loadout?, level?, flame?, dropped, unknown }, or null if not one we read.
function readLink(url, data) {
  let u; try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^www\./, '');
  const hash = u.hash.slice(1);
  if (host === 'enshrouded.tools') {
    if (/\/skill-tree$/.test(u.pathname) && /^t=/.test(hash)) {
      const k = keepConnected(data.tree, decodeToolsTree(data.tree, hash.slice(2)));
      return { site: 'enshrouded.tools', kind: 'skill tree', exact: true, ...k, loadout: [], unknown: [] };
    }
    if (/\/build-planner$/.test(u.pathname) && /^g=/.test(hash)) {
      const b = decodeToolsBuild(data, hash.slice(2)); const k = keepConnected(data.tree, b.alloc);
      return { site: 'enshrouded.tools', kind: 'build', exact: true, ...k, loadout: b.loadout, unknown: b.unknown };
    }
  }
  if (host === 'metabot.gg' && /\/enshrouded\/skill-tree$/.test(u.pathname) && u.searchParams.get('b')) {
    const k = keepConnected(data.tree, decodeMetabot(data, u.searchParams.get('b')));
    const lvl = Number(u.searchParams.get('lvl')), fl = Number(u.searchParams.get('fl'));
    return { site: 'metabot.gg', kind: 'skill tree', exact: true, ...k, loadout: [], unknown: [],
      ...(lvl >= 1 && lvl <= 50 ? { level: Math.round(lvl) } : {}), ...(fl >= 1 && fl <= 11 ? { flame: Math.round(fl) } : {}) };
  }
  return null;
}

// ---- placing a guide's skill order ----
function parseStep(text) {
  let s = String(text || '').trim(), note = '';
  const m = /\s*\(([^)]*)\)\s*$/.exec(s); if (m) { note = m[1].trim(); s = s.slice(0, m.index).trim(); }
  const r = /^(.*?)\s+(\d)$/.exec(s);
  return r ? { name: r[1].trim(), rank: +r[2], note } : { name: s, rank: null, note };
}
function centre(tree) {
  const roots = tree.nodes.filter((n) => n.kind === 'root');
  return { x: roots.reduce((a, n) => a + n.x, 0) / roots.length, y: roots.reduce((a, n) => a + n.y, 0) / roots.length };
}
function angleOf(tree, n) { const c = centre(tree); return ((Math.atan2(n.y - c.y, n.x - c.x) * 180) / Math.PI + 360) % 360; }
function sparkRadius(tree) { const c = centre(tree), r = tree.nodes.filter((n) => n.kind === 'root').map((n) => Math.hypot(n.x - c.x, n.y - c.y)); return Math.min(...r); }
function areaOf(tree, n) {
  const c = centre(tree); if (Math.hypot(n.x - c.x, n.y - c.y) < sparkRadius(tree)) return 'Center';
  const a = angleOf(tree, n); let best = null, bd = 1e9;
  for (const [label, deg] of AREAS) { const d = Math.abs(((a - deg + 540) % 360) - 180); if (d < bd) { bd = d; best = label; } }
  return best;
}
function areaDistance(tree, n, area) {
  if (norm(area) === 'center') { const c = centre(tree); return Math.hypot(n.x - c.x, n.y - c.y) / 10; }
  const a = AREAS.find(([l]) => norm(l) === norm(area)); if (!a) return 0;
  return Math.abs(((angleOf(tree, n) - a[1] + 540) % 360) - 180);
}
function named(tree, name) {
  const k = norm(name);
  const exact = tree.nodes.filter((n) => n.kind !== 'root' && norm(n.name) === k);
  return exact.length ? exact : tree.nodes.filter((n) => n.kind !== 'root' && norm(n.name).startsWith(`${k}:`));
}

// cheapest connected route from what's taken (and the Sparks) to any of the targets; node costs as weights
function cheapestPath(tree, alloc, targets) {
  const adj = T().graph(tree), want = new Set(targets.map((n) => n.id));
  const isOn = (id) => (alloc[id] || 0) > 0 || T().isRoot(tree, id);
  const dist = new Map(), prev = new Map(), done = new Set();
  for (const n of tree.nodes) if (isOn(n.id)) dist.set(n.id, 0);
  for (;;) {
    let cur = null;
    for (const [id, d] of dist) if (!done.has(id) && (cur === null || d < dist.get(cur))) cur = id;
    if (cur === null) return null;
    if (want.has(cur) && !isOn(cur)) { const path = []; for (let x = cur; x && !isOn(x); x = prev.get(x)) path.unshift(x); return path; }
    done.add(cur);
    for (const m of adj.get(cur) || []) {
      const w = isOn(m) ? 0 : (nodeOf(tree, m).cost || 1), d = dist.get(cur) + w;
      if (d < (dist.get(m) ?? Infinity)) { dist.set(m, d); prev.set(m, cur); }
    }
  }
}

function placeOrder(tree, steps, start = {}) {
  const alloc = { ...start }, placed = [], missed = [];
  for (const step of steps) {
    const p = parseStep(step.text), cands = named(tree, p.name);
    if (!cands.length) { missed.push({ step, why: 'no skill by that name in the 1.0 tree' }); continue; }
    // "(starting node)": the node next to a Spark
    const nextToSpark = (n) => (T().graph(tree).get(n.id) || []).some((m) => T().isRoot(tree, m));
    if (/start/i.test(p.note) && cands.some((n) => nextToSpark(n) && !(alloc[n.id] > 0))) cands.splice(0, cands.length, ...cands.filter(nextToSpark));
    // already there (an earlier step's path took it): counts as placed. Not for attributes: every
    // "Intelligence" step in a guide is another node.
    const have = cands.find((n) => n.kind !== 'attribute' && (alloc[n.id] || 0) > 0 && (p.rank != null ? alloc[n.id] >= p.rank : alloc[n.id] >= n.maxRank));
    if (have) { placed.push({ step, nodeId: have.id, how: 'already' }); continue; }
    const raise = cands.filter((n) => (alloc[n.id] || 0) > 0 && (alloc[n.id] || 0) < n.maxRank && (p.rank == null || p.rank > alloc[n.id]));
    const open = cands.filter((n) => !(alloc[n.id] > 0) && T().canAdd(tree, alloc, n.id));
    const pool = raise.length ? raise : open;
    let pick, how, extra = [];
    if (pool.length === 1) { pick = pool[0]; how = 'exact'; }
    else if (pool.length > 1) { pick = [...pool].sort((a, b) => areaDistance(tree, a, step.area) - areaDistance(tree, b, step.area))[0]; how = 'area'; }
    else {
      const free = cands.filter((n) => !(alloc[n.id] > 0));
      const inArea = free.filter((n) => !step.area || norm(areaOf(tree, n)) === norm(step.area));
      const path = (inArea.length && cheapestPath(tree, alloc, inArea)) || (free.length && cheapestPath(tree, alloc, free)) || null;
      if (!path) { missed.push({ step, why: 'every node by that name is already taken' }); continue; }
      pick = nodeOf(tree, path[path.length - 1]); extra = path.slice(0, -1); how = 'path';
      for (const id of extra) alloc[id] = 1;
    }
    alloc[pick.id] = p.rank != null ? Math.min(pick.maxRank, Math.max(p.rank, (alloc[pick.id] || 0) + 1)) : Math.min(pick.maxRank, (alloc[pick.id] || 0) + 1);
    const entry = { step, nodeId: pick.id, how, ...(extra.length ? { extra } : {}) };
    if (Number.isFinite(step.cost) && step.cost !== (pick.cost || 1) && how !== 'path') entry.costMismatch = { guide: step.cost, node: pick.cost || 1 };
    placed.push(entry);
  }
  return { alloc, placed, missed };
}

function pathTo(tree, start, names) {
  const alloc = { ...start }, added = [], missed = [];
  for (const name of names) {
    const cands = named(tree, name);
    if (!cands.length) { missed.push(name); continue; }
    if (cands.some((n) => (alloc[n.id] || 0) > 0)) continue;
    const path = cheapestPath(tree, alloc, cands);
    if (!path) { missed.push(name); continue; }
    for (const id of path) { alloc[id] = 1; added.push(id); }
  }
  return { alloc, added, missed };
}

// ---- reading a page ----
const SKIP_HEADINGS = /^(comments?|leave a (reply|comment)|related( posts| guides)?|see more|table of contents|share( this)?|more from|check out|about (us|the author|(?!this\b|the build\b)[A-Za-z]+)|unlock more|fresh videos|subscribe|newsletter|you may also like|popular|latest)\b|\bguides$/i;
function cellText(el) {
  const c = el.cloneNode(true);
  c.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
  c.querySelectorAll('img,svg,script,style').forEach((x) => x.remove());
  return c.textContent.split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}
const isoDate = (s) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10); };
function pageToDoc(html, url) {
  const d = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const meta = (sel) => { const m = d.querySelector(sel); return m ? (m.getAttribute('content') || '').trim() : ''; };
  d.querySelectorAll('script,style,noscript,template,iframe,svg,form,nav,aside,[role=navigation],[role=contentinfo],#comments,.comments,.comment-respond').forEach((x) => x.remove());
  // site headers and footers go; an article's own header (title, author, date) stays
  d.querySelectorAll('header,footer,[role=banner]').forEach((x) => { if (!x.querySelector('h1') && !x.closest('article')) x.remove(); });
  d.querySelectorAll('footer').forEach((x) => { if (!x.querySelector('h1')) x.remove(); });
  const root = d.querySelector('article') || d.querySelector('main') || d.body;
  const h1 = root.querySelector('h1') || d.querySelector('h1');
  const title = (h1 && h1.textContent.trim()) || meta('meta[property="og:title"]') || (d.title || '').split(/ [–|-] /)[0].trim();
  let author = meta('meta[name="author"]') || meta('meta[property="article:author"]');
  if (!author) {
    const a = root.querySelector('[rel=author], [itemprop=author], a[href*="/author/"], [class*="author__name"], .author, .byline a');
    if (a) author = a.textContent.replace(/\s+/g, ' ').trim().replace(/^by\s+/i, '');
  }
  let date = isoDate(meta('meta[property="article:modified_time"]') || meta('meta[property="article:published_time"]'));
  if (!date) { const t = root.querySelector('time[datetime]'); if (t) date = isoDate(t.getAttribute('datetime')); }
  if (!date) { const m = /(?:updated(?: on)?|latest update)[:\s]+([A-Z][a-z]+\.? \d{1,2},? \d{4})/i.exec(root.textContent); if (m) date = isoDate(m[1]); }
  const sections = []; let cur = null, skipping = false;
  const links = [];
  for (const el of root.querySelectorAll('h1,h2,h3,h4,p,li,table,blockquote,a[href]')) {
    if (el.tagName === 'A') {
      if (skipping) continue;
      let href; try { href = new URL(el.getAttribute('href'), url).href; } catch { continue; }
      if (!/^https?:/.test(href)) continue;
      links.push(href); if (cur) cur.links.push({ href, text: el.textContent.trim() });
      continue;
    }
    if (el.closest('table') && el.tagName !== 'TABLE') continue;
    if (el.tagName !== 'LI' && el.parentElement && el.parentElement.closest('li')) continue;
    if (/^H[1-4]$/.test(el.tagName)) {
      const heading = el.textContent.replace(/\s+/g, ' ').trim();
      skipping = SKIP_HEADINGS.test(heading);
      cur = skipping ? null : { heading, blocks: [], links: [] };
      if (cur) sections.push(cur);
      continue;
    }
    if (skipping) continue;
    if (!cur) { cur = { heading: title, blocks: [], links: [] }; sections.push(cur); }
    if (el.tagName === 'TABLE') {
      const rows = [...el.querySelectorAll('tr')].map((tr) => [...tr.children].map(cellText));
      if (rows.length) cur.blocks.push({ type: 'table', rows });
    } else {
      const text = cellText(el); if (text) cur.blocks.push({ type: el.tagName === 'LI' ? 'li' : 'p', text });
    }
  }
  return { url, title, author: author || null, date: date || null, sections: sections.filter((s) => s.blocks.length || s.links.length), links: [...new Set(links)] };
}

const blockText = (b) => (b.type === 'table' ? b.rows.map((r) => r.join('\n')).join('\n') : b.text);
const sectionText = (s) => [s.heading, ...s.blocks.map(blockText)].join('\n');

// names found in text, longest first, no overlaps, in order of first appearance
function findNames(text, list, { caseSensitive = false } = {}) {
  const src = caseSensitive ? String(text).replace(/[’‘]/g, "'") : norm(text);
  const taken = [], found = [];
  const names = [...new Set(list)].sort((a, b) => b.length - a.length);
  for (const name of names) {
    const k = caseSensitive ? name.replace(/[’‘]/g, "'") : norm(name);
    if (!k) continue;
    const re = new RegExp(`(^|[^A-Za-z0-9'])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`, caseSensitive ? 'g' : 'gi');
    let m;
    while ((m = re.exec(src))) {
      const s = m.index + m[1].length, e = s + k.length;
      if (!taken.some(([a, b]) => s < b && e > a)) { taken.push([s, e]); found.push([s, name]); break; }
    }
  }
  return found.sort((a, b) => a[0] - b[0]).map(([, n]) => n);
}
function slotFor(g, used) {
  const t = String(g.type || '');
  if (/^(Head|Chest|Hands|Legs|Feet)$/.test(t)) return t.toLowerCase();
  if (t === 'Ring') return used.has('ring1') ? 'ring2' : 'ring1';
  if (t === 'Wand') return 'wand';
  if (/Staff|Bow/.test(t)) return 'ranged';
  if (/Shield/.test(t)) return 'shield';
  if (g.weapon) return 'melee';
  return null;
}

function readGuide(doc, data) {
  const tree = data.tree;
  const allText = doc.sections.map(sectionText).join('\n');
  const source = { url: doc.url, title: doc.title, author: doc.author || null, date: doc.date || null };
  // several sections each with their own planner link → a page of builds to pick from
  const choices = [];
  for (const s of doc.sections) {
    const l = s.links.find((x) => readLink(x.href, data));
    if (l) choices.push({ name: s.heading, link: l.href, summary: (s.blocks.find((b) => b.type === 'p') || {}).text || '' });
  }
  const others = [];
  let host = ''; try { host = new URL(doc.url).host; } catch {}
  for (const s of doc.sections) for (const l of s.links) {
    let u; try { u = new URL(l.href); } catch { continue; }
    if (u.host === host && /build/i.test(u.pathname) && u.pathname !== new URL(doc.url).pathname && !others.some((o) => o.url === u.origin + u.pathname)) others.push({ name: l.text || u.pathname, url: u.origin + u.pathname });
  }
  // the tree: a planner link in the page, else a skill-order table, else the skills it names
  let treeOut = null, loadout = null;
  const links = doc.links.map((h) => readLink(h, data)).filter(Boolean);
  if (choices.length < 2 && links.length) {
    const r = links[0];
    treeOut = { from: `${r.site} link in the page`, alloc: r.alloc, estimated: [], missed: [], dropped: r.dropped };
    if (r.loadout && r.loadout.length) loadout = r.loadout;
  }
  if (!treeOut) {
    for (const s of doc.sections) for (const b of s.blocks) {
      if (treeOut || b.type !== 'table' || b.rows.length < 2) continue;
      const head = b.rows[0].map(norm), si = head.findIndex((h) => /^skill/.test(h));
      if (si < 0) continue;
      const ai = head.findIndex((h) => /tree|area|branch|class/.test(h)), ci = head.findIndex((h) => /cost|points?/.test(h));
      // a row that spans the table (one cell) is the author's advice between steps, not a step
      const steps = b.rows.slice(1).filter((r) => r[si] && r.filter(Boolean).length > 1).map((r) => ({ text: r[si].split('\n')[0], area: ai >= 0 ? r[ai] : '', cost: ci >= 0 && /^\d+$/.test(r[ci]) ? +r[ci] : NaN }));
      const p = placeOrder(tree, steps);
      treeOut = { from: 'skill order table', alloc: p.alloc, estimated: [...new Set(p.placed.filter((x) => x.how !== 'exact').flatMap((x) => [x.nodeId, ...(x.extra || [])]))],
        missed: p.missed.map((m) => m.step.text), costMismatch: p.placed.filter((x) => x.costMismatch).map((x) => ({ step: x.step.text, ...x.costMismatch })), steps: p.placed.length + p.missed.length };
    }
  }
  const areaNames = new Set(AREAS.map(([l]) => norm(l)));
  const skillNames = [...new Set(tree.nodes.filter((n) => n.kind === 'active' || n.kind === 'passive').map((n) => n.name))].filter((n) => !areaNames.has(norm(n)));
  const mentionedSkills = findNames(allText, skillNames, { caseSensitive: true });
  if (!treeOut && mentionedSkills.length) {
    const p = pathTo(tree, {}, mentionedSkills);
    treeOut = { from: 'skills named on the page', alloc: p.alloc, estimated: Object.keys(p.alloc), missed: p.missed };
  }
  // gear, gems, food, spells named on the page
  const gear = (data.gear || []).filter((g) => g.variant !== 'outdated');
  const byName = new Map();
  for (const g of gear) { const k = norm(g.name), o = byName.get(k); if (!o || RARITIES.indexOf(g.rarity) > RARITIES.indexOf(o.rarity)) byName.set(k, g); }
  // plain-word items (Wand, Staff, Bow, Torch, Axe, Glider …) read as ordinary words on a page: never matched;
  // one-word uniques (Helix, Mirage, Banebringer) only when capitalised
  const types = new Set(gear.map((g) => norm(g.type)));
  const plain = (n) => !/\s/.test(n) && (types.has(norm(n)) || PLAIN_WORDS.has(norm(n)));
  const multi = gear.map((g) => g.name).filter((n) => /\s/.test(n));
  const single = gear.map((g) => g.name).filter((n) => !/\s/.test(n) && !plain(n));
  const gearNames = [...new Set([...findNames(allText, multi), ...findNames(allText, single, { caseSensitive: true })])]
    .sort((a, b) => firstAt(allText, a) - firstAt(allText, b));
  if (!loadout) {
    loadout = []; const used = new Set();
    for (const n of gearNames) {
      const g = byName.get(norm(n)); const slot = g && slotFor(g, used);
      if (!slot || used.has(slot)) continue;
      used.add(slot); loadout.push({ slot, slug: g.slug, name: g.name, rarity: g.rarity, perks: [], assumed: true });
    }
    loadout.sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  }
  const nm = data.names || {};
  const mentions = { gear: gearNames, skills: mentionedSkills,
    gems: findNames(allText, (nm.gems || []).map((x) => x.name)), food: findNames(allText, (nm.food || []).map((x) => x.name)), spells: findNames(allText, (nm.spells || []).map((x) => x.name)) };
  return { name: (doc.title || 'Imported build').slice(0, 80), source, tree: treeOut || { from: 'nothing on the page', alloc: {}, estimated: [], missed: [] },
    loadout, mentions, notes: doc.sections.map(({ heading, blocks }) => ({ heading, blocks })), choices: choices.length >= 2 ? choices : [], others };
}

const api = { RARITIES, SLOTS, AREAS, encodeToolsTree, decodeToolsTree, decodeToolsBuild, decodeMetabot, readLink, parseStep, areaOf, placeOrder, pathTo, pageToDoc, readGuide, findNames };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), { linkimport: api });
})();
