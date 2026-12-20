import { describe, it, expect } from 'vitest';
const pkg = require('../../package.json');

describe('download zip contents', () => {
  const src = (pkg.build.extraFiles || []).find((f) => f.to === 'source');
  it('includes the full source code in a "source" folder', () => {
    expect(src).toBeTruthy();
    expect(src.from).toBe('.');
    for (const g of ['app/**/*', 'packs/**/*', 'tools/**/*', 'tests/**/*', 'docs/**/*', 'build/**/*', 'package.json', 'package-lock.json', 'README.md', 'CLAUDE.md', 'THIRD_PARTY.md', 'vitest.config.js']) expect(src.filter).toContain(g);
  });
  it('never ships Jason\'s save copies, dependencies, build output or git data', () => {
    for (const g of ['!tests/fixtures/saves/**', '!**/node_modules/**', '!dist/**', '!.git/**']) expect(src.filter).toContain(g);
  });
});
