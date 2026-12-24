# Prompt 00b — Smaller Hexes and Map Scale

## Objective

Shrink the world hex scale and expand the map radius so that rivers read visually as slender waterways, mountain ranges and road networks gain finer tactical detail, and all subsequent road-geometry (Prompt 01), road-building (Prompt 02), and donkey-scale (Prompt 03) work is calibrated to the final hex size. Actual boat navigation is out of scope.

The remaining performance follow-up is part of this prompt's acceptance: achieve a stable **30 FPS at overview zoom** on the full radius-15 map, without sacrificing the established art or gameplay features.

## Read first

Read `docs/prompts/TRACKER.md`, `docs/01-world-map-and-roads.md`, `docs/03-art-style-and-animation.md`, `packages/web/src/renderer/geometry.ts`, `packages/web/src/renderer/canvasRenderer.ts`, and `packages/web/src/renderer/terrainArt.ts`. Review the latest `docs/evidence/stage-00b-report.md` performance table before changing code.

## Design constraints

- Keep rivers as `river` hex tiles (not edge borders) for a continuous visual waterway. This map representation does **not** establish that the existing road graph or A* implementation supports boats; future barge work must separately define navigable connections, bridge interaction, boat restrictions, and wharves before choosing its pathfinding model.
- Preserve existing tiered roads (`trail`, `dirt`, `cobble`, `bridge`), terrain restrictions, mountain variants, and upgraded transporter sprites already merged on `main`.
- Preserve headless simulation determinism and keep all existing Vitest scenarios passing (adjusting scenario map coordinates only if required by worldgen changes, and documenting any adjustment explicitly).
- Ensure every intended fixed world-generation placement survives the river carve. No resource building or terrain feature may be silently skipped because its coordinate overlaps a river tile; add explicit test assertions for the required starting and outer-ring resource sites and special terrain placements.
- Preserve the visual style and full-detail close/normal views. Performance work must not change simulation rules, world generation, road connectivity, vehicle movement, or map content.
- Do not treat the GPU-less VM's low browser rAF rate as proof that the renderer itself is fast enough. Report both CPU render timings and browser frame rate, identify the hardware/runtime limits, and use a GPU-capable browser for the final FPS acceptance where available.

## Bounded implementation

1. Reduce `HEX_RADIUS` in `packages/web/src/renderer/geometry.ts` (target ~`28–32px`, down from `52px`) and tune `ELEVATION_PX`, camera zoom bounds, and default zoom.
2. Increase default `mapRadius` in `packages/sim/src/worldgen.ts` (target ~`14–16`, up from `8`) and adjust terrain/river/settlement spacing so the world feels richer while rivers form continuous slender channels.
3. Add simple viewport bounding-box culling in `packages/web/src/renderer/canvasRenderer.ts` so off-screen tiles are skipped.
4. Scale terrain feature proportions (mountains, trees, marsh pools, buildings) and road stroke widths cleanly to the new `HEX_RADIUS` without regressing visual legibility.
5. Complete the performance follow-up below. Profile first; optimize the measured hot paths rather than applying speculative changes.

## Performance follow-up — 30 FPS overview

**Target:** overview zoom `0.62`, full radius-15 map (721 tiles), Chrome viewport 1440×900 at DPR 1. Sustain at least **30 FPS** during a representative 10-second run with the normal demo transporters active. The renderer's own `render()` timing should average at most 25 ms and have p95 at most 33.3 ms. Record actual browser rAF FPS separately. If the Devin VM cannot present 30 rAF FPS because of a documented environment cap, do not claim the FPS criterion passed; provide render timings and repeat the rAF measurement on a GPU-capable machine/browser.

Before optimization, add temporary or retained low-overhead per-pass timing to identify the actual cost of: background; base terrain; roads; route/territory overlays; terrain features/buildings; vehicles/popups. Record baseline averages and p95 over at least 180 frames. Remove noisy per-frame console logging from the measured run.

Investigate these code-specific candidates, in this order, and implement only the changes supported by the profile:

