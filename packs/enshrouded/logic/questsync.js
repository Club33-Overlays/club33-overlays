(function () {
'use strict';
// Evaluates Enshrouded quest completion from world_knowledge and/or player_knowledge
// using the bundled numeric ID map (packs/enshrouded/data/questids.json).
// Pure: never mutates or erases manual quest checkoffs.

const HEX8 = /^[0-9a-f]{8}$/i;
const DIGITS = /^\d+$/;

function valueFromEntry(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v && typeof v === 'object') {
    if (typeof v.value === 'number' && Number.isFinite(v.value)) return v.value;
    return (v.known ? 1 : 0) | (v.crafted ? 2 : 0) | (v.seen ? 4 : 0);
  }
  return 0;
}

function parseKey(k, hexMode) {
  if (typeof k === 'number') return Number.isFinite(k) ? (k >>> 0) : null;
  const s = String(k || '').trim();
  if (!s) return null;
  if (s.startsWith('0x') || s.startsWith('0X')) return (parseInt(s.slice(2), 16) >>> 0);
  if (hexMode) return HEX8.test(s) ? (parseInt(s, 16) >>> 0) : null;
  if (/[a-f]/i.test(s) && HEX8.test(s)) return (parseInt(s, 16) >>> 0);
  if (DIGITS.test(s)) return (Number(s) >>> 0);
  return null;
}

function detectHexKeys(keys) {
  if (!keys.length) return false;
  let allHex8 = true, hasHexSignal = false;
  for (const k of keys) {
    const s = String(k);
    if (!HEX8.test(s)) { allHex8 = false; break; }
    if (/[a-f]/i.test(s) || s.startsWith('0')) hasHexSignal = true;
  }
  return allHex8 && hasHexSignal;
}

// Accepts: Map, Set, Array of numeric/hex IDs, or plain object { [hex8OrDec]: number | { known, crafted, seen, value? } }.
function normalizeKnowledge(input, opts = {}) {
  const out = new Map();
  if (!input) return out;
  if (input instanceof Map) {
    const keys = [...input.keys()].filter((k) => typeof k === 'string');
    const hexMode = opts.hexKeys !== undefined ? !!opts.hexKeys : detectHexKeys(keys);
    for (const [k, v] of input.entries()) {
      const id = parseKey(k, hexMode);
      if (id !== null) out.set(id, valueFromEntry(v));
    }
    return out;
  }
  if (input instanceof Set || Array.isArray(input)) {
    const arr = [...input];
    const strKeys = arr.filter((k) => typeof k === 'string');
    const hexMode = opts.hexKeys !== undefined ? !!opts.hexKeys : detectHexKeys(strKeys);
    for (const k of arr) {
      const id = parseKey(k, hexMode);
      if (id !== null) out.set(id, 1);
    }
    return out;
  }
  if (typeof input === 'object') {
    const keys = Object.keys(input);
    const hexMode = opts.hexKeys !== undefined ? !!opts.hexKeys : detectHexKeys(keys);
    for (const k of keys) {
      const id = parseKey(k, hexMode);
      if (id !== null) out.set(id, valueFromEntry(input[k]));
    }
  }
  return out;
}

function cmp(op, v, cv) {
  if (op === 'ne') return v !== cv;
  if (op === 'gt') return v > cv;
  if (op === 'ge') return v >= cv;
  if (op === 'lt') return v < cv;
  if (op === 'le') return v <= cv;
  return v === cv;
}

function maxValue(id, tables) {
  let max = null;
  for (const t of tables) {
    if (!t || !t.has(id)) continue;
    const v = t.get(id);
    if (v !== undefined && v !== null) max = max === null ? v : Math.max(max, v);
  }
  return max;
}

function evalQuery(id, tables, queries, depth = 0) {
  if (depth > 16) return null;
  const q = queries && (queries[id] || queries[String(id)]);
  if (!q || !Array.isArray(q.a)) return null;
  const res = q.a.map((act) => {
    let r;
    if (act.q !== undefined) r = evalQuery(act.q, tables, queries, depth + 1);
    else if (act.r) r = null;   // live world/NPC/altar runtime check: stays manual
    else {
      const v = maxValue(act.k, tables);
      r = cmp(act.op || 'eq', v || 0, act.v !== undefined ? act.v : 1);
    }
    if (act.inv && r !== null) r = !r;
    return r;
  });
  let out = null;
  if (q.t === 'AND') out = res.some((r) => r === false) ? false : (res.some((r) => r === null) ? null : true);
  else if (q.t === 'OR') out = res.some((r) => r === true) ? true : (res.some((r) => r === null) ? null : false);
  else if (q.t === 'XOR') out = res.some((r) => r === null) ? null : (res.filter(Boolean).length === 1);
  if (q.inv && out !== null) out = !out;
  return out;
}

function evaluateRule(rule, tables, queries) {
  if (!rule) return null;
  if (rule.q !== undefined) return evalQuery(rule.q, tables, queries, 0);
  if (rule.k !== undefined) {
    const v = maxValue(rule.k, tables);
    return cmp(rule.op || 'eq', v || 0, rule.v !== undefined ? rule.v : 1);
  }
  return null;
}

// Evaluates all mapped quests against optional worldKnowledge and/or playerKnowledge.
// Returns { quests: { [questId]: 'world' | 'character' }, counts: { total, world, character } }.
function evaluateQuestCompletion(questids, { worldKnowledge, playerKnowledge } = {}) {
  const quests = {};
  let world = 0, character = 0;
  if (!questids || !questids.quests) return { quests, counts: { total: 0, world: 0, character: 0 } };
  const wMap = normalizeKnowledge(worldKnowledge);
  const pMap = normalizeKnowledge(playerKnowledge);
  if (!wMap.size && !pMap.size) return { quests, counts: { total: 0, world: 0, character: 0 } };

  const queries = questids.queries || {};
  const combined = wMap.size ? [pMap, wMap] : [pMap];

  for (const [questId, entry] of Object.entries(questids.quests)) {
    const rules = entry && Array.isArray(entry.done) ? entry.done : [];
    const ids = entry && Array.isArray(entry.ids) ? entry.ids : [];

    const worldDone = wMap.size > 0 && rules.some((r) => evaluateRule(r, [wMap], queries) === true);
    if (worldDone) {
      quests[questId] = 'world';
      world++;
      continue;
    }

    if (pMap.size > 0) {
      const rewarded = ids.some((id) => pMap.has(id));
      const charDone = rewarded || rules.some((r) => evaluateRule(r, combined, queries) === true);
      if (charDone) {
        quests[questId] = 'character';
        character++;
      }
    }
  }
  return { quests, counts: { total: world + character, world, character } };
}

// Combines manual progress (never overwritten) with save/server auto-completion.
function effectiveQuestState(q, progress, server) {
  const p = ((progress && progress.quests) || {})[q.id] || {};
  const manualSteps = (q.steps || []).map((_, i) => !!(p.steps || [])[i]);
  const manualDone = !!p.done;
  const serverMark = server && server.marks && server.marks.quests && server.marks.quests[q.id];
  const gameMark = progress && progress.gameQuests && progress.gameQuests[q.id];

  if (manualDone) return { done: true, steps: manualSteps, source: 'manual' };
  if (serverMark) return { done: true, steps: (q.steps || []).map(() => true), source: 'world' };
  if (gameMark) return { done: true, steps: (q.steps || []).map(() => true), source: gameMark === 'world' ? 'world' : 'character' };
  return { done: false, steps: manualSteps, source: null };
}

const api = { normalizeKnowledge, evaluateRule, evaluateQuestCompletion, effectiveQuestState };
globalThis.C33E = Object.assign(globalThis.C33E || {}, api);
if (typeof module === 'object' && module.exports) module.exports = api;
})();
