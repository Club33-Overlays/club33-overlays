// A fake window.c33 backed by the real pack data and an in-memory store, for page tests.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { createStore } = require('../../app/core/store.js');
const { loadPacks } = require('../../app/core/packs.js');

function makeBridge(over = {}) {
  const store = createStore(fs.mkdtempSync(path.join(os.tmpdir(), 'c33page-')));
  store.set({ packs: { enabled: ['enshrouded'] }, ...(over.settings || {}) });
  const packs = loadPacks(path.join(__dirname, '../../packs'));
  const listeners = [];
  const calls = [];
  const ovOf = () => ({ pinned: true, locked: false, visible: true, panels: ['chasing', 'nextQuest', 'search'], ...(store.get().overlay.enshrouded || {}) });
  const emit = (ev) => listeners.forEach((f) => f(ev));
  const c33 = {
    calls, emit, store,
    getState: async () => ({ settings: store.get(), profile: store.activeProfile(), profiles: store.profiles(), hotkeys: { ok: ['toggle'], failed: over.startupFailed || [] },
      packs: packs.map(({ id, name, version, panels, tools }) => ({ id, name, version, panels, tools })), overlays: { enshrouded: ovOf() }, version: '0.1.0', game: over.game || {}, update: over.update || null, server: over.server || null }),
    setSettings: async (p) => { calls.push(['setSettings', p]); return { settings: store.set(p), hotkeys: { ok: [], failed: over.failedHotkeys || [] } }; },
    getProgress: async (id) => store.progress(id),
    setProgress: async (id, p) => store.setProgress(id, p),
    listProfiles: async () => ({ profiles: store.profiles(), active: store.activeProfile() }),
    switchProfile: async (id) => { store.setActiveProfile(id); emit({ type: 'profile-changed' }); return store.activeProfile(); },
    addProfile: async (n) => store.addProfile(n),
    renameProfile: async (id, n) => { store.renameProfile(id, n); emit({ type: 'profile-changed' }); },
    profileSummaries: async (packId) => store.profileSummaries(packId),
    deleteProfile: async (id) => { const ok = store.deleteProfile(id); emit({ type: 'profile-changed' }); return ok; },
    copyBuild: async (id, packId, b) => { calls.push(['copyBuild', id, b]); return store.copyBuildTo(id, packId, b); },
    packData: async (id, name) => JSON.parse(fs.readFileSync(path.join(__dirname, '../../packs', id, 'data', `${name}.json`), 'utf8')),
    packs: async () => packs,
    setup: async (name, arg) => { calls.push(['setup', name, arg]); if (name === 'show-overlay' && over.showEmits) emit({ type: 'overlay-toggled', packId: 'enshrouded' }); return (over.setup || {})[name] ? over.setup[name](arg) : null; },
    onEvent: (cb) => { listeners.push(cb); return () => {}; },
    onOverlayState: () => {},
    overlay: { toggle() { calls.push(['overlay', 'toggle']); }, hide() { calls.push(['overlay', 'hide']); }, lock() { calls.push(['overlay', 'lock']); }, pin() { calls.push(['overlay', 'pin']); } },
    openMain: (tab, opts) => calls.push(['openMain', tab, opts]),
    openExternal: (u) => calls.push(['openExternal', u]),
    spots: { get: async () => ({ spots: over.spots || {}, canShare: false }), save: async (sp) => { calls.push(['saveSpot', sp]); return { ok: true, shared: false }; } },
    readPage: async (u) => { calls.push(['readPage', u]); const html = (over.pages || {})[u]; return html ? { ok: true, url: u, html } : { ok: false, error: 'The app couldn’t open that page (test).' }; },
  };
  return c33;
}

async function openPage(file, c33, query = '') {
  const { JSDOM } = require('jsdom');
  const abs = path.join(__dirname, '../../app/renderer', file);
  const errors = [];
  const vc = new (require('jsdom').VirtualConsole)();
  vc.on('jsdomError', (e) => errors.push(e.message));
  vc.on('error', (e) => errors.push(String(e)));
  const dom = await JSDOM.fromFile(abs, {
    url: `file://${abs}${query}`, runScripts: 'dangerously', resources: 'usable', virtualConsole: vc,
    beforeParse(w) { w.c33 = c33; w.navigator.clipboard = { writeText: async () => {} }; },
  });
  await new Promise((r) => dom.window.addEventListener('load', r));
  await new Promise((r) => setTimeout(r, 150));
  return { dom, window: dom.window, document: dom.window.document, errors };
}
module.exports = { makeBridge, openPage };
