(function () {
'use strict';
// Builds tab: "Import from a link". enshrouded.tools and metabot.gg planner links are decoded right here; any
// other page is opened by the app in a locked-down hidden window (c33.readPage) and read as data. The result is
// previewed (what came in exactly, what was placed by area or path, what couldn't be placed) before it's added.
// Also draws an imported build's loadout and the author's notes.
const st = { url: '', busy: false, error: '', result: null, doc: null };
const lib = () => globalThis.C33E;
const SLOT_LABEL = { head: 'Head', chest: 'Chest', hands: 'Hands', legs: 'Legs', feet: 'Feet', ring1: 'Ring', ring2: 'Ring', melee: 'Melee weapon', shield: 'Shield', ranged: 'Bow or staff', wand: 'Wand' };
const dataOf = (ctx) => ({ tree: ctx.data.tree, gear: (ctx.data.gear && ctx.data.gear.items) || [], names: ctx.data.names || {}, codes: ctx.data.linkcodes || {} });
const siteOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

function fromLink(r, url, name) {
  return { name: name || `${r.site} build`, source: { url, title: `${r.site} ${r.kind}`, author: null, date: null },
    tree: { from: `${r.site} link`, alloc: r.alloc, estimated: [], missed: [], dropped: r.dropped || [] },
    loadout: r.loadout || [], unknown: r.unknown || [], mentions: null, notes: [], choices: [], others: [], flame: r.flame, level: r.level };
}

async function read(ctx, rr, url) {
  st.url = String(url || '').trim(); st.error = ''; st.result = null; st.doc = null;
  if (!st.url) return rr();
  const data = dataOf(ctx);
  const direct = lib().linkimport.readLink(st.url, data);
  if (direct) { st.result = fromLink(direct, st.url); return rr(); }
  if (!window.c33 || !window.c33.readPage) { st.error = 'Reading pages needs the desktop app.'; return rr(); }
  st.busy = true; rr();
  try {
    const page = await window.c33.readPage(st.url);
    if (!page || !page.ok) st.error = (page && page.error) || 'The app couldn’t open that page.';
    else {
      st.doc = lib().linkimport.pageToDoc(page.html, page.url || st.url);
      st.result = lib().linkimport.readGuide(st.doc, data);
    }
  } catch (e) { st.error = `The app couldn’t open that page (${e.message}).`; }
  st.busy = false; rr();
}

function pickChoice(ctx, rr, choice) {
  const r = lib().linkimport.readLink(choice.link, dataOf(ctx));
  const sec = st.doc && st.doc.sections.find((s) => s.heading === choice.name);
  const res = fromLink(r, st.url, choice.name);
  res.source = { url: st.url, title: `${st.doc ? st.doc.title : siteOf(st.url)}: ${choice.name}`, author: st.doc && st.doc.author, date: st.doc && st.doc.date, planner: choice.link };
  if (sec) res.notes = [{ heading: sec.heading, blocks: sec.blocks }];
  st.result = res; rr();
}

function gearTile(h, x) {
  const ic = globalThis.C33Tools && globalThis.C33Tools.icons ? globalThis.C33Tools.icons.icon('gear', { name: x.name, slot: x.slot }) : null;
  return h('div', { class: 'li-gear', 'data-gear': x.slug, 'data-rarity': x.rarity, title: 'Click for its card' }, ic,
    h('span', { class: 'small dim' }, `${SLOT_LABEL[x.slot] || x.slot} `), h('b', {}, x.name), h('span', { class: 'small dim' }, ` ${x.rarity}`),
    x.assumed ? h('span', { class: 'small unverified' }, ' · top rarity assumed: the page names the item, not its rarity or bonuses')
      : x.perks && x.perks.length ? h('span', { class: 'small dim' }, ` · bonuses: ${x.perks.join(', ')}`) : null);
}

function preview(ctx, h, onAdd) {
  const r = st.result, T = lib().tree;
  const pts = T.pointsUsed(ctx.data.tree, r.tree.alloc), est = r.tree.estimated.length, n = Object.keys(r.tree.alloc).length;
  const exact = !est && !(r.tree.missed || []).length && /link/.test(r.tree.from);
  const name = h('input', { class: 'li-name', value: r.name });
  const s = r.source || {};
  return h('div', { class: 'li-preview' },
    h('label', { class: 'small' }, 'Name ', name),
    h('div', { class: 'small' }, 'From ', h('a', { class: 'src', href: '#', onclick: (e) => { e.preventDefault(); ctx.openExternal(s.url); } }, s.title || siteOf(s.url)),
      s.author ? ` by ${s.author}` : '', s.date ? `, updated ${s.date}` : ''),
    h('div', {}, h('b', {}, 'Skill tree: '), n
      ? `${pts} points on ${n} nodes, from the ${r.tree.from}. ${exact ? 'Exact.' : est ? `${est} node${est > 1 ? 's' : ''} placed by area or along the cheapest path (marked ≈ on the tree).` : ''}`
      : `nothing to place (${r.tree.from}).`),
    (r.tree.missed || []).length ? h('div', { class: 'li-missed unverified small' }, `Not placed: ${r.tree.missed.join(' · ')}`) : null,
    (r.tree.costMismatch || []).length ? h('div', { class: 'unverified small' }, `Cost differs from the 1.0 tree: ${r.tree.costMismatch.map((c) => `${c.step} (guide ${c.guide}, tree ${c.node})`).join(' · ')}`) : null,
    (r.tree.dropped || []).length ? h('div', { class: 'unverified small' }, `${r.tree.dropped.length} point(s) in the link don’t connect to a Spark and were left out.`) : null,
    r.loadout.length ? h('div', { class: 'li-loadout' }, h('b', {}, /link/.test(r.tree.from) && r.loadout.length && !r.mentions ? 'Gear (from the link):' : 'Gear named on the page:'), r.loadout.map((x) => gearTile(h, x))) : null,
    (r.unknown || []).length ? h('div', { class: 'unverified small' }, `Items not in the catalog: ${r.unknown.join(', ')}`) : null,
    r.mentions ? h('div', { class: 'small' }, [['Gems', r.mentions.gems], ['Food and potions', r.mentions.food], ['Spells and arrows', r.mentions.spells]]
      .filter(([, l]) => l && l.length).map(([k, l]) => h('div', {}, h('b', {}, `${k}: `), l.join(', ')))) : null,
    r.notes.length ? h('div', { class: 'small dim' }, `${r.notes.length} section${r.notes.length > 1 ? 's' : ''} of the author’s notes come with it.`) : null,
    h('button', { class: 'add primary', onclick: () => onAdd({ ...r, name: name.value.trim() || r.name }) }, 'Add build'));
}

function renderImportCard(ctx, { rr, onAdd }) {
  const { h } = globalThis.C33;
  const input = h('input', { class: 'link', type: 'url', placeholder: 'Paste a build link: enshrouded.tools, metabot.gg, a guide page…', value: st.url,
    onkeydown: (e) => { if (e.key === 'Enter') read(ctx, rr, input.value); } });
  const r = st.result;
  return h('div', { class: 'card link-import', 'data-section': 'link-import' },
    h('h3', {}, 'Import from a link'),
    h('div', { class: 'row' }, input, h('button', { class: 'read', disabled: st.busy, onclick: () => read(ctx, rr, input.value) }, st.busy ? 'Reading…' : 'Read')),
    h('div', { class: 'error' }, st.error),
    r && r.choices && r.choices.length ? h('div', { class: 'li-choices' }, h('div', { class: 'small' }, `This page has ${r.choices.length} builds. Pick one:`),
      r.choices.map((c) => h('button', { class: 'small', title: c.summary, onclick: () => pickChoice(ctx, rr, c) }, c.name))) : null,
    r && !(r.choices && r.choices.length) ? preview(ctx, h, (b) => { st.result = null; st.url = ''; onAdd(b); }) : null,
    r && r.others && r.others.length && !(r.choices && r.choices.length) ? h('div', { class: 'li-others small' }, 'Build pages linked from here: ',
      r.others.slice(0, 20).map((o) => h('button', { class: 'small', onclick: () => read(ctx, rr, o.url) }, o.name))) : null,
    h('div', { class: 'small dim' }, 'enshrouded.tools and metabot.gg planner links come in exactly. Other pages are opened by the app and read: planner links inside them, a skill-order table, or the skills and gear they name. Nothing is added until you press "Add build".'));
}

// what an import becomes in progress.builds
function toBuild(r, id) {
  return { id, name: String(r.name || 'Imported build').slice(0, 80), nodes: [], gear: [], tree: { ...r.tree.alloc }, treeEstimated: [...r.tree.estimated],
    loadout: r.loadout.map(({ slot, slug, name, rarity, perks, assumed }) => ({ slot, slug, name, rarity, perks: [...(perks || [])], ...(assumed ? { assumed: true } : {}) })),
    notes: r.notes, source: r.source, mentions: r.mentions || null,
    importNotes: { from: r.tree.from, missed: r.tree.missed || [], costMismatch: r.tree.costMismatch || [], dropped: r.tree.dropped || [] },
    ...(r.flame ? { flame: r.flame } : {}), ...(r.level ? { level: r.level } : {}) };
}

function renderBlocks(h, blocks) {
  const out = []; let ul = null;
  for (const b of blocks) {
    if (b.type === 'li') { if (!ul) { ul = h('ul'); out.push(ul); } ul.append(h('li', {}, b.text)); continue; }
    ul = null;
    if (b.type === 'table') out.push(h('table', { class: 'li-table' }, b.rows.map((row, i) => h('tr', {}, row.map((c) => h(i ? 'td' : 'th', {}, c))))));
    else out.push(h('p', {}, b.text));
  }
  return out;
}

function renderBuildExtras(ctx, build) {
  const { h } = globalThis.C33;
  const out = [];
  if ((build.loadout || []).length) out.push(h('div', { class: 'card', 'data-section': 'loadout' }, h('h3', {}, 'Loadout'), build.loadout.map((x) => gearTile(h, x)),
    h('div', { class: 'small dim' }, 'The character sheet uses this gear for this build. Click an item for its card.')));
  if (build.source || (build.notes || []).length) {
    const s = build.source || {}, m = build.mentions, im = build.importNotes || {};
    out.push(h('div', { class: 'card build-notes', 'data-section': 'build-notes' },
      h('h3', {}, 'From the guide'),
      h('div', { class: 'small' }, h('a', { class: 'src', href: '#', onclick: (e) => { e.preventDefault(); ctx.openExternal(s.url); } }, s.title || siteOf(s.url)),
        s.author ? ` by ${s.author}` : '', s.date ? `, updated ${s.date}` : ''),
      im.from ? h('div', { class: 'small dim' }, `Skill tree from the ${im.from}.${(build.treeEstimated || []).length ? ` ${build.treeEstimated.length} node(s) placed by area or path are marked ≈.` : ''}`) : null,
      (im.missed || []).length ? h('div', { class: 'unverified small' }, `Not placed: ${im.missed.join(' · ')}`) : null,
      m ? [['Gems', m.gems], ['Food and potions', m.food], ['Spells and arrows', m.spells]].filter(([, l]) => l && l.length)
        .map(([k, l]) => h('div', { class: 'small' }, h('b', {}, `${k}: `), l.join(', '))) : null,
      (build.notes || []).map((sec, i) => h('details', { open: i < 2 }, h('summary', {}, sec.heading), ...renderBlocks(h, sec.blocks || []))),
      h('div', { class: 'small dim' }, 'The author’s own words, kept with the build. Open the link for the original page.')));
  }
  return out;
}

const api = { renderImportCard, renderBuildExtras, toBuild, state: st };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).buildImport = api;
})();
