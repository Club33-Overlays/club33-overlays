# Club 33 Overlays — notes for Claude

Electron app (plain JS, no bundler) with one game pack so far: Enshrouded. Lives in the GitHub organization **Club33-Overlays**; owners: Jason (Batch-Digital-Studio) and Zac (Zaccy33-Da-Man).

## Hard rules (both owners agreed)
- Never write game memory, inject, capture packets, or send input to the game. Controller access only *reads* button state (XInput).
- One exception, agreed by Jason and Zac (2026-12-21): when the player turns on **Live position** (off by default), the app reads the player's position and facing from the game's memory, read-only, for the map and the navigation arrow. Nothing else is read; nothing is ever written. The reader (`app/main/livemem.js` opens the game with read rights only; `app/core/livecam.js` + `app/main/livepos.js` find the camera record by its shape) uses no code offsets, stops when it can't recognise the record, logs to `logs/livepos.log`, and the app works without it.
- Never write to any game file. Saves (`character*.ksd`, server world saves) are only ever read from a temporary **copy**, and only when the player imports or the host turns on sharing. Never read game archives (`*.dat`, `*.kfc`).
- No keys, tokens or secrets in this repo or the app. The host's upload key is pasted by the user and stored encrypted (Electron safeStorage), never in settings.
- Every data entry carries `source` and `verified`; unverified data is marked in the UI. Flag anything unverified when reporting to Jason or Zac.
- Third-party code/data: MIT only, credited in `THIRD_PARTY.md` and the About tab. One exception (Jason, 2026-12-21): the Embervale map picture Keen Games shared with modders (`packs/enshrouded/assets/embervale-map.png`), used with permission; see `THIRD_PARTY.md`. `MrAmadis/enshrouded-save-editor` has no license: read its docs for facts, never copy its code.
- Test-first (vitest). `npm test` must be green before any commit; `npm start` runs the app.
- Inside Electron, `fs` treats `*.asar` files as folders: wrap any file work on `.asar` paths in `process.noAsar = true`. Plain-Node tests don't catch this.

## Layout
- `app/core` pure logic (store, steam, saves, releases, self-update, sharing) · `app/main` Electron main process · `app/renderer` pages
- `packs/enshrouded` data (`data/*.json`), logic, UI · `tools/` data builders (`build_gameids.js`, `build_blocks.js`, Codex extract)
- `tests/` mirrors the folders; `tests/fixtures/saves` holds small test copies of Jason's saves.

## How Jason and Zac work together (the robot does the rest)
1. `git checkout main && git pull`, then a branch per change: `git checkout -b <your-name>/<topic>`.
2. Test-first; `npm test` green; commit; `git push -u origin <branch>`. **That's it.**
3. The **Ship** workflow (`.github/workflows/ship.yml`) then, by itself: merges the branch with the latest `main`; runs all tests; builds the real installer on Windows, installs it and runs it (and, when update code changed, the update test: installed 9.0.1 updates itself to 9.0.2); moves `main` forward; publishes the next version (next patch after the latest release) with notes made from the commit messages; tags the commit.
4. If the robot says the branch **can't be combined with main**: `git pull origin main`, keep both people's changes, `npm test`, push again. If `main` moved while it was testing, it starts over by itself.
5. **Never build, version or upload a release by hand**, and never create releases on the downloads page (hand-made releases like 0.2.5/0.2.6 had no installer and their code wasn't in the repo — it had to be recovered from the zip). To start a new minor/major, raise `version` in package.json (x.y.z); otherwise leave it.
6. Changes to `.github/workflows/` can't be merged by the robot (GitHub rule): push those straight to `main`.
7. Installed apps (Setup.exe, NSIS, electron-updater) check about every minute, download in the background and show "Restart to update". Automatic rollback is OFF (Jason, 2026-12-20: it never passed the Windows test); a failed update is fixed by the next release or by running the previous Setup.exe from the downloads page. Logs: `%APPDATA%\Club 33 Overlays\logs\update.log`, state: `update-state.json`.

## Shared server progress
Host's app uploads to public **Club33-Overlays/club33-shared** (`enshrouded/<worldId>.json` every 5 min when changed, `.research.json` hourly). Quest decoding from the research snapshots is open work.
Place spots players save (World → Regions & places → Save spot, for places enshrouded.tools has no position for) go to `enshrouded/spots.json` in the same repo, uploaded with the same key; without the key they stay on that PC (`data/spots-mine.json`) until someone with it opens the app. Everyone reads them; the UI marks them "added by X · not checked".
