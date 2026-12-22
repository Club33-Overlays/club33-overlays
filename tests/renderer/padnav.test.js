// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');
const { createPadNav } = require('../../app/renderer/padnav.js');

function page(html) { document.body.innerHTML = html; return document.body; }

describe('pad navigation (unit)', () => {
  it('D-pad moves a visible highlight through buttons, links, inputs, skipping hidden/disabled ones', () => {
    const root = page('<button id=a>a</button><button id=x disabled>x</button><span hidden><button id=h>h</button></span><input id=b><a href="#" id=c>c</a>');
    const nav = createPadNav(root);
    nav.setActive(true);
    expect(document.querySelector('.pad-focus').id).toBe('a');
    nav.press('DPAD_DOWN'); expect(document.querySelector('.pad-focus').id).toBe('b');
    nav.press('DPAD_DOWN'); expect(document.querySelector('.pad-focus').id).toBe('c');
    nav.press('DPAD_DOWN'); expect(document.querySelector('.pad-focus').id).toBe('a');   // wraps
    nav.press('DPAD_UP'); expect(document.querySelector('.pad-focus').id).toBe('c');
  });
  it('A clicks the highlighted control; checkboxes toggle; selects step to the next option', () => {
    let clicked = 0;
    const root = page('<button id=a>a</button><input type=checkbox id=k><select id=s><option>1</option><option>2</option></select>');
    root.querySelector('#a').onclick = () => clicked++;
    let changed = 0; root.querySelector('#s').onchange = () => changed++;
    const nav = createPadNav(root); nav.setActive(true);
    nav.press('A'); expect(clicked).toBe(1);
    nav.press('DPAD_DOWN'); nav.press('A'); expect(root.querySelector('#k').checked).toBe(true);
    nav.press('DPAD_DOWN'); nav.press('A'); expect(root.querySelector('#s').value).toBe('2'); expect(changed).toBe(1);
    nav.press('A'); expect(root.querySelector('#s').value).toBe('1');
  });
  it('keeps the highlight on the same control after the page re-renders, and clears it when turned off', () => {
    const root = page('<button data-k=1>1</button><button data-k=2>2</button>');
    const nav = createPadNav(root); nav.setActive(true); nav.press('DPAD_DOWN');
    root.innerHTML = '<button data-k=1>1</button><button data-k=2>2</button><button data-k=3>3</button>';
    nav.press('DPAD_DOWN');
    expect(document.querySelector('.pad-focus').textContent).toBe('3');
    nav.setActive(false);
    expect(document.querySelector('.pad-focus')).toBeNull();
    nav.press('A');   // ignored, no throw
  });
  it('an empty page does not throw', () => {
    const nav = createPadNav(page('<p>nothing</p>'));
    nav.setActive(true);
    expect(() => { nav.press('DPAD_DOWN'); nav.press('A'); }).not.toThrow();
  });
});

describe('pad navigation on the real pages', () => {
  it('overlay: controller mode shows a hint and A presses the highlighted control', async () => {
    const c33 = makeBridge();
    const { document, window, errors } = await openPage('overlay.html', c33, '?pack=enshrouded');
    c33.emit({ type: 'pad-mode', on: true });
    expect(document.getElementById('ov').classList.contains('pad-mode')).toBe(true);
    expect(document.querySelector('.pad-focus')).not.toBeNull();
    const first = document.querySelector('.pad-focus');
    expect(first.id).toBe('prof');
    c33.emit({ type: 'pad', button: 'DPAD_DOWN' });
    expect(document.querySelector('.pad-focus').id).toBe('import');
    c33.emit({ type: 'pad', button: 'DPAD_DOWN' });
    expect(document.querySelector('.pad-focus').id).toBe('pin');
    c33.emit({ type: 'pad', button: 'A' });
    expect(c33.calls).toContainEqual(['overlay', 'pin']);
    c33.emit({ type: 'pad-mode', on: false });
    expect(document.querySelector('.pad-focus')).toBeNull();
    expect(errors).toEqual([]);
    window.close();
  });
  it('main window: LB/RB switch tabs in controller mode', async () => {
    const c33 = makeBridge();
    const { document, window, errors } = await openPage('main.html', c33);
    c33.emit({ type: 'pad-mode', on: true });
    const active = () => document.querySelector('#tabs button.active').textContent;
    expect(active()).toBe('Quests');
    c33.emit({ type: 'pad', button: 'RB' });
    await new Promise((r) => setTimeout(r, 20));
    expect(active()).toBe('Recipes');
    c33.emit({ type: 'pad', button: 'LB' }); c33.emit({ type: 'pad', button: 'LB' });
    await new Promise((r) => setTimeout(r, 20));
    expect(active()).toBe('About');
    expect(errors).toEqual([]);
    window.close();
  }, 30000);   // steps through every tab (ten now), each a full page render
});
