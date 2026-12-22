'use strict';
// Place spots players shared (World → Regions & places → "Save spot"). Read from the public club33-shared repo for
// everyone; uploaded with the server upload key when this PC has it, else kept here until it does.
const fs = require('fs');
const path = require('path');
const { app, net, ipcMain } = require('electron');
const { createSpotStore } = require('../core/sharedspots');
const { githubClient } = require('../core/sharedprogress');

const REFRESH_MS = 10 * 60 * 1000;

function attach(ctx) {
  const dir = path.join(app.getPath('userData'), 'data');
  const file = (n) => path.join(dir, `${n}.json`);
  const store = createSpotStore({
    load: (n) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return null; } },
    save: (n, v) => { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file(n), JSON.stringify(v)); } catch { /* best effort */ } },
    readKey: () => (ctx.readUploadKey ? ctx.readUploadKey() : ''),
    client: (token) => githubClient({ fetch: (u, o) => net.fetch(u, o), token }),
    fetch: (u, o) => net.fetch(u, o),
    by: () => (ctx.store.get().user || {}).name || (ctx.store.activeProfile && ctx.store.activeProfile() && ctx.store.activeProfile().name) || 'player',
  });
  const changed = () => ctx.broadcast({ type: 'spots-changed' });
  const refresh = () => store.refresh().then(changed).catch(() => {});
  ipcMain.handle('spots:get', () => store.view());
  ipcMain.handle('spots:save', async (_e, s) => { const r = await store.save(s || {}); changed(); return r; });
  setTimeout(refresh, 5000);
  setInterval(refresh, REFRESH_MS).unref?.();
}

module.exports = { attach };
