import { describe, it, expect } from 'vitest';
const { createPageReader } = require('../../app/main/pagereader.js');

// A fake Electron: records what the reader asks for, and lets a test decide what the "page" does.
function fakeElectron({ html = '<html><body><main><h1>Build</h1></main></body></html>', load = 'ok', settleMs = 0 } = {}) {
  const made = [];
  class BrowserWindow {
    constructor(opts) {
      this.opts = opts; this.closed = false; this.handlers = {};
      const wc = this.webContents = {
        audioMuted: false, windowOpen: null, events: {},
        setAudioMuted(v) { this.audioMuted = v; },
        setWindowOpenHandler(f) { this.windowOpen = f; },
        on(ev, f) { this.events[ev] = f; },
        executeJavaScript: async () => html,
      };
      this.loadURL = async (url) => { this.url = url; if (load === 'fail') throw new Error('ERR_NAME_NOT_RESOLVED'); if (load === 'hang') return new Promise(() => {}); await new Promise((r) => setTimeout(r, settleMs)); };
      this.isDestroyed = () => this.closed;
      this.destroy = () => { this.closed = true; };
      made.push(this); void wc;
    }
  }
  const sessions = [];
  const session = { fromPartition(name, o) { const s = { name, o, perms: null, dl: null, cleared: false,
    setPermissionRequestHandler(f) { this.perms = f; }, setPermissionCheckHandler(f) { this.permCheck = f; }, on(ev, f) { if (ev === 'will-download') this.dl = f; },
    clearStorageData: async () => { s.cleared = true; } }; sessions.push(s); return s; } };
  return { BrowserWindow, session, made, sessions };
}

describe('page reader (hidden window for the build import)', () => {
  it('loads the page in a hidden, sandboxed window with no node, no preload and a throwaway session, then returns its HTML', async () => {
    const e = fakeElectron();
    const read = createPageReader({ ...e, settleMs: 0 });
    const r = await read('https://hacktheminotaur.com/enshrouded/build/');
    expect(r).toEqual({ ok: true, url: 'https://hacktheminotaur.com/enshrouded/build/', html: '<html><body><main><h1>Build</h1></main></body></html>' });
    const w = e.made[0];
    expect(w.opts.show).toBe(false);
    expect(w.opts.webPreferences).toMatchObject({ sandbox: true, nodeIntegration: false, contextIsolation: true, javascript: true });
    expect(w.opts.webPreferences.preload).toBeUndefined();
    expect(e.sessions[0].name).not.toMatch(/^persist:/);
    expect(w.webContents.audioMuted).toBe(true);
    expect(w.closed).toBe(true);
    expect(e.sessions[0].cleared).toBe(true);
  });
  it('refuses pop-ups, downloads and permission requests', async () => {
    const e = fakeElectron();
    await createPageReader({ ...e, settleMs: 0 })('https://example.com/');
    expect(e.made[0].webContents.windowOpen({ url: 'https://ads.example' })).toEqual({ action: 'deny' });
    let prevented = false; e.sessions[0].dl({ preventDefault: () => { prevented = true; } });
    expect(prevented).toBe(true);
    let answer = null; e.sessions[0].perms(null, 'media', (ok) => { answer = ok; });
    expect(answer).toBe(false);
  });
  it('only reads http and https links', async () => {
    const e = fakeElectron();
    const read = createPageReader({ ...e, settleMs: 0 });
    for (const u of ['file:///C:/Windows/win.ini', 'javascript:alert(1)', 'chrome://settings', 'not a url']) expect((await read(u)).ok).toBe(false);
    expect(e.made).toHaveLength(0);
  });
  it('gives up after the time limit and closes the window', async () => {
    const e = fakeElectron({ load: 'hang' });
    const r = await createPageReader({ ...e, timeoutMs: 50, settleMs: 0 })('https://slow.example/');
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/took too long/);
    expect(e.made[0].closed).toBe(true);
  });
  it('reports a page that won’t load', async () => {
    const e = fakeElectron({ load: 'fail' });
    const r = await createPageReader({ ...e, settleMs: 0 })('https://nowhere.example/');
    expect(r).toMatchObject({ ok: false });
    expect(r.error).toMatch(/couldn’t open/);
    expect(e.made[0].closed).toBe(true);
  });
  it('cuts a very large page down to the size limit', async () => {
    const e = fakeElectron({ html: 'x'.repeat(100) });
    const r = await createPageReader({ ...e, settleMs: 0, maxBytes: 10 })('https://big.example/');
    expect(r.html).toHaveLength(10);
  });
});
