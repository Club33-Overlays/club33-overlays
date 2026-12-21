# Builds, optimizer and gear compare (design)

Approved by Jason 2026-12-20 ("All of the above").

## Why
Jason and Zac want to see their characters' skill trees, plan and theorycraft builds from level 1 to endgame
(like Path of Exile 2 / PoB), and compare or swap gear with numbers they can trust.

## Primary source
**enshrouded.tools** is the primary source for everything (Jason, 2026-12-20). We take facts (names, ranks,
effects with numbers, node positions, item stats) read from its pages, each entry citing its page and the game
build it states (currently 25988036), `verified: true` for that build. We do not copy its code or images.
Older sources (MIT save editor, Embervale Codex, tier lists) are fallbacks/cross-checks; data only they have
stays `verified: false`.

## Goals
1. **Tree data**: all nodes (243 per enshrouded.tools: 43 active, 123 passive, attribute nodes) with
   position, type, max rank, effect per rank, and connections. Connections are derived from positions and
   checked against a screenshot of the enshrouded.tools tree before anything relies on them.
2. **Builds tab**: the full tree drawn like the game; your imported character's points; click to plan;
   stat totals at your level; saved builds + tier-list builds; overlay any build on yours ("what to change").
3. **Import builds**: from your save (exists), from our share codes (exists), from an enshrouded.tools
   link, and from pasted text. (enshrouded.tools link format still to confirm.)
4. **Optimizer**: choose a style (mage, archer, two-hander, ...) or a stat to push. Outputs
   (a) a full level 1 → endgame point order, and (b) the best use of the points you have now.
   Only legal paths (connections). Before/after totals; unverified effects flagged.
5. **Theorycraft with Claude**: "Ask Claude" builds a build brief (tree, gear, goal, totals) and opens it in
   Claude (claude.ai with the brief, or copied to clipboard). No keys in the app.
6. **Gear**: every item's stats at its level/upgrade; your worn gear from import; compare/swap any item and
   see your character totals change (damage by type, armor, health, resistances), also on a saved build.
   Labelled "calculated" until checked against the game.

## Non-goals
Damage simulation of combos/rotations; anything reading game memory (hard rule).

## Approaches
- Data: enshrouded.tools pages (chosen, primary) / MIT save-editor tables (fallback) / hand entry (no).
- Optimizer: greedy path search over the tree graph with a weighted score per goal (chosen: fast, explainable,
  gives a level-by-level order) / exhaustive search (too slow for 243 nodes) / tier-list copying only (no
  optimization).

## Phases (each ships through the robot)
1. Tree data + verification.  2. Builds tab tree view + imports.  3. Gear stats + compare/swap totals.
4. Optimizer + leveling plan.  5. Ask Claude.