- **Static terrain and feature drawing:** `drawHexBase` currently rebuilds each tile's gradient, paths, skirts, and terrain surface details every frame. `drawHexFeatureAndBuilding` also redraws mostly static art. Consider an offscreen canvas cache for static tile art, or chunked static map layers, then composite those layers with `drawImage` each frame. Keep genuinely animated content (river ripples/glints, vehicles, construction progress, selection/hover and popups) outside the static cache. Ensure cache invalidation when a tile's terrain, elevation, building, road, or other rendered static property changes; avoid stale visuals after construction or road upgrades. A chunk cache is preferable if it makes invalidation and memory use safer than one oversized canvas.
- **Territory boundaries:** `drawTerritoryBoundaries` calls `ownerIndexAt` for each visible tile and repeatedly for each of its six neighbours; each call scans all cities and computes hex distance. Profile this specifically. If material, precompute tile ownership and boundary edges once when city centres/territory state changes, then draw the cached result. Do not rebuild string keys or repeat city-distance checks per frame.
- **Road rendering:** `drawHexRoads` performs multiple Canvas paths/strokes per road tile and repeatedly looks up neighbours and recalculates edge/control points. If it is a significant cost, precompute static road geometry when roads/elevation change and draw it from a cache; retain distinct road-tier appearance and bridge behaviour.
- **Animated river details:** keep the river channel shape in the static layer and isolate only the ripple/glint animation as dynamic work. Do not remove the river or make it visually static just to hit the target.
- **Overview level of detail:** if static caching alone is insufficient, reduce only sub-hex decorative detail at overview zoom (tiny grass/flower/scree marks and similarly low-value detail), while preserving tile silhouettes, terrain identity, river continuity, road tiers, buildings and settlement readability. Restore full detail as the camera zooms in. Avoid changing world data.

Do not start with a broad rewrite, WebGL migration, worker architecture, or simulation changes. Prefer the smallest measured improvement that reaches the target. Add focused tests for cache invalidation or precomputed ownership/road data where applicable.

## Acceptance criteria

- [ ] Hex tiles are noticeably smaller and the playable map covers a wider radius.
- [ ] Rivers read visually as narrow water channels rather than overly wide lakes; this is not a claim that boats can navigate them yet.
- [ ] All intended fixed resource buildings and special terrain placements exist at valid non-river coordinates after world generation; tests assert their presence and essential production/terrain properties.
- [ ] Mountain variants, forests, marshes, settlements, and tiered roads remain visually legible at close, normal, and overview zoom.
- [ ] Viewport culling skips off-screen tiles and panning/zooming stays smooth.
- [ ] At overview zoom 0.62, full map, 1440×900 DPR 1, renderer average is <=25 ms and p95 <=33.3 ms over at least 180 frames; browser rAF sustains >=30 FPS for 10 seconds on GPU-capable hardware. Report hardware, browser, DPR, zoom, visible/total tiles, average/p95 render time and rAF FPS. If the VM is capped below 30 rAF FPS, report that limitation separately and do not mark the FPS criterion passed.
- [ ] Pan and zoom are exercised interactively for at least 10 seconds; report frame-time/FPS and confirm no visible cache pop-in, stale terrain, missing overlays, or visual regressions.
- [ ] `npm run typecheck`, `npm test`, and `npm run build` pass cleanly.

## Evidence required

Capture screenshots of the running application at:
1. overview zoom (showing full river corridor and wider map);
2. normal gameplay zoom (showing settlements, tiered roads, and river scale);
3. close zoom (showing mountain variants and road/terrain detail).

Also provide:
- before/after per-pass profile and overview benchmark;
- hardware/browser details and measured rAF FPS;
- interactive pan/zoom evidence;
- explicit cache invalidation/regression test results, if caching is introduced.

## Completion report

Update `docs/evidence/stage-00b-report.md` with the new benchmark, optimization rationale, and evidence. Update `docs/prompts/TRACKER.md` to `READY_FOR_REVIEW`, open/update the PR targeting `main`, and stop. Do not begin Prompt 01.
