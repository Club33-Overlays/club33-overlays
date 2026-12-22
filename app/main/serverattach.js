'use strict';
// Server progress sharing, wired into the app. The host (the player running the dedicated server on
// their PC) uploads; everyone follows. The upload key is stored encrypted by Windows (safeStorage),
// never in settings, never shown to the pages.
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { app, net, ipcMain, dialog, BrowserWindow, safeStorage } = require('electron');
const { steamLibraries } = require('../core/steam');
const { findServerDirs, findWorldFiles, worldIdOf, readWorldSave } = require('../core/worldsave');
const { githubClient, sanitizeGoals, updateSharedGoals } = require('../core/sharedprogress');
const { createHostSync, createFollower } = require('./serversync');
const { knowledgeMarks } = require('../../packs/enshrouded/logic/importchar');
const { readWorldChests, summarizeStorage } = require('../../packs/enshrouded/logic/worldchests');

const PACK = 'enshrouded';
const zstd = (f) => new Uint8Array(zlib.zstdDecompressSync(f));
const EXTRA_LIBS = ['C:\\steamcmd', 'C:\\SteamCMD', 'D:\\steamcmd', 'C:\\EnshroudedServer', 'D:\\EnshroudedServer'];

function attach(ctx) {
  const dataDir = path.join(app.getPath('userData'), 'data');
  const keyFile = path.join(dataDir, 'host-key.bin');
  const cacheFile = path.join(dataDir, 'server-cache.json');
  const server = { data: null, marks: null, host: null, follower: null, servers: [] };
  ctx.state.server = server;
  const publicState = () => ({ data: server.data && { server: server.data.server, savedAt: server.data.savedAt, uploadedAt: server.data.uploadedAt, uploadedBy: server.data.uploadedBy, entries: Object.keys(server.data.knowledge).length, groupGoals: sanitizeGoals(server.data.groupGoals), storage: server.data.storage || null },
    marks: server.marks, host: server.host, follower: server.follower, servers: server.servers, hasKey: fs.existsSync(keyFile), settings: ctx.store.get().server });
  ctx.serverState = publicState;

  const computeMarks = () => {
    if (!server.data) { server.marks = null; return; }
    server.data.groupGoals = sanitizeGoals(server.data.groupGoals);
    let questids = null; try { questids = ctx.packData(PACK, 'questids'); } catch { /* optional */ }
    server.marks = knowledgeMarks(server.data.knowledge, { blocks: ctx.packData(PACK, 'blocks').blocks, recipes: ctx.packData(PACK, 'recipes'), gameids: ctx.packData(PACK, 'gameids'), questids });
  };
  const saveCache = () => { try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(cacheFile, JSON.stringify(server.data)); } catch { /* ignore */ } };
  try { server.data = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); computeMarks(); } catch { /* no cache yet */ }
  const changed = () => { ctx.broadcast({ type: 'server-changed' }); };

  // ---- everyone: follow
  let follower = null;
  const startFollower = () => {
    if (follower) follower.stop();
    follower = createFollower({
      fetch: (u, o) => net.fetch(u, o),
      getFollow: () => ctx.store.get().server.follow,
      onData: (d) => { server.data = d; computeMarks(); saveCache(); changed(); },
      onStatus: (s) => { if (s.servers) server.servers = s.servers; server.follower = { ...s, at: new Date().toISOString() }; changed(); },
    });
  };

  // ---- host: upload
  let host = null;
  const readKey = () => { try { return safeStorage.decryptString(fs.readFileSync(keyFile)); } catch { return ''; } };
  ctx.readUploadKey = readKey;
  const locate = () => {
    const h = ctx.store.get().server.host;
    if (h.folder) return { saveDir: h.folder, name: path.basename(path.dirname(h.folder)) === 'EnshroudedServer' ? readName(path.dirname(h.folder)) : 'Enshrouded server' };
    const dirs = findServerDirs([...steamLibraries(), ...EXTRA_LIBS]);
    if (!dirs.length) throw new Error("couldn't find the Enshrouded dedicated server on this PC — pick its savegame folder");
    return dirs[0];
  };
  const readName = (serverDir) => { try { return String(JSON.parse(fs.readFileSync(path.join(serverDir, 'enshrouded_server.json'), 'utf8')).name || 'Enshrouded server').slice(0, 80); } catch { return 'Enshrouded server'; } };
  const readWorld = () => {
    const loc = locate();
    const files = findWorldFiles(loc.saveDir);
    if (!files.length) throw new Error(`no world save in ${loc.saveDir}`);
    const tmp = path.join(os.tmpdir(), `c33-world-${crypto.randomBytes(6).toString('hex')}`);
    try {
      fs.copyFileSync(files[0].path, tmp);   // read a copy; the server's file is never opened for writing
      const bytes = fs.readFileSync(tmp);
      const gameids = ctx.packData(PACK, 'gameids');
      let itemstats = null; try { itemstats = ctx.packData(PACK, 'itemstats'); } catch { /* optional */ }
      const world = readWorldSave(bytes, zstd, gameids);
      if (world.storage) {
        const worldStorage = summarizeStorage(world.storage, itemstats);
        ctx.store.setProgress(PACK, { worldStorage });
        world.storageSummary = worldStorage;   // summarized chest inventory, shared (sanitized) with followers
        ctx.broadcast({ type: 'progress-changed', packId: PACK });
      }
      return { server: { id: worldIdOf(files[0], bytes), name: loc.name }, world };
    } finally { try { fs.unlinkSync(tmp); } catch { /* gone */ } }
  };
  const startHost = () => {
    if (host) { host.stop(); host = null; }
    const h = ctx.store.get().server.host;
    if (!h.enabled) { server.host = null; changed(); return; }
    host = createHostSync({
      readWorld, client: githubClient({ fetch: (u, o) => net.fetch(u, o), token: readKey() }),
      by: (ctx.store.get().user || {}).name || 'host', version: app.getVersion(),
      onStatus: (s) => { server.host = s; if (!s.ok) console.warn('server upload:', s.error); changed(); if (s.ok && s.uploaded && follower) setTimeout(() => follower.runNow(), 3000); },
    });
  };

  // ---- shared group goals (Server Chasing)
  const mutateGoals = async (updater, message) => {
    const serverId = server.data && server.data.server && server.data.server.id;
    if (!serverId) return { ...publicState(), error: 'No shared server connected yet.' };
    const token = readKey();
    if (!token) return { ...publicState(), error: 'Read-only: save the server upload key in Import → Server to edit group goals.' };
    const prevGoals = sanitizeGoals(server.data.groupGoals);
    const optimistic = sanitizeGoals(updater(prevGoals));
    server.data.groupGoals = optimistic;
    saveCache();
    changed();
    try {
      const res = await updateSharedGoals({
        client: githubClient({ fetch: (u, o) => net.fetch(u, o), token }),
        serverId,
        updater,
        message,
      });
      server.data.groupGoals = res.groupGoals;
      server.data.uploadedAt = res.uploadedAt;
      saveCache();
      changed();
      return publicState();
    } catch (e) {
      server.data.groupGoals = prevGoals;
      saveCache();
      changed();
      return { ...publicState(), error: e.message };
    }
  };

  ctx.serverDebug = { readWorld, startHost, startFollower };
  ipcMain.handle('setup:server-status', () => publicState());
  ipcMain.handle('setup:server-follow', (_e, id) => { ctx.store.set({ server: { follow: /^[0-9a-f]{8}$/.test(String(id)) ? id : null } }); startFollower(); return publicState(); });
  ipcMain.handle('setup:server-host', (_e, a) => {
    ctx.store.set({ server: { host: { enabled: !!(a && a.enabled), ...(a && 'folder' in a ? { folder: a.folder || null } : {}) } } });
    startHost(); return publicState();
  });
  ipcMain.handle('setup:server-key', (_e, key) => {
    const k = String(key || '').trim();
    if (!k) { try { fs.unlinkSync(keyFile); } catch { /* none */ } startHost(); return publicState(); }
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(k)) return { ...publicState(), error: "That doesn't look like a GitHub key (it starts with github_pat_)." };
    if (!safeStorage.isEncryptionAvailable()) return { ...publicState(), error: 'Windows encryption is not available, so the key was not saved.' };
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(keyFile, safeStorage.encryptString(k));
    startHost(); return publicState();
  });
  ipcMain.handle('setup:server-pick-folder', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: "Pick the server's savegame folder", properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths.length) return publicState();
    ctx.store.set({ server: { host: { folder: r.filePaths[0] } } }); startHost(); return publicState();
  });
  ipcMain.handle('setup:server-sync-now', async () => { if (host) await host.runNow(); if (follower) await follower.runNow(); return publicState(); });
  ipcMain.handle('setup:server-goal-add', async (_e, arg) => {
    const name = String((arg && arg.name) || '').trim().slice(0, 80);
    if (!name) return { ...publicState(), error: 'Enter a goal name first.' };
    const qty = Math.max(1, Math.min(99999, Math.floor(Number(arg && arg.qty) || 1)));
    const kind = (arg && arg.kind) || 'material';
    const by = (ctx.store.get().user || {}).name || (ctx.store.activeProfile() && ctx.store.activeProfile().name) || 'player';
    const goal = { id: `g-${crypto.randomBytes(4).toString('hex')}`, kind, name, qty, addedBy: String(by).slice(0, 40), addedAt: new Date().toISOString() };
    return mutateGoals((goals) => [...goals, goal], `Group goal added: ${qty} x ${name}`);
  });
  ipcMain.handle('setup:server-goal-remove', async (_e, goalId) => {
    const id = String(goalId || '').trim();
    if (!id) return publicState();
    return mutateGoals((goals) => goals.filter((g) => g.id !== id), 'Group goal removed');
  });


  // ---- local base storage chests (read-only from a temp copy of world0.ksd; never uploaded publicly)
  const loadStorageFromFile = (filePath) => {
    const tmp = path.join(os.tmpdir(), `c33-storage-${crypto.randomBytes(6).toString('hex')}.ksd`);
    try {
      fs.copyFileSync(filePath, tmp);
      const bytes = fs.readFileSync(tmp);
      const gameids = ctx.packData(PACK, 'gameids');
      let itemstats = null; try { itemstats = ctx.packData(PACK, 'itemstats'); } catch { /* optional */ }
      const parsed = readWorldChests(bytes, gameids, zstd);
      const worldStorage = summarizeStorage(parsed, itemstats);
      ctx.store.setProgress(PACK, { worldStorage });
      ctx.broadcast({ type: 'progress-changed', packId: PACK });
      return { ok: true, worldStorage };
    } catch (e) {
      return { ok: false, error: e.message };
    } finally { try { fs.unlinkSync(tmp); } catch { /* gone */ } }
  };
  ipcMain.handle('setup:storage-refresh', () => {
    try {
      const loc = locate();
      const files = findWorldFiles(loc.saveDir);
      if (!files.length) return { ok: false, error: `No world save found in ${loc.saveDir}` };
      return loadStorageFromFile(files[0].path);
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
  ipcMain.handle('setup:storage-pick', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Pick an Enshrouded world save (world0.ksd)',
      properties: ['openFile'],
      filters: [{ name: 'Enshrouded world save', extensions: ['ksd'] }],
    });
    if (r.canceled || !r.filePaths.length) return { ok: false, canceled: true };
    return loadStorageFromFile(r.filePaths[0]);
  });

  ctx.hooks.afterReady.push(() => { startFollower(); startHost(); });
}

module.exports = { attach };
