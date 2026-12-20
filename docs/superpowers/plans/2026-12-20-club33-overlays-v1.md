# Club 33 Overlays v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Windows Electron app, "Club 33 Overlays", that friends install. It holds game packs; v1 ships the Enshrouded pack (quest tracker, recipe tracker, farming locations, equipment compare + upgrade planner, build planner) with a resizable, always-on-top, show/hide, click-through overlay, a main window, a 9-step first-run wizard and an optional game-log follower.

**Architecture:** Plain JavaScript (CommonJS in main, ES modules in renderer), no framework, same style as Batch HUD. Pure logic lives in `app/core/` and `packs/enshrouded/logic/` and is unit-tested in Node with vitest; Electron glue (`app/main/`) is thin and smoke-tested on Jason's PC. Game data is JSON extracted once from the Embervale Codex by a script.

**Tech Stack:** Electron (latest stable), electron-builder (NSIS installer), electron-updater (GitHub provider), vitest + jsdom for tests. No other runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-20-club33-overlays-design.md`

## Global Constraints

- App name **Club 33 Overlays**; appId `com.batchdigitalstudio.club33overlays`; repo `Batch-Digital-Studio/club33-overlays`.
- Windows only. No code signing in v1.
- Never read/write game memory, inject, capture packets, automate input, or read `.ksd` saves / `.dat` / `.kfc` archives. The only game files touched: `enshrouded.log` (read, tail) and `enshrouded_local.json` (read only).
- No token, key or secret of Jason's in the app or repo.
- Progress is personal, stored locally, per **character profile**; survives app updates (stored under `app.getPath('userData')`, never inside the install dir).
- Every data entry has `source` (string or list) and `verified` (`true`/`false`); UI shows an **unverified** marker when `verified !== true`.
- Build stats = sums of listed bonuses only. No derived damage/health formulas.
- Look: dark background, ember/orange accent (`#ff7a1a`), readable at 1440p.
- Default hotkeys must not use Batch HUD's `Ctrl+Shift+L/H/P/O`. Defaults: show/hide `Ctrl+Alt+E`, lock `Ctrl+Alt+L`, always-on-top `Ctrl+Alt+T`, main window `Ctrl+Alt+M`.

## Review Focus

1. **Overlay saved off-screen** (monitor unplugged / resolution change): on launch it must reappear fully on a connected display. → Task 4 test `clampToDisplays`.
2. **Corrupt or half-written settings file** (crash mid-save): app starts with defaults, keeps a `.bak` of the bad file, never crashes. → Task 1 test `loads defaults and backs up corrupt file`.
3. **Hotkey already taken by another app**: registration failure is reported in the wizard/settings, the app keeps running and the other hotkeys still work. → Task 4 test `reports failed registrations`.
4. **Game log rotated, missing, or huge** (139 MB of `LoginTimeout` spam): follower reads only from the end, survives the file being replaced, ignores noise. → Task 8 tests.
5. **Codex entries with loose ingredients** (`"Any wood"`, missing qty, empty steps): extraction keeps them, math treats missing qty as 1 and flags unverified. → Task 2 + Task 3 tests.

---

### Task 1: Repo scaffold + settings/profile store

**Files:**
- Create: `package.json`, `.gitignore`, `vitest.config.js`, `README.md` (stub), `app/core/store.js`
- Test: `tests/core/store.test.js`

