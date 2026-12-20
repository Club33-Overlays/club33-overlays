'use strict';
// Decides whether a push to main should publish a release (used by .github/workflows/release.yml).
// Releases happen only when package.json's version is higher than the latest published release,
// and only with notes for that version in CHANGELOG.md. Never goes backwards.
const fs = require('fs');
const path = require('path');

const parse = (v) => { const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim()); return m ? m.slice(1).map(Number) : null; };
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

function changelogSection(changelog, version) {
  const lines = String(changelog || '').split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^##\\s+v?${version.replace(/\./g, '\\.')}\\s*$`).test(l));
  if (start < 0) return '';
  const out = [];
  for (let i = start + 1; i < lines.length && !/^##\s/.test(lines[i]); i++) out.push(lines[i]);
  return out.join('\n').trim();
}

function decideRelease({ version, latestTag, changelog }) {
  const v = parse(version);
  if (!v) return { release: false, error: `package.json version "${version}" must be plain x.y.z` };
  const latest = latestTag ? parse(latestTag) : [0, 0, 0];
  if (!latest) return { release: false, error: `latest release tag "${latestTag}" is not vX.Y.Z` };
  const c = cmp(v, latest);
  if (c === 0) return { release: false, reason: `version ${version} is already released` };
  if (c < 0) return { release: false, error: `version ${version} is older than the latest release ${latestTag}; bump package.json past it` };
  const notes = changelogSection(changelog, version);
  if (!notes) return { release: false, error: `CHANGELOG.md has no "## ${version}" section; add what changed` };
  return { release: true, tag: `v${version}`, notes };
}

function notesFor(notes, sha256) {
  if (!/^[0-9a-f]{64}$/.test(String(sha256))) throw new Error('bad sha256');
  return `${notes}\n\nsha256: ${sha256}`;
}

// CLI: node tools/releasecheck.js decide <latestTag>   → prints JSON
//      node tools/releasecheck.js notes <zipPath> <out> → writes release notes with the checksum
if (require.main === module) {
  const root = path.join(__dirname, '..');
  const [cmd, a, b] = process.argv.slice(2);
  const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  const changelog = fs.existsSync(path.join(root, 'CHANGELOG.md')) ? fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') : '';
  if (cmd === 'decide') {
    const d = decideRelease({ version, latestTag: a || '', changelog });
    process.stdout.write(JSON.stringify(d));
    if (d.error) process.exitCode = 1;
  } else if (cmd === 'notes') {
    const sha = require('crypto').createHash('sha256').update(fs.readFileSync(a)).digest('hex');
    fs.writeFileSync(b, notesFor(changelogSection(changelog, version), sha));
    process.stdout.write(sha);
  } else {
    console.error('usage: releasecheck.js decide <latestTag> | notes <zip> <out>');
    process.exitCode = 2;
  }
}

module.exports = { decideRelease, notesFor, changelogSection };
