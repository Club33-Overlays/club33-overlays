# Releasing

Releases are automatic. Don't build or upload them by hand.

1. In your pull request, raise `version` in `package.json` (plain x.y.z, higher than the latest release) and add a matching `## x.y.z` section to `CHANGELOG.md`. Those lines are the release notes players see.
2. The **Checks** on the pull request verify the bump (newer than the latest release, notes present), run all tests, and build + test on a real Windows machine.
3. Merge. The **Release** workflow (`.github/workflows/release.yml`) then:
   - builds the zip on Windows and runs `tools/wincheck.js` on that exact build (the packaged app starts; the one-click update swap works, including when the old app won't close),
   - publishes it to https://github.com/Club33-Overlays/club33-overlays-releases with notes ending in `sha256: <hex>`,
   - tags the source commit `v<version>`.
4. Every running copy notices within 5 minutes and shows **⬆ Update**. One click: download, verify size + sha256, unpack to `%APPDATA%\Club 33 Overlays\updates`, then the new exe waits for the app to close, copies itself over the app folder (nothing deleted) and restarts it. Log: `%APPDATA%\Club 33 Overlays\logs\update.log`.

One-time setup: the source repo needs the Actions secret **RELEASES_TOKEN**, a fine-grained GitHub key (resource owner Club33-Overlays, repository club33-overlays-releases, Contents: read and write). Copies older than 0.2.3 used a command-window script that could freeze and need one manual update.

Manual fallback (only if GitHub Actions is down): `npm run dist:zip`, create the release on the downloads repo with the zip attached and notes from `node tools/releasecheck.js notes dist/<zip> notes.md`.
