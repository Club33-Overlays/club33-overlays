'use strict';
// Combat data for the character sheet, built from the crawled sites (facts only):
//   enemies.json  — every enemy's damage taken per damage type (enshrouded.tools enemy pages, 1.0)
//   damage.json   — the damage number the game shows on a weapon, per item level (wikily.gg weapon pages)
// The shown damage depends on the weapon (its level-55 value) and the item level through one curve shared by
// every weapon. The curve is pinned exactly at every level some published number fixes; in between it is
// interpolated and marked estimated.
// Usage: node tools/build_combat.js
const fs = require('fs');
const path = require('path');

const TYPES = ['Cutting', 'Piercing', 'Blunt', 'Poison', 'Fire', 'Ice', 'Shroud', 'Shock'];
const between = (s, a, b) => { const i = s.indexOf(a); if (i < 0) return null; const j = b ? s.indexOf(b, i + a.length) : -1; return s.slice(i + a.length, j < 0 ? undefined : j); };

function parseEnemy(page) {
  const t = page.text || '';
  const head = t.split('Faction')[0].split('/');
  const name = head[head.length - 1].trim();
  if (!name) return null;
  // The fields run together in the page text; each one ends where the next known field starts.
  const FIELDS = ['Regions', 'Early Access name', 'Boss', 'Behavior', 'XP multiplier', 'Health per extra player'];
  const upTo = (s) => { let end = s.length; for (const f of FIELDS) { const k = s.indexOf(f); if (k >= 0 && k < end) end = k; } return s.slice(0, end); };
  const fi = t.indexOf('Faction');
  const faction = fi < 0 ? '' : upTo(t.slice(fi + 'Faction'.length)).trim();
  const head2 = fi < 0 ? '' : t.slice(fi, t.indexOf('Damage taken') < 0 ? undefined : t.indexOf('Damage taken'));
  const boss = /BossYes/.test(head2.split('Health per extra player')[0]);
  const ri = t.indexOf('Regions');
  const regionsRaw = ri < 0 ? null : upTo(t.slice(ri + 'Regions'.length));
  const xp = (t.match(/XP multiplierx([\d.]+)/) || [])[1];
  const hpp = (t.match(/Health per extra player\+(\d+)%/) || [])[1];
  const taken = {};
  const dt = between(t, 'Damage taken', 'Drops') || between(t, 'Damage taken', null) || '';
  for (const ty of TYPES) { const m = dt.match(new RegExp(`${ty}(\\d+)%`)); if (m) taken[ty] = +m[1] / 100; }
  if (/immune/i.test(dt)) for (const ty of TYPES) if (new RegExp(`${ty}Immune`, 'i').test(dt)) taken[ty] = 0;
  return {
    id: page.path.split('/').pop(), name, faction, regions: regionsRaw ? regionsRaw.split(',').map((s) => s.trim()).filter(Boolean) : [],
    ...(boss ? { boss: true } : {}), xp: xp ? +xp : undefined, healthPerExtraPlayer: hpp ? +hpp / 100 : undefined, taken,
    url: `https://www.enshrouded.tools${page.path}`,
  };
}

const RAR = /^(Common|Uncommon|Rare|Epic|Legendary) /;
function parseWeaponPage(p) {
  const lines = (p.text || '').split('\n');
  const w = { type: (lines[0] || '').replace(RAR, ''), exact: {} };
  const atLine = lines.find((x) => x.startsWith('At item level'));
  const at = atLine ? atLine.replace('At item level', '').trim() : null;
  for (const tb of p.tables || []) {
    const d = Object.fromEntries(tb.filter((r) => r.length >= 2).map((r) => [r[0], r[1]]));
    const m = /^(\d+) to (\d+)$/.exec(d.Damage || '');
    if (m && at && /^\d+-\d+$/.test(at)) { const [a, b] = at.split('-').map(Number); w.from = [a, +m[1]]; w.to = [b, +m[2]]; }
    else if (/^\d+$/.test(d.Damage || '') && /^\d+$/.test(at || '')) w.exact[+at] = +d.Damage;
    for (const r of tb) if (r.length >= 4 && /^Level \d+$/.test(r[0])) { const mm = /Damage (\d+)/.exec(r[r.length - 1]); if (mm) w.exact[+r[0].split(' ')[1]] = +mm[1]; }
  }
  // "Versions" block lists the found (drop) range of a crafted weapon
  const v = /ITEM LEVEL\n(\d+)-(\d+)\nRarity\n[^\n]+\nValues\nDamage (\d+) to (\d+)/.exec(p.text || '');
  if (v && !w.to) { w.from = [+v[1], +v[3]]; w.to = [+v[2], +v[4]]; }
  // 1.0 layout: "Item level\n46; 1-55 (found)" plus "Damage 16 to 138" under Versions
  const f = /\nItem level\n\d+; (\d+)-(\d+) \(found\)/.exec(p.text || '');
  const r = /\nDamage (\d+) to (\d+)/.exec(p.text || '');
  if (f && r && !w.to) { w.from = [+f[1], +r[1]]; w.to = [+f[2], +r[2]]; }
  return w;
}

