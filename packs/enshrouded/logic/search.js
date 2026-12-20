(function () {
'use strict';
const KINDS = { quests: 'quest', recipes: 'recipe', items: 'item', locations: 'location', unlocks: 'unlock' };
function buildIndex(data) {
  const out = [];
  for (const [key, kind] of Object.entries(KINDS)) for (const x of data[key] || []) out.push({ kind, id: x.id, name: x.name, lc: String(x.name || '').toLowerCase() });
  return out;
}
// Prefix of the whole name > prefix of a word > substring; ties alphabetical.
function search(index, query, limit = 20) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const hits = [];
  for (const e of index) {
    const at = e.lc.indexOf(q);
    if (at < 0) continue;
    const score = at === 0 ? 3 : /[\s\-(']/.test(e.lc[at - 1]) ? 2 : 1;
    hits.push({ kind: e.kind, id: e.id, name: e.name, score });
  }
  hits.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return hits.slice(0, limit);
}
const api = { buildIndex, search };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), api);
})();
