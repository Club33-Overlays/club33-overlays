(function () {
'use strict';
// Where to get a piece of gear: fixed spots in the world, chests by region, enemies that drop it (and where they
// spawn), crafting. Returns text lines, map targets and regions to light up. Data: gear.json + world.json (enshrouded.tools).
const N = () => (typeof require === 'function' ? require('./navmap.js') : globalThis.C33E.navmap);

function whereToGet(item, data) {
  const nav = N();
  const world = (data && data.world) || { regions: [], places: [] };
  const idx = nav.indexPlaces(world);
  const lines = [], targets = [];
  let regions = [];
  const f = item.found;
  if (f && (f.count || (f.spots || []).length)) {
    lines.push(`${f.count === 1 ? 'One' : f.count || f.spots.length} placed in the world`);
    for (const s of f.spots || []) {
      const spot = nav.offsetFrom(idx, s.where);
      const label = `${item.name}: ${s.where}${s.note ? ` (${s.note})` : ''}`;
      if (spot) targets.push({ u: spot.u, v: spot.v, label });
    }
  }
  const c = item.chests;
  if (c && c.total) {
    regions = Object.entries(c.regions || {}).sort((a, b) => b[1] - a[1]);
    const kinds = ['gold', 'silver', 'wooden'].filter((k) => c[k]).map((k) => `${c[k]} ${k}`).join(', ');
    lines.push(`${c.total} chests can roll it${kinds ? ` (${kinds})` : ''}${regions.length ? `: ${regions.map(([r, n]) => `${r} ${n}`).join(', ')}` : ''}${c.hollowHalls ? `; ${c.hollowHalls} inside the Hollow Halls` : ''}`);
  }
  for (const d of item.droppedBy || []) {
    if (/fishing|bait/i.test(`${d.name} ${d.kind}`)) continue;
    const spawns = (world.regions || []).map((r) => ({ region: r.name, c: (r.creatures || []).find((x) => x.name === d.name) })).filter((x) => x.c)
      .sort((a, b) => b.c.spawns - a.c.spawns).slice(0, 4);
    lines.push(`Dropped by ${d.name}${/boss/i.test(d.kind || '') ? ' (Boss)' : ''}${spawns.length ? `: spawns in ${spawns.map((x) => `${x.region} (Lv ${x.c.levels})`).join(', ')}` : ''}`);
    for (const b of nav.bossTargets(idx, world)) if (b.boss === d.name) targets.push({ u: b.u, v: b.v, label: `${item.name}: ${b.label}` });
    if (!regions.length && spawns.length) regions = spawns.map((x) => [x.region, x.c.spawns]);
  }
  if (item.craft) {
    const m = (item.craft.materials || []).map(([n, q]) => `${n} x${q}`).join(', ');
    lines.push(`Crafted at the ${item.craft.at}${item.craft.needs ? ` (needs ${item.craft.needs})` : ''}${m ? `: ${m}` : ''}`);
  }
  if (!lines.length) lines.push('No source listed on enshrouded.tools.');
  return { lines, targets, regions };
}

const api = { whereToGet };
if (typeof module === 'object' && module.exports) module.exports = api;
else Object.assign((globalThis.C33E = globalThis.C33E || {}), { gearsource: api });
})();
