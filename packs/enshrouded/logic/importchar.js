(function () {
'use strict';
// Turns a parsed character save into a summary + a progress patch for the active profile.
// Pure: nothing is saved until the caller applies the patch (after the player presses Apply).
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const GEAR_POS = new Set([5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
const ARMOR_POS = new Set([5, 6, 7, 8, 9]);
const norm = (s) => String(s || '').toLowerCase().replace(/\s*\(attribute\)\s*$/, '').trim();
const getQuestSync = () => (typeof require === 'function' ? require('./questsync') : (globalThis.C33E || {}));

// know: { saveIdHex: { known, crafted } } (or flag integers: 1 known, 2 crafted, 4 seen)
function knowledgeMarks(know, data) {
  const k = (h) => { const v = know[h]; if (v === undefined || v === null) return null; return typeof v === 'number' ? { known: !!(v & 1), crafted: !!(v & 2) } : v; };
  const blocks = {};
  for (const b of data.blocks || []) if ((b.gameIds || []).some((h) => { const x = k(h); return x && x.known; })) blocks[b.id] = true;
  const idsByName = new Map();
  for (const [h, v] of Object.entries((data.gameids && data.gameids.items) || {})) { const n = norm(v[0]); if (!idsByName.has(n)) idsByName.set(n, []); idsByName.get(n).push(h); }
  const recipes = {};
  for (const r of data.recipes || []) {
    const ks = (idsByName.get(norm(r.name)) || []).map(k).filter(Boolean);
    if (ks.some((x) => x.crafted)) recipes[r.id] = 'crafted';
    else if (ks.some((x) => x.known)) recipes[r.id] = 'known';
  }
  const qs = getQuestSync();
  const quests = data.questids && qs.evaluateQuestCompletion
    ? qs.evaluateQuestCompletion(data.questids, { worldKnowledge: know }).quests
    : {};
  return { blocks, recipes, quests };
}

function planImport(parsed, data, progress, now = new Date(), opts = {}) {
  const p = progress || {};
  const skills = data.skills || [], items = data.items || [], recipes = data.recipes || [];

  // Skills: one node per rank (the planner counts bonuses per rank).
  const skillByName = new Map(skills.map((s) => [norm(s.name), s]));
  const nodes = [];
  let mapped = 0;
  for (const s of parsed.skills) {
    const app = skillByName.get(norm(s.name));
    if (app) mapped++;
    for (let r = 0; r < s.rank; r++) nodes.push(app ? { id: app.id } : { id: `tree-${s.id}`, name: s.name || `Skill ${s.id}`, detail: s.detail || '', bonuses: {} });
  }

  // Gear: real slots only (the 5 "look" slots are appearance).
  const itemByName = new Map(items.map((i) => [norm(i.name), i]));
  const custom = new Map((p.customItems || []).map((c) => [c.id, c]));
  const gearIds = [];
  const gear = parsed.equipped.filter((e) => GEAR_POS.has(e.pos));
  for (const e of gear) {
    let it = itemByName.get(norm(e.name));
    if (!it && ARMOR_POS.has(e.pos)) {
      const words = e.name.split(' ');
      for (let k = words.length - 1; k > 0 && !it; k--) it = itemByName.get(norm(`${words.slice(0, k).join(' ')} set`));
    }
    let id;
    if (it) id = it.id;
    else {
      id = `game-${e.id}`;
      custom.set(id, { id, name: e.name, slot: e.slot, stats: {}, note: e.level ? `Level ${e.level} when imported.` : '', fromGame: true });
    }
    if (!gearIds.includes(id)) gearIds.push(id);
  }

  // Carried items → have counts.
  const carried = {};
  for (const it of parsed.items) carried[it.name] = (carried[it.name] || 0) + it.count;
  const have = {};
  for (const name of p.importedHave || []) have[name] = 0;
  Object.assign(have, carried);
  const ingredientNames = new Set();
  for (const r of recipes) for (const i of r.ingredients || []) if (i && i.name) ingredientNames.add(i.name);
  for (const n of ingredientNames) {
    if (!/ OR /.test(n)) continue;
    const parts = n.split(/ OR /).map((x) => x.trim());
    const sum = parts.reduce((a, x) => a + (carried[x] || 0), 0);
    if (sum || (p.importedHave || []).includes(n)) have[n] = sum;
  }
  const importedHave = Object.keys(have).filter((k) => have[k] > 0);

  // Knowledge → building blocks found and recipes known. Old game marks are cleared, not merged.
  const marks = knowledgeMarks(parsed.knowledge || {}, data);
  const gameBlocks = {};
  for (const k of Object.keys(p.gameBlocks || {})) gameBlocks[k] = false;
  Object.assign(gameBlocks, marks.blocks);
  const gameRecipes = {};
  for (const k of Object.keys(p.gameRecipes || {})) gameRecipes[k] = null;
  Object.assign(gameRecipes, marks.recipes);
  const count = (o, v) => Object.values(o).filter((x) => x === v).length;
  const qs = getQuestSync();
  const questSync = data.questids && qs.evaluateQuestCompletion
    ? qs.evaluateQuestCompletion(data.questids, { worldKnowledge: opts.worldKnowledge || null, playerKnowledge: parsed.knowledge || {} })
    : { quests: {}, counts: { total: 0, world: 0, character: 0 } };
  const gameQuests = {};
  for (const k of Object.keys(p.gameQuests || {})) gameQuests[k] = null;
  Object.assign(gameQuests, questSync.quests);

  const build = {
    id: `fromgame-${now.getTime()}`, fromGame: true,
    name: `From game (${parsed.name}, ${MONTHS[now.getMonth()]} ${now.getDate()})`,
    nodes, gear: gearIds.map((id) => ({ id })),
  };
  const builds = [...(p.builds || []).filter((b) => b && !b.fromGame), build];

  return {
    summary: {
      name: parsed.name, level: parsed.level, xp: parsed.xp,
      skills: parsed.skills.length, skillPoints: nodes.length, mappedSkills: mapped,
      gear: gear.length, itemKinds: Object.keys(carried).length, itemCount: parsed.items.reduce((a, i) => a + i.count, 0),
      blocks: count(gameBlocks, true), recipesCrafted: count(gameRecipes, 'crafted'), recipesKnown: count(gameRecipes, 'known'), quests: questSync.counts.total,
      warnings: parsed.warnings || [],
    },
    patch: {
      character: { name: parsed.name, level: parsed.level, xp: parsed.xp, importedAt: now.toISOString(), equipped: parsed.equipped, items: parsed.items || [], skills: (parsed.skills || []).map((s) => ({ id: s.id, name: s.name, rank: s.rank })) },
      gameBlocks, gameRecipes, gameQuests,
      builds, activeBuildId: build.id,
      customItems: [...custom.values()],
      have, importedHave,
    },
  };
}

const api = { planImport, knowledgeMarks };
globalThis.C33E = Object.assign(globalThis.C33E || {}, api);
if (typeof module === 'object' && module.exports) module.exports = api;
})();
