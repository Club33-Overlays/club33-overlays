'use strict';
// Reads a web page for the "Import from a link" box on the Builds tab. Many build sites draw their content with
// their own scripts, so a plain download isn't enough: the page is opened in a hidden window, left to finish
// drawing, and its HTML is handed back. The window is locked down: sandboxed, no Node, no preload, its own
// in-memory session (no cookies or logins kept), no pop-ups, downloads or permissions, sound off, and a time
// limit. The HTML is only ever parsed as data by the Builds tab (DOMParser); nothing from it runs in the app.

let seq = 0;

function createPageReader({ BrowserWindow, session, timeoutMs = 25000, settleMs = 1500, maxBytes = 8 * 1024 * 1024 }) {
  return async function readPage(url) {
    let u;
    try { u = new URL(String(url)); } catch { return { ok: false, error: 'That isn’t a web address.' }; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, error: 'Only http and https links can be read.' };

    const ses = session.fromPartition(`c33-page-${Date.now()}-${++seq}`, { cache: false });
    ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    if (ses.setPermissionCheckHandler) ses.setPermissionCheckHandler(() => false);
    ses.on('will-download', (e) => e.preventDefault());
    const win = new BrowserWindow({
      show: false, width: 1280, height: 900,
      webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true, javascript: true, webSecurity: true, session: ses, offscreen: false, backgroundThrottling: false },
    });
    win.webContents.setAudioMuted(true);
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-attach-webview', (e) => e.preventDefault());

    let timer = null;
    const done = () => { clearTimeout(timer); if (!win.isDestroyed()) win.destroy(); ses.clearStorageData().catch(() => {}); };
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve({ ok: false, error: 'The page took too long to open.' }), timeoutMs); });
    const work = (async () => {
      try { await win.loadURL(u.href, { userAgent: undefined }); } catch (e) { return { ok: false, error: `The app couldn’t open that page (${String(e && e.message || e).slice(0, 120)}).` }; }
      if (settleMs) await new Promise((r) => setTimeout(r, settleMs));   // let the page's own scripts draw the build
      const html = String(await win.webContents.executeJavaScript('document.documentElement.outerHTML', true) || '');
      return { ok: true, url: u.href, html: html.length > maxBytes ? html.slice(0, maxBytes) : html };
    })();
    try { return await Promise.race([work, timeout]); } finally { done(); }
  };
}

function attach(ctx) {
  const { BrowserWindow, session, ipcMain } = require('electron');
  const read = createPageReader({ BrowserWindow, session });
  ipcMain.handle('web:read-page', (_e, url) => read(url));
  return read;
}

module.exports = { createPageReader, attach };
