# Game data sources (checked 2026-12-21)

Every site below was crawled page by page (text, tables, links, buttons, form fields), saved under
`tools/input/c33-crawl-*.json` (git-ignored: large; re-crawl script in the conversation notes), and read
for what the app can use. Facts only (names, numbers); no code, images or long text copied.

| Source | Pages | Game version | Use it for | Trust |
|---|---|---|---|---|
| enshrouded.tools | 3,869 (whole sitemap + linked) | 1.0 | Skill tree, items, perks per rarity, enemies (damage taken per type), gems, status effects, Flame altar, attributes | Primary. Verified = matches the page. |
| wikily.gg/enshrouded | ~4,100 (in progress) | 1.0 | **The damage number the game shows, per item level**, durability, rune upgrade costs and values, crafting | Secondary; cross-check against enshrouded.tools where both have a value. |
| enshrouded.wiki.gg | 4,533 articles (API) | mixed; much is Early Access | Enemy resistance table (partly ???), lore. Weapon pages lack damage; some 1.0 values outdated (e.g. Shroud Vessel's Greatsword speed 0.7 vs 0.77) | Use only where nothing better; mark unverified. CC BY-SA. |
| enshroudedcompanion.com | 137 | Early Access v0.9.1.2, says "not yet verified for 1.0" | Damage-calculator shape only | Low for numbers. |
| shrouded.tools | not reachable from Chrome today | datamined | Per-weapon "Damage (Power)", enemy susceptibilities "exact"; armor curve / crit roll are placeholders by its own note | Retry; facts only. |

## Character rules (enshrouded.tools /attributes, 1.0)
- Base Health 100, Mana 100, Stamina 100. Stamina regen 8/s after 0.5 s.
- Per attribute point: Constitution +50 Health, Spirit +20 Mana, Endurance +10 Stamina,
  Strength +5% melee damage, Dexterity +5% bow and dagger damage, Intelligence +5% magic damage.
- Flame level L (1–11) adds L−1 to every attribute. Flame skills (5 points) add 1 per 2 Flame levels.
- Base crit chance 10%, crit deals +80% (enshrouded.tools). Companion calculator assumes 150% total — conflict; use enshrouded.tools.
- Armor subtracts 1 damage per point from incoming hits, up to 60% reduction; some skills raise the cap.
- Server settings scale player Health/Mana/Stamina ×0.25–×4.

## Damage (what is and isn't known)
- In-game weapon damage per item level: wikily.gg (e.g. Shroud Vessel's Greatsword drop: 16 at level 1, 138 at 55; crafted 118 at 46, +1 level per rune upgrade: 120, 123, 124, 127, 129).
- Damage split by type and multiplier: enshrouded.tools item pages.
- Enemy damage taken per type (1.0): enshrouded.tools enemy pages, e.g. G.A.R.D. Dozer Blunt 120%, Ice 120%, Poison 50%, Shock 50%.
- Heavy attack ×2 and weak points: companion site (Early Access) — unverified for 1.0.
- Order of bonuses: additive % bonuses (attribute + skills + gear of the matching kind) then multiplied; reported by community testing, not official.

## 2026-12-21: wikily.gg refetch
- 1,048 pages re-fetched slowly (no 429s). damage.json now covers 352 weapons (303 with their own found range); every published value still fits one shared curve, now pinned at item levels 1, 3, 5, 6, 46–51 and 55.
- Pages in the 1.0 layout give the found range as "Item level 46; 1-55 (found)" plus "Damage 16 to 138" under Versions; build_combat.js reads both layouts.
- **Armor: unresolved disagreement.** wikily lists one armor value per item level and adds the next value with each upgrade (Soldier Chestplate: 52 at level 20, then 54, 56, 59). enshrouded.tools lists armor per rarity at the same level (54 Common, 56 Uncommon, …), which looks like the upgrade steps counted as rarities. Ranged items differ by 1 (Eagle Eye Boots 14–25 vs 15–26). The app keeps enshrouded.tools' numbers and marks in-between levels ≈. Not verified in game.

## 2026-12-21: build links (Import from a link)
- **enshrouded.tools** planner links (read from its own page code, facts only):
  - `/skill-tree#t=`: `-`-separated `index36[.level]`. The index is the node's position in the site's tree data, which is our tree.json order (checked: all 243).
  - `/build-planner#g=`: `~`-separated `slot.slug.rarityIndex.perks36`, plus `st.<tree code>`.
- **metabot.gg** `/en/enshrouded/skill-tree?b=`: 2 bits per node (level 0–3) in metabot's node order, packed 6 bits per character (URL-safe base64), trailing `A`s dropped; optional `lvl` and `fl`.
  - metabot's node order is in `tools/input/c33-metabot-nodes.json`, matched to our nodes by position: all 243 within 3 units.
  - Verified: re-encoding metabot's own Battlemage build gave its link exactly.
- **hacktheminotaur.com** guides: a Skill / Tree / Cost table in the order to take them. On the real Battlemage page, 118 of 119 steps were placed; the miss is a step asking for more Intelligence nodes than the tree has. Repeated attribute nodes are placed by area: angle from the tree centre, using enshrouded.tools' 12 area labels. "Center" = inside the Spark ring.
- **mobalytics.gg** guides are drawn by the page's own scripts (the plain download is a 25 KB shell), hence the hidden-window reader. They name key skills and gear but list no order; imports plot the cheapest path to the named skills and mark every node estimated.
- Gear named on a page is assumed to be the item's top rarity, and is marked that way. A page names an item, not its rarity or ticked bonuses.
