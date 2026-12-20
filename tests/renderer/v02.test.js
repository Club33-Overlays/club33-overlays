import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const click = async (document, sel, text) => { [...document.querySelectorAll(sel)].find((b) => !text || b.textContent.trim() === text).click(); await tick(); };

const EQUIPPED = [
  { pos: 5, slot: 'helmet', name: 'Eagle Eye Helmet', rarity: 'Rare', level: 30 },
  { pos: 9, slot: 'boots', name: 'Hawk Boots', rarity: 'Rare', level: 21 },
  { pos: 10, slot: 'ring 1', name: "Commander's Ring", rarity: 'Epic', level: 19 },
  { pos: 14, slot: 'glider', name: 'Ghost Glider', rarity: 'Legendary' },
  { pos: 0, slot: 'look: head', name: 'Royal Crown', rarity: 'Common' },
];

describe('version label', () => {
  it('shows the app version at the top of the main window and the overlay', async () => {
    const c33 = makeBridge();
    let p = await openPage('main.html', c33);
    expect(p.document.querySelector('.topbar .app-version').textContent).toBe('v0.1.0');
    p.window.close();
    p = await openPage('overlay.html', c33, '?pack=enshrouded');
    expect(p.document.querySelector('#bar .app-version').textContent).toBe('v0.1.0');
    p.window.close();
  });
});

describe('character screen (Gear tab)', () => {
  it('puts worn gear in its slots with rarity, and the level in the middle', async () => {
    const c33 = makeBridge();
    c33.store.setProgress('enshrouded', { character: { name: 'Avaline', level: 16, xp: 715, equipped: EQUIPPED } });
    const { document, window, errors } = await openPage('main.html', c33, '?tab=gear');
    await tick();
    const scr = document.querySelector('.char-screen');
    expect(scr).not.toBeNull();
    const slot = (s) => scr.querySelector(`[data-slot="${s}"]`);
    expect(slot('boots').textContent).toContain('Hawk Boots');
    expect(slot('boots').textContent).toContain('21');
    expect(slot('boots').classList.contains('rarity-rare')).toBe(true);
    expect(slot('glider').classList.contains('rarity-legendary')).toBe(true);
    expect(slot('chest').classList.contains('empty')).toBe(true);
    expect(scr.querySelector('.right [data-slot="helmet"]')).not.toBeNull();
    expect(scr.querySelector('.left [data-slot="ring 1"]')).not.toBeNull();
    expect(scr.querySelector('.middle').textContent).toMatch(/Level 16/);
    expect(scr.textContent).not.toContain('Royal Crown');   // appearance slots are not gear
    expect(errors).toEqual([]);
    window.close();
  });
  it('without an import it explains how to fill it', async () => {
    const { document, window } = await openPage('main.html', makeBridge(), '?tab=gear');
    await tick();
    expect(document.querySelector('.char-screen').textContent).toMatch(/Import/);
    window.close();
  });
});

describe('building blocks (Recipes tab)', () => {
  it('lists the 7 sets with found/total, find-vs-material, and ticks from import and by hand', async () => {
    const c33 = makeBridge();
    c33.store.setProgress('enshrouded', { gameBlocks: { 'block-boneblock': true, 'block-roughstoneblock': true } });
    const { document, window, errors } = await openPage('main.html', c33, '?tab=recipes');
    await tick();
    await click(document, '.view-switch button', 'Building blocks');
    const sets = [...document.querySelectorAll('[data-set]')];
    expect(sets).toHaveLength(8);   // 7 regions + "no set"
    const spring = document.querySelector('[data-set="1"]');
    expect(spring.querySelector('h3').textContent).toMatch(/Springlands/);
    expect(spring.querySelector('h3').textContent).toMatch(/2\s*\/\s*16/);
    expect(spring.querySelector('h3').textContent).toMatch(/50 XP/);
    const bone = document.querySelector('[data-block="block-boneblock"]');
    expect(bone.textContent).toMatch(/Find/i);
    expect(bone.textContent).toMatch(/Hidden Tomb/);
    expect(bone.querySelector('input.block-have').checked).toBe(true);
    expect(bone.textContent).toMatch(/from your save/i);
    const hh = document.querySelector('[data-block="block-hollowhallsblock"] input.block-have');
    hh.click(); await tick();
    expect(c33.store.progress('enshrouded').blocks['block-hollowhallsblock']).toBe(true);
    expect(errors).toEqual([]);
    window.close();
  });
  it('"Still to find" hides blocks you have', async () => {
    const c33 = makeBridge();
    c33.store.setProgress('enshrouded', { gameBlocks: { 'block-boneblock': true } });
    const { document, window } = await openPage('main.html', c33, '?tab=recipes');
    await tick();
    await click(document, '.view-switch button', 'Building blocks');
    document.querySelector('input.blocks-missing').click(); await tick();
    expect(document.querySelector('[data-block="block-boneblock"]')).toBeNull();
    expect(document.querySelector('[data-block="block-hollowhallsblock"]')).not.toBeNull();
    window.close();
  });
});

describe('recipe marks from import', () => {
  it('shows crafted and picked-up marks, and counts them as unlocked', async () => {
    const c33 = makeBridge();
    const recipes = require('../../packs/enshrouded/data/recipes.json');
    const [a, b] = recipes;
    c33.store.setProgress('enshrouded', { gameRecipes: { [a.id]: 'crafted', [b.id]: 'known' } });
    const { document, window } = await openPage('main.html', c33, '?tab=recipes');
    await tick();
    expect(document.querySelector(`[data-recipe="${a.id}"]`).textContent).toMatch(/crafted/i);
    expect(document.querySelector(`[data-recipe="${b.id}"] .unverified`)).not.toBeNull();
    document.querySelector('.toolbar input[type=checkbox]').click(); await tick();   // Unlocked only
    expect(document.querySelector(`[data-recipe="${a.id}"]`)).not.toBeNull();
    window.close();
  });
});
