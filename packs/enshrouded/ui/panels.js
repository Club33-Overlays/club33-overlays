(function () {
'use strict';
// Overlay panels for Enshrouded.
// opts: { data, lib, progress, panels, events, server?, openMain(tab, opts), setProgress?(patch), addServerGoal?(g), removeServerGoal?(id), now? }
// events: { sessionStart: ms|null, screen: 'skilltree'|'crafting'|... |null } — filled by the log follower.
const state = { navQ: '',
  q: '',
  expandedFarm: new Set(),
  bossSelection: '',
  revealSpoiler: false,
  goalFormOpen: false,
  goalError: '',
};
const KIND_TAB = { quest: 'quests', recipe: 'recipes', item: 'gear', location: 'farming', unlock: 'farming' };
const ACTIONABLE_FARM_KINDS = new Set(['Found at', 'Drops and chests', 'Location', 'How to get / unlock', 'Boss', 'Survivor / vendor', 'Craft it']);

function getQuestsMod() {
  return (typeof require === 'function') ? require('./quests.js') : globalThis.C33Tools.quests;
}
function getFarmingMod() {
  return (typeof require === 'function') ? require('./farming.js') : (globalThis.C33Tools && globalThis.C33Tools.farming);
}

function nextQuest(data, progress, server) {
  const Q = getQuestsMod();
  const byOrder = (a, b) => (a.order ?? 1e9) - (b.order ?? 1e9);
  const main = (data.quests || []).filter((q) => q.main).sort(byOrder);
  const started = (data.quests || []).filter((q) => !q.main && ((progress.quests || {})[q.id])).sort(byOrder);
  for (const q of [...main, ...started]) {
    const qp = Q.questProgress(progress, q, server);
    if (qp.done) continue;
    const step = Q.nextStep(q, qp);
    if (step || !q.steps.length) return { q, step, qp };
  }
  return null;
}

function farmHintsFor(data, material, limit = 2) {
  const F = getFarmingMod();
  if (!F || !F.sourcesFor) return [];
  const all = F.sourcesFor(data, material);
  const primary = all.filter((x) => ACTIONABLE_FARM_KINDS.has(x.kind));
  const pool = primary.length ? primary : all;
  return pool.slice(0, limit);
}

function currentFlameLevel(data, progress) {
  const flames = (data && data.flames) || [];
  const maxLv = flames.reduce((m, f) => Math.max(m, Number(f.level) || 0), 1);
  const explicit = Number(progress && progress.flameLevel);
  if (Number.isInteger(explicit) && explicit >= 1 && explicit <= maxLv) return explicit;
  const plan = ((progress && progress.upgrades) || []).filter((u) => u.itemId === 'flame').sort((a, b) => a.from - b.from)[0];
  if (plan && Number.isInteger(Number(plan.from)) && Number(plan.from) >= 1) return Math.min(maxLv, Number(plan.from));
  return 1;
}

function renderFarmHintsBox(o, material) {
  const { h } = globalThis.C33;
  const hints = farmHintsFor(o.data, material, 2);
  return h('div', { class: 'farm-hints' },
    hints.length
      ? hints.map((x) => h('div', { class: 'farm-hint-row' }, h('b', {}, `${x.kind}: `), x.title, x.text ? h('span', { class: 'dim' }, ` — ${x.text.slice(0, 90)}${x.text.length > 90 ? '…' : ''}`) : null))
      : h('div', { class: 'dim' }, `No farm locations for "${material}" in local data yet.`),
    h('div', {}, h('a', { href: '#', class: 'farm-full', onclick: (e) => { e.preventDefault(); o.openMain('farming', { material }); } }, 'Open Farming tab ↗')));
}

function needsList(o, limit, customNeeds, keyPrefix = 'need') {
  const { h } = globalThis.C33;
  const needs = (customNeeds || o.lib.allNeeds(o.data, o.progress)).filter((n) => n.missing > 0);
  if (!needs.length) return null;
  const rerender = () => { if (o._rerender) o._rerender(); };
  return h('ul', { class: 'needs' }, needs.slice(0, limit).map((n) => {
    const key = `${keyPrefix}:${n.name}`;
    const open = state.expandedFarm.has(key);
    return h('li', {},
      `${n.have}/${n.need} ${n.name}`, n.unknownQty ? ' ?' : '', ' ',
      h('button', {
        type: 'button',
        class: 'btn-mini farm-inline',
        title: open ? 'Hide inline farm hints' : 'Show farm locations inline',
        onclick: () => { if (open) state.expandedFarm.delete(key); else state.expandedFarm.add(key); rerender(); },
      }, open ? '▾ hints' : '▸ hints'), ' ',
      h('a', { href: '#', class: 'farm', title: 'Open full Farming tab', onclick: (e) => { e.preventDefault(); o.openMain('farming', { material: n.name }); } }, '▸ farm'),
      open ? renderFarmHintsBox(o, n.name) : null);
  }),
  needs.length > limit ? h('li', { class: 'dim' }, `+${needs.length - limit} more`) : null);
}

function flameOfferingsForBoss(data, boss) {
  if (!boss || !boss.name) return [];
  const bn = boss.name.toLowerCase();
  const out = [];
  for (const f of (data.flames || [])) {
    for (const ing of (f.ingredients || [])) {
      const n = String(ing.name || '').toLowerCase();
      if (n.includes(bn) || (bn.includes('hydrak') && n.includes('hydrak')) || (bn.includes('cyclops') && n.includes('cyclops')) || (bn.includes('dragon') && n.includes('dragon'))) {
        out.push(`Flame Lv ${f.level}: ${ing.qty ?? '?'} × ${ing.name}`);
      }
    }
  }
  return out;
}

const PANELS = {
  nav(o) {
    const { h } = globalThis.C33;
    const N = (globalThis.C33E && globalThis.C33E.navmap) || (typeof require === 'function' ? require('../logic/navmap.js') : null);
    const n = { ...((o.progress && o.progress.nav) || {}) };
    const live = o.live && Date.now() - o.live.at < 5000 ? o.live : null;
    if (live) n.me = { u: live.u, v: live.v, how: 'live' };
    const clearBtn = () => (o.setProgress ? h('button', { type: 'button', class: 'btn-mini nav-clear', title: 'Clear the target', onclick: () => setTarget(null) }, '✕') : null);
    const coords = h('div', { class: 'nav-coords small' }, live && N
      ? `📍 ${N.coordsText(live)} · facing ${N.compass(live.heading || 0)}`
      : n.me && N ? `📍 ${N.coordsText(n.me)} (the spot you marked) · turn on Live position for where you are now` : '📍 Coordinates: turn on Live position (World → Map)');
    // pick a target right here: places, quests, survivors, bosses, materials (same search as the World map)
    const mapMod = (globalThis.C33Tools && globalThis.C33Tools.map) || (typeof require === 'function' ? (() => { try { return require('./map.js'); } catch { return null; } })() : null);
    const results = h('div', { class: 'nav-results small' });
    const setTarget = (t) => { state.navQ = ''; return o.setProgress && o.setProgress({ nav: { ...((o.progress && o.progress.nav) || {}), target: t } }).then(() => { if (o._rerender) o._rerender(); }); };
    const pickResult = (r) => {
      if (r.target) return setTarget({ u: r.target.u, v: r.target.v, label: r.target.label || r.name, ...(r.target.estimated ? { estimated: true } : {}) });
      const pool = r.spots || (r.regions ? ((o.data.world || {}).places || []).filter((p) => typeof p.u === 'number' && r.regions.some(([reg]) => reg === p.region)).map((p) => ({ u: p.u, v: p.v, label: `${r.name}: chests near ${p.name}` })) : []);
      if (!pool.length || !N) return null;
      const t = n.me ? N.nearest(n.me, pool) : pool[0];
      return setTarget({ u: t.u, v: t.v, label: `${t.label}${n.me ? ' (nearest)' : ''}` });
    };
    const fillResults = () => {
      const list = mapMod && state.navQ.trim().length >= 2 ? mapMod.searchTargets({ data: o.data, progress: o.progress }, state.navQ).filter((r) => r.target || r.spots || r.regions).slice(0, 6) : [];
      results.replaceChildren(...list.map((r) => h('div', { class: 'nav-result' }, h('span', { class: 'dim' }, r.kind), ' ', h('span', {}, r.name), ' ',
        h('button', { type: 'button', class: 'btn-mini', onclick: () => pickResult(r) }, r.spots ? 'Nearest' : 'Go'))));
    };
    const box = h('input', { type: 'search', class: 'nav-q', placeholder: 'Go to… place, quest, survivor, boss, ore', value: state.navQ || '', oninput: (e) => { state.navQ = e.target.value; fillResults(); } });
    fillResults();
    const favs = ((o.progress && o.progress.markers) || []).filter((m) => m.fav);
    const favRow = favs.length ? h('div', { class: 'nav-favs' }, favs.map((m) => h('button', { type: 'button', class: 'btn-mini nav-fav', title: `Navigate to ${m.name}`, onclick: () => setTarget({ u: m.u, v: m.v, label: m.name }) }, `⭐ ${m.name}`))) : null;
    const head = [h('div', { class: 'ph' }, '🧭 Navigate'), coords, favRow, box, results].filter(Boolean);
    if (!n.target) return [...head, h('div', { class: 'dim small' }, 'Pick a target on the World map, or type above.')];
    if (!n.me || !N) return [...head, h('div', { class: 'small' }, n.target.label, ' ', clearBtn()), h('div', { class: 'dim small' }, "Mark where you are on the World map (I'm here) to get a direction.")];
    const deg = N.bearing(n.me, n.target);
    const arrow = h('div', { class: 'nav-arrow', title: live ? 'Points where to go from where your camera looks' : 'North is up: line it up with the compass at the top of your screen' }, '⬆');
    // with live position the arrow turns with your camera; without it, north is up
    const turn = live ? (((deg - live.heading) % 360) + 360) % 360 : deg;
    arrow.style.transform = `rotate(${Math.round(turn)}deg)`;
    return [...head, h('div', { class: 'nav-row' }, arrow,
      h('div', {}, h('div', { class: 'nav-dist' }, `${N.compass(deg)} · ${Math.round(N.distance(n.me, n.target)).toLocaleString('en-US')} m`),
        h('div', { class: 'small' }, n.target.label, ' ', clearBtn()), h('div', { class: 'dim small' }, n.me.how === 'live' ? 'from your live position' : 'from the spot you marked')))];
  },

  chasing(o) {
    const { h } = globalThis.C33;
    const pins = ((o.progress.recipes || {}).pinned || []).map((p) => (o.data.recipes || []).find((r) => r.id === p.id)).filter(Boolean);
    const ups = (o.progress.upgrades || []).length;
    const list = needsList(o, 8, null, 'chasing');
    return [h('div', { class: 'ph' }, '🎯 Chasing'),
      pins.length || ups ? h('div', { class: 'dim small' }, [...pins.map((r) => r.name), ups ? `${ups} upgrade plan${ups > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')) : null,
      list || h('div', { class: 'dim small' }, pins.length || ups ? 'You have everything for your pinned items ✓' : 'Pin a recipe or upgrade in the main window.')];
  },

  nextQuest(o) {
    const { h } = globalThis.C33;
    const nq = nextQuest(o.data, o.progress, o.server);
    if (!nq) return [h('div', { class: 'ph' }, '📜 Next quest'), h('div', { class: 'dim small' }, 'All tracked quests done.')];
    const questNavBtn = () => {
      const N = (globalThis.C33E && globalThis.C33E.navmap) || (typeof require === 'function' ? require('../logic/navmap.js') : null);
      if (!N || !o.setProgress || !o.data.world) return null;
      const at = nq.qp.steps.findIndex((x) => !x);
      const t = N.questTarget(N.indexPlaces(o.data.world), nq.q, at < 0 ? 0 : at);
      return t ? h('button', { type: 'button', class: 'btn-mini quest-nav', title: 'Point the arrow at this step', onclick: () => o.setProgress({ nav: { ...((o.progress && o.progress.nav) || {}), target: { u: t.u, v: t.v, label: t.label } } }) }, '🧭') : null;
    };
    const markStepDone = () => {
      if (!o.setProgress) return;
      const steps = [...nq.qp.steps];
      if (nq.step) {
        const idx = steps.findIndex((s) => !s);
        if (idx >= 0) steps[idx] = true;
      }
      const done = !nq.step || (steps.length > 0 && steps.every(Boolean));
      o.setProgress({ quests: { [nq.q.id]: { steps, done } } });
    };
    return [
      h('div', { class: 'ph' }, '📜 Next quest'),
      h('div', {},
        h('a', { href: '#', onclick: (e) => { e.preventDefault(); o.openMain('quests'); } }, nq.q.name),
        nq.step
          ? h('div', { class: 'small quest-step-row' },
            o.setProgress ? h('button', { type: 'button', class: 'btn-mini quest-step-done', title: 'Mark this step done', onclick: markStepDone }, '✓') : null,
            h('span', {}, '▸ ', nq.step), questNavBtn())
          : (o.setProgress ? h('div', { class: 'small quest-step-row' }, h('button', { type: 'button', class: 'btn-mini quest-step-done', title: 'Mark quest done', onclick: markStepDone }, '✓ Mark done')) : null)),
    ];
  },

  flame(o) {
    const { h } = globalThis.C33;
    const flames = [...(o.data.flames || [])].sort((a, b) => a.level - b.level);
    const altars = [...(o.data.altars || [])].sort((a, b) => a.level - b.level);
    const maxLv = flames.reduce((m, f) => Math.max(m, Number(f.level) || 0), 1);
    const curLv = currentFlameLevel(o.data, o.progress);
    const curEntry = flames.find((f) => f.level === curLv);
    const nextEntry = flames.find((f) => f.level === curLv + 1);
    const maxAltar = altars.filter((a) => Number(a.flame) <= curLv).at(-1);

    const setLevel = (lv) => {
      const clamped = Math.max(1, Math.min(maxLv, lv));
      if (o.setProgress) o.setProgress({ flameLevel: clamped });
    };

    const header = h('div', { class: 'ph' },
      `🔥 Flame Lv ${curLv}`,
      o.setProgress ? h('span', { class: 'flame-lv-ctl' },
        h('button', { type: 'button', class: 'btn-mini flame-dec', disabled: curLv <= 1, title: 'Decrease current Flame level', onclick: () => setLevel(curLv - 1) }, '−'),
        h('button', { type: 'button', class: 'btn-mini flame-inc', disabled: curLv >= maxLv, title: 'Increase current Flame level', onclick: () => setLevel(curLv + 1) }, '+')) : null);

    const metaParts = [`Shroud Tier ${curLv}`];
    if (curEntry && curEntry.altars) metaParts.push(`Max altars: ${curEntry.altars}`);
    if (maxAltar && maxAltar.size) metaParts.push(`Altar size: up to ${maxAltar.size}m`);
    const meta = h('div', { class: 'dim small flame-meta' }, metaParts.join(' · '));

    if (!nextEntry) {
      return [header, meta, h('div', { class: 'small ok' }, 'Max Flame level reached ✓')];
    }

    const have = (o.progress && o.progress.have) || {};
    const needed = o.lib.stillNeeded({ ingredients: nextEntry.ingredients || [] }, 1, have);
    const missingList = needsList(o, 12, needed, `flame-${nextEntry.level}`);
    const haveItems = needed.filter((n) => n.missing === 0);

    return [
      header,
      meta,
      h('div', { class: 'small' }, `Next: Flame Lv ${nextEntry.level}${nextEntry.altars ? ` (${nextEntry.altars} altars)` : ''}`),
      h('div', { class: 'dim small flame-next-facts' }, [
        nextEntry.opens ? `Opens ${nextEntry.opens}` : null,
        nextEntry.survivors !== undefined ? `needs ${nextEntry.survivors} happy survivors` : null,
        nextEntry.shroudTime ? `Shroud time ${nextEntry.shroudTime}` : null,
        nextEntry.attributePoints !== undefined ? `+${nextEntry.attributePoints - (curEntry && curEntry.attributePoints !== undefined ? curEntry.attributePoints : curLv - 1)} attribute point` : null,
      ].filter(Boolean).join(' · ')),
      missingList || h('div', { class: 'small ok' }, `Ready for Flame Lv ${nextEntry.level} ✓`),
      haveItems.length && missingList ? h('div', { class: 'dim small' }, `Have: ${haveItems.map((n) => `✓ ${n.name}`).join(', ')}`) : null,
    ];
  },

  bosses(o) {
    const { h } = globalThis.C33;
    const bosses = o.data.bosses || [];
    const locations = o.data.locations || [];
    const regions = [...new Set([...bosses.map((b) => b.region), ...locations.map((l) => l.region)].filter(Boolean))].sort();
    const rerender = () => { if (o._rerender) o._rerender(); };

    if (!bosses.length && !regions.length) {
      return [h('div', { class: 'ph' }, '⚔ Boss & biome prep'), h('div', { class: 'dim small' }, 'No boss or biome data loaded.')];
    }

    if (!state.bossSelection) {
      const defBoss = bosses.find((b) => !b.spoiler) || bosses[0];
      state.bossSelection = defBoss ? `boss:${defBoss.id}` : `region:${regions[0]}`;
    }

    const picker = h('select', {
      class: 'boss-picker',
      onchange: (e) => { state.bossSelection = e.target.value; state.revealSpoiler = false; rerender(); },
    },
      bosses.length ? h('optgroup', { label: 'Bosses' }, bosses.map((b) =>
        h('option', { value: `boss:${b.id}`, selected: state.bossSelection === `boss:${b.id}` }, `${b.name} (${b.region || 'Unknown'})${b.spoiler ? ' [Spoiler]' : ''}`))) : null,
      regions.length ? h('optgroup', { label: 'Biomes / Regions' }, regions.map((r) =>
        h('option', { value: `region:${r}`, selected: state.bossSelection === `region:${r}` }, r))) : null);

    let card = null;
    if (state.bossSelection.startsWith('boss:')) {
      const id = state.bossSelection.slice(5);
      const b = bosses.find((x) => x.id === id) || bosses[0];
      if (b) {
        if (b.spoiler && !state.revealSpoiler) {
          card = h('div', { class: 'boss-card' },
            h('div', { class: 'dim small' }, `${b.name} (${b.region || ''}) is marked as a story spoiler.`),
            h('button', { type: 'button', class: 'btn-mini reveal-spoiler', onclick: () => { state.revealSpoiler = true; rerender(); } }, 'Show spoiler details'));
        } else {
          const offerings = flameOfferingsForBoss(o.data, b);
          card = h('div', { class: 'boss-card' },
            h('div', {}, h('b', {}, b.name), b.region ? h('span', { class: 'dim small' }, ` · ${b.region}`) : null),
            b.why ? h('div', { class: 'small' }, b.why) : null,
            offerings.length ? h('div', { class: 'small dim' }, 'Flame offering: ', offerings.join(' · ')) : null,
            Array.isArray(b.plan) && b.plan.length ? h('ul', { class: 'boss-plan' }, b.plan.map((step) => h('li', {}, step))) : null,
            b.warning ? h('div', { class: 'boss-warn' }, b.warning) : null);
        }
      }
    } else if (state.bossSelection.startsWith('region:')) {
      const region = state.bossSelection.slice(7);
      const regBosses = bosses.filter((b) => b.region === region);
      const regLocs = locations.filter((l) => l.region === region && (!l.spoiler || state.revealSpoiler));
      card = h('div', { class: 'boss-card' },
        h('div', {}, h('b', {}, region)),
        regBosses.length ? h('div', { class: 'small' }, 'Bosses: ', regBosses.map((b, i) => [
          i > 0 ? ', ' : null,
          h('a', { href: '#', onclick: (e) => { e.preventDefault(); state.bossSelection = `boss:${b.id}`; state.revealSpoiler = false; rerender(); } }, b.name),
        ])) : null,
        regLocs.length ? h('ul', { class: 'boss-plan' }, regLocs.slice(0, 5).map((l) =>
          h('li', {}, h('b', {}, l.name), l.kind ? ` (${l.kind})` : '', l.why || l.where ? ` — ${l.why || l.where}` : ''))) : h('div', { class: 'dim small' }, 'No locations indexed for this region.'));
    }

    return [h('div', { class: 'ph' }, '⚔ Boss & biome prep'), picker, card];
  },

  serverChasing(o) {
    const { h } = globalThis.C33;
    const srv = o.server;
    const rerender = () => { if (o._rerender) o._rerender(); };
    if (!srv || !srv.data) {
      return [
        h('div', { class: 'ph' }, '🤝 Server Chasing'),
        h('div', { class: 'dim small' }, 'No shared server connected yet. ',
          h('a', { href: '#', onclick: (e) => { e.preventDefault(); o.openMain('import'); } }, 'Set up in Import')),
      ];
    }
    const goals = srv.data.groupGoals || [];
    const canWrite = !!(srv.hasKey && o.addServerGoal && o.removeServerGoal);
    const have = (o.progress && o.progress.have) || {};

    const header = h('div', { class: 'ph' },
      `🤝 Server Chasing`,
      srv.data.server && srv.data.server.name ? h('span', { class: 'dim small' }, `· ${srv.data.server.name}`) : null,
      canWrite ? h('button', {
        type: 'button', class: 'btn-mini goal-toggle', style: 'margin-left:auto',
        onclick: () => { state.goalFormOpen = !state.goalFormOpen; state.goalError = ''; rerender(); },
      }, state.goalFormOpen ? '✕' : '+ Goal') : null);

    let addForm = null;
    if (canWrite && state.goalFormOpen) {
      const nameIn = h('input', { type: 'text', class: 'goal-name', placeholder: 'Material or goal…' });
      const qtyIn = h('input', { type: 'number', class: 'goal-qty', min: '1', value: '10' });
      const kindSel = h('select', { class: 'goal-kind' },
        ['material', 'recipe', 'flame', 'boss', 'other'].map((k) => h('option', { value: k }, k)));
      const submit = async () => {
        const name = nameIn.value.trim();
        if (!name) return;
        const r = await o.addServerGoal({ name, qty: Math.max(1, Math.floor(Number(qtyIn.value) || 1)), kind: kindSel.value });
        if (r && r.error) { state.goalError = r.error; rerender(); }
        else { state.goalFormOpen = false; state.goalError = ''; rerender(); }
      };
      addForm = h('div', { class: 'goal-form' }, nameIn, qtyIn, kindSel,
        h('button', { type: 'button', class: 'btn-mini goal-submit', onclick: submit }, 'Add'));
    }

    const list = goals.length
      ? h('ul', { class: 'needs server-goals' }, goals.map((g) => {
        const key = `server:${g.id}`;
        const open = state.expandedFarm.has(key);
        const curHave = g.kind === 'material' ? (have[g.name] || 0) : null;
        return h('li', {},
          h('div', { class: 'goal-row' },
            h('span', {}, curHave !== null ? `${curHave}/${g.qty} ${g.name}` : `${g.qty} × ${g.name}`),
            g.addedBy ? h('span', { class: 'dim small' }, `(${g.addedBy})`) : null,
            h('button', {
              type: 'button', class: 'btn-mini farm-inline', title: 'Show farm locations inline',
              onclick: () => { if (open) state.expandedFarm.delete(key); else state.expandedFarm.add(key); rerender(); },
            }, open ? '▾ hints' : '▸ hints'),
            h('a', { href: '#', class: 'farm', onclick: (e) => { e.preventDefault(); o.openMain('farming', { material: g.name }); } }, '▸ farm'),
            canWrite ? h('button', {
              type: 'button', class: 'btn-mini goal-remove', title: 'Remove group goal',
              onclick: () => o.removeServerGoal(g.id),
            }, '✕') : null),
          open ? renderFarmHintsBox(o, g.name) : null);
      }))
      : h('div', { class: 'dim small' }, 'No shared group goals yet.');

    return [header, addForm, state.goalError ? h('div', { class: 'small error' }, state.goalError) : null, list];
  },

  search(o) {
    const { h, clear } = globalThis.C33;
    const index = o.lib.buildIndex(o.data);
    const hits = h('div', { class: 'hits small' });
    const open = (hit) => o.openMain(KIND_TAB[hit.kind] || 'quests', hit.kind === 'unlock' || hit.kind === 'location' ? { material: hit.name } : { focus: hit.id });
    let pinnedList = [...(((o.progress && o.progress.recipes && o.progress.recipes.pinned) || []))];
    const togglePin = async (hit) => {
      if (!o.setProgress) return;
      const isPinned = pinnedList.some((p) => p.id === hit.id);
      pinnedList = isPinned ? pinnedList.filter((p) => p.id !== hit.id) : [...pinnedList, { id: hit.id, crafts: 1 }];
      fill();
      await o.setProgress({ recipes: { pinned: pinnedList } });
    };
    const fill = () => {
      const r = o.lib.search(index, state.q, 6);
      clear(hits).append(...r.map((x) => {
        const isPinned = x.kind === 'recipe' && pinnedList.some((p) => p.id === x.id);
        return h('div', { class: 'hit' },
          h('a', { href: '#', onclick: (e) => { e.preventDefault(); open(x); } }, x.name),
          ' ',
          h('span', { class: 'dim' }, x.kind),
          x.kind === 'recipe' && o.setProgress
            ? h('button', {
              type: 'button',
              class: `btn-mini pin-hit${isPinned ? ' pinned' : ''}`,
              title: isPinned ? 'Unpin recipe' : 'Pin recipe to Chasing',
              onclick: () => togglePin(x),
            }, isPinned ? '📌✓' : '📌')
            : null);
      }));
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
      return [h('div', { class: 'ph' }, scr === 'crafting' ? '⚒ Crafting: still needed' : '⬆ Upgrade plans'), needsList(o, 10, null, 'ctx') || h('div', { class: 'dim small' }, 'Nothing pinned.')];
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
  const opts = { ...o, _rerender: () => renderPanels(root, o) };
  clear(root);
  for (const id of opts.panels || []) {
    const fn = PANELS[id];
    if (!fn) continue;
    const content = fn(opts);
    if (!content) continue;
    root.append(h('section', { class: `panel panel-${id}`, 'data-panel': id }, content));
  }
  if (!root.children.length) root.append(h('div', { class: 'dim small' }, 'No panels turned on. Choose panels in setup.'));
}

function resetState() {
  state.q = '';
  state.expandedFarm.clear();
  state.bossSelection = '';
  state.revealSpoiler = false;
  state.goalFormOpen = false;
  state.goalError = '';
}

const api = { renderPanels, nextQuest, farmHintsFor, currentFlameLevel, resetState, PANELS };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).panels = api;
})();
