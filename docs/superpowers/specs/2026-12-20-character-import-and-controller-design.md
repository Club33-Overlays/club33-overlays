# Character import + controller access: short design (Dec 20, 2026)

Approved by Jason ("Run with it") on the design Claude proposed. Reverses the v1 anti-goal "never read saves": reading a **copy** of the character save, read-only, on demand, is now allowed. Writing to saves, game memory or game files stays forbidden.

## Why
Players shouldn't hand-tick what the game already knows, and players on a controller can't reach the overlay at all.

## A. Import the current character
- **Import** button in the main window (top bar) and on the overlay. Finds Enshrouded character saves (`Steam\userdata\<id>\1203620\remote\character*.ksd`, also the local `Saved Games` locations), lists them with name, level and last-saved time, and the player picks one. Optional "Import automatically when the game saves" stays out of v1.
- Reads a **copy** (copied to a temp file first), never writes, never touches the original.
- Fills the **active character profile**:
  - level and XP; skills learned (node + rank) → a build named "From game (<date>)" in the Build planner, using the full 1.0 skill tree;
  - equipped gear → gear list; backpack + hotbar + backpack-extension items → **have** counts (feeds "still needed" automatically);
  - recipes/codex "known/made" where the save says so (best effort, unverified mapping).
- Anything the save doesn't hold (quest progress) stays hand-tracked.
- If a patch changes the format: "Couldn't read this save (format changed?)" and nothing is changed. Every import shows a summary first ("Level 18, 30 skills, 52 items: Apply?").
- Data: Kimikozi's MIT item database (3,526 items) and 1.0 skill tree (243 nodes), credited in About and THIRD_PARTY. Container format per shroud-reader's published spec (SV2C header, S2BH zstd blocks, directory); `player_character` layout per published research notes (level u32 @58, XP, skills `[u32 id][u8 rank]`, equipped mask + item records). **Pending Jason's choice:** run the MIT shroud-reader code, or write our own reader from the format notes.

## B. Controller access
- The app reads the controller itself (Windows XInput, via `koffi` → `xinput1_4.dll`), so it works while the game has focus.
- **Hold both sticks in (L3+R3) for 1 second** → overlay shows and enters controller mode (combo changeable in setup: L3+R3, View+Menu, LB+RB+View).
- Controller mode: **D-pad up/down** moves a highlight through the overlay's links/buttons, **A** activates, **B** leaves controller mode (overlay returns to how it was, hidden if it was hidden), **Y** opens the main window. The overlay tries to take focus so the game ignores those presses; if Windows refuses focus, navigation still works but the game also sees the buttons (flagged as unverified until tested on Jason's PC).
- Setup gets a **Controller** step: press the combo to test it, pick another combo, and Plan B instructions for pads that aren't XInput (PlayStation without Steam Input): map a button chord to **Ctrl+Alt+E** in Steam → Controller settings.
- Only polls while a controller is connected (check every 2 s otherwise), ~30 times a second.

## Approaches considered
Import: (1) read the save (chosen); (2) paste a skill-planner link (skills only); (3) OCR screenshots (fragile). Controller: (1) app reads XInput (chosen); (2) Steam Input chord → keyboard hotkey only (kept as Plan B); (3) Xbox Game Bar widget (big rewrite).
