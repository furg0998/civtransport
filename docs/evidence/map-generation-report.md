# Regional map generation — first implementation review (2026-12-28)

**Branch:** `feature/regional-map-generation` from merged quality-of-life main `0b938eeb9450da86692bdbbeb6fe3de202a8199a43085f924a9719a1a567222a`. Ready for owner playtest, not merged. The original comparison below uses `regional-v1`; the subsequent continental refinement now uses `regional-v2` for new games from the start menu. Saved worlds and historical regression/debug layouts are unchanged.

## Understanding and scope

The owner wants larger, more varied maps, with freshwater and regional resources supporting exploration and organically spreading settlement. A map does **not** have to support easy expansion to its city cap under ancient technology. Difficult regions are intentional; later explorer/settler research can improve endurance, passage and reach. Existing settlement, current, bridge, cargo, economy and fog rules are preserved.

## Changes

- `regionalGeography.ts`: seeded multi-scale height/moisture fields, variable lake basins, local hill-weighted drainage trees, convergent tributaries, optional larger coast, and local water-sensitive valley terrain. Rock ridges remain durable barriers. Terrain suitability and usable-land quotas determine regional industry sites. All generated rivers terminate at a lake or sea; lake shapes fit within two hex rings.
- `worldgen.ts`: versioned `regional-v1` route; protected starter industries (+ minimum dry approaches), freshwater and one first-settlement opportunity. Starts with one capital. No new town or free road beyond existing initial public road stub.
- `hydrology.ts`: bounded local freshwater lookups rather than a full-map scan.
- `gameSession.ts` and `main.ts`: select new generation for actual new games; opt-in regional-v1 debug, old debug default retained. For QA only, `?debug=1&geography=regional-v1&discovery=all` reveals the full Small seed 42 world.
- `regionalGeography.test.ts`: 160 seeded world checks and focused deterministic save/restore, actual autonomous founding under existing QA-precondition gates, and first delivery from real starting funds on each size.
- `scripts/audit-regional-map.mjs` and this evidence: reproducible baseline versus regional comparison; old/new data separated. `outlines/08_map_generation_improvements.md` updated for owner clarification and limits; no new runnable tracker sequence.

## Comparative geography audit

20 seeds on each size, each sampled inland and coastal (40 samples per size per generator, **320 generated worlds** total). Candidate sites must be empty dry plains with nearby freshwater and an adjacent buildable land hex; they are not actual towns.

| Size | Mean freshwater sites old → new | Mean regional lake bodies old → new | Mean producers outside half-radius old → new | Greedy witness old → new (min–max, includes capital) | New capped witnesses |
|---|---:|---:|---:|---:|---:|
| Small (15) | 39 → 140 | 1 → 2.3 | 9 → 5.9 | 3–10 → 2–15 | 18/40 |
| Medium (25) | 87 → 547 | 1 → 9 | 0 → 27.7 | 1–15 → 11–25 | 34/40 |
| Large (35) | 172 → 1,780 | 1 → 30 | 0 → 127.5 | 1–15 → 10–35 | 38/40 |
| Huge (50) | 264 → 4,024 | 1 → 66.5 | 0 → 288.2 | 2–13 → 2–50 | 36/40 |

All 160 new worlds had an observed early freshwater site in current expedition return budget and legal, bridge-free routes to the three original producers; all 160 had the actual farm trail quote of 20, wood 35–40 and stone 41. Starting funds are 420 and a donkey costs 75; a first food delivery was completed in actual simulation on seed 42 at each map size, without raising the budget, building a bridge or revealing the map. Physical settlement tests on Small seeds 1/42/77/4294967295 use explicit QA founding preconditions (population/wealth/food) and validate real settler travel plus three-ring observation; they are not full economy playthroughs.

The witness is **one greedy diagnostic** on the capital's legal, bridge-free land component, with current 5–9 spacing. It ignores fog/long-range expedition endurance and is capped at the selected city limit. It cannot establish the maximum or guarantee realised population. The four shorter Huge witnesses are seeds 1 and 4 (both inland/coastal); despite thousands of individually legal sites in the component, this ordering stalls near the capital. Small seed 1 has only 5–8 capital-component candidates; Small 4294967295 has 10. We retain these challenging seeds. Later research may need to support longer **settlement reach**, not just explorer endurance; road access and waterways may open other regions. No artificial cap-filling repairs or new tech granted.

Raw seed summary: [seed-audit.csv](map-generation/seed-audit.csv); [machine-readable aggregates](map-generation/summary.json). [Four QA geography samples](map-generation/regional-geography-samples.png) are a direct projection of generated tile/producer data, **not** in-game screenshots.

