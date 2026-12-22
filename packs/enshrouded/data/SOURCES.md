# Enshrouded pack data: sources and coverage (Dec 20, 2026)

| File | Count | Source | Verified |
|---|---|---|---|
| quests.json | 159 (34 with steps) | Embervale Codex 1.0.0-guide.7 (Oct 24, 2026) → its sources | 15 marked verified (Codex "baseline") |
| questids.json | 159 quests, 159 numeric query rules | Numeric quest & knowledge query IDs only (no game text or descriptions), verified against live Club 33 saves | verified against live saves |
| recipes.json | 155 | Embervale Codex | 131 verified |
| unlocks.json | 223 | Embervale Codex | 9 verified ("verified 1.0 extract") |
| flames.json / altars.json | 10 / 4 levels | Embervale Codex | per Codex status |
| locations, survivors, bosses, builds | 32 / 28 / 6 / 9 | Embervale Codex | per Codex status |
| ~~skills.json~~ | retired Dec 2026: the skill tree (`tree.json`, enshrouded.tools) is used everywhere | | |
| ~~items.json~~ | retired Dec 2026: the gear catalog (`gear.json`, enshrouded.tools) is used everywhere | | |

Not covered yet: per-weapon damage (it varies by drop and level; players add their own items with tooltip stats on the Gear tab), per-item upgrade levels, loot-only armor sets, skill-tree prerequisites (`requires` empty).

## Quests, survivors, Flame Altar (enshrouded.tools, Dec 2026)

`tools/build_world.js` reads text captured from enshrouded.tools pages (`tools/input/c33-et-world.json`): 170 quests (steps with the place and distances, giver, rescued survivor, XP, recommended level where shown, rewards), 28 survivors (role, rescue, assistants, daily schedule, recipes, stations, their quests with levels) and the Flame Altar table (levels 2 to 11: region, survivors needed, Shroud time, offering; attribute points = level − 1 as the page states). Only facts are kept; journal text and the site's descriptions are not copied. The Flame offerings match the two community guides used before exactly, so they are cross-confirmed. Quests and survivors come from this one site, which builds its pages from the game's data; they are marked `verified: true` on that basis. 11 base-building tutorial quests are new and have no save-game mapping (ticked by hand). Quest levels exist for 45 quests; the rest show none.

## Recipes and consumables (enshrouded.tools, Dec 2026)

`tools/build_crafting.js` reads all 42 crafting-station pages: 2,279 recipes (each station's own list; recipes borrowed from other crafters are skipped, item-level variants kept apart), with yield, time, tools needed, water charges, item level and ingredients. Per-station counts equal the counts the site states. Old recipe ids are kept where the name and station match, so pins still work; one old recipe the site doesn't show (Tiny Backpack) stays unverified. `tools/build_consumables.js` reads 399 item pages into `consumables.json`: 164 food, 47 potions, 29 weapon gems, 102 spells, 44 arrows, 13 fishing baits, with numbers, recipe, unlock and where found. 18 items (mostly fish, 3 gems) have no source on their page beyond the site's write-up, which is not copied.

## World and Bestiary (enshrouded.tools, Dec 2026)

`world.json` (from `tools/build_world.js`): 9 region pages (7 regions plus the Low Meadows and Blackmire sub-regions) with Flame level, enemy/quest/Shroud levels, area, altitude, rain, bosses and where they stand, creatures with faction, spawn points and levels, survivors rescued there and the region's totals; and 311 place and dungeon pages with region, type, level, chests, Flame Shrines, quests, creatures, ores and plants within 300 m, and what is nearby. The Bestiary joins this with `enemies.json`. Enemy factions were fixed: pages without a Regions line had the next fields run into the faction; 23 enemies now carry the site's boss flag.

## Map positions (Dec 2026)

Every place page on enshrouded.tools links to its spot on the site's map; `tools/build_world.js` reads those links (`tools/input/c33-et-mappins.json`) and stores `u`, `v` (0–1, east and south) on 299 of 311 places. 5 more are estimated from the "N m <direction>" notes of nearby places and marked `estimated`; the Hollow Halls interiors have no outdoor spot. Quest steps, boss spots and survivor rescue starts are placed at runtime from those positions (`logic/navmap.js`): 121 of 170 quests, 27 of 28 survivors, all 136 boss spots. Gear now records where its chests are (`chests`: total, gold/silver, per region) for 637 items; the site's one-paragraph write-ups (`about`) were removed from `gear.json`, as only facts are kept.

Rule: nothing here comes from extracting game files. A value becomes `verified: true` only when confirmed by two independent sources or official notes.

Refresh: `npm run data` (re-extracts the Codex, then merges `tools/public/*.json`).

## Shroud lairs (world.json, type "Shroud Lair")
15 positions read off a map picture Jason shared on 2026-12-21 (`tools/manual/shroud-lairs.json`, added by `tools/build_world.js`). Marker centres, about ±100 m; region is the nearest known place's. `verified: false` until checked in game.
