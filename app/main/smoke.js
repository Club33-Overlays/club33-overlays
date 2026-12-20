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
    for (const tab of ['quests', 'recipes', 'farming', 'gear', 'builds', 'cheatsheet', 'about']) await step(`main tab ${tab}`, () => ctx.openMain(tab));
    await step('shots', async () => {
      if (!process.env.C33_SHOTS) return;
      ctx.openMain('recipes'); await wait(800);
      let i = 0;
      for (const w of BrowserWindow.getAllWindows()) { const img = await w.webContents.capturePage(); fs.writeFileSync(`${process.env.C33_SHOTS}/shot-${i++}-${w.getTitle().replace(/[^A-Za-z0-9]+/g, '_')}.png`, img.toPNG()); }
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
module.exports = { attach };
