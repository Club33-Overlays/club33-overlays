'use strict';
// Reads the latest GitHub release of the downloads repo and decides if it's an update for this copy.
const { shouldNotify } = require('../main/updatecheck');
const { parseSha256 } = require('./selfupdate');
const RELEASES_API = 'https://api.github.com/repos/Club33-Overlays/club33-overlays-releases/releases?per_page=10';
const okUrl = (u) => typeof u === 'string' && /^https:\/\/github\.com\//.test(u);
const ZIP_RE = /-win-x64\.zip$/i;
// A release the app can install by itself: published, with the Windows zip and its sha256 line.
// (A release made by hand without the zip must not hide the newest installable one.)
const installable = (r) => r && typeof r === 'object' && !r.draft && !r.prerelease
  && (r.assets || []).some((a) => ZIP_RE.test(a.name || '') && okUrl(a.browser_download_url)) && !!parseSha256(String(r.body || ''));
function newestInstallable(answer) {
  const list = Array.isArray(answer) ? answer : [answer];
  return list.find(installable) || null;
}

function pickUpdate(currentVersion, release) {
  if (!release || typeof release !== 'object' || release.draft || release.prerelease) return null;
  const version = String(release.tag_name || '').replace(/^v/, '');
  if (!shouldNotify(currentVersion, version)) return null;
  if (!okUrl(release.html_url)) return null;
  const zip = (release.assets || []).find((a) => ZIP_RE.test(a.name || '') && okUrl(a.browser_download_url));
  const body = String(release.body || '');
  return { version, url: zip ? zip.browser_download_url : release.html_url, page: release.html_url, zip: !!zip,
    size: zip ? zip.size || null : null, sha256: parseSha256(body), notes: body.replace(/sha256:\s*[0-9a-f]{64}/i, '').trim().slice(0, 500) };
}
// Latest-release lookup that asks GitHub "only if changed" (ETag): 304 answers don't count against
// GitHub's hourly limit, so the app can check every few minutes.
function createReleaseChecker({ fetch, url = RELEASES_API }) {
  let etag = null, have = false, last = null; // last: newest installable release from the last full answer
  return async function check() {
    const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'club33-overlays' };
    if (etag) headers['If-None-Match'] = etag;
    const res = await fetch(url, { headers });
    if (res.status === 304 && have) return { release: last };
    if (res.status === 404) return { release: null };
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    last = newestInstallable(await res.json()); have = true;
    etag = res.headers.get('ETag') || null;
    return { release: last };
  };
}

module.exports = { pickUpdate, RELEASES_API, createReleaseChecker, newestInstallable };
