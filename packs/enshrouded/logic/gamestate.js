'use strict';
// What the overlay knows about the game right now, built from log events.
const initialGame = () => ({ sessionStart: null, screen: null, drops: 0, lastSessionSec: null });

function reduceGame(g, ev, now = Date.now()) {
  switch (ev && ev.type) {
    case 'session_start': return g.sessionStart ? g : { ...g, sessionStart: now, screen: null };
    case 'session_end': return { ...g, sessionStart: null, screen: null, lastSessionSec: g.sessionStart ? Math.round((now - g.sessionStart) / 1000) : g.lastSessionSec };
    case 'screen': return { ...g, screen: ev.screen === 'ingame' ? null : ev.screen };
    case 'twitch_drop': return { ...g, drops: g.drops + (ev.count || 0) };
    default: return g;
  }
}
module.exports = { reduceGame, initialGame };
