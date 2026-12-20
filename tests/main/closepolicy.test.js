import { describe, it, expect } from 'vitest';
const { closeDecision } = require('../../app/main/closepolicy.js');
describe('closeDecision (finding 1: quit/updates must not be blocked by the overlay)', () => {
  it('hides on a normal close', () => { expect(closeDecision({ allowClose: false, quitting: false })).toBe('hide'); });
  it('closes while the app is quitting (tray Quit, quitAndInstall)', () => { expect(closeDecision({ allowClose: false, quitting: true })).toBe('close'); });
  it('closes when destroyed on purpose', () => { expect(closeDecision({ allowClose: true, quitting: false })).toBe('close'); });
});