Headless generation p95 on this host while other verification ran: Small 17.72 ms, Medium 104.47 ms, Large 315.86 ms, Huge 632.70 ms. These wall-clock samples include simulation construction, not browser rendering/frame time. The more intensive generation is bounded by local searches and produces many more water systems. Re-run the audit on the target device before claiming responsiveness or 30 FPS.

## Acceptance matrix

| Criterion | Result | Evidence |
|---|---|---|
| Size caps unchanged; single initial capital; deterministic seed and stored saves | PASS | Focused tests and existing regressions |
| Regional variation and outer-map freshwater/resource opportunities | PASS (geometry) | 320-world audit, QA projection |
| Reciprocal water links, downstream outlet/no loops, freshwater/salt, lake sizes, shore masks, no covered buildings/roads | PASS | 160 regional test cases across 4 sizes and 2 presets |
| First starter dry routes within funds and freshwater site within exploration budget | PASS (sampled seeds) | 160 sampled worlds; actual first delivery in all 4 sizes, seed 42 |
| Physical founding with existing civilization gates and three-ring fog reveal | PASS (QA preconditions) | 4 seeds, original simulation code |
| Legacy generation, cargo/vehicle/economy, road/bridge and fog regressions | PASS | Full verification suite |
| Old saves resume stored map without regeneration | PASS | Full-state round-trip + old save tests |
| Actual browser screenshots, mobile playtest, long-run normal economy, FPS at 50 cities | NOT TESTED | Chromium executable not installed in execution environment; owner QA remains |

## Reproduction and results

- `npm run verify` — exit 0; TypeScript sim/web; 150 sim tests in 20 files, 78 web tests in 18 files (228 total); production Vite build succeeded. Vite emits a bundle-size warning (510.86 kB uncompressed), no compile errors.
- `node scripts/audit-regional-map.mjs > map-audit.json` after sim build — exit 0; 320 total worlds. `--quick` checks four seeds per size/preset/generator.
- Browser binary check `chromium --version` failed because `/usr/lib/chromium/chromium` is absent. No runtime visual claims or browser FPS claimed.

## Review recommendations / next work

1. Start new games on Small 42, Medium 77, Huge 42; verify terrain variety, starting producer routes, water currents, bridge quotes, fog, and that the company has motivations to connect remote resources. The audit-only image is not a replacement for playtesting.
2. Try Small 1 and Huge 4 to judge whether the starting region is challenging or prematurely stalls. Do not require all sites to be traversable without later investment.
3. Evaluate balance of regional producer density (mean 10/41/174/392 total producers across increasing sizes). This is deliberately provisional; if too dense, lower quotas while retaining regional asymmetry. Small worlds have fewer outer producers than the older hand-placed layout.
4. Future tech tree exploration endurance/range, more difficult terrain navigation, cartography, settlement spacing/reach and river/coastal passage are **design candidates**, not implemented here. Long-run normal economy, 50-city mobile/desktop rendering and resource-delivery balance remain a separate acceptance gate.

## Continental refinement (regional-v2)

Owner requested continuous saltwater around the border, two continents on Small and about five on Huge, with sea gaps of two or three hexes. New games use seeded continental partitioning, channel erosion and varying coastlines before the original terrain/hydrology pass.

| Map size | Continents | Seed 42 land tile counts (excluding sea) |
|---|---:|---|
| Small | 2 | 421, 118 |
| Medium | 3 | 1,364, 483, 394 |
| Large | 4 | 3,345, 2,140, 2,085, 2,067 |
| Huge | 5 | 5,972, 4,187, 4,160, 4,110, 4,076 |

Land here means geographical landmass, including inland freshwater systems, rather than a claim that every land tile is reachable by road or expedition. Saltwater is not navigable by ancient barges and cannot be bridged under the existing rules. Overseas exploration and settlement remain future research work.

- All 80 continental seed/size checks passed: exact landmass count, a single connected ocean surrounding the entire border, two- and three-hex sea passages, no separate land closer than two intervening sea hexes, freshwater on every landmass, water mask/flow/shore validity, unchanged starter and viable first-settlement routes, normal initial fog.
- Both regional versions passed actual first-delivery checks on seed 42 (all sizes) and physical founding checks on four Small seeds with explicitly set economy preconditions. Seed determinism, saved-world roundtrip and coastal-flag independence passed for v2.
- Use **Game → View full map (testing)** to review the complete map without changing discovery. The [four continental sample maps](map-generation/continent-samples.png) are generated tile projections, not browser screenshots.
- Full `npm run verify` passed: 160 sim tests, 85 web tests, successful typechecks and production build (existing Vite bundle-size warning). The browser/mobile runtime and 30 FPS targets still need owner testing; no Chromium executable is available locally.
