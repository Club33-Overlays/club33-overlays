import { describe, it, expect } from 'vitest';
const { nextVersion } = require('../../tools/nextversion.js');
describe('next release version', () => {
  it('is the next patch after the latest release', () => {
    expect(nextVersion('0.3.0', 'v0.3.4')).toBe('0.3.5');
    expect(nextVersion('0.3.0', '0.3.0')).toBe('0.3.1');
  });
  it('package.json can jump ahead (new minor or major)', () => {
    expect(nextVersion('0.4.0', 'v0.3.9')).toBe('0.4.0');
    expect(nextVersion('1.0.0', 'v0.3.9')).toBe('1.0.0');
  });
  it('first release uses package.json', () => {
    expect(nextVersion('0.3.0', '')).toBe('0.3.0');
    expect(nextVersion('0.3.0', null)).toBe('0.3.0');
  });
  it('compares numerically, not as text', () => { expect(nextVersion('0.3.0', 'v0.3.10')).toBe('0.3.11'); });
  it('refuses a bad package.json version', () => { expect(() => nextVersion('0.3', 'v0.3.1')).toThrow(/x\.y\.z/); });
});
