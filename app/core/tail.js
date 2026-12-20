'use strict';
// Follows a growing log file: starts at the end, reads only new bytes, survives the file being
// replaced (game restart) or missing. Never reads the whole history.
const realFs = require('fs');

function createTail(file, onLine, { pollMs = 1000, fs = realFs } = {}) {
  let pos = null, ino = null, partial = '', timer = null, stopped = false;
  const buf = Buffer.alloc(64 * 1024);

  function readNew(size) {
    let fd;
    try {
      fd = fs.openSync(file, 'r');
      while (pos < size) {
        const n = fs.readSync(fd, buf, 0, Math.min(buf.length, size - pos), pos);
        if (n <= 0) break;
        pos += n;
        partial += buf.toString('utf8', 0, n);
        const parts = partial.split('\n');
        partial = parts.pop();
        for (const p of parts) { const line = p.replace(/\r$/, ''); if (line) onLine(line); }
      }
    } catch { /* file vanished mid-read: next poll handles it */ } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch { /* ignore */ } }
  }

  function poll() {
    if (stopped) return;
    let st = null;
    try { st = fs.statSync(file); } catch { st = null; }
    if (!st) { pos = 0; ino = null; partial = ''; }   // missing: read from the start once it appears
    else {
      const id = `${st.ino}:${st.birthtimeMs}`;
      if (pos === null) { pos = st.size; ino = id; }               // first look: skip history
      else if (ino === null) { ino = id; pos = 0; partial = ''; }  // file appeared: read from start
      else if (id !== ino || st.size < pos) { ino = id; pos = 0; partial = ''; }   // replaced or truncated
      if (st.size > pos) readNew(st.size);
    }
    timer = setTimeout(poll, pollMs);
  }
  poll();
  return { stop() { stopped = true; clearTimeout(timer); } };
}
module.exports = { createTail };
