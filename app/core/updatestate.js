'use strict';
// Pure update bookkeeping, saved in userData/update-state.json.
//   lastGood: the newest version that started and stayed up (the rollback target)
//   pending:  an update being installed {from, to, at, starts, rollback?}
//   failure:  the last failed update, kept until the player dismisses the report
const empty = () => ({ lastGood: null, pending: null, failure: null });

function load(text) {
  try {
    const j = JSON.parse(text);
    if (!j || typeof j !== 'object') return empty();
    return { lastGood: j.lastGood || null, pending: j.pending || null, failure: j.failure || null };
  } catch { return empty(); }
}

function beforeInstall(s, { from, to, now }) {
  return { ...s, pending: { from, to, at: now, starts: 0 } };
}

const targetFor = (s, version) => (s.lastGood && s.lastGood.version !== version ? s.lastGood.version : null);

function fail(s, { stage, error, now }) {
  const p = s.pending || {};
  return { ...s, failure: { from: p.from || null, to: p.to || null, stage, error: String(error || ''), at: now } };
}

// Called once when the app starts. action: none | verify | rollback | install-failed
function onStart(s, { version, now }) {
  const p = s.pending;
  if (p && p.rollback && version === p.rollback) {
    return { action: 'verify', state: { ...s, pending: null, failure: s.failure ? { ...s.failure, rolledBackTo: version } : s.failure } };
  }
  if (p && version === p.to) {
    const starts = (p.starts || 0) + 1;
    if (starts >= 2) {
      const target = targetFor(s, version);
      const st = fail({ ...s, pending: { ...p, starts } }, { stage: 'startup', error: 'the new version closed or crashed before it finished starting', now });
      return target ? { action: 'rollback', target, state: st } : { action: 'none', state: { ...st, pending: null } };
    }
    return { action: 'verify', state: { ...s, pending: { ...p, starts } } };
  }
  if (p && version === p.from) {
    const st = fail(s, { stage: 'install', error: `after the restart the app was still ${p.from}: the installer did not finish`, now });
    return { action: 'install-failed', state: { ...st, pending: null } };
  }
  const st = p ? { ...s, pending: null } : s;
  if (!st.lastGood || st.lastGood.version !== version) return { action: 'verify', state: st };
  return { action: 'none', state: st };
}

// The running version crashed before it was healthy.
function crash(s, { version, error, now }) {
  const p = s.pending;
  if (!p || version !== p.to) return { action: 'none', state: s };
  const st = fail(s, { stage: 'startup', error, now });
  const target = targetFor(s, version);
  return target ? { action: 'rollback', target, state: st } : { action: 'none', state: { ...st, pending: null } };
}

function startRollback(s, { target }) {
  return { ...s, pending: { ...(s.pending || {}), rollback: target } };
}

function markHealthy(s, { version, now }) {
  const pending = s.pending && s.pending.to === version ? null : s.pending;
  return { ...s, lastGood: { version, at: now }, pending };
}

const dismissFailure = (s) => ({ ...s, failure: null });
// Don't download the version that just failed again; a newer one is fine.
const isBlocked = (s, version) => !!(s.failure && s.failure.to === version);

function buildReport({ failure, state, appVersion, system, log }) {
  const f = failure || {};
  const tail = String(log || '').split(/\r?\n/).slice(-300).join('\n');
  const when = f.at ? new Date(f.at).toISOString() : 'unknown';
  return [
    '# Club 33 Overlays update report', '',
    'An update failed and the app went back to the last working version.',
    'Give this file to Claude so it can find out why and fix it for the next update.', '',
    '## What happened',
    `- Updating from: ${f.from || 'unknown'}`,
    `- Updating to: ${f.to || 'unknown'}`,
    `- Failed while: ${f.stage === 'install' ? 'installing (install)' : f.stage === 'startup' ? 'starting the new version (startup)' : f.stage || 'unknown'}`,
    `- Error: ${f.error || 'none recorded'}`,
    `- Went back to: ${f.rolledBackTo || 'not yet'}`,
    `- When: ${when}`,
    `- Running now: ${appVersion}`,
    `- System: ${system}`, '',
    '## Update state', '```json', JSON.stringify(state || {}, null, 2), '```', '',
    '## Update log (last 300 lines)', '```', tail, '```', '',
  ].join('\n');
}

module.exports = { empty, load, beforeInstall, onStart, crash, startRollback, markHealthy, dismissFailure, isBlocked, buildReport };
