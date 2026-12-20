'use strict';
// Reads the latest GitHub release of the downloads repo and decides if it's an update for this copy.
const { shouldNotify } = require('../main/updatecheck');
const { parseSha256 } = require('./selfupdate');
const RELEASES_API = 'https://api.github.com/repos/Batch-Digital-Studio/club33-overlays-releases/releases/latest';
const okUrl = (u) => typeof u === 'string' && /^https:\/\/github\.com\//.test(u);

function pickUpdate(currentVersion, release) {
  if (!release || typeof release !== 'object' || release.draft || release.prerelease) return null;
  const version = String(release.tag_name || '').replace(/^v/, '');
  if (!shouldNotify(currentVersion, version)) return null;
  if (!okUrl(release.html_url)) return null;
  const zip = (release.assets || []).find((a) => /-win-x64\.zip$/i.test(a.name || '') && okUrl(a.browser_download_url));
  const body = String(release.body || '');
  return { version, url: zip ? zip.browser_download_url : release.html_url, page: release.html_url, zip: !!zip,
    size: zip ? zip.size || null : null, sha256: parseSha256(body), notes: body.replace(/sha256:\s*[0-9a-f]{64}/i, '').trim().slice(0, 500) };
}
module.exports = { pickUpdate, RELEASES_API };
