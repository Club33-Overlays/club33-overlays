# Club 33 Overlays (master) + Enshrouded overlay: design (Dec 20, 2026)

Name: **Club 33 Overlays** (Jason's decision): the master app that holds every game overlay. The first overlay is **Enshrouded**. Repo: a new private repo under the Batch-Digital-Studio GitHub org, `Batch-Digital-Studio/club33-overlays` (slug is Claude's call).

## Intent
Jason and his friends want one downloadable overlay app they each install, that sits on top of the game and shows what each person needs, based on the choices they make at setup and while playing. Enshrouded is the first game. The app is a **master** that holds game **packs**, so adding another game later means adding a pack to the same repo, not building a new app.

Why: today Jason has a powerful overlay (the PoE 2 module in his Batch HUD), but it only runs on his PC and depends on his bots, OBS, Discord and Python. His friends can't use it. For Enshrouded the group wants planning and tracking tools on screen while playing, without alt-tabbing to a wiki or Jason's Embervale Codex.

## Who uses it
- Jason and a handful of friends, each on their own Windows PC.
- Not public. Not a stream overlay (Jason's Batch HUD keeps doing that).

## Goals (version 1)
1. **Master app** that any friend installs from a GitHub release:
   - **Overlay window** (Jason's requirements):
     - **Show/hide at any time**: global hotkey that works while the game has focus, a tray menu item, and a hide button on the overlay bar.
     - **Resizable** from its edges and corners, plus drag to move by its bar. Size and position remembered per game.
     - **Stays on screen during gameplay when wanted**: an "always on top" pin toggle (on = stays above the game; off = behaves like a normal window). Plus **lock** (click-through) so it never steals clicks from the game while pinned.
     - Reset position/size from the tray if it ends up off-screen. Same core behaviour as Batch HUD's PoE 2 overlay.
   - A larger **main window** (tabs per tool) for browsing and planning, opened from the tray or a hotkey. The overlay is the glanceable summary; the main window is where people do the detailed work.
   - **First-launch setup with explicit instructions** (Jason's requirement): a step-by-step wizard that explains each step in plain words, with a picture or example where it helps, and a Back button. It cannot be skipped by accident, and it can be reopened any time from Settings / tray ("Run setup again"). Steps:
     1. Welcome: what Club 33 Overlays does, and that it never touches game files or memory.
     2. Your name and first character profile.
     3. Pick game overlays to turn on (Enshrouded for now).
     4. **Enshrouded game setting**: switch Display → Window Mode to Borderless/Windowed, with exactly where the setting is; the app checks `enshrouded_local.json` and shows whether it's done.
     5. Find the game log: auto-detected from Steam library folders, with a Browse button if not found; option to turn the log follower off.
     6. Choose which panels the overlay shows.
     7. **Hotkeys**: show each default (show/hide, lock, always-on-top, open main window), let them change any, and warn on clashes.
     8. Practice: shows the overlay and asks them to try show/hide, move, resize and lock before finishing.
     9. Done: a one-page cheat sheet of the hotkeys, also available later from the tray.
   - Install note in the README/download page: the Windows "unknown publisher" prompt and how to get past it (More info → Run anyway), since it appears before the app's own setup can explain it.
   - **Self-update** from GitHub Releases: friends get a new version only when Jason publishes a release.
   - Loads game packs from a `packs/` folder bundled in the app.
2. **Enshrouded pack** with five tools, all with **personal** progress stored on each person's PC:
   - **Build planner**: plan a character: skill tree points, chosen weapons/armor, and resulting stats **as totals of the listed bonuses** from skill nodes and gear (Jason's decision). No derived damage/health formulas: Enshrouded doesn't publish them. Save multiple named builds. Export/import a build as a short code or file so friends can share builds by pasting (sharing is manual; no sync).
   - **Quest tracker**: all main and side quests with their steps; check off steps/quests; shows what's next and where it starts.
   - **Equipment upgrade tracker / compare**, covering **both** (Jason's decision): (1) compare two items side by side with stat differences (green better, red worse) and a personal "chasing" list of better items; (2) plan **upgrade levels of gear you own** (the game's Item Upgrade menu): per-level cost and stats, current → target level. The pin flow (recipe/upgrade → missing materials → farm locations) works for both.
   - **Farming locations**: for each item/material: where it drops or who sells it, region, which enemy/chest/vendor.
   - **Recipe tracker**: mark recipes unlocked; see ingredients; **pin** a recipe to get a "still needed" material list (quantities entered/checked by hand).
   - **Profiles per character** (Jason's decision): each person can have several character profiles (Jason has 2 characters and 3 worlds); quests, recipes, chasing list, upgrade plans and builds are kept per profile. The overlay and tools show the active profile; switching is quick from the overlay bar or tray. Storage is designed for multiple profiles from the start.
   - **Linked flow**: pinning an upgrade shows its recipe, the missing materials, and a link to where each is farmed.
   - Overlay shows the pinned/chasing items, next quest step, and a quick search box over items, recipes and quests (exact panel set chosen in the wizard).

## Non-goals (version 1)
- **No shared/group progress or sync.** Progress is individual (Jason's decision). No backend server.
- No Enshrouded dedicated-server status, group goals, or Discord integration (raised earlier; deferred).
- No automatic tracking of progress (inventory, quests, recipes, location). Everything is checked off by hand. The only game data used is the plain-text log (session and which screen is open, see below).
- No packs downloaded separately; packs ship inside the app. New game = new release.
- No macOS/Linux build. Windows only.
- Not merging with Batch HUD. Batch HUD stays Jason's personal stream control center; a PoE 2 pack may be ported later as its own project.

## Anti-goals (a failure even if it "works")
- **Anything that touches the game client**: no memory reading, DLL injection, packet capture, input automation or file tampering. Account/ban safety for every friend. (Drawing a separate always-on-top window is fine; that is what Batch HUD already does.)
- Presenting guessed game data as fact. Every item/recipe/quest/location entry carries a source; anything not confirmed for the current game version shows an **unverified** marker in the UI.
- An overlay that steals focus or clicks from the game when locked.
- Requiring friends to install Python, Node or anything else besides the app installer.
- Any secret or token of Jason's (Discord, Twitch, GitHub) bundled into the friend build.

## Constraints
- **Platform:** Electron (Jason picked approach 1). Windows installer + auto-update via GitHub Releases (electron-builder + electron-updater with the GitHub provider is the expected path; builder confirms).
- **Private repo + auto-update:** updates from a *private* repo need a token in the client, which friends shouldn't hold. Builder's call between (a) a public **releases-only** repo that hosts installers while source stays private, or (b) making the source repo public. Must not ship a token. (See "Calls made".)
- **Unsigned app:** no code-signing certificate in v1. Friends will see a SmartScreen "unknown publisher" prompt once (More info → Run anyway). Document this in the README/install page.
- **Overlay only works over borderless/windowed games** (same as Batch HUD). Enshrouded must be set to borderless; the app should say so in setup.
- **Reuse:** Batch HUD's overlay is the reference implementation for window behaviour: `C:\Users\jason\Documents\BatchHUD\ui\main.js` (windows, hotkeys, lock/click-through, position memory), `ui/poe2.html/js/css` (overlay look and rendering helpers), `ui/preload.js`. Port the patterns, not the bot/websocket/Python plumbing.
- **Look:** Jason's style: dark theme, ember/orange accents (Batch brand). Friends see it too, so keep it clean, not stream-branded.

## Game data (Enshrouded pack)
- **Primary source: Jason's Embervale Codex**, newest edition `C:\Users\jason\Downloads\Embervale_Codex_1_0_BUILDS_EDITION.html` (guide version 1.0.0-guide.7, 24 Oct 2026; older editions sit beside it). Its data is already structured: one JSON block in `<script id="codex-data" type="application/json">` with 27 sections, so extraction is a script, not hand entry. What's in it:
  - `quests` 159 (34 with steps; 144 marked as from a recovered-data index, 15 baseline), `recipes` 155 (station, yield, ingredients, craft time), `unlockRecords` 223 (how each item/recipe is unlocked, each with a confidence label), `flames` 10 levels with ingredients, `upgradeGuide` (altar, flame), `locations` 32, `survivors` 28 NPCs, `bosses` 6, `builds` 9 (with skill/gear verification tags), `skills` 9, `spells` 9, `crops` 63, `animals` 15, `changes` 161 (patch/hotfix notes), `sources` 118 with URLs, plus articles, glossary and journey by region.
  - Every entry already carries `sources` and a status/confidence. The extraction maps these to the app's `source` / `verified` fields. Most unlock records are labelled "historical snapshot, not verified for 1.0" or "community extraction": those show as **unverified** in the app.
- **Gaps confirmed:** there's no full equipment list with stats per item and upgrade level, and no complete skill tree. These are what the build planner and the upgrade tracker need most. They have to come from public sources (wiki), so the first release ships those tools with what can be sourced, all marked unverified until checked. The Codex notes it used "a game-file item database" (a third-party community source) for builds; that is fine to cite as a public source, but the app itself never extracts game files.
- **Gaps:** equipment stats and the skill tree may not be fully in the Codex. Fill from public sources (e.g. the community Enshrouded wiki). Respect the source's license (wiki content is commonly CC BY-SA → attribution in the app's About/credits). Completeness for 1.0 is **unverified** until checked.
- **First release ships with what the Codex covers** (Jason's decision); everything else is filled in later releases and marked unverified until confirmed.
- Each data entry has `source` and `verified` (true/false + game version) fields; the UI shows unverified entries with a marker.
- Data lives as versioned JSON in `packs/enshrouded/data/`, so updating data = editing JSON + publishing a release.

## What Jason's PC showed (Dec 20 crawl, read-only)
- **The game writes a live log**: `D:\SteamLibrary\steamapps\common\Enshrouded\enshrouded.log`, with rotated copies in `backup\`. Lines look like `[I 00:00:00,003] [GameUi] Skill Tree opened`. Useful lines:
  - Session: `[Session] ... 'Lobby' to 'Client_Online'` (entered a world) and back to `'Lobby'` (left); `[play] start creation step ...` / `destruction step ...`.
  - Screens: `[GameUi] Skill Tree opened`, `opened Personal Crafting Menu`, `opened NPC Crafting Menu`, `Flame Alter Menu opened` (sic), `Opened Item Upgrade Menu`, `Map Menu opened`, `Journal: Opened Document Browser : Questlog`, `Character Equipment Menu open Submenu: <Slot>`, `toggleHudScreen to <Screen>`, `Shroud Forge Menu opened`.
  - `[twitch_drop] Client Received 'N' Unlocks`.
  - Not logged: deaths, quest completion, loot, recipes learned, character/world names, location.
- Jason's dedicated server runs from `C:\SteamCMD\steamapps\common\EnshroudedServer` (from his server-manager notes). It's out of scope for v1, listed here for a later server-status panel.
- **Use in v1:** an optional log follower in the Enshrouded pack (path auto-detected from Steam library folders, or chosen in setup). It drives an automatic session timer and **context switching**: when the player opens the skill tree the overlay shows the active build; crafting menus → pinned recipe and still-needed list; Item Upgrade → upgrade plan; map → farming spots for pinned items; quest log → next quest step. Each player can turn this off.
- The log can get huge: one file reached 139 MB from ~170k repeated `Wait for Shutdown 'LoginTimeout'` lines. The follower must tail from the end and handle rotation, never read the whole file.
- Jason's game is in exclusive **Fullscreen** (`enshrouded_local.json` → `graphics.windowMode`). The wizard must tell players to switch to borderless/windowed; the app may read (never write) that setting to warn.
- Saves (`*.ksd` in Steam userdata) and game archives (`*.dat`, `*.kfc`) are binary/proprietary: **not read or parsed** (anti-goal).

## How it works (as decided)
```
club33-overlays/ (repo)
├─ app/            master: Electron main + preload, overlay window, main window,
│                  tray, hotkeys, settings store, wizard, updater, pack loader
└─ packs/
   └─ enshrouded/
      ├─ pack.json   id, name, version, setup questions, overlay panels, tools
      ├─ data/       items, recipes, quests, locations, skills (JSON, with source/verified)
      └─ ui/         the pack's tool pages + overlay panels (HTML/JS/CSS)
```
- The master provides packs with: settings/progress storage (per person, per pack, on disk), the overlay frame and panel slots, search, the wizard hooks, and a common look. A pack supplies only its data, its panels/tool pages and its setup questions.
- Progress (checked quests, unlocked recipes, chasing list, saved builds) is stored locally per user; it survives app updates. Export/import of progress as a file is a nice-to-have for backups.

## Approaches considered
1. **Electron, like Batch HUD (chosen).** Reuses Jason's working overlay code; packs as folders; installer + self-update from GitHub Releases. Trade-off: ~150 MB install, higher memory use.
2. **Tauri.** ~10 MB, lighter; same web panels. Trade-off: new Rust toolchain, less reuse, slower to a first version. Kept as a possible later move (panels are portable).
3. **Overwolf.** In-game rendering even in exclusive fullscreen, built-in store. Trade-off: everyone installs Overwolf, platform rules/review/ads, Enshrouded support unverified, doesn't fit "the master lives on Jason's GitHub".

Jason picked 1.

## Calls made (Claude's, for Jason to check)
- Repo slug `club33-overlays`.
- Overlay + a separate main window (overlay alone is too small for a build planner or quest list).
- Packs bundled in the app for v1.
- Build sharing by export/import code, since progress is individual.
- Update hosting must not put a token in the app (releases-only public repo is the leading option).
- Wiki-sourced data (CC BY-SA) comes with attribution and ShareAlike terms; fine for a private friends app, noted for the public/private repo decision.
- Log follower is on by default with an off switch.

## Left to the builder
- Exact Electron libraries (settings store, updater config, packaging), file layout inside `app/`.
- Pack interface details (pack.json schema, how panels register), within the shape above.
- Data schemas for items/recipes/quests/locations/skills, and the extraction script from the Codex.
- Hotkey defaults (avoid clashing with Batch HUD's Ctrl+Shift+L/H/P/O on Jason's PC, and with Enshrouded's keys).
- Main-window layout and styling within the dark/ember look.
- Search implementation.
- Tests: pack loader, settings/progress persistence across updates, recipe "still needed" math, build export/import round trip, overlay lock behaviour smoke test.
