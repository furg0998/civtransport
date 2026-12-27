# Prompt 08a — Fog of war and terrain discovery

**Date:** 2026-12-27 · **Branch:** `feature/prompt-08a-fog-of-war`  
**Implementation commit:** [`96590be`](https://github.com/furg0998/civtransport/commit/96590be6312acf6de07f65667aadae4df4800c2aaee7a0d508ffe3913ca4525b) (based on accepted Prompt 07 main `72447a1`). Evidence/harness pacing and tracker are committed afterwards. **Ready for owner/independent review; not merged.**

## Understanding and decisions

World state remains authoritative and can develop outside current knowledge. The player's map and actions consult one shared, monotonic discovery record. The default seed-42 map is still 721 tiles; the provisional radius of five reveals exactly 91 (12.6%), including the farm, wood and quarry starter industries. No starting terrain, road, cargo, capacity, payment, upkeep or waterfall/river balance values were retuned. For QA only, `{discovery:'all'}` or the URL query `?debug=1&discovery=all` restores full visibility. The normal game has no button or player action to reveal tiles. Debug exposure is for inspection/testing, not a client-side security boundary.

The player knowledge map masks hidden road/water edges and unknown downstream directions; the underlying simulation keeps the true infrastructure. Unknown locations receive generic rejection, not terrain-specific cost or route information. Roads that civilisation AI builds outside discovery remain in the true map. Only visible endpoints and water dock connections are usable; known endpoints with an undiscovered intermediate link are not enough. City population/prosperity HUD, owner labels, projects, routes, fleets and location text reflect known entities; hidden-at-emission map events do not replay later. The fog uses flat charcoal-blue hexes painted at elevation zero so no terrain outline or shadow is emitted from hidden tiles.

Discovery records are JSON-safe and tested through a fixed-state round-trip; the game still does not implement a complete browser save/load system. The observe API is prepared for 08b, not automatically called by ordinary vehicles or clicks. The legacy instant-city-founding process remains until 08c; a city outside discovery is not yet usable or drawn. Installing 08a alone means exploration cannot advance in normal gameplay until the next approved increment.

## Changes

- `packages/sim/src/{config,types,engine}.ts`: initial radius, JSON discovery state, monotonic observation, known-world accessors, blocked construction/purchase/order, city/event visibility, no hidden city contribution through a station, preserved autonomous public roads.
- `packages/sim/src/{pathfinding,waterRoutes}.ts`: discovered-node predicate in road A* and cached water Dijkstra, invalidation on newly revealed knowledge.
- `packages/web/src/main.ts`: explicit debug-only full reveal query.
- `packages/web/src/renderer/canvasRenderer.ts`: fog geometry, known-only terrain/adjacency projection and culling, cache rebuild on observation, no hidden terrain picking, city/vehicle/event/route overlays restricted, generic fog hover.
- `packages/web/src/ui/{appController,roadPlanner,vehicleDetails,wharfDetails,economicsDialog}.ts`: safe selection and tooltips/menus, known city options and aggregate labels, route draft rejection, visible fleet and order location projection.
- `packages/sim/tests/discovery.test.ts` (8 cases), `packages/web/tests/discovery.test.ts` (2 cases). Existing test fixtures and earlier Canvas/browser evidence scripts explicitly opt in to full-reveal mode; no existing assertions removed or adjusted to pass.
- `artwork/00b/{canvas_smoke_stage08a.mjs,browser_smoke_stage08a.py}`: actual-production-renderer captures, invariant check, timing comparison and browser/desktop/mobile smoke script.

## Acceptance matrix

| Criterion | Status | Evidence |
|---|---|---|
| Radius-five seeded initial discovery, starter routes, reveal/serialization | **PASS** | Five fixed seeds (1, 2, 42, 99, 456), 91 of 721, starter industries and seed-42 three playable orders with starting funds; monotonic/idempotent single-tile/radius-one reveal, state JSON round-trip. Real simulation terrain/cities unchanged by observation. QA full reveal explicit. |
| Hidden visuals/data, hover/selection, city/industry/orders/notifications, no leak | **PASS renderer/model; NOT TESTED live DOM** | [Normal](stage-08a/01-start-normal.jpg), [overview](stage-08a/02-start-overview.jpg). Deliberately change unseen tile elevation/terrain/industry/stock, add hidden city/transporter/event: pixel hash identical, no hidden hex or touch vehicle picked, no fleet position. Unit-check generic hidden order text, wharf details, known city/territory/prosperity and draft; source guards all actual UI projections. No minimap exists. Browser smoke could not start, so menu/tooltip live DOM not certified. |
| Unknown construction/bridge/wharf/vehicle/order blocked without cost or mutation; no hidden shortcut | **PASS** | Discovery tests preserve exact state snapshot across disallowed actions; known endpoints with only hidden intermediate land/water node fail; known detour succeeds; after reveal shortest route/wharf route succeeds including cached water failure invalidation. Valid known actions including starter orders succeed. |
| Reveal visual/connectivity change without regenerating world, cache effective | **PASS** | [Trace](stage-08a/discovery-trace.json), [revealed overview](stage-08a/03-revealed-overview.jpg), [revealed normal](stage-08a/04-revealed-normal.jpg). Controlled observation at (6,0) shows six new tiles, 91→97, including original farm; tile now pickable. Cache rebuild on reveal then hit; no money/terrain/population mutation. API not exposed in normal gameplay. |
| Preserve 06/07 regression and 30 FPS overview/mobile usability | **PASS automated/native canvas; NOT TESTED actual browser/mobile/target hardware** | 193 full tests, 69 focused historical regressions, typecheck and production build. Native Canvas2D timings below (25 ordered transports); touch/pan/zoom unit tests pass, but real-device/browser interaction not run. Preserve outstanding 00b benchmark caveat and earlier exact estimator caveat. |

## Executed verification

- `npm run test --workspace=@civtransport/sim -- tests/discovery.test.ts`: exit 0, 8/8.
- `npm run test --workspace=@civtransport/web -- tests/discovery.test.ts`: exit 0, 2/2.
- `npm run test:regression`: exit 0, 34 simulation + 35 renderer/UI = 69.
- `npm run verify`: exit 0; 128 simulation + 65 web = 193 tests, both TypeScript checks and production Vite build; existing 183 tests preserved.
- `CANVAS_MODULE=/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/@napi-rs/canvas node artwork/00b/canvas_smoke_stage08a.mjs`: exit 0 for final paced run, genuine production Canvas2D renderer, actual native atlases. Earlier unpaced stress capture was killed (137); paced benchmark holds 30 Hz target, samples render/sim duration excluding sleep. The final capture is the authoritative trace.
- `python -m py_compile artwork/00b/browser_smoke_stage08a.py`: exit 0.
- `CHROMIUM_PATH=/usr/bin/chromium python artwork/00b/browser_smoke_stage08a.py`: exit 1, browser executable symlink target missing (`/usr/lib/chromium/chromium: not found`); no browser screenshots or DOM/mobile result claimed.

### Native Canvas2D 10-second overview benchmark

Seed 42, radius 15 (721 tiles), 1440×900 DPR1, zoom 0.62, equivalent funded 25 repeating donkey orders on the starter food route. Each benchmark ran for 10 seconds with pacing to 30 Hz and reported the time spent on simulation + renderer, excluding pacing. Compare the fogged map with the explicit full-reveal mode of the same implementation, not a separate historical browser build.

| Fixture | Frames | Mean render + sim ms | p95 ms | Static cache hits |
|---|---:|---:|---:|---:|
| Fogged (91 known) | 303 | 8.19 | 11.01 | 303 |
| Fully revealed (721 known) | 303 | 6.57 | 24.33 | 303 |

Both meet the nominal numerical budget on this backend (mean ≤25 ms, p95 ≤33.3 ms); no claim about representative browser GPU, mobile or interactive 00b performance. Exact numbers and state/pixel hashes: [trace](stage-08a/discovery-trace.json). [25-transport capture](stage-08a/05-25-transports.jpg).

## Owner review checklist

1. Open normal game without debug flags. Capital and nearby starter industries visible; zoom out/in and pan over uniform unknown hexes.
2. Hover/select fog: only generic unexplored status; no terrain context/purchase menu. Begin a road draft at the edge and touch unknown ground: no added segment or money loss.
3. Establish normal farm/wood/stone routes and verify land deliveries, wharves/barges where reachable, clone/pause/sell and financial credit continue to behave as in 07.
4. On mobile, pan/pinch/inspect known and fogged map; HUD and context menus remain legible. Monitor FPS especially as more territory becomes revealed in 08b.
5. For controlled reveal only, use the debug API or the supplied browser/Canvas evidence harness. No ordinary transport/selection reveals territory yet.

**Next:** stop at owner review of 08a. 08b introduces autonomous adventurer units, their physical observation, and endurance/return accounting. 08c and 08d remain queued; no settler, expedition, expansion balance or later-era feature implemented.