// Curve c(level) in [0,1] with shown damage = round(levelCap damage × c). Each published number narrows c at
// its level to an interval; every interval must stay non-empty.
function buildWeaponDamage(pages) {
  const weapons = {};
  for (const p of pages) { const w = parseWeaponPage(p); if (w.to || Object.keys(w.exact).length) weapons[p.path.split('/').pop()] = w; }
  // weapons without their own range borrow their type's, when the type has just one
  const typeTop = {};
  for (const w of Object.values(weapons)) if (w.to) (typeTop[w.type] = typeTop[w.type] || new Set()).add(w.to[1]);
  const iv = {};
  const narrow = (L, D, top) => { const a = (D - 0.5) / top, b = (D + 0.5) / top; const c = iv[L] || [0, 2]; iv[L] = [Math.max(c[0], a), Math.min(c[1], b)]; };
  for (const w of Object.values(weapons)) {
    const top = w.to ? w.to[1] : typeTop[w.type] && typeTop[w.type].size === 1 ? [...typeTop[w.type]][0] : null;
    if (!top) continue;
    if (w.to && w.to[0] === 55) { narrow(55, w.to[1], top); if (w.from && w.from[0] === 1) narrow(1, w.from[1], top); }
    for (const [L, D] of Object.entries(w.exact)) narrow(+L, D, top);
  }
  for (const [L, [a, b]] of Object.entries(iv)) if (a > b + 1e-9) throw new Error(`no single curve fits level ${L}`);
  const curve = Object.fromEntries(Object.entries(iv).map(([L, [a, b]]) => [L, +((a + b) / 2).toFixed(6)]));
  return { source: 'https://wikily.gg/enshrouded/weapons', verified: true, note: 'Shown damage = round(level-55 damage × curve[item level]); levels not pinned by a published number are interpolated.', curve, weapons };
}

function damageAt(table, top, level) {
  const known = Object.keys(table.curve).map(Number).sort((a, b) => a - b);
  if (table.curve[level] != null) return { value: Math.round(top * table.curve[level]), exact: true };
  const lo = known.filter((L) => L < level).pop(), hi = known.find((L) => L > level);
  if (lo == null || hi == null) return { value: Math.round(top * table.curve[lo ?? hi]), exact: false };
  const c = table.curve[lo] + ((table.curve[hi] - table.curve[lo]) * (level - lo)) / (hi - lo);
  return { value: Math.round(top * c), exact: false };
}

if (require.main === module) {
  const IN = path.join(__dirname, 'input');
  const OUT = path.join(__dirname, '..', 'packs', 'enshrouded', 'data');
  const en = JSON.parse(fs.readFileSync(path.join(IN, 'c33-enemies-pages.json'), 'utf8'));
  const enemies = en.pages.map(parseEnemy).filter(Boolean);
  fs.writeFileSync(path.join(OUT, 'enemies.json'), JSON.stringify({ source: en.source, verified: true, types: TYPES, enemies }));
  const wk = JSON.parse(fs.readFileSync(path.join(IN, 'c33-wikily-weapons.json'), 'utf8'));
  const dmg = buildWeaponDamage(wk.pages);
  fs.writeFileSync(path.join(OUT, 'damage.json'), JSON.stringify(dmg));
  console.log(`enemies.json: ${enemies.length}; damage.json: ${Object.keys(dmg.weapons).length} weapons, curve pinned at levels ${Object.keys(dmg.curve).join(', ')}`);
}
module.exports = { parseEnemy, parseWeaponPage, buildWeaponDamage, damageAt, TYPES };
