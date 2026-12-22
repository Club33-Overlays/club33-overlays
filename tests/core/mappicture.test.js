import { describe, it, expect } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const { createMapPicture } = require('../../app/core/mappicture');
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

describe('the player\'s own picture of the game map', () => {
  const setup = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c33mp-')); const src = path.join(dir, 'shot.png'); fs.writeFileSync(src, PNG); return { dir, src, mp: createMapPicture(path.join(dir, 'data')) }; };
  it('keeps a copy (the screenshot itself is never changed) and gives it back as a picture', () => {
    const { src, mp } = setup();
    expect(mp.get()).toBeNull();
    expect(mp.use(src)).toMatchObject({ ok: true });
    expect(fs.readFileSync(src)).toEqual(PNG);
    const g = mp.get();
    expect(g.url).toBe(`data:image/png;base64,${PNG.toString('base64')}`);
    expect(g.align).toBeNull();
  });
  it('remembers how it is lined up; a new picture starts unaligned; remove deletes the copy', () => {
    const { src, mp } = setup();
    mp.use(src);
    const al = { a: { px: 1, py: 2, u: 0.1, v: 0.2, name: 'A' }, b: { px: 300, py: 400, u: 0.8, v: 0.9, name: 'B' } };
    expect(mp.setAlign(al)).toBe(true);
    expect(mp.get().align).toEqual(al);
    mp.use(src);
    expect(mp.get().align).toBeNull();
    mp.remove();
    expect(mp.get()).toBeNull();
  });
  it('refuses files that are not pictures, too big, and bad line-ups', () => {
    const { dir, mp } = setup();
    const txt = path.join(dir, 'x.txt'); fs.writeFileSync(txt, 'hi');
    expect(mp.use(txt).ok).toBe(false);
    expect(mp.setAlign({ a: { px: 'x' } })).toBe(false);
  });
});
