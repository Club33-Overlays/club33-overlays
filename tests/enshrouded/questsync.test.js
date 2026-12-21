import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import zlib from 'node:zlib';

const quests = require('../../packs/enshrouded/data/quests.json');
const questids = require('../../packs/enshrouded/data/questids.json');
const { normalizeKnowledge, evaluateRule, evaluateQuestCompletion, effectiveQuestState } = require('../../packs/enshrouded/logic/questsync.js');
const { knowledgeMarks, planImport } = require('../../packs/enshrouded/logic/importchar.js');
const { readWorldSave } = require('../../app/core/worldsave.js');
const questsUi = require('../../packs/enshrouded/ui/quests.js');
const panelsUi = require('../../packs/enshrouded/ui/panels.js');

const zstd = (f) => new Uint8Array(zlib.zstdDecompressSync(f));
const SAMPLE_WORLD = '/workspace/club33-overlays/sample-save/world0.ksd';
const EXPECTED_WORLD_QUESTS = [
  'animal-farming',
  'bring-back-the-pure-souls',
  'clear-the-elixir-well',
  'crucible-needed-for-a-smelter',
  'find-the-sleeping-survivor',
  'finding-a-garden-gnome',
  'finding-and-using-a-gem-forge',
  'flame-altar-and-base-improvements',
  'know-your-crops',
  'reach-the-capital-pikemeads-reach',
  'reclaim-the-wilderness',
  'ringing-in-the-new-year',
  'table-saw-for-the-carpenter',
  'the-alchemists-mortar',
  'the-hunters-hand-spindle',
  'tracing-the-footsteps',
  'we-the-only-ones',
];

describe('questids.json bundled numeric map', () => {
  // 11 base-building tutorial quests came later from enshrouded.tools; they have no save mapping and are ticked by hand.
  const TUTORIAL = ['collector-needs-shelter', 'bard-needs-shelter', 'spend-a-skill-point', 'barber-needs-shelter', 'alchemist-needs-shelter', 'building-shelter',
    'carpenter-needs-shelter', 'farmer-needs-shelter', 'making-a-home', 'hunter-needs-shelter', 'use-fast-travel'];
  it('maps every one of the 159 save-tracked quests in quests.json with valid numeric IDs', () => {
    expect(questids.schema).toBe(1);
    expect(quests).toHaveLength(170);
    expect(Object.keys(questids.quests)).toHaveLength(159);
    for (const q of quests.filter((x) => !TUTORIAL.includes(x.id))) {
      const entry = questids.quests[q.id];
      expect(entry, `missing mapping for ${q.id}`).toBeTruthy();
      expect(Array.isArray(entry.ids) && entry.ids.length > 0, `empty ids for ${q.id}`).toBe(true);
      for (const id of entry.ids) expect(Number.isInteger(id) && id > 0).toBe(true);
      for (const rule of entry.done || []) {
        expect(rule.q !== undefined || rule.k !== undefined).toBe(true);
        if (rule.q !== undefined) expect(questids.queries[String(rule.q)], `missing query ${rule.q}`).toBeTruthy();
      }
    }
  });

  it('contains zero game strings or descriptions (strictly numeric IDs and compact operators)', () => {
    const allowedStrings = new Set(['AND', 'OR', 'XOR', 'eq', 'ne', 'gt', 'ge', 'lt', 'le']);
    const allowedQuestKeys = new Set(quests.map((q) => q.id));
    const walk = (val, path = '') => {
      if (typeof val === 'string') {
        expect(allowedStrings.has(val), `unexpected string "${val}" at ${path}`).toBe(true);
      } else if (Array.isArray(val)) {
        val.forEach((v, i) => walk(v, `${path}[${i}]`));
      } else if (val && typeof val === 'object') {
        for (const [k, v] of Object.entries(val)) {
          if (path === 'quests') expect(allowedQuestKeys.has(k), `unknown quest key ${k}`).toBe(true);
          else if (path === 'queries') expect(/^\d+$/.test(k), `non-numeric query key ${k}`).toBe(true);
          else expect(['schema', 'quests', 'queries', 'ids', 'done', 't', 'a', 'inv', 'q', 'k', 'r', 'op', 'v'].includes(k), `unexpected key ${k} at ${path}`).toBe(true);
          walk(v, path ? `${path}.${k}` : k);
        }
      }
    };
    walk(questids);
  });
});

