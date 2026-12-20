'use strict';
// Turns one line of Enshrouded's log into an event, or null for everything we don't use.
const SCREENS = [
  [/\[GameUi\] Skill Tree opened/, 'skilltree'],
  [/\[GameUi\] (opened Personal Crafting Menu|opened NPC Crafting Menu|toggleHudScreen to NpcCrafting)\b/, 'crafting'],
  [/\[GameUi\] Opened Item Upgrade Menu/, 'upgrade'],
  [/\[GameUi\] Map Menu opened/, 'map'],
  [/\[GameUi\] Journal: Opened Document Browser : Questlog/, 'questlog'],
  [/\[GameUi\] Flame Alter Menu opened/, 'flame'],
  [/\[GameUi\] Character Equipment Menu opened/, 'equipment'],
  [/\[GameUi\] toggleHudScreen to InGame\b/, 'ingame'],
];

function parseLine(line) {
  const l = String(line || '').replace(/\r$/, '');
  if (!l || l.includes("Wait for Shutdown 'LoginTimeout'")) return null;
  if (/\[Session\] finished transition from 'Lobby' to 'Client_Online'/.test(l)) return { type: 'session_start' };
  if (/\[Session\] finished transition from 'Client_Online' to 'Lobby'/.test(l)) return { type: 'session_end' };
  for (const [re, screen] of SCREENS) if (re.test(l)) return { type: 'screen', screen };
  const td = /\[twitch_drop\] Client Received '(\d+)' Unlocks/.exec(l);
  if (td) return { type: 'twitch_drop', count: +td[1] };
  return null;
}
module.exports = { parseLine };
