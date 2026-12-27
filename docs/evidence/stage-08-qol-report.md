# Post-Prompt 08 owner quality-of-life follow-up (2026-12-28)

Base: merged Prompt 08, main b8911d4. This is an ad hoc owner-requested increment, not a new numbered prompt.

## Changes and acceptance checks

- Small / Medium / Large / Huge normal-game settlement caps are 15 / 25 / 35 / 50 respectively. Pending reservations count against the limit. Existing settlements retain their names; the expanded deterministic name catalogue supports 50 unique towns. All maps still start with one capital. The historic comparator retains its five-city cap under the explicit legacy settlement option. No hydrology, founding spacing, save schema or starting resource rules were changed.
- The permanent fleet strip is gone. Open Transporters from the HUD (More on mobile). Search by name, filter kind/status/cargo, sort columns in either direction, and select a transporter to centre the camera and open its existing controls. Filter/sort preferences persist until the session ends. Profit uses the existing assessed-cost ledger.
- Tasks suggests the 16 highest-ranked known food deficits, remaining quotas for visible building projects, and city-to-city mail. Source stock comes from discovered locations; no hidden town/project or generic relay mail is shown. An existing assigned active land service is noted; a donkey path check reports current road connectivity. Clicking View source or View town takes the player to existing inspection tools. No automatic orders, guaranteed earnings or new contract mechanic. Compute at most once per second, only while the window is open, with one path search per shortlisted task.
- Farm stock badge draws an original wheat glyph and numeric stock without a redundant Food label. Stations use the same live cargo sprites as wharves, bounded to 12 piles, with the station's own per-cargo inventory limits (80 units each for food/wood/stone, legacy mail displayed if present). Empty stations have no dynamic piles. Exact stored inventory is also available in the tile popover; adjacent producer stock is not counted as stored stock.

## Automated verification

- PASS: `npm run verify` (143 sim + 78 web = 221 tests, both TypeScript workspaces, production build). Existing historic economy comparator, save and deterministic map-seed regressions passed.
- Added 7 focused tests: size-specific cap, unique names and single-capital startup, pending-reservation limit boundary, fleet search/filter/sort, live need and stock changes, fog-safe recommendations and valid mail endpoints, bounded and clearing station inventory art, farm wheat glyph and numeric label.
- An illustrative Node measurement with 50 synthetic known cities on a fully revealed Huge map (24,571 tiles), mostly disconnected roads, 20 shortlist refreshes: mean 4.74 ms, p95 9.54 ms, max 14.98 ms. Not a browser FPS or organically founded 50-town benchmark.
- Browser smoke attempted using system Chromium launcher; blocked because the actual Chromium binary is missing. Updated existing mobile smoke to exercise the new menu, filters and sort. Desktop/portrait visual QA and touch input require owner/browser playtest. Build emits the standard Vite >500 kB chunk warning.

## Map generation gap (next scoped work)

The new values are **caps**, not promised settlement counts. Run `npm run build --workspace=@civtransport/sim && node scripts/audit-city-cap.mjs` to repeat a static audit over four inland seeds (0, 42, 77, 4294967295). It greedily chooses dry plain sites near freshwater, 5–9 hexes from their nearest selected city, starting at the capital; ignores actual terrain travel, discovery, production, population and timing. It is one arrangement, not a mathematical maximum.

| Size | Desired cap | Eligible empty freshwater plains (range) | Greedy chained centres including capital (range) |
|---|---:|---:|---:|
| Small | 15 | 46–55 | 6–10 |
| Medium | 25 | 92–115 | 1–13 |
| Large | 35 | 157–227 | 1–10 |
| Huge | 50 | 239–298 | 2–9 |

Huge seed 42 has 298 eligible empty freshwater plains but this greedy search connects just three centres (including capital). Some larger seeds lack a usable static settlement chain from the start. Merely enlarging the cap cannot fix the geographic distribution. The map-generation pass should build and validate geographically distributed freshwater systems, connected series of suitably spaced settlement sites, plausible terrain routes and distributed resources across sizes/seeds, rather than weakening the freshwater/spacing rules or spawning arbitrary starting cities.

## Owner playtest requested before merge

1. Start Small/Huge; see 15/50 city cap in menu, one capital on start. Save and continue an existing world.
2. Auto-start demo, open Transporters, verify filters, sort both directions, and inspect/centre a transporter. Pause/clone/sell using its adjacent context panel.
3. Open Tasks before/after creating the starter roads, inspect a food opportunity and view its source or town. Confirm demand and stock change and no undiscovered locations appear.
4. Inspect farm at normal/overview zoom; only wheat symbol and quantity.
5. Load/unload actual cargo at a station; compare changing piles and exact per-cargo gauges, including zero. Confirm wharves haven't changed.
