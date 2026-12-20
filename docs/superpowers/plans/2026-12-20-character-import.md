# Character Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** One click reads a copy of an Enshrouded character save and fills the active profile (level, skills build, equipped gear, carried-item counts).

**Architecture:** Container reading = MIT shroud-reader (container part, converted to CommonJS, credited). Character parsing = our own code from the published layout notes, with structural checks (inventory ends exactly at the 22/30-byte tail, equipped records end exactly at the inventory header). Names from a trimmed copy of Kimikozi's MIT item DB + skill tree. Main process does all file work on a temp copy; pages only see the summary and Apply.

**Tech Stack:** Electron 45 (Node 24: `zlib.zstdDecompressSync`), vitest.

**Spec:** `docs/superpowers/specs/2026-12-20-character-import-and-controller-design.md`

## Global Constraints
- Never write to, move or lock the original save; read a temp copy only, delete the copy after.
- Nothing changes until the player presses Apply after seeing the summary.
- Unknown format → "Couldn't read this save (format changed?)", no changes.
- Credit shroud-reader (MIT, ClairLibre) and Kimikozi data (MIT) in About and THIRD_PARTY.md.

## Review Focus
1. A save with no gear and placeholder inventory slots (fresh character, `character0`) must import cleanly (level only, 0 items).
2. Truncated/garbage file → error message, no throw, no change.
3. Re-import replaces the previous "From game" build and refreshes imported counts (items no longer carried go to 0) without touching counts the player typed for other items.
4. Two Steam accounts / several characters: list shows all, newest first.
5. Data version 6 tail (30 bytes) accepted.

### Task I1: KSD container + character parser
**Files:** Create `app/vendor/shroud-reader/{ksd.js,LICENSE,NOTICE.md}`, `packs/enshrouded/logic/savechar.js`, `tools/build_gameids.js`, `packs/enshrouded/data/gameids.json`; Test `tests/enshrouded/savechar.test.js` with fixtures `tests/fixtures/saves/{yomama,avaline}.pc.bin` (decompressed `player_character` + `character_data` blocks only).
**Produces:** `readKsd(bytes, {zstd})`; `parseCharacter({characterData, playerCharacter}, gameids) -> {name, level, xp, skills:[{id,name,rank,max}], equipped:[{pos,id,name,level}], items:[{where:'bag'|'extra',slot,id,name,count,level}], warnings:[]}`; throws `SaveFormatError`.
- Tests: Avaline = level 15, XP 715, learned skills include Blink 1 and Quick Charge 3, 16 equipped incl. Hawk Boots L21 at pos 9, items include Runes ×305 (extra) and Lockpick ×11; Yomama = level 25, no equipped, 0 named items; garbage → SaveFormatError.

### Task I2: Import plan (pure)
**Files:** `packs/enshrouded/logic/importchar.js`; Test `tests/enshrouded/importchar.test.js`.
**Produces:** `planImport(parsed, {skills, items}, progress, now) -> {summary:{name,level,xp,skills,mappedSkills,gear,items}, patch}`.
- patch: `character:{name,level,xp,importedAt}`, `builds` (replaces build with `fromGame:true`), `activeBuildId`, `have` (sum per name; previously imported names no longer carried → 0), `importedHave:[names]`, `customItems` for equipped gear not in the item list.

### Task I3: Find saves + main-process import
**Files:** Modify `app/core/steam.js` (`findCharacterSaves(root, exists, list)`), create `app/main/charimport.js`; Test `tests/core/steam.test.js`, `tests/main/charimport.test.js`.
**Produces:** IPC `setup:char-list`, `setup:char-preview {path}`, `setup:char-apply {path}`.

### Task I4: Import tab + overlay button
**Files:** `app/renderer/main.js` (Import tab), `app/renderer/overlay.html/js` (⬇ button → `openMain('import')`, Lv in profile button), About credits, `THIRD_PARTY.md`, docs; Test `tests/renderer/import.test.js`.
