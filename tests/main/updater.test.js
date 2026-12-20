import { describe, it, expect } from 'vitest';
const { shouldNotify } = require('../../app/main/updatecheck.js');
describe('shouldNotify', () => {
  it('notifies only for a newer stable version', () => {
    expect(shouldNotify('1.0.0', '1.0.1')).toBe(true);
    expect(shouldNotify('1.0.0', '1.1.0')).toBe(true);
    expect(shouldNotify('1.2.0', '1.10.0')).toBe(true);
    expect(shouldNotify('1.0.0', '1.0.0')).toBe(false);
    expect(shouldNotify('1.0.1', '1.0.0')).toBe(false);
  });
  it('ignores prereleases and junk', () => {
    expect(shouldNotify('1.0.0', '1.1.0-beta.1')).toBe(false);
    expect(shouldNotify('1.0.0', 'v2')).toBe(false);
    expect(shouldNotify('1.0.0', null)).toBe(false);
  });
  it('accepts a leading v', () => { expect(shouldNotify('0.1.0', 'v0.2.0')).toBe(true); });
});
