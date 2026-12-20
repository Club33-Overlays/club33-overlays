# Releasing

Releases are automatic. Never build, version or upload one by hand.

Push a branch. The **Ship** workflow (`.github/workflows/ship.yml`) then:
1. merges it with the latest `main` (stops with a clear message if both people changed the same lines);
2. runs all tests on Linux;
3. on GitHub's Windows machines, builds the real installer, installs it silently and runs the installed app.
   When update code changed it also runs the full update test (`tools/updatee2e.js full`): test version
   9.0.1 updates itself to 9.0.2 through the real updater; 9.0.3 is set to crash on start and must be rolled
   back to 9.0.2 by itself, with the failure kept for the report, and not offered again;
4. moves `main` to that commit (starts over by itself if `main` moved meanwhile);
5. builds `Club-33-Overlays-Setup-<version>.exe` and publishes it with `latest.yml` to
   Club33-Overlays/club33-overlays-releases. Version: next patch after the latest release, or package.json's
   version if that's higher. Notes: the commit messages since the last release. Then tags the commit.

Every installed app sees the new release within about a minute.

One-time setup (done): the `RELEASES_TOKEN` secret in the club33-overlays repo — a fine-grained key with
Contents: read and write on Club33-Overlays/club33-overlays-releases only.

Changes to `.github/workflows/` must be pushed straight to `main` (GitHub doesn't let the robot merge them).
