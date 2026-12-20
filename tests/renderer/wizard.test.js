import { describe, it, expect } from 'vitest';
const { makeBridge, openPage } = require('./fakeBridge.js');

const setup = (mode) => ({
  detect: () => ({ gameDir: 'D:\\SteamLibrary\\steamapps\\common\\Enshrouded', logPath: 'D:\\SteamLibrary\\steamapps\\common\\Enshrouded\\enshrouded.log' }),
  windowMode: () => ({ mode, ok: mode === 'Fullscreen' ? false : true, text: mode === 'Fullscreen' ? 'Still on Fullscreen' : 'Ready' }),
});
const next = (d) => d.querySelector('button.next');
const tick = () => new Promise((r) => setTimeout(r, 30));

describe('setup wizard', () => {
  it('has the 9 steps with the exact titles', async () => {
    const { window } = await openPage('wizard.html', makeBridge({ setup: setup('Fullscreen') }));
    expect(window.C33Wizard.STEPS.map((s) => s.title)).toEqual(['Welcome to Club 33 Overlays', 'Your name and character', 'Choose your games',
      'Set Enshrouded to Borderless', 'Find the game log', 'Pick your overlay panels', 'Hotkeys', 'Try it out', "You're all set"]);
    window.close();
  });
  it('step 1 says the app never touches game files or memory', async () => {
    const { document, window } = await openPage('wizard.html', makeBridge({ setup: setup('Fullscreen') }));
    expect(document.querySelector('.step').textContent).toMatch(/never (reads|touches).*(files|memory)/i);
    window.close();
  });
  it('Next is disabled on step 2 until a name is typed', async () => {
    const { document, window } = await openPage('wizard.html', makeBridge({ setup: setup('Fullscreen') }));
    next(document).click(); await tick();
    expect(document.querySelector('h2').textContent).toBe('Your name and character');
    expect(next(document).disabled).toBe(true);
    const name = document.querySelector('input.user-name');
    name.value = 'Jason'; name.dispatchEvent(new window.Event('input'));
    expect(next(document).disabled).toBe(false);
    window.close();
  });
  it('step 4 shows live status for Fullscreen and Borderless', async () => {
    for (const [mode, text] of [['Fullscreen', 'Still on Fullscreen'], ['Borderless', 'Ready']]) {
      const { document, window } = await openPage('wizard.html', makeBridge({ setup: setup(mode) }));
      window.C33Wizard.go(3); await tick();
      expect(document.querySelector('h2').textContent).toBe('Set Enshrouded to Borderless');
      expect(document.querySelector('.status').textContent).toContain(text);
      expect(document.querySelector('.step').textContent).toContain('Window Mode');
      window.close();
    }
  });
  it('step 7 shows hotkeys that failed to register', async () => {
    const c33 = makeBridge({ setup: setup('Borderless'), failedHotkeys: [{ action: 'lock', accel: 'Ctrl+Alt+L' }] });
    const { document, window } = await openPage('wizard.html', c33);
    window.C33Wizard.go(6); await tick();
    document.querySelector('button.apply-hotkeys').click(); await tick();
    expect(document.querySelector('.hk-errors').textContent).toContain('Ctrl+Alt+L');
    window.close();
  });
  it('step 8 ticks the practice checklist from overlay events', async () => {
    const c33 = makeBridge({ setup: setup('Borderless') });
    const { document, window } = await openPage('wizard.html', c33);
    window.C33Wizard.go(7); await tick();
    expect(next(document).disabled).toBe(true);
    for (const t of ['overlay-toggled', 'overlay-moved', 'overlay-resized', 'overlay-locked']) c33.emit({ type: t, packId: 'enshrouded' });
    await tick();
    expect(document.querySelectorAll('.practice li.done').length).toBe(4);
    expect(next(document).disabled).toBe(false);
    window.close();
  });
  it('finishing saves setupDone, the name, the profile name and the enabled pack', async () => {
    const c33 = makeBridge({ setup: setup('Borderless') });
    const { window } = await openPage('wizard.html', c33);
    window.C33Wizard.answers.name = 'Jason'; window.C33Wizard.answers.character = 'Embra';
    await window.C33Wizard.finish();
    const s = c33.store.get();
    expect(s.setupDone).toBe(true); expect(s.user.name).toBe('Jason'); expect(s.packs.enabled).toEqual(['enshrouded']);
    expect(c33.store.activeProfile().name).toBe('Embra');
    window.close();
  });
  it('leaving "Choose your games" turns the chosen packs on so the practice overlay exists', async () => {
    const c33 = makeBridge({ setup: setup('Borderless') });
    const { document, window } = await openPage('wizard.html', c33);
    window.C33Wizard.go(2); await tick();
    next(document).click(); await tick();
    expect(c33.calls).toContainEqual(['setSettings', { packs: { enabled: ['enshrouded'] } }]);
    window.close();
  });
});
