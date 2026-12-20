# Controller access Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Reach and use the overlay with an Xbox-style controller while the game has focus.
**Architecture:** Main process polls XInput through `koffi` (Windows only; absent elsewhere), pure logic turns button states into a hold-combo trigger and navigation presses, the overlay page runs a small focus-highlight navigator.
**Tech:** koffi (FFI to `xinput1_4.dll`, falls back to `xinput9_1_0.dll`), vitest/jsdom.
**Spec:** `docs/superpowers/specs/2026-12-20-character-import-and-controller-design.md` (part B)

## Global Constraints
- Default combo: hold **L3+R3** for **1000 ms**. Choices: `L3+R3`, `VIEW+MENU`, `LB+RB+VIEW`.
- Controller mode keys: D-pad up/down = move highlight, A = activate, B = leave, Y = main window.
- Poll 30 Hz while a pad is connected; check for a pad every 2 s otherwise. No polling when `controller.enabled` is false.
- Settings: `controller: { enabled: true, combo: 'L3+R3' }`.
- Never write to the game; XInput is read-only.

## Review Focus
1. Combo held longer than 1 s must fire once, not repeatedly. → C1 test.
2. Pad unplugged mid-hold: no fire, no crash. → C1/C2 tests.
3. koffi or the DLL missing (non-Windows, stripped Windows): controller feature quietly off, app runs. → C2 test.
4. Controller mode with an empty overlay (no focusable items): B still exits. → C3 test.
5. Leaving controller mode restores the previous visible/locked state. → C2 test.

### Task C1: Pure gamepad logic — `app/core/gamepad.js`
- `BUTTONS` bit map (XInput wButtons): DPAD_UP 0x1, DPAD_DOWN 0x2, DPAD_LEFT 0x4, DPAD_RIGHT 0x8, MENU 0x10, VIEW 0x20, L3 0x40, R3 0x80, LB 0x100, RB 0x200, A 0x1000, B 0x2000, X 0x4000, Y 0x8000.
- `parseCombo(str) -> number` mask ("L3+R3" → 0xC0); throws on unknown names.
- `createComboDetector(mask, holdMs) -> { feed(buttons|null, nowMs) -> boolean }` true exactly once per continuous hold ≥ holdMs; null (disconnected) resets.
- `pressedEdges(prev, cur) -> string[]` names of buttons that went down this frame.
- Tests: tests/core/gamepad.test.js.

### Task C2: Reader + poller — `app/main/xinput.js`, `app/main/controller.js`
- `loadXInput() -> { getButtons(index) -> number|null } | null` (null when not win32 or koffi/DLL fails; never throws).
- `createControllerLoop({ reader, settings, onCombo, onNav, setTimer }) -> { stop(), setMode(on) }`: finds the first connected pad (0–3), feeds the detector; in controller mode sends `pressedEdges` names (`DPAD_UP`, `DPAD_DOWN`, `A`, `B`, `Y`) to `onNav`; outside mode sends nothing.
- main.js: `act('controller-mode')` saves `{visible, locked}`, shows + unlocks overlay, tries `win.focus()`, sends `pad-mode {on:true}`; nav names forwarded as `pad {button}`; B → restore saved state, `pad-mode {on:false}`.
- Tests: tests/main/controller.test.js with a fake reader and manual clock.

### Task C3: Overlay navigator — `app/renderer/padnav.js`
- `createPadNav(root) -> { on(), off(), press(name) }`: focusables = `a, button, input, select` inside `#body` and `#update-slot`, visible ones in DOM order; adds class `pad-focus`; DPAD_DOWN/UP wrap around; A → `.click()` (inputs get `.focus()`); B → calls `onExit`; Y → `onMain`.
- overlay.js wires `pad-mode`/`pad` events; CSS `.pad-focus { outline: 2px solid var(--ember) }` and a "🎮 D-pad to move · A select · B close" hint while on.
- Tests: tests/renderer/padnav.test.js (jsdom).

### Task C4: Setup step "Controller" + settings
- Store defaults gain `controller`. Wizard step after "Hotkeys": title **"Controller"**: explains the combo, a live "Press and hold L3+R3 now…" check (ticks on `controller-combo` event), combo picker, Plan B text for PlayStation pads (Steam → Settings → Controller → map a chord to Ctrl+Alt+E). Setup becomes 10 steps; update INSTALL.md, READ-ME-FIRST, downloads page text.
- Tests: wizard step titles test updated (10 titles), combo picker saves `controller.combo`, store default test.
