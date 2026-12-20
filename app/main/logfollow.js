'use strict';
// Follows enshrouded.log (if the player allowed it) and broadcasts game state to the overlay.
const path = require('path');
const fs = require('fs');
const { createTail } = require('../core/tail');
const { detectGame } = require('../core/steam');
const { parseLine } = require('../../packs/enshrouded/logic/logparse');
const { reduceGame, initialGame } = require('../../packs/enshrouded/logic/gamestate');

function attach(ctx) {
  let tail = null;
  ctx.state.game = { enshrouded: initialGame() };
  const push = () => ctx.broadcast({ type: 'game', packId: 'enshrouded', state: ctx.state.game.enshrouded });

  function start() {
    if (tail) { tail.stop(); tail = null; }
    const s = ctx.store.get();
    if (!s.logFollower.enabled || !s.packs.enabled.includes('enshrouded')) return;
    let file = s.logFollower.path;
    if (!file) { const dir = detectGame('Enshrouded'); if (dir) file = path.join(dir, 'enshrouded.log'); }
    if (!file) return;
    tail = createTail(file, (line) => {
      const ev = parseLine(line);
      if (!ev) return;
      const next = reduceGame(ctx.state.game.enshrouded, ev);
      if (next !== ctx.state.game.enshrouded) { ctx.state.game.enshrouded = next; push(); }
    }, { pollMs: 1000, fs });
  }
  ctx.hooks.onLogSettings = () => { ctx.state.game.enshrouded = initialGame(); push(); start(); };
  ctx.hooks.afterReady.push(start);
  const prev = ctx.hooks.onPacksChanged;
  ctx.hooks.onPacksChanged = () => { if (prev) prev(); start(); };
}
module.exports = { attach };
