'use strict';
// Reads (never writes) Enshrouded's display setting so setup can tell players to switch to borderless.
const fs = require('fs');
const path = require('path');

function readWindowMode(gameDir) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(gameDir, 'enshrouded_local.json'), 'utf8'));
    const v = j && j.graphics && j.graphics.windowMode;
    return typeof v === 'string' ? v : null;
  } catch { return null; }
}

function windowModeStatus(mode) {
  if (!mode) return { ok: null, text: "Couldn't read the game's display setting — check it in the game." };
  if (/fullscreen/i.test(mode) && !/borderless/i.test(mode)) return { ok: false, text: 'Still on Fullscreen' };
  return { ok: true, text: 'Ready' };
}
module.exports = { readWindowMode, windowModeStatus };
