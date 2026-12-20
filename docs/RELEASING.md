# Releasing a new alpha

Friends' apps check https://github.com/Club33-Overlays/club33-overlays-releases (latest release) every 30 minutes
and show an orange "⬆ Update" button when the version there is newer than theirs.

1. Bump `version` in `package.json` (e.g. 0.1.0 → 0.1.1). Use plain x.y.z; pre-release tags are ignored by the app.
2. `npm test`
3. `npm run dist:zip` → `dist/Club-33-Overlays-<version>-alpha-win-x64.zip`
   (on Linux this builds fine; the NSIS installer needs Windows or a working Wine).
4. On GitHub: club33-overlays-releases → Releases → Draft a new release
   - Tag `v<version>` on `main`, title `Club 33 Overlays <version> (alpha)`, short notes (shown in the app's update page)
   - **Last line of the notes: `sha256: <hex>`** (`sha256sum dist/*.zip`). Without it the app won't self-install and falls back to the manual download.
   - Attach the zip (its name must end in `-win-x64.zip`), leave "Set as the latest release" checked, Publish.
5. Within 30 minutes every running copy shows the Update button (tray → Check for updates forces it).
   Pressing it downloads the zip, checks size + sha256, unpacks it into `%APPDATA%\Club 33 Overlays\updates`, then starts the new version's own exe in update-helper mode: it waits for the app to close (closes it after 20 s if needed), copies the new files over the app folder (nothing is deleted) and starts it again. No command window. Log: `%APPDATA%\Club 33 Overlays\logs\update.log`.
   Copies older than 0.2.3 used a command-window script that could freeze; they need one manual update.
