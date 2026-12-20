# Club 33 Overlays — notes for Claude

Electron app (plain JS, no bundler) with one game pack so far: Enshrouded. Lives in the GitHub organization **Club33-Overlays**; owners: Jason (Batch-Digital-Studio) and Zac (Zaccy33-Da-Man).

## Hard rules (both owners agreed)
- Never read or write game memory, inject, capture packets, or send input to the game. Controller access only *reads* button state (XInput).
- Never write to any game file. Saves (`character*.ksd`, server world saves) are only ever read from a temporary **copy**, and only when the player imports or the host turns on sharing. Never read game archives (`*.dat`, `*.kfc`).
- No keys, tokens or secrets in this repo or the app. The host's upload key is pasted by the user and stored encrypted (Electron safeStorage), never in settings.
- Every data entry carries `source` and `verified`; unverified data is marked in the UI. Flag anything unverified when reporting to Jason or Zac.
- Third-party code/data: MIT only, credited in `THIRD_PARTY.md` and the About tab. `MrAmadis/enshrouded-save-editor` has no license: read its docs for facts, never copy its code.
- Test-first (vitest). `npm test` must be green before any commit; `npm start` runs the app.
- Inside Electron, `fs` treats `*.asar` files as folders: wrap any file work on `.asar` paths in `process.noAsar = true` (see `app/main/selfinstall.js`). Plain-Node tests don't catch this; the smoke run does (`C33_SMOKE_ZIP`).

## Layout
- `app/core` pure logic (store, steam, saves, releases, self-update, sharing) · `app/main` Electron main process · `app/renderer` pages
- `packs/enshrouded` data (`data/*.json`), logic, UI · `tools/` data builders (`build_gameids.js`, `build_blocks.js`, Codex extract)
- `tests/` mirrors the folders; `tests/fixtures/saves` holds small test copies of Jason's saves.

## How Jason and Zac work together (everything else is automated)
1. **Start from the latest code:** `git checkout main && git pull`, then a branch per change: `git checkout -b <your-name>/<topic>`.
2. Test-first; `npm test` green; commit; `git push -u origin <branch>`; open a pull request into `main`.
3. **Checks** run on every pull request: all tests (Linux), a real Windows build that starts the packaged app and tests the one-click update swap, and the version-bump check. `main` is protected: no direct pushes, merge only through a pull request with passing checks and the branch up to date with `main`.
4. If GitHub says the branch is out of date or has conflicts: `git pull origin main` into the branch, keep both people's changes, re-run tests, push.
5. **Releasing = bumping the version in the pull request:** raise `version` in package.json (plain x.y.z, higher than the latest release) and add a `## x.y.z` section to CHANGELOG.md (players see it on the update page). When that merges, the **Release** workflow builds on Windows, runs the Windows checks on that exact build, publishes the zip + `sha256:` line to Club33-Overlays/club33-overlays-releases, and tags the commit. **Never build or upload a release by hand**: a release from a local copy could be missing the other person's changes.
6. Every player's app checks for updates every 5 minutes (and on wake / opening the window) and updates with one click (0.2.3+): the app downloads, verifies and unpacks, then starts the NEW exe with `--c33-apply-update` (`app/main/updatehelper.js`), which waits for the old app to close (closes it after 20 s), copies itself over the app folder and restarts it. Log: `%APPDATA%\Club 33 Overlays\logs\update.log`.

## Shared server progress
Host's app uploads to public **Club33-Overlays/club33-shared** (`enshrouded/<worldId>.json` every 5 min when changed, `.research.json` hourly). Quest decoding from the research snapshots is open work.
