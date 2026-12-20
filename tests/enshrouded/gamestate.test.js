import { describe, it, expect } from 'vitest';
const { reduceGame, initialGame } = require('../../packs/enshrouded/logic/gamestate.js');

describe('reduceGame', () => {
  it('starts and stops the session timer', () => {
    let g = reduceGame(initialGame(), { type: 'session_start' }, 1000);
    expect(g.sessionStart).toBe(1000);
    g = reduceGame(g, { type: 'screen', screen: 'crafting' }, 2000);
    expect(g.screen).toBe('crafting');
    g = reduceGame(g, { type: 'session_end' }, 5000);
    expect(g).toMatchObject({ sessionStart: null, screen: null, lastSessionSec: 4 });
  });
  it('a second session_start does not reset a running timer', () => {
    let g = reduceGame(initialGame(), { type: 'session_start' }, 1000);
    g = reduceGame(g, { type: 'session_start' }, 9000);
    expect(g.sessionStart).toBe(1000);
  });
  it('ingame clears the context screen; twitch drops are counted', () => {
    let g = reduceGame(initialGame(), { type: 'screen', screen: 'map' }, 1);
    g = reduceGame(g, { type: 'screen', screen: 'ingame' }, 2);
    expect(g.screen).toBe(null);
    g = reduceGame(g, { type: 'twitch_drop', count: 2 }, 3);
    expect(g.drops).toBe(2);
  });
  it('returns the same object for unknown events', () => {
    const g = initialGame();
    expect(reduceGame(g, { type: 'nope' }, 1)).toBe(g);
  });
});
