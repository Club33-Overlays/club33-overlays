(function () {
'use strict';
// Small item icons for the Recipes (incl. Building blocks) and Gear tabs.
// Every icon starts as a built-in SVG drawn by slot / category (instant, offline, no layout shift).
// When the app's main process has a wiki thumbnail for the item (cached in userData/icon-cache), it is
// swapped in smoothly. Without the bridge (unit tests, plain pages) only the SVG fallbacks are shown.

// 24x24 line icons, stroke = currentColor.
const S = (body) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
const SVG = {
  dagger: S('<path d="M5 19l3-3"/><path d="M6.5 14.5l3 3"/><path d="M9 16L18.5 4.5 19.5 5.5 10 17z"/>'),
  daggers: S('<path d="M4 20l2.5-2.5"/><path d="M7 16L15.5 4.5"/><path d="M20 20l-2.5-2.5"/><path d="M17 16L8.5 4.5"/>'),
  sword: S('<path d="M5 19l3-3"/><path d="M6 15l3 3"/><path d="M8.5 16.5L19 4l1 1L9.5 17.5z"/>'),
  axe: S('<path d="M6 20L16 6"/><path d="M13 4c3 0 6 1.5 7 4-1.5 2.5-4 3.5-6.5 3L12 8z"/>'),
  hammer: S('<path d="M5 20L14 10"/><rect x="11" y="3" width="9" height="6" rx="1" transform="rotate(40 15.5 6)"/>'),
  mace: S('<path d="M5 20l8-8"/><circle cx="16" cy="8" r="4"/><path d="M16 2.5v1.5M16 12v1.5M10.5 8H12M20 8h1.5"/>'),
  bow: S('<path d="M7 3c7 3 7 15 0 18"/><path d="M7 3v18"/><path d="M4 12h15"/><path d="M16 9l3 3-3 3"/>'),
  staff: S('<path d="M12 21V9"/><circle cx="12" cy="5.5" r="3"/>'),
  wand: S('<path d="M5 20L16 8"/><path d="M18 3v3M18 9v0M15.5 4.5l1 1M20.5 4.5l-1 1M21 7h-1.5"/>'),
  shield: S('<path d="M12 3l7 2.5v5.5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V5.5z"/>'),
  helmet: S('<path d="M5 14a7 7 0 0 1 14 0v4H5z"/><path d="M12 7v11"/><path d="M5 14h14"/>'),
  chest: S('<path d="M8 4L4 6l1.5 4L8 9v11h8V9l2.5 1L20 6l-4-2c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4z"/>'),
  gloves: S('<path d="M7 21v-6l-2-3a1.4 1.4 0 0 1 2-2l1.5 1.5V5.5a1.3 1.3 0 0 1 2.6 0V10m0-5.5a1.3 1.3 0 0 1 2.6 0V10m0-4a1.3 1.3 0 0 1 2.6 0V15c0 3.5-1.5 6-4 6H7"/>'),
  legs: S('<path d="M7 3h10l-.5 18h-3.5L12 11l-1 10H7.5z"/>'),
  boots: S('<path d="M8 3h5v10l5 3c1 .6 1.5 1.5 1.5 3H6.5L7 9z"/>'),
  ring: S('<circle cx="12" cy="14" r="6"/><path d="M9.5 5.5L12 3l2.5 2.5L12 8z"/>'),
  armorset: S('<path d="M8 3L4 5l1.5 4L8 8v6h8V8l2.5 1L20 5l-4-2c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z"/><path d="M8 16l-.5 5H11l1-3 1 3h3.5L16 16"/>'),
  armor: S('<path d="M8 4L4 6l1.5 4L8 9v11h8V9l2.5 1L20 6l-4-2c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4z"/><path d="M12 11v5"/>'),
  ammo: S('<path d="M4 20L17 7"/><path d="M14 4h6v6"/><path d="M4 20l1-4 3 3z"/>'),
  spell: S('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'),
  backpack: S('<rect x="5" y="7" width="14" height="14" rx="3"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/><path d="M8 13h8v4H8z"/>'),
  glider: S('<path d="M3 12c3-6 15-6 18 0-3-1.5-6-1.5-9 0-3-1.5-6-1.5-9 0z"/><path d="M6 12l6 8 6-8"/>'),
  hook: S('<path d="M12 3v9a4 4 0 0 0 8 0"/><circle cx="12" cy="3" r="0.5"/><path d="M9 6h6"/>'),
  weapon: S('<path d="M5 19l3-3"/><path d="M6 15l3 3"/><path d="M8.5 16.5L19 4l1 1L9.5 17.5z"/>'),
  food: S('<path d="M4 12h16a8 8 0 0 1-16 0z"/><path d="M9 8c0-1.5 1-1.5 1-3M13 8c0-1.5 1-1.5 1-3"/>'),
  drink: S('<path d="M8 3h8l-1 18H9z"/><path d="M8.5 9h7"/>'),
  potion: S('<path d="M10 3h4v4l4 8a4 4 0 0 1-3.6 6H9.6A4 4 0 0 1 6 15l4-8z"/><path d="M8 14h8"/>'),
  plant: S('<path d="M12 21v-8"/><path d="M12 13C12 8 8 6 4 6c0 4 3 7 8 7z"/><path d="M12 11c0-4 3-6 8-6 0 4-3 6-8 6z"/>'),
  dust: S('<path d="M6 20h12l-2-7H8z"/><circle cx="9" cy="9" r="1"/><circle cx="13" cy="6" r="1.2"/><circle cx="16" cy="10" r="0.9"/>'),
  bars: S('<path d="M3 17l2-4h9l-2 4z"/><path d="M14 13l2-4h5l-2 4z"/><path d="M8 11l2-4h9"/>'),
  fabric: S('<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M4 9h16M4 15h16M9 5v14M15 5v14"/>'),
  station: S('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'),
  storage: S('<rect x="4" y="6" width="16" height="13" rx="1"/><path d="M4 10h16"/><path d="M10 13h4"/>'),
  bed: S('<path d="M3 18V8"/><path d="M3 12h18v6"/><path d="M21 14H3"/><circle cx="7" cy="10" r="1.5"/>'),
  tool: S('<path d="M14.5 4.5a4 4 0 0 0-4.9 5L4 15.1 8.9 20l5.6-5.6a4 4 0 0 0 5-4.9l-2.6 2.6-2.5-.5-.5-2.5z"/>'),
  traversal: S('<path d="M12 3l7 4v5c0 4-3 7-7 9-4-2-7-5-7-9V7z"/><path d="M9 12l3-3 3 3M12 9v6"/>'),
  block: S('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'),
  roof: S('<path d="M3 13L12 5l9 8"/><path d="M6 13v6h12v-6"/><path d="M8 9.5l8 0"/>'),
  overgrowth: S('<path d="M5 20c0-8 5-14 14-15 0 9-5 15-14 15z"/><path d="M5 20c3-5 7-9 11-11"/>'),
  material: S('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'),
  item: S('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><circle cx="12" cy="12" r="2"/>'),
};

const has = (s, re) => re.test(String(s || '').toLowerCase());

// Gear: by equipment slot, then by words in the name.
function gearIcon(item) {
  const slot = String((item && item.slot) || '').toLowerCase();
  const name = String((item && item.name) || '').toLowerCase();
  if (/dagger/.test(slot)) return 'daggers';
  if (/bow/.test(slot)) return 'bow';
  if (/staff/.test(slot)) return 'staff';
  if (/wand/.test(slot)) return 'wand';
  if (/sword/.test(slot)) return 'sword';
  if (/axe/.test(slot)) return 'axe';
  if (/hammer/.test(slot)) return 'hammer';
  if (/club|mace/.test(slot)) return 'mace';
  if (/shield/.test(slot)) return /armor/.test(slot) ? 'armor' : 'shield';
  if (/helmet|head|hood/.test(slot)) return 'helmet';
  if (/chest/.test(slot)) return 'chest';
  if (/glove|hand/.test(slot)) return 'gloves';
  if (/trouser|leg|pants/.test(slot)) return 'legs';
  if (/boot|feet|shoe/.test(slot)) return 'boots';
  if (/ring/.test(slot)) return 'ring';
  if (/armor set|set/.test(slot)) return 'armorset';
  if (/ammo|arrow/.test(slot)) return 'ammo';
  if (/spell/.test(slot)) return 'spell';
  if (/backpack/.test(slot)) return 'backpack';
  if (/glider/.test(slot)) return 'glider';
  if (/armor/.test(slot)) return 'armor';
  if (/shield/.test(name)) return 'shield';
  if (/helmet|hood/.test(name)) return 'helmet';
  if (/ring/.test(name)) return 'ring';
  if (/dagger/.test(name)) return 'daggers';
  if (/bow/.test(name)) return 'bow';
  if (/staff/.test(name)) return 'staff';
  if (/wand/.test(name)) return 'wand';
  if (/sword|blade/.test(name)) return 'sword';
  if (/axe/.test(name)) return 'axe';
  if (/hammer/.test(name)) return 'hammer';
  if (/mace|club/.test(name)) return 'mace';
  if (/backpack/.test(name)) return 'backpack';
  if (/glider/.test(name)) return 'glider';
  if (/arrow/.test(name)) return 'ammo';
  if (/set/.test(name)) return 'armorset';
  if (/weapon/.test(slot)) return 'weapon';
  return 'item';
}

// Recipes: by category, refined by the item name (food vs drink, bars, dust, fabric...).
function recipeIcon(r) {
  const cat = String((r && r.category) || '').toLowerCase();
  const name = String((r && r.name) || '').toLowerCase();
  const station = String((r && r.station) || '').toLowerCase();
  if (/glider|grappling/.test(name)) return /grappling/.test(name) ? 'hook' : 'glider';
  if (/backpack/.test(name)) return 'backpack';
  if (cat === 'traversal') return 'traversal';
  if (/potion/.test(name)) return 'potion';
  if (/tea|milk|coffee/.test(name)) return 'drink';
  if (/ bars$/.test(name)) return 'bars';
  if (/dust|powder/.test(name)) return 'dust';
  if (/fabric|linen|wool|padding|leather/.test(name)) return 'fabric';
  if (/seedling/.test(name)) return 'plant';
  if (/chest/.test(name)) return 'storage';
  if (/bed|mattress/.test(name)) return 'bed';
  if (cat === 'food') return 'food';
  if (cat === 'farming') return 'plant';
  if (cat === 'stations' || cat === 'station parts') return 'station';
  if (cat === 'storage') return 'storage';
  if (cat === 'spells') return 'spell';
  if (cat === 'consumables') return 'potion';
  if (cat === 'tools') return 'tool';
  if (cat === 'building') return 'block';
  if (cat === 'materials') return /kitchen|oven|cooking/.test(station) ? 'food' : 'material';
  return 'item';
}

function blockIcon(b) {
  const t = String((b && b.type) || '').toLowerCase();
  if (t === 'roof') return 'roof';
  if (t === 'overgrowth') return 'overgrowth';
  return 'block';
}

function fallbackKey(kind, entry) {
  if (kind === 'gear') return gearIcon(entry);
  if (kind === 'block') return blockIcon(entry);
  return recipeIcon(entry);
}

const keyOf = (kind, name) => `${kind}:${String(name || '').replace(/\s+/g, ' ').trim().toLowerCase()}`;
const SAFE_DATA = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;

const known = new Map();     // key -> data URL or null (asked already)
const waiting = new Map();   // key -> Set of elements
let queue = new Map();       // key -> { name, kind }
let timer = null;

function bridge() {
  const b = (typeof window !== 'undefined' && window.c33) || null;
  return b && typeof b.icons === 'function' ? b : null;
}

function swap(el, url) {
  if (!url || !SAFE_DATA.test(url)) return;
  const img = document.createElement('img');
  img.alt = '';
  img.draggable = false;
  img.addEventListener('load', () => { img.classList.add('loaded'); el.classList.add('has-img'); });
  img.addEventListener('error', () => img.remove());
  img.src = url;
  el.querySelectorAll('img').forEach((x) => x.remove());
  el.append(img);
  el.dataset.iconSource = 'wiki';
}

function flush() {
  timer = null;
  const b = bridge();
  const batch = [...queue.values()];
  queue = new Map();
  if (!b || !batch.length) { waiting.clear(); return; }
  Promise.resolve().then(() => b.icons(batch)).then((res) => {
    for (const { name, kind } of batch) {
      const key = keyOf(kind, name);
      const url = res && typeof res[key] === 'string' ? res[key] : null;
      if (url) known.set(key, url);   // misses aren't remembered here: the main process caches them with a TTL
      const els = waiting.get(key); waiting.delete(key);
      if (url && els) for (const el of els) swap(el, url);
    }
  }).catch(() => { for (const { name, kind } of batch) waiting.delete(keyOf(kind, name)); });
}

// icon(kind, entry) -> <span class="item-icon"> with the SVG fallback, upgraded to the wiki thumbnail when available.
function icon(kind, entry) {
  const e = typeof entry === 'string' ? { name: entry } : (entry || {});
  const name = String(e.name || '');
  const k = ['recipe', 'block', 'gear'].includes(kind) ? kind : 'recipe';
  const fb = fallbackKey(k, e);
  const span = document.createElement('span');
  span.className = 'item-icon';
  span.dataset.iconKind = k;
  span.dataset.iconFallback = fb;
  span.dataset.iconSource = 'fallback';
  span.title = name;
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = SVG[fb] || SVG.item;
  if (!name) return span;
  const key = keyOf(k, name);
  if (known.get(key)) { setTimeout(() => swap(span, known.get(key)), 0); return span; }
  const b = bridge();
  if (!b) return span;
  if (!waiting.has(key)) waiting.set(key, new Set());
  waiting.get(key).add(span);
  queue.set(key, { name, kind: k });
  if (!timer) timer = setTimeout(flush, 40);
  return span;
}

const api = { icon, fallbackKey, gearIcon, recipeIcon, blockIcon, keyOf, SVG_KEYS: Object.keys(SVG) };
if (typeof module === 'object' && module.exports) module.exports = api;
else (globalThis.C33Tools = globalThis.C33Tools || {}).icons = api;
})();
