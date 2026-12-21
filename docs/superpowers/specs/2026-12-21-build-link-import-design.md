# Import a build from a link — design (2026-12-21)

**Why:** Jason and Zac find builds as links: enshrouded.tools planner links and guide articles (e.g. hacktheminotaur.com). Pasting a link should give a build with its tree, gear and the author's notes, without retyping.

**Goals**
- Builds tab: "Import from a link". Paste any http(s) URL → the app fetches the page → preview → "Add build".
- enshrouded.tools links come in exactly:
  - `/skill-tree#t=<code>`: code = `-`-separated `idx36[.level]`; idx = position in the site's node list (= our tree.json order, checked), Sparks skipped, level capped at the node's max.
  - `/build-planner#g=<entries>`: `~`-separated `slot.slug.rarityIndex.perks36` (rarity order Common…Legendary; perks = bitmask of ticked bonuses, bit i = rarity i's bonus) plus `st.<tree code>`. Slots: head chest hands legs feet ring1 ring2 melee shield ranged wand.
- Guide pages: any enshrouded.tools links inside are decoded exactly; a skill-order table (Skill / Tree / Cost) is placed step by step on the tree; catalog items, gems, food and spells it names are collected; the page's sections (headings, text, lists, tables) are kept as the build's notes with title, author, date and source link.
- The Builds-tab character sheet uses the build's loadout (worn armor, rings, shield; weapon in hand) when it has one.

**Placing a skill order.** Each step names a skill (rank from a trailing number, parentheses dropped), an area (Survivor … Athlete, or Center = inside the Spark ring) and a cost. Candidates = nodes with that name that can be taken now (connected to what's taken, not maxed). One candidate → placed exactly. Several (attribute nodes) → the one in the named area (area = nearest of the 12 label angles, measured from the tree centre; calibrated: 10 of 11 known nodes match, Necromancer sits on the Healer/Wizard line), ties broken by closest to the area's angle; marked "placed by area" (estimated). None → listed as not placed. A step whose cost differs from the node's cost is flagged.

**Non-goals:** exact decoders for pindrop.gg / zap-hosting / xgamingserver links (add on request); reading tree screenshots; any login or paywalled page.

**Anti-goals:** guessing silently. Every non-exact placement, unknown name and cost mismatch is shown in the preview and stored with the build (`treeEstimated`, `importNotes`).

**Constraints:** the app's own hard rules (no game access); fetch only the URL the user pasted, https/http only, no cookies, 5 MB / 20 s cap; page text is data, never executed (DOMParser, no scripts); notes keep a link to the source and are shown as the author's.

**Approach chosen:** main process fetches (no CORS), renderer parses with DOMParser into a plain document (title, author, date, sections, links), pure logic (`packs/enshrouded/logic/linkimport.js`) does the decoding, placement and matching. Alternatives rejected: parsing in the main process (no DOM there; would need a parser dependency); per-site scrapers only (breaks on the next site).
