'use strict';
// Wires Live position into the app: off by default; when the player turns it on (World map), it finds the game,
// reads the camera record a few times a second and sends { u, v, heading } to the pages. Windows only.
// Every step is written to %APPDATA%\Club 33 Overlays\logs\livepos.log so a failed test can be read later.
const fs = require('fs');
const path = require('path');
const { app, ipcMain } = require('electron');
const { loadLiveMem } = require('./livemem');
const { createLivePos } = require('./livepos');

const TICK_MS = 250, RETRY_MS = 10000, SAMPLE_LOG_MS = 2000, LOG_MAX = 512 * 1024;

function attach(ctx, { mem = loadLiveMem() } = {}) {
  const logFile = path.join(app.getPath('userData'), 'logs', 'livepos.log');
  const log = (msg) => {
    try {
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      if (fs.existsSync(logFile) && fs.statSync(logFile).size > LOG_MAX) fs.renameSync(logFile, `${logFile}.old`);
      fs.appendFileSync(logFile, `${new Date().toISOString()} ${msg}\n`);
    } catch { /* logging must never break the app */ }
  };
  let lp = null, timer = null, retry = null, lastSampleLog = 0, busy = false;
  const settings = () => ctx.store.get().livePosition || { enabled: false, headingOffset: 0 };

  const emit = (ev) => {
    ctx.broadcast(ev);
    if (ev.type === 'live-pos' && Date.now() - lastSampleLog > SAMPLE_LOG_MS) {
      lastSampleLog = Date.now();
      log(`pos x ${ev.x.toFixed(1)} y ${ev.y.toFixed(1)} z ${ev.z.toFixed(1)} u ${ev.u.toFixed(5)} v ${ev.v.toFixed(5)} yaw ${ev.yaw.toFixed(1)} heading ${ev.heading}`);
    }
  };

  function stop() {
    clearInterval(timer); clearTimeout(retry); timer = null; retry = null;
    if (lp) lp.stop();
    lp = null;
  }

  async function start() {
    stop();
    if (!settings().enabled) return;
    if (!mem) { log('memory access not available on this system'); ctx.broadcast({ type: 'live-status', state: 'unavailable' }); return; }
    log(`starting (app ${app.getVersion()})`);
    lp = createLivePos({ mem, emit, log, headingOffset: () => settings().headingOffset || 0 });
    await lp.start();
    const st = lp && lp.status().state;
    if (st === 'no-game' || st === 'no-access') { retry = setTimeout(start, RETRY_MS); return; }
    timer = setInterval(async () => {
      if (busy || !lp) return;
      busy = true;
      try { await lp.tick(); } catch (e) { log(`tick error ${e && e.message}`); }
      busy = false;
    }, TICK_MS);
  }

  let wasOn = !!settings().enabled;
  ctx.hooks.onLiveSettings = (s) => { const on = !!(s && s.enabled); if (on !== wasOn) { wasOn = on; start(); } };
  ipcMain.handle('livepos:status', () => ({ enabled: !!settings().enabled, available: !!mem, ...(lp ? lp.status() : { state: 'off' }) }));
  // Face north in the game (the compass at the top of the screen), then press "Set north": the current yaw becomes 0°.
  ipcMain.handle('livepos:calibrate', () => {
    const last = lp && lp.status().last;
    if (!last) return { ok: false, error: 'No live position yet.' };
    const headingOffset = -last.yaw;
    ctx.applySettings({ livePosition: { headingOffset } });
    log(`north set: yaw ${last.yaw.toFixed(1)} -> offset ${headingOffset.toFixed(1)}`);
    return { ok: true, headingOffset };
  });
  app.on('before-quit', stop);
  start();
  return { start, stop };
}

module.exports = { attach };
