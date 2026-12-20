import { describe, it, expect } from 'vitest';
import path from 'node:path';
const { readWindowMode, windowModeStatus } = require('../../packs/enshrouded/logic/gameconfig.js');
describe('gameconfig', () => {
  it("reads Jason's real setting (Fullscreen)", () => {
    expect(readWindowMode(path.join(__dirname, '../fixtures/game'))).toBe('Fullscreen');
  });
  it('returns null when the file is missing', () => { expect(readWindowMode('/no/such/dir')).toBeNull(); });
  it('maps modes to wizard status', () => {
    expect(windowModeStatus('Fullscreen')).toMatchObject({ ok: false, text: 'Still on Fullscreen' });
    expect(windowModeStatus('Borderless')).toMatchObject({ ok: true, text: 'Ready' });
    expect(windowModeStatus('Windowed')).toMatchObject({ ok: true, text: 'Ready' });
    expect(windowModeStatus(null)).toMatchObject({ ok: null });
  });
});
