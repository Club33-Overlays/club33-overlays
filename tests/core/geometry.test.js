import { describe, it, expect } from 'vitest';
const { clampToDisplays } = require('../../app/core/geometry.js');
const primary = { x: 0, y: 0, width: 1920, height: 1040 };
const second = { x: 1920, y: 0, width: 1920, height: 1040 };

describe('clampToDisplays', () => {
  it('moves a fully off-screen window to the primary top-right with 24px margin', () => {
    const b = clampToDisplays({ x: 5000, y: 300, width: 400, height: 300 }, [primary]);
    expect(b).toEqual({ x: 1920 - 400 - 24, y: 24, width: 400, height: 300 });
  });
  it('leaves a window with at least 100x40 visible alone', () => {
    const b = { x: 1800, y: 100, width: 400, height: 300 }; // 120px visible
    expect(clampToDisplays(b, [primary])).toEqual(b);
  });
  it('rescues a window with only a sliver visible', () => {
    const b = clampToDisplays({ x: 1880, y: 100, width: 400, height: 300 }, [primary]);
    expect(b.x).toBe(1920 - 400 - 24);
  });
  it('keeps windows on a second monitor', () => {
    const b = { x: 2500, y: 200, width: 400, height: 300 };
    expect(clampToDisplays(b, [primary, second])).toEqual(b);
  });
  it('shrinks a window bigger than the work area and enforces the minimum size', () => {
    expect(clampToDisplays({ x: 0, y: 0, width: 5000, height: 3000 }, [primary])).toMatchObject({ width: 1920 - 48, height: 1040 - 48 });
    expect(clampToDisplays({ x: 10, y: 10, width: 50, height: 20 }, [primary])).toMatchObject({ width: 260, height: 140 });
  });
  it('places a window with no saved bounds', () => {
    expect(clampToDisplays(null, [primary])).toEqual({ x: 1920 - 360 - 24, y: 24, width: 360, height: 420 });
  });
});
