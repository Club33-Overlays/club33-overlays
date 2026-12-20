'use strict';
// electron-builder afterPack hook: puts the app's source code in a "source" folder next to the exe,
// so every download zip carries it. Jason's save test copies, dependencies and build output stay out.
const fs = require('fs');
const path = require('path');

const INCLUDE = ['app', 'packs', 'tools', 'tests', 'docs', 'build', 'package.json', 'package-lock.json', 'README.md', 'CLAUDE.md', 'THIRD_PARTY.md', 'vitest.config.js', '.gitignore'];
const SKIP = [/(^|[\\/])node_modules([\\/]|$)/, /^tests[\\/]fixtures[\\/]saves([\\/]|$)/, /^tools[\\/]input([\\/]|$)/, /(^|[\\/])\.git([\\/]|$)/];

function copySource(projectDir, outDir) {
  const dest = path.join(outDir, 'source');
  fs.rmSync(dest, { recursive: true, force: true });
  for (const item of INCLUDE) {
    const from = path.join(projectDir, item);
    if (!fs.existsSync(from)) continue;
    fs.cpSync(from, path.join(dest, item), {
      recursive: true,
      filter: (src) => { const rel = path.relative(projectDir, src); return !SKIP.some((re) => re.test(rel)); },
    });
  }
  return dest;
}

module.exports = async function afterPack(context) { copySource(context.packager.projectDir, context.appOutDir); };
module.exports.copySource = copySource;
module.exports.INCLUDE = INCLUDE;
