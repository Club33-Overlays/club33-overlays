# Installer + automatic updates, rollback, auto-merge (design)

Approved by Jason 2026-12-20 ("Run with it now").

## Why
The homemade zip updater caused stuck installs, releases without the download, and hand uploads.
Goal: push a change → it reaches everyone and installs itself; a failed update never leaves anyone without a working app.

## Goals
- Install once with `Club-33-Overlays-Setup-x.y.z.exe` (NSIS, per user, no admin, one click).
- Any push to a branch: GitHub merges it into `main` when tests + Windows checks pass, then builds, publishes and tags a release. Version = next patch after the latest release (package.json can force a higher minor/major). No hand release ever.
- App checks GitHub about every minute (and on wake / window focus), downloads in the background, shows "Restart to update to x.y.z". Click → restart → newest version.
- New version must start and stay up for 20 s ("healthy"). If it crashes on start or the install fails, the app reinstalls the last good version by itself and the main screen offers "Update failed — Download report" (.md with versions, stage, error, update log).
## Non-goals
Instant push without polling (needs a server). Code signing. Mac/Linux builds.
## Anti-goals
An update that needs anyone to unzip, upload or pick files. A release published from a local copy.
## Approaches
1. electron-updater + NSIS (chosen): standard, background download, differential, silent install on restart.
2. Keep the homemade zip swapper and harden it: we already hit three different Windows failures in it.
3. Squirrel.Windows: deprecated in electron-builder; no rollback either.
## Decisions
- Rollback installer: the installer of each update is kept in userData/installers when downloaded; once a version is healthy and has no cached installer (first manual install), the app downloads its own installer from the release in the background.
- Update state in userData/update-state.json; pure logic in app/core/updatestate.js.
- Entry point catches a startup crash and rolls back if the running version is an unverified update.
- Auto-merge: workflow pushes the merge to robot/merge-<branch>, runs Linux tests + Windows build and real install/update/rollback test on it, then fast-forwards main and releases.
- First transition: old zip apps see a release without a zip and open the release page, where Setup.exe is.
