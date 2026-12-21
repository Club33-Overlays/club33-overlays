# Club 33 Overlays

Game overlays for Jason's friend group, by Batch Digital Studio. One app ("the master") holds game **packs**; the first pack is **Enshrouded**.

- Friends: see **[docs/INSTALL.md](docs/INSTALL.md)**.
- Design: `docs/superpowers/specs/2026-12-20-club33-overlays-design.md`
- Build plan: `docs/superpowers/plans/2026-12-20-club33-overlays-v1.md`

## Hard rules

- Never write game memory, inject, capture packets, automate input, or write any game file. One opt-in exception: **Live position** (off by default) reads the player's position and camera direction from game memory, read-only. Never read game archives (`*.dat`, `*.kfc`). Game files read: the text log, the display-settings JSON, and — only when the player presses Import — a temporary **copy** of a character save (`character*.ksd`).
- Controller access only reads button state (XInput); it never sends input.
- No tokens or secrets in this repo or the app.
- Every data entry carries a `source` and a `verified` flag; unverified data is marked in the UI.

## Layout

```
app/core/        pure logic: settings/profiles store, pack loader, geometry, Steam detection, log tail
app/main/        Electron main process: windows, tray, hotkeys, setup, log follower, updater
app/renderer/    pages: overlay, main window, setup wizard (plain JS, no bundler)
packs/<game>/    pack.json, data/*.json, logic/*.js (pure), ui/*.js (tool pages + overlay panels)
tools/           extract_codex.js (Embervale Codex → packs/enshrouded/data)
tests/           vitest (Node + jsdom)
```

## Develop (on Windows)

```bat
npm ci
npm test          :: all tests
npm start         :: run the app
npm run dist      :: build dist\Club-33-Overlays-Setup-<version>.exe (releases are built and published by GitHub, never by hand)
```

The installed app carries this source code in its `source` folder (without Jason's save test copies). The full repo is Club33-Overlays/club33-overlays. How changes ship: see CLAUDE.md and docs/RELEASING.md.

## Refresh Enshrouded data from a new Codex edition

```bat
copy "%USERPROFILE%\Downloads\Embervale_Codex_<edition>.html" tools\input\
node tools\extract_codex.js tools\input\Embervale_Codex_<edition>.html packs\enshrouded\data
```

## Adding a game

Create `packs/<id>/pack.json` (`id`, `name`, `version`, `panels[]`, `tools[]`, `data[]`), its `data/`, `logic/` and `ui/` files, and register its scripts in the renderer pages. The master handles windows, hotkeys, settings, profiles and updates.

## Releasing

Never build, version or upload a release by hand (see `CLAUDE.md` and `docs/RELEASING.md`). Push a branch with green tests; the Ship robot merges it, tests the real installer on Windows and publishes the next version to `Club33-Overlays/club33-overlays-releases`. To start a new minor or major version, raise `version` in `package.json`.
