import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
const { parseLine } = require('../../packs/enshrouded/logic/logparse.js');
const lines = fs.readFileSync(new URL('../fixtures/enshrouded_sample.log', import.meta.url), 'utf8').split(/\r?\n/).filter(Boolean);
const find = (s) => lines.find((l) => l.includes(s));

describe('parseLine (real Enshrouded log lines)', () => {
  it('session start and end', () => {
    expect(parseLine(find("from 'Lobby' to 'Client_Online'"))).toEqual({ type: 'session_start' });
    expect(parseLine(find("from 'Client_Online' to 'Lobby'"))).toEqual({ type: 'session_end' });
  });
  it.each([
    ['Skill Tree opened', 'skilltree'], ['opened Personal Crafting Menu', 'crafting'], ['opened NPC Crafting Menu', 'crafting'],
    ['toggleHudScreen to NpcCrafting', 'crafting'], ['Opened Item Upgrade Menu', 'upgrade'], ['Map Menu opened', 'map'],
    ['Opened Document Browser : Questlog', 'questlog'], ['Flame Alter Menu opened', 'flame'], ['Character Equipment Menu opened', 'equipment'],
    ['toggleHudScreen to InGame', 'ingame'],
  ])('%s -> screen %s', (text, screen) => {
    expect(parseLine(find(text))).toEqual({ type: 'screen', screen });
  });
  it('twitch drops with count', () => {
    expect(parseLine(find('twitch_drop'))).toEqual({ type: 'twitch_drop', count: 0 });
  });
  it('ignores noise including the LoginTimeout spam', () => {
    expect(parseLine(find('LoginTimeout'))).toBeNull();
    expect(parseLine(find('HUD Looting Menu opened'))).toBeNull();
    expect(parseLine('')).toBeNull();
    expect(parseLine('garbage')).toBeNull();
    expect(lines.filter((l) => l.includes('LoginTimeout')).map(parseLine).every((x) => x === null)).toBe(true);
  });
  it('handles Windows line endings', () => {
    expect(parseLine(find('Skill Tree opened') + '\r')).toEqual({ type: 'screen', screen: 'skilltree' });
  });
});