**Interfaces:**
- Produces: `createStore(dir: string) -> Store` where Store has `get(): Settings`, `set(patch: object): Settings` (deep-merge, atomic write via temp file + rename), `profiles(): Profile[]`, `addProfile(name: string) -> Profile`, `activeProfile(): Profile`, `setActiveProfile(id)`, `progress(packId: string): object`, `setProgress(packId, patch)` (deep merge into the active profile's progress).
- Settings shape: `{ version: 1, user: { name }, packs: { enabled: string[] }, overlay: { [packId]: { bounds:{x,y,width,height}, pinned: true, locked: false, visible: true, panels: string[] } }, hotkeys: { toggle, lock, pin, main }, logFollower: { enabled: true, path: null }, setupDone: false, activeProfileId }`.
- Profile shape: `{ id, name, progress: { [packId]: {...} } }`. Files: `settings.json`, `profiles.json` in `dir`.

- [ ] **Step 1: Write failing tests** — `creates defaults when empty dir` (setupDone false, hotkeys equal the Global Constraints defaults, one profile named "Main"); `set deep-merges and persists across createStore`; `loads defaults and backs up corrupt file` (write `{"ver` to settings.json → get() returns defaults and `settings.json.bak` exists); `progress is per profile` (setProgress on profile A, switch to B → progress('enshrouded') is `{}`).
- [ ] **Step 2: Run** `npx vitest run tests/core/store.test.js` — expect FAIL (module missing).
- [ ] **Step 3: Implement `app/core/store.js`** with `fs` only; profile ids via `crypto.randomUUID()`.
- [ ] **Step 4: Run tests** — expect PASS.
- [ ] **Step 5: Commit** `git add -A && git commit -m "scaffold + settings/profile store"`

### Task 2: Codex extraction → Enshrouded pack data

**Files:**
- Create: `tools/extract_codex.js`, `packs/enshrouded/data/{quests,recipes,locations,unlocks,flames,altars,survivors,bosses,skills,builds,items,meta}.json`
- Test: `tests/tools/extract_codex.test.js`, fixture `tests/fixtures/codex_mini.html`

**Interfaces:**
- Produces: `extractCodex(html: string) -> { quests, recipes, locations, unlocks, flames, altars, survivors, bosses, skills, builds, items, meta }`; CLI `node tools/extract_codex.js <codex.html> <outDir>`.
- Source: the JSON inside `<script id="codex-data" type="application/json">`. Field mapping:
  - quest → `{ id, name, giver, region, main, steps: string[], reward, prereq, url, source: sources, verified: status === 'baseline' }`
  - recipe → `{ id, name, station, yield: yield_, seconds, ingredients: [{name, qty}], category, source: sources, verified: status === 'baseline' }`
  - unlock → `{ id, name, category, method, unlock, url, source, verified: confidence starts with 'verified 1.0' }`
  - flames (`flames[]`) and altars (`upgradeGuide.altar[]`) → `{ level, ingredients: [{name, qty}], ... , verified: false unless status==='baseline' }`
  - locations/survivors/bosses/skills/builds copied with `source` + `verified: status in ['baseline','official']` (missing status → false).
  - `items`: seeded from `builds[].gear` entries (name, slot if present, `verified: false`); empty stats allowed. `meta`: Codex `meta` plus `extractedAt`.
- Real input: `C:\Users\jason\Downloads\Embervale_Codex_1_0_BUILDS_EDITION.html` (copy into `tools/input/`, gitignored).

- [ ] **Step 1: Write failing tests** on the mini fixture (2 quests one with steps, 2 recipes one with `"Any wood"` and one ingredient missing `qty`, 1 flame, 1 altar level): counts match; `"Any wood"` ingredient kept; missing qty becomes `null`; `verified` mapping per rules above; throws `Error('codex-data block not found')` on HTML without the block.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** `extractCodex` + CLI writer (pretty JSON, sorted by name).
- [ ] **Step 4: Run** — PASS. Then run the CLI on the real Codex; expect quests 159, recipes 155, unlocks 223, flames 10.
- [ ] **Step 5: Commit** (data files included).

### Task 3: Enshrouded logic — recipes, upgrades, compare, builds, search

**Files:**
- Create: `packs/enshrouded/logic/{recipes,upgrades,compare,builds,search}.js`
- Test: `tests/enshrouded/logic.test.js`

**Interfaces:**
- `stillNeeded(recipe, crafts: number, have: {[name]: number}) -> [{name, need, have, missing, unknownQty: boolean}]` — qty `null` counts as 1 with `unknownQty: true`.
- `mergeNeeds(lists[]) -> same shape` (sums across pinned recipes/upgrades).
- `upgradeCost(levels: [{level, ingredients}], from: number, to: number) -> [{name, qty}]` (sum of levels `from+1..to`; throws if `to < from` or level missing).
- `compareItems(a, b) -> [{stat, a, b, diff, better: 'a'|'b'|'same'}]` over the union of `stats` keys; missing stat = 0; `lowerIsBetter` set: `['weight','durabilityLoss']`.
- `buildTotals(build: {nodes:[{bonuses:{[stat]:number}}], gear:[{stats:{}}]}) -> {[stat]: number}`.
- `encodeBuild(build) -> string` / `decodeBuild(code) -> build`: `C33E1:` + base64url(JSON); decode throws `Error('not a Club 33 build code')` on bad prefix/JSON.
- `search(index, query, limit=20) -> [{kind, id, name, score}]` across quests/recipes/items/locations/unlocks; case-insensitive, prefix beats substring.

- [ ] **Step 1: Write failing tests** for each function, including: stillNeeded with crafts=3 and partial have; null qty → unknownQty; upgradeCost 1→3 sums levels 2 and 3 using the real altar data (Shroud Core 1 + 5 = 6); compare marks lower weight better; build code round-trip and bad-code error; search ranks "Wood Acid" above "Hardwood Acid"-style substring for query "wood".
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS. **Step 5: Commit.**

### Task 4: Electron shell — overlay window, tray, hotkeys

**Files:**
- Create: `app/main/main.js`, `app/main/windows.js`, `app/main/hotkeys.js`, `app/main/tray.js`, `app/main/preload.js`, `app/core/geometry.js`, `app/core/packs.js`, `packs/enshrouded/pack.json`
- Test: `tests/core/geometry.test.js`, `tests/core/packs.test.js`, `tests/main/hotkeys.test.js`

**Interfaces:**
- `clampToDisplays(bounds, workAreas: [{x,y,width,height}]) -> bounds` — if less than 100×40 px of the window is visible on any work area, move it to the primary work area's top-right with 24 px margin; shrink to fit if larger than the work area; min size 260×140.
- `loadPacks(dir) -> [{id, name, version, dir, panels, tools, setup}]` — validates `pack.json` (`id`, `name`, `version`, `panels[]`, `tools[]` required); invalid packs are skipped with a logged reason, never throw.
- `registerHotkeys(globalShortcut, map: {toggle,lock,pin,main}, handlers) -> {ok: string[], failed: [{action, accel}]}` (uses `globalShortcut.register` return value; unregisters previous first).
- Overlay window: frameless, transparent, `resizable: true`, `skipTaskbar: true`, `alwaysOnTop` = settings `pinned` using level `'screen-saver'`; lock = `setIgnoreMouseEvents(true, {forward:true})` + `focusable:false`; bounds saved (debounced 500 ms) on move/resize; restored through `clampToDisplays` on launch and on `screen` `display-removed`/`display-metrics-changed`.
- Tray menu: Show/hide overlay, Lock/Unlock, Always on top ✓, Open main window, Profile ▸ (list + switch), Hotkey cheat sheet, Run setup again, Reset overlay position, Check for updates, Quit.
- IPC (preload `window.c33`): `getState()`, `setSettings(patch)`, `getProgress(packId)`, `setProgress(packId, patch)`, `listProfiles()`, `switchProfile(id)`, `addProfile(name)`, `packData(packId, name)`, `onEvent(cb)`, `overlay.toggle/lock/pin()`, `openMain(tab?)`. `contextIsolation: true`, `nodeIntegration: false`.
- Reference implementation to port patterns from: Batch HUD `ui/main.js`, `ui/preload.js`, `ui/overlay.*` (window flags, lock, position memory).

- [ ] **Step 1: Write failing tests**: geometry (fully off-screen → moved on; partially visible ≥100×40 → unchanged; bigger than work area → shrunk); packs (valid pack loaded, missing `id` skipped, malformed JSON skipped); hotkeys with a fake globalShortcut returning false for one accel → `failed` lists it, others `ok`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** the pure modules, then the Electron glue. **Step 4: Run** — PASS.
- [ ] **Step 5: Smoke on Jason's PC** (`npm start`): overlay shows, resizes from edges, hotkeys toggle/lock/pin, stays above borderless Enshrouded when pinned, survives restart in the same spot. Record result in `docs/superpowers/plans/smoke-log.md`.
- [ ] **Step 6: Commit.**

### Task 5: Main window + Enshrouded tools UI

**Files:**
- Create: `app/renderer/main.html`, `app/renderer/main.js`, `app/renderer/ui.js` (tiny `h()` DOM helper + unverified badge), `app/renderer/theme.css`, `packs/enshrouded/ui/{quests,recipes,farming,gear,builds}.js`
- Test: `tests/enshrouded/ui.test.js` (jsdom, fake `window.c33`)

**Interfaces:**
- Each tool module exports `render(root: HTMLElement, ctx: {data, progress, setProgress, openTool}) -> void`.
- Progress keys under `progress.enshrouded`: `quests: {[id]: {done: bool, steps: bool[]}}`, `recipes: {unlocked: {[id]: true}, pinned: [{id, crafts}]}`, `have: {[material]: number}`, `chasing: [itemId]`, `upgrades: [{itemId, from, to}]`, `builds: [{id, name, nodes, gear}]`, `activeBuildId`.
- Tabs: Quests (filter region/main/done, step checkboxes, next step shown), Recipes (unlock ✓, pin with crafts count, still-needed list from `mergeNeeds`, "where to farm" links), Farming (material → unlocks/locations/survivors mentioning it; search), Gear (compare two items via `compareItems`, chasing list, upgrade plans via `upgradeCost`; user can add a custom item with stats), Builds (pick skills/nodes and gear, totals via `buildTotals`, save/rename/delete, Copy code / Paste code).
- Unverified entries show the badge `unverified` with tooltip listing sources.

- [ ] **Step 1: Write failing jsdom tests**: checking a quest step calls setProgress with `steps[i]=true`; pinning a recipe shows its still-needed list; unverified badge appears for `verified:false`; paste of a bad build code shows "not a Club 33 build code" without throwing.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS. **Step 5: Commit.**

### Task 6: Overlay panels + profile switcher

**Files:**
- Create: `app/renderer/overlay.html`, `app/renderer/overlay.js`, `packs/enshrouded/ui/panels.js`
- Test: `tests/enshrouded/panels.test.js`

**Interfaces:**
- Panels (ids used in `settings.overlay.enshrouded.panels`): `chasing` (pinned recipes/upgrades/chasing items with missing materials and a ▸ farm link that opens the main window Farming tab), `nextQuest`, `search` (uses `search()`; Enter opens the hit in the main window), `session` (timer from Task 8 events), `context` (filled by Task 8).
- Overlay bar: grip, profile name (click → switch), pin, lock, hide buttons. Edges resize.
- `renderPanels(root, {panels, data, progress, events})`.

- [ ] **Step 1: Failing tests**: only enabled panels render, in settings order; chasing panel shows `6/10 Iron Bars` style missing counts from progress; empty state text when nothing pinned ("Pin a recipe or upgrade in the main window").
- [ ] **Step 2–4: Run fail → implement → pass. Step 5: Commit.**

### Task 7: First-run wizard (9 steps)

**Files:**
- Create: `app/renderer/wizard.html`, `app/renderer/wizard.js`, `app/core/steam.js`, `packs/enshrouded/logic/gameconfig.js`
- Test: `tests/core/steam.test.js`, `tests/enshrouded/gameconfig.test.js`, `tests/renderer/wizard.test.js`

**Interfaces:**
- `parseLibraryFolders(vdfText) -> string[]` (paths from Steam `steamapps/libraryfolders.vdf`); `findGameDir(libraries, folderName='Enshrouded', exists=fs.existsSync) -> string|null` (looks for `<lib>/steamapps/common/Enshrouded`). Steam root from registry key `HKCU\Software\Valve\Steam\SteamPath` via `reg query`, fallback `C:\Program Files (x86)\Steam`.
- `readWindowMode(gameDir) -> 'Fullscreen'|'Borderless'|'Windowed'|string|null` from `enshrouded_local.json` → `graphics.windowMode` (read only; `null` if missing/unparseable).
- Wizard steps, exact titles: 1 "Welcome to Club 33 Overlays", 2 "Your name and character", 3 "Choose your games", 4 "Set Enshrouded to Borderless", 5 "Find the game log", 6 "Pick your overlay panels", 7 "Hotkeys", 8 "Try it out", 9 "You're all set". Each step: plain-language instructions, Back/Next, progress dots. Step 1 states the app never touches game files or memory. Step 4 text: "In Enshrouded open Settings → Display → Window Mode and choose Borderless (or Windowed). The overlay can't appear over Fullscreen." plus a live status line from `readWindowMode` with a Re-check button. Step 5: auto-detected log path or Browse…, toggle "Follow the game log (session timer, auto-switch panels)". Step 7: shows defaults, change by pressing keys, shows `failed` from `registerHotkeys`. Step 8: checklist that ticks as the user actually toggles, moves, resizes and locks the overlay (events from main); Next enabled after all four or "Skip practice". Step 9: cheat sheet. Finishing sets `setupDone: true`. Tray "Run setup again" reopens it with current values.

- [ ] **Step 1: Failing tests**: vdf with two libraries → both paths; game found in second library; windowMode `Fullscreen` read from a fixture copy of Jason's `enshrouded_local.json`; missing file → null; wizard Next disabled on step 2 until a name is typed; step 4 shows "Still on Fullscreen" for Fullscreen and "Ready" for Borderless.
- [ ] **Step 2–4: fail → implement → pass. Step 5: Commit.**

### Task 8: Game-log follower + context switching

**Files:**
- Create: `packs/enshrouded/logic/logparse.js`, `app/core/tail.js`, wire-up in `app/main/main.js`
- Test: `tests/enshrouded/logparse.test.js`, `tests/core/tail.test.js`

**Interfaces:**
- `parseLine(line) -> {type, ...}|null`. Line format `[I 00:00:00,003] [Category] message`. Types:
  - `session_start` ← `[Session] finished transition from 'Lobby' to 'Client_Online'`
  - `session_end` ← `[Session] finished transition from 'Client_Online' to 'Lobby'`
  - `screen` with `screen` value ← `[GameUi] Skill Tree opened` → `skilltree`; `opened Personal Crafting Menu` / `opened NPC Crafting Menu` / `toggleHudScreen to NpcCrafting` → `crafting`; `Opened Item Upgrade Menu` → `upgrade`; `Map Menu opened` → `map`; `Journal: Opened Document Browser : Questlog` → `questlog`; `Flame Alter Menu opened` → `flame`; `Character Equipment Menu opened` → `equipment`; `toggleHudScreen to InGame` → `ingame`.
  - `twitch_drop` ← `[twitch_drop] Client Received 'N' Unlocks` with `count`.
  - everything else (incl. `Wait for Shutdown 'LoginTimeout'`) → `null`.
- `createTail(path, onLine, {pollMs=1000, fs}) -> {stop()}` — starts at current end of file (never reads history), polls size; if size shrinks or inode/birthtime changes (rotation) restart from 0 of the new file; if file missing, retry every poll silently; reads only new bytes, splits on `\n`, keeps partial last line.
- Context mapping (overlay `context` panel): `skilltree` → active build totals; `crafting` → pinned recipes still-needed; `upgrade` → upgrade plans; `map` → farm spots for missing materials; `questlog` → next quest; `flame` → next Flame level ingredients; `ingame` → restore user's normal panels. Session timer starts/stops on session events. Disabled entirely when `logFollower.enabled` is false.

- [ ] **Step 1: Failing tests** using real lines from Jason's logs (copy ~30 lines incl. 500 `LoginTimeout` lines into `tests/fixtures/enshrouded_sample.log`): each mapping above; noise → null; tail ignores pre-existing content, emits appended lines, handles partial line split across two appends, recovers after the file is truncated/replaced, doesn't throw when file absent then created.
- [ ] **Step 2–4: fail → implement → pass. Step 5: Commit.**

### Task 9: Packaging, updates, install page

**Files:**
- Create/modify: `package.json` (`build` section), `electron-builder.yml`, `README.md`, `docs/INSTALL.md`, `assets/icon.ico` (placeholder ember "33" icon, replaceable), `.github/workflows/release.yml` (optional: build on `windows-latest` on tag)
- Test: `tests/main/updater.test.js`

**Interfaces:**
- NSIS installer, per-user install, desktop + Start-menu shortcut "Club 33 Overlays".
- Updates: `publish: { provider: github, owner: Batch-Digital-Studio, repo: club33-overlays-releases }` (public, installers only; source repo stays private; no token in the app). Updater checks on launch + every 6 h and via tray; downloads in background; shows "Update ready — restart to install" in tray/overlay; never restarts on its own.
- `shouldNotify(current, latest) -> boolean` semver compare (pure, tested).
- `docs/INSTALL.md`: download link pattern, the SmartScreen step ("Windows protected your PC" → More info → Run anyway), first-run overview, how to switch Enshrouded to Borderless, hotkey list, uninstall.

- [ ] **Step 1: Failing test** for `shouldNotify` (1.0.0→1.0.1 true, same false, prerelease ignored).
- [ ] **Step 2–4: fail → implement → pass.**
- [ ] **Step 5: Build on Jason's PC**: `npm ci && npm run dist` → `dist/Club 33 Overlays Setup <ver>.exe`. Install, run the wizard end to end, record in smoke log.
- [ ] **Step 6: Commit.** Creating the GitHub repos and publishing the first release happen only with Jason's go-ahead.

### Task 10: Fill the equipment and skill-tree gaps from public sources

**Files:**
- Modify: `packs/enshrouded/data/items.json`, `packs/enshrouded/data/skills.json`, `packs/enshrouded/data/meta.json` (add `credits[]`)
- Create: `packs/enshrouded/data/SOURCES.md`, About/credits section in `app/renderer/main.html`
- Test: `tests/enshrouded/data.test.js`

**Interfaces:**
- Item: `{ id, name, slot, tier?, stats: {[stat]: number}, upgradeLevels?: [{level, ingredients:[{name,qty}], stats}], source, verified }`. Skill node: `{ id, name, branch, cost, bonuses: {[stat]: number}, requires: [id], source, verified }`.
- Research done by Claude with WebSearch/WebFetch (public wiki/tool sites); every entry cites its page URL; `verified: false` unless confirmed against two sources or official notes. No game-file extraction.

- [ ] **Step 1: Failing data test**: every item/skill has `id`, `name`, `source`; ids unique; every `requires` id exists; stats values are numbers.
- [ ] **Step 2: Research and fill** as many weapons/armor and skill nodes as sources support; record coverage counts in `SOURCES.md`.
- [ ] **Step 3: Run test** — PASS. **Step 4: Commit.**
