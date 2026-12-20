'use strict';
// Is `latest` a newer stable release than `current`? (Prereleases never prompt friends.)
function parse(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim());
  return m ? m.slice(1).map(Number) : null;
}
function shouldNotify(current, latest) {
  const a = parse(current), b = parse(latest);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (b[i] !== a[i]) return b[i] > a[i];
  return false;
}
module.exports = { shouldNotify, parse };
