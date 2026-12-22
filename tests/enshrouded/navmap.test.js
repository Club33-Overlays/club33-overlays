import { describe, it, expect } from 'vitest';
const nav = require('../../packs/enshrouded/logic/navmap.js');

const world = { regions: [{ name: 'Springlands', places: ['Rookmore'], bosses: [{ name: 'Direwolf', where: ['140 m east of Ancient Vault (Farmer)'] }] }],
  places: [
    { id: 'rookmore', name: 'Rookmore', region: 'Springlands', u: 0.33412, v: 0.8334 },
    { id: 'ancient-vault-farmer', name: 'Ancient Vault (Farmer)', region: 'Springlands', u: 0.3, v: 0.8 },
    { id: 'far-away-fray-tavern', name: '"Far Away Fray" Tavern', region: 'Springlands', u: 0.36, v: 0.82 }] };

describe('navmap: map coordinates', () => {
  it('the world is 10,240 m square; map u runs east, v runs south', () => {
    expect(nav.WORLD).toBe(10240);
    expect(nav.toWorld({ u: 0.5, v: 0.25 })).toEqual({ x: 5120, z: 7680 });
    expect(nav.toMap({ x: 5120, z: 7680 })).toEqual({ u: 0.5, v: 0.25 });
  });
  it('names a 1 km grid square, letters west to east and numbers north to south', () => {
    expect(nav.gridRef({ u: 0.33412, v: 0.8334 })).toBe('D9');
    expect(nav.gridRef({ u: 0, v: 0 })).toBe('A1');
    expect(nav.gridRef({ u: 0.9999, v: 0.9999 })).toBe('J10');
  });
  it('finds a place by name, ignoring quotes, dashes and "the"', () => {
    const idx = nav.indexPlaces(world);
    expect(nav.placeAt(idx, 'Ancient Vault — Farmer')).toMatchObject({ u: 0.3, v: 0.8 });
    expect(nav.placeAt(idx, 'Far Away Fray Tavern').id).toBe('far-away-fray-tavern');
    expect(nav.placeAt(idx, 'Nowhere')).toBeNull();
  });
  it('turns "140 m east of X" into a spot 140 m east of X', () => {
    const idx = nav.indexPlaces(world);
    const p = nav.offsetFrom(idx, '140 m east of Ancient Vault (Farmer)');
    expect(p.u).toBeCloseTo(0.3 + 140 / 10240, 6);
    expect(p.v).toBeCloseTo(0.8, 6);
    const nw = nav.offsetFrom(idx, 'about 100 m north-west of Rookmore');
    expect(nw.u).toBeLessThan(0.33412); expect(nw.v).toBeLessThan(0.8334);
    expect(nav.offsetFrom(idx, 'At Rookmore')).toMatchObject({ u: 0.33412, v: 0.8334 });
  });
  it('places a quest step by its place, else by its first distance note, and says which', () => {
    const idx = nav.indexPlaces(world);
    expect(nav.stepSpot(idx, { title: 'Go', at: '"Far Away Fray" Tavern', near: [{ m: 90, dir: 'W', of: 'Brittlebush' }] })).toMatchObject({ u: 0.36, v: 0.82, how: 'place' });
    const s = nav.stepSpot(idx, { title: 'Go', at: 'Hidden Attic', near: [{ m: 100, dir: 'S', of: 'Rookmore' }] });
    expect(s.how).toBe('distance');
    expect(s.v).toBeCloseTo(0.8334 + 100 / 10240, 6);
    expect(nav.stepSpot(idx, { title: 'Talk' })).toBeNull();
  });
  it('a survivor points to the first step of their rescue quest that has a spot', () => {
    const quests = [{ id: 'q', name: 'Find the Sleeping Survivor', steps: [{ title: 'Travel', at: 'Rookmore' }] }];
    const t = nav.survivorTarget(nav.indexPlaces(world), { name: 'Oswald Anders', rescueQuest: 'Find the Sleeping Survivor' }, quests);
    expect(t).toMatchObject({ label: 'Oswald Anders: start of Find the Sleeping Survivor', u: 0.33412, v: 0.8334 });
  });
  it('bearing and distance: north is 0°, east 90°, metres from map units', () => {
    const a = { u: 0.5, v: 0.5 };
    expect(nav.bearing(a, { u: 0.5, v: 0.4 })).toBeCloseTo(0, 6);
    expect(nav.bearing(a, { u: 0.6, v: 0.5 })).toBeCloseTo(90, 6);
    expect(nav.bearing(a, { u: 0.5, v: 0.6 })).toBeCloseTo(180, 6);
    expect(nav.distance(a, { u: 0.6, v: 0.5 })).toBeCloseTo(1024, 3);
    expect(nav.compass(44)).toBe('NE'); expect(nav.compass(359)).toBe('N'); expect(nav.compass(225)).toBe('SW');
  });
  it('nearest of several spots (for items that drop in several places)', () => {
    const me = { u: 0.3, v: 0.8 };
    expect(nav.nearest(me, [{ u: 0.9, v: 0.9, label: 'far' }, { u: 0.31, v: 0.8, label: 'near' }]).label).toBe('near');
  });
});

