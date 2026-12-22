# Third-party components

## shroud-reader (MIT)
- Source: https://github.com/dbt4u/shroud-reader 0.4.0, (c) 2026 ClairLibre.
- Used: the save-container reader (`src/shroud-reader.js` lines 1-233), converted to CommonJS, in `app/vendor/shroud-reader/ksd.js`. License: `app/vendor/shroud-reader/LICENSE`.

## Kimikozi, Enshrouded Save Editor reference data (MIT)
- Source: https://codeberg.org/Kimikozi/enshrouded-save-editor (`data/itemdb2.json`, `data/progress.json`).
- Used: item ids → names and skill-tree node ids → names, trimmed into `packs/enshrouded/data/gameids.json` by `tools/build_gameids.js`. Game data (names, tree) belongs to Keen Games; the MIT license covers the compilation.

```
MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```


## Nicolas Ferreira, Enshrouded Save Editor reference data (MIT)
- Source: https://github.com/nicolasferreiraxn/Enshrouded-Save-Editor, (c) 2026 Nicolas Ferreira.
- Used: extended item ids merged into `packs/enshrouded/data/gameids.json` and item metadata + per-upgrade stats compiled into `packs/enshrouded/data/itemstats.json` by `tools/build_itemstats.js`. Game data belongs to Keen Games; the MIT license covers the compilation.

## Miguel Oppermann, Enshrouded Minimap (MIT)
- Source: https://github.com/elxokker/Enshrouded-minimap, (c) 2024 Miguel Oppermann.
- Used (facts only, no code copied): Embervale is 10,240 m square and map u = x / 10240, v = 1 − z / 10240 (`packs/enshrouded/logic/navmap.js`); the layout of the game's camera record (32.32 fixed-point position, orientation quaternion, then distance, field of view, aspect, near and far planes) that Live position recognises (`app/core/livecam.js`). The mod injects into the game; Club 33 does not, it only reads. Its map pictures are not used.

## koffi (MIT)
- Source: https://koffi.dev, used to call Windows `xinput1_4.dll` (read controller buttons).

## Format notes
The `player_character` layout (level, XP, skills, equipped gear, inventory) follows public research notes; the parser in `packs/enshrouded/logic/savechar.js` is our own code.

## Keen Games, Embervale map picture
- File: `packs/enshrouded/assets/embervale-map.png` (700 × 699, whole map edge to edge), the World map's background unless the player picks their own picture.
- Jason (2026-12-21): this is the map Keen Games distributed to mod makers for map mods, and Club 33 has permission to use it. The written terms are not in this repo yet; add them here when we have them. Not MIT: an exception to the MIT-only rule, agreed by Jason as owner.