describe('questsync evaluator', () => {
  const miniMap = {
    schema: 1,
    quests: {
      'direct-k': { ids: [1001], done: [{ k: 2001 }] },
      'count-k': { ids: [1002], done: [{ k: 2002, op: 'gt', v: 24 }] },
      'and-q': { ids: [1003], done: [{ q: 3001 }] },
      'or-q': { ids: [1004], done: [{ q: 3002 }] },
      'live-only': { ids: [1005], done: [{ q: 3003 }] },
      'flag-2': { ids: [1006], done: [{ k: 2006, v: 2 }] },
    },
    queries: {
      '3001': { t: 'AND', a: [{ k: 2010 }, { k: 2011 }] },
      '3002': { t: 'OR', a: [{ k: 2020 }, { q: 3001 }] },
      '3003': { t: 'AND', a: [{ r: 1 }, { k: 2030 }] },
    },
  };

  it('evaluates direct knowledge IDs, comparison operators, and AND/OR nested Extern queries', () => {
    const t = normalizeKnowledge({ '2001': 1, '2002': 25, '2010': 1, '2011': 1, '2006': 2 });
    expect(evaluateRule(miniMap.quests['direct-k'].done[0], [t], miniMap.queries)).toBe(true);
    expect(evaluateRule(miniMap.quests['count-k'].done[0], [t], miniMap.queries)).toBe(true);
    expect(evaluateRule(miniMap.quests['and-q'].done[0], [t], miniMap.queries)).toBe(true);
    expect(evaluateRule(miniMap.quests['or-q'].done[0], [t], miniMap.queries)).toBe(true);
    expect(evaluateRule(miniMap.quests['flag-2'].done[0], [t], miniMap.queries)).toBe(true);

    const tBelow = normalizeKnowledge({ '2002': 24, '2010': 1 });
    expect(evaluateRule(miniMap.quests['count-k'].done[0], [tBelow], miniMap.queries)).toBe(false);
    expect(evaluateRule(miniMap.quests['and-q'].done[0], [tBelow], miniMap.queries)).toBe(false);
    expect(evaluateRule(miniMap.quests['or-q'].done[0], [tBelow], miniMap.queries)).toBe(false);
  });

  it('keeps live-check / runtime queries unknown (false/null) unless rewarded in playerKnowledge', () => {
    const worldOnly = evaluateQuestCompletion(miniMap, { worldKnowledge: [2030] });
    expect(worldOnly.quests['live-only']).toBeUndefined();

    // Rewarded entryId in playerKnowledge overrides runtime/false step condition
    const withReward = evaluateQuestCompletion(miniMap, {
      worldKnowledge: [2030],
      playerKnowledge: [1005],
    });
    expect(withReward.quests['live-only']).toBe('character');
    expect(withReward.counts).toEqual({ total: 1, world: 0, character: 1 });
  });

  it('distinguishes world (server-wide) vs character (per-character) completion and evaluates world U player', () => {
    const res = evaluateQuestCompletion(miniMap, {
      worldKnowledge: { '2001': 1, '2010': 1 },
      playerKnowledge: { '2011': 1 },
    });
    expect(res.quests['direct-k']).toBe('world');
    expect(res.quests['and-q']).toBe('character');
    expect(res.quests['or-q']).toBe('character');
    expect(res.counts).toEqual({ total: 3, world: 1, character: 2 });
  });

  it('accepts hex-keyed parseKnowledge objects and preserves manual checkoffs', () => {
    const hexId = (1005 >>> 0).toString(16).padStart(8, '0');
    const res = evaluateQuestCompletion(miniMap, {
      playerKnowledge: { [hexId]: { known: true, crafted: false, seen: false, value: 1 } },
    });
    expect(res.quests['live-only']).toBe('character');

    const q = { id: 'manual-quest', steps: ['Step 1', 'Step 2'] };
    const progress = { quests: { 'manual-quest': { done: true, steps: [true, true] } }, gameQuests: {} };
    expect(effectiveQuestState(q, progress, null)).toEqual({ done: true, steps: [true, true], source: 'manual' });
    expect(questsUi.questProgress(progress, q, null)).toEqual({ done: true, steps: [true, true], source: 'manual' });

    // planImport never touches progress.quests (manual checkoffs stay intact)
    const parsed = { name: 'Tester', level: 10, xp: 500, skills: [], equipped: [], items: [], warnings: [], knowledge: { [hexId]: { known: true, crafted: false, seen: false, value: 1 } } };
    const plan = planImport(parsed, { skills: [], items: [], recipes: [], blocks: [], gameids: {}, questids: miniMap }, progress, new Date('2026-12-20T00:00:00Z'));
    expect(plan.patch.quests).toBeUndefined();
    expect(plan.patch.gameQuests['live-only']).toBe('character');
    expect(plan.summary.quests).toBe(1);
  });

  it('nextQuest skips quests auto-checked on the server or from character save', () => {
    const mainQuests = quests.filter((q) => q.main).sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9));
    const first = mainQuests[0];
    const second = mainQuests[1];
    const nq0 = panelsUi.nextQuest({ quests }, {}, null);
    expect(nq0.q.id).toBe(first.id);

    const nqServer = panelsUi.nextQuest({ quests }, {}, { marks: { quests: { [first.id]: 'world' } } });
    expect(nqServer.q.id).toBe(second.id);

    const nqChar = panelsUi.nextQuest({ quests }, { gameQuests: { [first.id]: 'character' } }, null);
    expect(nqChar.q.id).toBe(second.id);
  });
});

describe('live Club 33 world0.ksd verification', () => {
  it.skipIf(!fs.existsSync(SAMPLE_WORLD))('detects the exact 17 server-wide completed quests in sample-save/world0.ksd', () => {
    const world = readWorldSave(fs.readFileSync(SAMPLE_WORLD), zstd);
    expect(Object.keys(world.knowledge)).toHaveLength(902);

    const res = evaluateQuestCompletion(questids, { worldKnowledge: world.knowledge });
    expect(res.counts.world).toBe(17);
    expect(res.counts.character).toBe(0);
    expect(Object.keys(res.quests).sort()).toEqual(EXPECTED_WORLD_QUESTS);

    const marks = knowledgeMarks(world.knowledge, { blocks: [], recipes: [], gameids: {}, questids });
    expect(Object.keys(marks.quests).sort()).toEqual(EXPECTED_WORLD_QUESTS);
  });
});