describe('typed coordinates and shared spots', () => {
  const N = require('../../packs/enshrouded/logic/navmap.js');
  it('reads coordinates the way the overlay shows them, or two plain numbers', () => {
    expect(N.parseCoords('X 5,120 · Z 2,560')).toEqual({ u: 0.5, v: 0.75 });
    expect(N.parseCoords('5120, 2560')).toEqual({ u: 0.5, v: 0.75 });
    expect(N.parseCoords('5120 2560')).toEqual({ u: 0.5, v: 0.75 });
    expect(N.parseCoords('5,120, 2,560')).toEqual({ u: 0.5, v: 0.75 });
    expect(N.parseCoords('hello')).toBeNull();
    expect(N.parseCoords('99999, 10')).toBeNull();
  });
  it('shows a position as X and Z in metres with its grid square', () => {
    expect(N.coordsText({ u: 0.5, v: 0.75 })).toBe('X 5,120 · Z 2,560 · F8');
  });
  it('gives places with no known spot the one players shared, marked as theirs', () => {
    const w = { regions: [], places: [{ id: 'a', name: 'A', u: 0.1, v: 0.1 }, { id: 'b', name: 'B' }] };
    const out = N.withSpots(w, { a: { u: 0.9, v: 0.9, by: 'Zac' }, b: { u: 0.3, v: 0.4, by: 'Zac', at: 't' } });
    expect(out.places[0]).toEqual(w.places[0]);              // known spots are not replaced
    expect(out.places[1]).toMatchObject({ u: 0.3, v: 0.4, shared: { by: 'Zac', at: 't' } });
    expect(w.places[1].u).toBeUndefined();                   // the data itself is not changed
  });
});

describe('a picture of the game map, lined up by two places', () => {
  const N = require('../../packs/enshrouded/logic/navmap.js');
  it('works out where the picture sits on the map (0–1000 map units)', () => {
    // picture 2000 px wide covering the whole map: place A at px (200, 400) is u .1 v .2, place B at px (1600, 1800) is u .8 v .9
    const f = N.pictureFrame({ a: { px: 200, py: 400, u: 0.1, v: 0.2 }, b: { px: 1600, py: 1800, u: 0.8, v: 0.9 } }, 2000, 2000);
    expect(f).toEqual({ x: 0, y: 0, width: 1000, height: 1000 });
  });
  it('refuses two points on the same line or the same place', () => {
    expect(N.pictureFrame({ a: { px: 1, py: 1, u: 0.1, v: 0.1 }, b: { px: 1, py: 50, u: 0.5, v: 0.5 } }, 100, 100)).toBeNull();
    expect(N.pictureFrame(null, 100, 100)).toBeNull();
  });
});
