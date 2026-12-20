import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const pkg = require('../../package.json');
const { copySource, INCLUDE } = require('../../build/afterPack.js');

describe('installed app contents', () => {
  it('runs the source copy after packaging', () => {
    expect(pkg.build.afterPack).toBe('build/afterPack.js');
    expect((pkg.build.extraFiles || []).some((f) => f.to === 'source')).toBe(false);
  });
  it('copies the full source into a "source" folder, without the save copies, dependencies, build output or git data', () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'c33pack-'));
    copySource(path.join(__dirname, '..', '..'), out);
    const s = (p) => fs.existsSync(path.join(out, 'source', p));
    for (const p of ['app/main/main.js', 'packs/enshrouded/data/blocks.json', 'tools/build_blocks.js', 'tests/core/updatestate.test.js', 'docs/RELEASING.md', 'package.json', 'package-lock.json', 'README.md', 'CLAUDE.md', 'THIRD_PARTY.md', 'vitest.config.js', 'tests/fixtures/game']) expect(s(p), p).toBe(true);
    for (const p of ['tests/fixtures/saves', 'node_modules', 'dist', '.git']) expect(s(p), p).toBe(false);
    expect(INCLUDE).toContain('app');
  });
});
