# Changelog

Each release needs a `## x.y.z` section here matching package.json. Merging a version bump into main publishes it automatically (see docs/RELEASING.md); the lines below become the release notes players see on the update page.

## 0.2.6
- Fixes updates getting stuck: a release published without the app download no longer blocks the update button. The app now installs the newest release that has the app download.
- This build also replaces the hand-made 0.2.5, which had no app download.

## 0.2.5
- The app looks for updates every 5 minutes, when your PC wakes up and when you open the main window.
- Releases are now built, checked on Windows and published automatically.

## 0.2.4
- The download includes the app's full source code in a `source` folder.

## 0.2.3
- One-click updates finish without a command window; a stuck old app is closed after 20 seconds.

## 0.2.2
- Moved to the Club33-Overlays GitHub organization.

## 0.2.1
- Fixed the one-click update getting stuck on "Installing…".

## 0.2.0
- Character screen in Gear, Building Blocks (79 blocks, 7 sets), recipe ticks from import, version in the top bar, shared server progress.

## 0.1.1
- Character import, controller support (hold L3+R3), one-click update button.

## 0.1.0
- First alpha: Enshrouded overlay, quests, recipes, farming, gear, builds, setup wizard.
