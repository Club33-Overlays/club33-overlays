'use strict';
// Smoke mode (C33_SMOKE=<report.json>): drives the real app — overlay actions, main window, wizard —
// records every error from main and the pages, then quits. Used before shipping a build.
const fs = require('fs');
const { app, BrowserWindow, webContents } = require('electron');

function attach(ctx) {
  const out = process.env.C33_SMOKE;
  const report = { errors: [], steps: [], windows: [] };
  process.on('uncaughtException', (e) => report.errors.push(`main: ${e.stack || e}`));
  app.on('web-contents-created', (_e, wc) => {
    wc.on('console-message', (...a) => { const ev = a[0]; const level = ev && ev.level !== undefined ? ev.level : a[1]; const msg = ev && ev.message !== undefined ? ev.message : a[2];
      if (level === 'error' || level === 3) report.errors.push(`page ${wc.getURL().split('/').pop()}: ${msg}`); });
    wc.on('render-process-gone', (_x, d) => report.errors.push(`renderer gone: ${d.reason}`));
    wc.on('preload-error', (_x, p, err) => report.errors.push(`preload: ${err}`));
  });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const step = async (name, fn) => { try { await fn(); report.steps.push(`ok ${name}`); } catch (e) { report.errors.push(`${name}: ${e.stack || e}`); } await wait(700); };
  ctx.hooks.afterReady.push(async () => {
    await wait(3000);
    await step('settings enable pack', () => ctx.applySettings({ packs: { enabled: ['enshrouded'] } }));
    await wait(2500);
    await step('toggle overlay', () => ctx.act('toggle'));
    await step('toggle overlay back', () => ctx.act('toggle'));
    await step('lock', () => ctx.act('lock'));
    await step('unlock', () => ctx.act('lock'));
    await step('pin off', () => ctx.act('pin'));
    await step('pin on', () => ctx.act('pin'));
    await step('reset', () => ctx.act('reset'));
    for (const tab of ['quests', 'recipes', 'farming', 'world', 'bestiary', 'gear', 'builds', 'import', 'cheatsheet', 'about']) await step(`main tab ${tab}`, async () => {
      const w = ctx.openMain(tab);
      if (process.env.C33_SHOTS && w && w.webContents) { await wait(900); fs.writeFileSync(`${process.env.C33_SHOTS}/tab-${tab}.png`, (await w.webContents.capturePage()).toPNG()); }
      if (w && w.webContents) {
        await wait(300);
        const wide = await w.webContents.executeJavaScript('[document.documentElement.scrollWidth, window.innerWidth]');
        if (wide[0] > wide[1] + 1) throw new Error(`${tab} tab is wider than the window (${wide[0]} > ${wide[1]})`);
      }
    });
    await step('shots', async () => {
      if (!process.env.C33_SHOTS) return;
      ctx.openMain('recipes'); await wait(800);
      let i = 0;
      for (const w of BrowserWindow.getAllWindows()) { const img = await w.webContents.capturePage(); fs.writeFileSync(`${process.env.C33_SHOTS}/shot-${i++}-${w.getTitle().replace(/[^A-Za-z0-9]+/g, '_')}.png`, img.toPNG()); }
    });
    await step('controller mode on/nav/off', async () => {
      if (!ctx.padMode) throw new Error('no padMode');
      ctx.padMode.toggle(); await wait(400);
      if (!ctx.padMode.active) throw new Error('did not enter');
      ctx.padMode.nav('DPAD_DOWN'); ctx.padMode.nav('DPAD_DOWN'); await wait(300);
      const ov = ctx.overlays.enshrouded;
      const on = await ov.win.webContents.executeJavaScript("[document.getElementById('ov').classList.contains('pad-mode'), (document.querySelector('.pad-focus')||{}).id]");
      report.padMode = on;
      ctx.padMode.nav('B'); await wait(300);
      if (ctx.padMode.active) throw new Error('B did not leave');
    });
    await step('builds tab: skill tree with a planned path', async () => {
      const tree = ctx.packData('enshrouded', 'tree');
      const T = require('../../packs/enshrouded/logic/tree.js');
      let alloc = {};
      const want = ['Spirit', 'Mage Apprentice', 'Mage Apprentice', 'Mana Currents', 'Intelligence', 'Wizard'];
      for (const nm of want) { const n = tree.nodes.find((x) => x.name === nm && T.canAdd(tree, alloc, x.id)); if (n) alloc = T.add(tree, alloc, n.id); }
      ctx.store.setProgress('enshrouded', { builds: [{ id: 'smoke-tree', name: 'Smoke mage', nodes: [], gear: [], tree: alloc }], activeBuildId: 'smoke-tree' });
      ctx.broadcast({ type: 'progress-changed', packId: 'enshrouded' });
      const w = ctx.openMain('builds'); await wait(1500);
      const n = await w.webContents.executeJavaScript("[document.querySelectorAll('.tnode').length, document.querySelectorAll('.tnode.taken').length, (document.querySelector('.tree-points')||{}).textContent]");
      report.tree = n;
      report.treeDebug = await w.webContents.executeJavaScript("JSON.stringify({tools:Object.keys(window.C33Tools||{}), lib: !!(window.C33E&&window.C33E.tree), content:(document.getElementById('content')||{}).innerText.slice(0,400)})");
      if (n[0] !== tree.nodes.length) throw new Error(`tree drew ${n[0]} nodes`);
      if (!n[1]) throw new Error('no taken nodes drawn');
      if (process.env.C33_SHOTS) fs.writeFileSync(`${process.env.C33_SHOTS}/builds-tree.png`, (await w.webContents.capturePage()).toPNG());
      const wide = await w.webContents.executeJavaScript(`(() => { const c = document.getElementById('content'); const W = c.getBoundingClientRect().left + c.clientWidth; const out = []; for (const e of c.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.right > W + 1 && e.parentElement && e.parentElement.getBoundingClientRect().right <= W + 1) out.push(e.tagName + '.' + String(e.className).slice(0, 40)); } for (const col of c.querySelectorAll('.side')) { const R = col.getBoundingClientRect().right; for (const e of col.querySelectorAll('*')) if (e.getBoundingClientRect().right > R + 1) { out.push('side:' + e.tagName + '.' + String(e.className).slice(0, 30)); break; } } return out.slice(0, 8); })()`);
      if (wide.length) throw new Error(`Builds tab wider than its space: ${wide.join(', ')}`);
    });
    await step('builds tab: import a build from a link (real hidden-window reader, local page)', async () => {
      const http = require('http');
      // a small guide page built in (the installed app has no test files)
      const page = '<!doctype html><html><head><title>Smoke guide</title><meta name="author" content="Smoke Author"></head><body><main><article>'
        + '<h1>Smoke Battlemage</h1><p>Latest Update: November 19, 2026</p><h2>Skills</h2><table><tr><th>Skill</th><th>Tree</th><th>Cost</th></tr>'
        + [['Double Jump', 'Center', 2], ['Intelligence (first node)', 'Battlemage', 1], ['Eternal Spark 1', 'Battlemage', 1], ['Wand Specialization', 'Battlemage', 3], ['Made Up Skill', 'Healer', 1]]
          .map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')
        + '</table><h2>Gear</h2><ul><li>Weapon: Candlelight Wand</li><li>Head: Vorgoth\'s Soulbound Crown</li><li>Gem: Gem of Burning</li></ul></article></main></body></html>';
      const srv = http.createServer((_q, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page); });
      await new Promise((r) => srv.listen(0, '127.0.0.1', r));
      const url = `http://127.0.0.1:${srv.address().port}/sample-battlemage`;
      try {
        const w = ctx.openMain('builds'); await wait(1200);
        await w.webContents.executeJavaScript(`(() => { const c = document.querySelector('[data-section="link-import"]'); c.querySelector('input.link').value = ${JSON.stringify(url)}; c.querySelector('button.read').click(); })()`);
        await wait(5000);
        const pv = await w.webContents.executeJavaScript("(document.querySelector('.li-preview')||{}).innerText || (document.querySelector('[data-section=\"link-import\"] .error')||{}).textContent || ''");
        report.linkImport = pv.slice(0, 300);
        if (!/skill order table/.test(pv)) throw new Error(`no preview: ${pv.slice(0, 200)}`);
        if (process.env.C33_SHOTS) fs.writeFileSync(`${process.env.C33_SHOTS}/link-preview.png`, (await w.webContents.capturePage()).toPNG());
        await w.webContents.executeJavaScript("document.querySelector('.li-preview button.add').click()"); await wait(1500);
        const got = await w.webContents.executeJavaScript("[!!document.querySelector('[data-section=\"build-notes\"]'), !!document.querySelector('[data-section=\"loadout\"]'), document.querySelectorAll('.tnode.taken').length]");
        report.linkImportBuild = got;
        if (!got[0] || !got[1] || !got[2]) throw new Error(`imported build not shown: ${got}`);
        await w.webContents.executeJavaScript("(document.querySelector('[data-section=\"build-notes\"]')).scrollIntoView()"); await wait(300);
        if (process.env.C33_SHOTS) fs.writeFileSync(`${process.env.C33_SHOTS}/link-build.png`, (await w.webContents.capturePage()).toPNG());
      } finally { srv.close(); }
    });
    await step('import character save', async () => {
      if (!process.env.C33_SMOKE_STEAM) return;
      const list = ctx.charImport.list();
      const r = ctx.charImport.apply(list[0].path);
      if (!r.ok) throw new Error(r.error);
      report.imported = { list: list.map((x) => `${x.name} L${x.level}`), summary: r.summary, equipped: (ctx.store.progress('enshrouded').character || {}).equipped };
      ctx.openMain('builds'); await wait(800);
      if (process.env.C33_SHOTS) {
        const w = ctx.openMain('import'); await wait(1500);
        await w.webContents.executeJavaScript("document.querySelector('[data-save] button.preview') && document.querySelector('[data-save] button.preview').click()"); await wait(800);
        fs.writeFileSync(`${process.env.C33_SHOTS}/import.png`, (await w.webContents.capturePage()).toPNG());
        ctx.openMain('gear'); await wait(1200);
        fs.writeFileSync(`${process.env.C33_SHOTS}/gear.png`, (await w.webContents.capturePage()).toPNG());
        report.overflow = await w.webContents.executeJavaScript(`(() => { const c = document.getElementById('content'); const W = c.getBoundingClientRect().left + c.clientWidth; const out = []; for (const e of c.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.right > W + 1 && e.parentElement && e.parentElement.getBoundingClientRect().right <= W + 1) out.push(e.tagName + '.' + String(e.className).slice(0, 40) + ' ' + Math.round(r.width) + 'px'); } return { W, out: out.slice(0, 12) }; })()`);
        if (report.overflow.out.length) throw new Error(`Gear tab wider than the window: ${report.overflow.out.join(', ')}`);
        await w.webContents.executeJavaScript("(document.querySelector('[data-section=\"gear-db\"]')||document.body).scrollIntoView()"); await wait(300);
        fs.writeFileSync(`${process.env.C33_SHOTS}/gear-db.png`, (await w.webContents.capturePage()).toPNG());
        report.gearSwap = await w.webContents.executeJavaScript(`(async () => {
          const c = () => document.querySelector('[data-section="swap"]');
          const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
          set(c().querySelector('select.slot'), 'chest'); await new Promise(r => setTimeout(r, 200));
          set(c().querySelector('input.item'), 'Radiant Paladin Chestplate'); await new Promise(r => setTimeout(r, 300));
          c().scrollIntoView();
          return { worn: c().querySelectorAll('.worn tr').length, rows: c().querySelectorAll('.swap-table tr').length - 1, db: document.querySelector('[data-section="gear-db"] h3').textContent };
        })()`); await wait(500);
        fs.writeFileSync(`${process.env.C33_SHOTS}/gear-swap.png`, (await w.webContents.capturePage()).toPNG());
        ctx.store.setProgress('enshrouded', { flameLevel: 9, sheetWeapon: { slug: 'abysswalker', name: 'Abysswalker', rarity: 'Legendary', level: 55 }, sheetTarget: 'ancient-b-l-d-r-construct' });
        ctx.broadcast({ type: 'progress-changed', packId: 'enshrouded' }); await wait(900);
        report.sheet = await w.webContents.executeJavaScript(`(() => { const s = document.querySelector('[data-section="sheet"]'); s.scrollIntoView(); const v = (k) => (s.querySelector('[data-stat="' + k + '"] .v') || {}).textContent; return { health: v('health'), shown: v('shown'), hit: v('hit'), dps: v('dps'), vs: v('vs') }; })()`);
        await wait(300);
        fs.writeFileSync(`${process.env.C33_SHOTS}/sheet.png`, (await w.webContents.capturePage()).toPNG());
        report.card = await w.webContents.executeJavaScript(`(async () => { document.querySelector('[data-section="sheet"] [data-gear]').click(); await new Promise(r => setTimeout(r, 300)); const c = document.querySelector('.item-card'); return c ? c.querySelector('.ic-name').textContent + ' | ' + c.querySelector('.ic-damage').textContent : null; })()`);
        fs.writeFileSync(`${process.env.C33_SHOTS}/item-card.png`, (await w.webContents.capturePage()).toPNG());
        await w.webContents.executeJavaScript(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
        ctx.openMain('recipes'); await wait(1200);
        await w.webContents.executeJavaScript("[...document.querySelectorAll('.view-switch button')].find(b=>b.textContent==='Building blocks').click()"); await wait(800);
        fs.writeFileSync(`${process.env.C33_SHOTS}/blocks.png`, (await w.webContents.capturePage()).toPNG());
        ctx.padMode.toggle(); ctx.padMode.nav('DPAD_DOWN'); await wait(400);
        fs.writeFileSync(`${process.env.C33_SHOTS}/padmode.png`, (await ctx.overlays.enshrouded.win.webContents.capturePage()).toPNG());
        ctx.padMode.toggle();
      }
    });
    await step('server world read (host)', async () => {
      if (!process.env.C33_SMOKE_SERVER) return;
      ctx.store.set({ server: { host: { enabled: false, folder: process.env.C33_SMOKE_SERVER } } });
      const r = ctx.serverDebug.readWorld();
      report.serverWorld = { id: r.server.id, name: r.server.name, savedAt: r.world.savedAt, entries: Object.keys(r.world.knowledge).length, research: Object.keys(r.world.research) };
    });
    await step('add profile + switch', () => { const p = ctx.store.addProfile('Smoke'); ctx.act('profile', p.id); });
    await wait(1500);
    for (const w of BrowserWindow.getAllWindows()) report.windows.push({ title: w.getTitle(), visible: w.isVisible(), bounds: w.getBounds(), url: w.webContents.getURL().split('/').pop() });
    for (const wc of webContents.getAllWebContents()) {
      try {
        const info = await wc.executeJavaScript(`({ url: location.pathname.split('/').pop(), text: document.body ? document.body.innerText.slice(0, 160).replace(/\\s+/g,' ') : '', panels: [...document.querySelectorAll('[data-panel]')].map(e=>e.dataset.panel), quests: document.querySelectorAll('[data-quest]').length })`);
        report.windows.push(info);
      } catch (e) { report.errors.push(`inspect: ${e}`); }
    }
    fs.writeFileSync(out, JSON.stringify(report, null, 2));
    ctx.act('quit');
    setTimeout(() => { report.errors.push('quit did not finish within 5 s'); fs.writeFileSync(out, JSON.stringify(report, null, 2)); app.exit(3); }, 5000);
  });
}
function withNoAsarSync(fn) { const b = process.noAsar; process.noAsar = true; try { return fn(); } finally { process.noAsar = b; } }
module.exports = { attach };
