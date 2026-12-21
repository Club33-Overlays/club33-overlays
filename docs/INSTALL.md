# Installing Club 33 Overlays

Club 33 Overlays puts a small, movable window on top of your game. The first game is **Enshrouded**: quest tracker, recipe tracker, farming locations, gear compare and upgrade planner, and a build planner.

It **never changes game files or game memory**. Only if you turn on **Live position** (World map, off by default) does it read your position and camera direction from the game's memory, read-only. It only reads Enshrouded's own text log (to know when you open a menu) and its display setting.

## 1. Download

Get the newest `Club-33-Overlays-Setup-<version>.exe` from the **Releases** page Jason shares with you:
`https://github.com/Club33-Overlays/club33-overlays-releases/releases/latest`

## 2. Get past the Windows warning (one time)

The app isn't signed with a paid certificate, so Windows shows a blue box: **"Windows protected your PC"**.

1. Click **More info**.
2. Click **Run anyway**.

Your browser may also say the file "isn't commonly downloaded". Choose **Keep** (in Chrome: the download bar → ⋮ → **Keep**).

## 3. Install

Double-click the Setup file. It installs for your Windows user (no admin), adds **Club 33 Overlays** shortcuts on your desktop and in the Start menu, and starts the app. Coming from the old zip version? Install this, then delete the old folder: your progress is kept.

**Updates are automatic from now on.** The app checks about every minute, downloads new versions in the background and shows **Restart to update**. If a new version ever fails to start, run the previous Setup.exe from the downloads page to go back; the next release will fix it. The main window shows **Update failed — Download report** when it can: give that .md file to Claude.

## 4. First launch: setup

Setup walks you through 10 short steps:

1. What the app does (and that it doesn't touch the game).
2. Your name and character.
3. Which games (Enshrouded).
4. **Switch Enshrouded to Borderless:** in Enshrouded open **Settings → Display → Window Mode** and choose **Borderless** (or Windowed). The overlay can't show over Fullscreen. Setup checks it for you.
5. Find the game log (found automatically, or press Browse and pick `enshrouded.log` in the Enshrouded install folder). You can turn this off.
6. Which panels the overlay shows.
7. Hotkeys.
8. Controller: turn controller access on/off and pick the combo to hold.
9. Try it out: hide/show, move, resize and lock the overlay.
10. Cheat sheet.

Run setup again any time: **tray icon** (bottom-right of the taskbar, the orange "33") → **Run setup again**.

## Hotkeys (defaults)

| Action | Keys |
|---|---|
| Show / hide the overlay | **Ctrl+Alt+E** |
| Lock (clicks pass through to the game) | **Ctrl+Alt+L** |
| Always on top on/off | **Ctrl+Alt+T** |
| Open the main window | **Ctrl+Alt+M** |

- Move the overlay by dragging its top bar. Resize from any edge or the orange corner.
- Lost it off-screen? Tray icon → **Reset overlay position**.

## Playing on a controller

Hold **both sticks in (L3 + R3) for 1 second**: the overlay pops up, ready for your controller.

| Button | Does |
|---|---|
| D-pad | Move the yellow highlight |
| A | Press the highlighted thing |
| Y | Open the full app (LB / RB switch tabs there) |
| B | Back; on the overlay it closes controller mode and returns you to the game |

Hold L3 + R3 again to close it. You can pick another combo in setup (View + Menu, or LB + RB + View).
Not working (for example a PlayStation pad)? In Steam, open Enshrouded's controller settings and map a button chord to **Ctrl+Alt+E** (show/hide the overlay).

## Import your character

Press **⬇** on the overlay, or open the **Import** tab in the main window. Pick your character, check the summary, press **Apply**. It fills in:
- your level, and your learned skills as a build named "From game" (Builds tab);
- the gear you're wearing;
- the items in your bags, so "Still needed" knows what you already have.

It reads a copy of your save; the game's file is never changed. Quest progress and chest contents aren't in the character save, so those stay manual. Import again whenever you like.

## Building blocks

Recipes tab → **Building blocks**: all 79 blocks in the 7 region sets, with "found / total" per set and the set's XP. 🔍 **Find** blocks unlock when you loot a sample in the world (it says where); ⛏ **Material** blocks unlock when you first get their material. Import ticks the ones you have; you can tick others by hand.

## Server progress (shared)

Whoever runs the dedicated server on their PC (Zac) turns on sharing once:
1. Import tab → **Server progress** → tick **I host the server on this PC**.
2. Paste the upload key Jason gives you → **Save key**. (It's stored encrypted on your PC and never shown again.)
3. If it says it can't find the server, press **Pick folder…** and choose the server's `savegame` folder.

From then on the app reads a copy of the server's world save every 5 minutes and shares what changed. Everyone else's app picks it up within 5 minutes, with no setup: blocks and recipes known on the server show **✓ on the server**. Quests from the server aren't decoded yet.

## Updates

The app updates itself: it checks about every minute, downloads in the background and shows **Restart to update** in the main window and on the overlay. Press it and the app restarts on the new version. Your progress is kept.

## Your progress

Saved on your PC per character, in `%APPDATA%\Club 33 Overlays\data`. Updates keep it. Uninstalling the app doesn't delete it.

## Uninstall

Windows Settings → Apps → Installed apps → **Club 33 Overlays** → Uninstall.
