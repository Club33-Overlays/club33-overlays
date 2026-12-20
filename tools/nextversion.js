'use strict';
// Version for the next automatic release: the next patch after the latest published release, unless
// package.json is already higher (that's how a new minor/major is started).
// CLI: node tools/nextversion.js <package.json version> <latest release tag or "">
const RE = /^v?(\d+)\.(\d+)\.(\d+)$/;
const parse = (v) => { const m = RE.exec(String(v || '').trim()); return m ? m.slice(1).map(Number) : null; };
const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

function nextVersion(pkgVersion, latestTag) {
  const p = parse(pkgVersion);
  if (!p) throw new Error(`package.json version must be x.y.z, got "${pkgVersion}"`);
  const l = parse(latestTag);
  if (!l || cmp(p, l) > 0) return p.join('.');
  return [l[0], l[1], l[2] + 1].join('.');
}

if (require.main === module) {
  try { process.stdout.write(nextVersion(process.argv[2], process.argv[3] || '')); } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { nextVersion };
