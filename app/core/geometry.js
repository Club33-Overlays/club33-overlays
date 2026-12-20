'use strict';
// Keeps the overlay reachable: if a saved position is (nearly) off every screen, bring it back.
const MIN_W = 260, MIN_H = 140, MARGIN = 24, VIS_W = 100, VIS_H = 40;
const DEFAULT = { width: 360, height: 420 };

function overlap(b, a) {
  const w = Math.min(b.x + b.width, a.x + a.width) - Math.max(b.x, a.x);
  const h = Math.min(b.y + b.height, a.y + a.height) - Math.max(b.y, a.y);
  return { w: Math.max(0, w), h: Math.max(0, h) };
}

function clampToDisplays(bounds, workAreas) {
  const primary = workAreas[0];
  const b = bounds && Number.isFinite(bounds.x) && Number.isFinite(bounds.y)
    ? { ...bounds } : { x: NaN, y: NaN, ...DEFAULT };
  b.width = Math.max(MIN_W, Math.round(b.width || DEFAULT.width));
  b.height = Math.max(MIN_H, Math.round(b.height || DEFAULT.height));
  const visible = Number.isFinite(b.x) && workAreas.some((a) => { const o = overlap(b, a); return o.w >= VIS_W && o.h >= VIS_H; });
  const area = (visible && workAreas.find((a) => { const o = overlap(b, a); return o.w >= VIS_W && o.h >= VIS_H; })) || primary;
  b.width = Math.min(b.width, area.width - 2 * MARGIN);
  b.height = Math.min(b.height, area.height - 2 * MARGIN);
  if (!visible) { b.x = area.x + area.width - b.width - MARGIN; b.y = area.y + MARGIN; }
  else {   // keep the whole window (and its drag bar) on that screen
    b.x = Math.min(Math.max(b.x, area.x), area.x + area.width - b.width);
    b.y = Math.min(Math.max(b.y, area.y), area.y + area.height - b.height);
  }
  return b;
}
module.exports = { clampToDisplays, MIN_W, MIN_H };
