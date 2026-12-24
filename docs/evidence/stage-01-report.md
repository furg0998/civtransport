# Prompt 01 — Per-hex road geometry & continuity

**Date:** 2026-12-25 AEDT  
**Branch:** `chatgpt/prompt-01-road-geometry` / [PR #10](https://github.com/furg0998/civtransport/pull/10)  
**Implementation commit:** [`c562b979b4e6aa43223a14bcf72c800b536e7cc05612311b4e9cf9bccbb5f92d`](https://github.com/furg0998/civtransport/commit/c562b979b4e6aa43223a14bcf72c800b536e7cc05612311b4e9cf9bccbb5f92d)  
**Base:** main `b0bb21789dc20e234d3b7b82ce34a723a12dba58ad6713d60b966187c20656a8` (including the larger transporter/building art and endurance/cargo design extensions). Original PR branch had only its tracker start commit and was six commits behind main. Both histories are preserved. Merged to main in [`d06d9a2`](https://github.com/furg0998/civtransport/commit/d06d9a21f00d2099779cb50825ccfecd8659feb72c7d0a1859fcb9f655d0b8b8).

**Disposition:** **DONE — owner accepted and merged 2026-12-25.** Glen inspected the running game, was happy with the implementation and explicitly authorised merging PR #10. Automated checks passed in the implementation session. The independent browser screenshot/trace limitations below remain a historical evidence caveat; owner visual acceptance is recorded separately.

## Understanding and baseline audit

A two-port hex should read as a continuous road, not two spokes terminating at a dot. Junctions connect eligible ports; the renderer must sample the same projected geometry for road ink, highlights and vehicles. Crossing a boundary must use the same world point from either side, with an explicit small elevation transition. Construction, pathfinding, vehicle restrictions and road grades are simulation concerns and remain untouched. Multiport junctions are permitted on eligible terrain, not on authored two-port mountain passes.

00b already provided native pair overlays, terrain-tailored projected centerlines, composable junction arms and arclength sampling. Replacing this art or the graph would be unnecessary. Two concrete defects remained:

1. The legacy renderer generated independent quadratic spokes and a central dot. Vehicle position could come from a separate quadratic sampler; rendering and sampling were not guaranteed to consume the same polyline. Exact atlas endpoint rounding and shared-boundary handling also differed between code paths.
2. Atlas overlay generation painted only visible terrain columns. A pixel audit found 267 of the 585 route/arm grade overlays missing at least one pixel on the rasterised projected centerline (500 missing pixels total). Some narrow mountain, hill and river sections had disconnected ink. The underlying path was present but a transporter could appear to traverse a gap.

The repair preserves the authored centerlines, legal masks, tier colours, dimensions and opaque art. It adds a one-pixel minimum where the authored centerline previously had no ink. No new gameplay or balancing choices were made. The existing projected elevation transition remains a short connector between the two terrain surface ports, divided at the exact shared midpoint; not a new slope/terrain mechanic.

## Implementation

| File | Specific change |
| --- | --- |
| `packages/web/src/renderer/geometry.ts` | Deterministic fallback cubic arms; a two-port path has a shared tangent at the hub, and edge tangents follow the projected neighbour direction. Remove the alternate quadratic vehicle sampler. |
| `packages/web/src/renderer/tileSystem.ts` | Canonical fallback arms; exact reciprocal port/join, snapped authored endpoints, explicit elevation transition; one full path for a two-port tile, hub arms for junctions; same paths for sampler, highlight, fallback renderer and seam rendering; fallback cache invalidates on native atlas availability or road edit. |
| `packages/web/src/renderer/terrainArt.ts` | Stroke the shared fallback paths (including mountain passes), without a central dot; preserve tier-specific drawing and mountain marker. |
| `packages/web/src/renderer/canvasRenderer.ts`, `sprites.ts` | Both sprite modes consume the same sampled position; draw mountain fallback road above massif; continuous route highlight across hubs. Preserve the current building/transport sprite stack. |
| `artwork/00b/road_centerline.py`, `generate_tiles.py`, `repair_road_atlas.py`, `atlases/terrain_and_roads.png` | Deterministic, idempotent minimum-ink repair to the existing terrain atlas and future generation. Byte-level RGBA comparison: **exactly 500 pixels differ, all transparent-to-opaque, no previously opaque pixel changed**. 1024×3744 dimensions, manifest and all simulation topology unchanged. |
| `artwork/00b/validate_tiles.py` | Test full rasterized projected centerline coverage for every route and arm overlay, not just endpoint proximity. |
| `packages/web/tests/roadGeometry.test.ts` | Eight focused tests: all legal masks, single continuous path and junction hubs, reciprocal ports and reversibility, terrain-specific curvature, actual fallback draw commands, cache invalidation, real simulated mountain/elevation delivery. |
| `artwork/00b/browser_smoke_stage01.py` | Reproducible live-app screenshot/trace harness for the cases below, native and legacy modes. Uses real simulation construction, orders and movement, not a mock or a teleport. |

## Acceptance matrix

The implementation/automated geometry and bitmap checks are separated from the required live visual checks. No unobserved browser behaviour is reported as passed.

| Acceptance criterion (Prompt 01) | Status | Evidence |
| --- | --- | --- |
| Plains two opposite connections, one relatively straight visible road | NOT TESTED (live visual) | Geometry/atlas PASS: single overlay and continuous path, under 1 px chord deviation in meadow fixture; full ink coverage. Close-up still needed. |
| Mountain two connections, visibly winding road | NOT TESTED (live visual) | Geometry/atlas PASS: authored horn pass length >1.2× plains; centerline more curved than hill. All legal paths retain authored topology and full repaired ink. |
| Forest and hill distinct terrain-influenced paths | NOT TESTED (live visual) | Geometry/atlas PASS: forest deviation >2 px; hill >forest+2 px; repaired centerline coverage. |
| Three-way and six-way junction connect all active edges | PASS (geometry) | All eligible masks (including 3/6) share one exact hub and every edge reaches its port; existing atlas grades verified. Browser close-ups remain required for visual clarity. |
| Adjacent hexes meet at exact shared boundary point | PASS (geometry) | Native and legacy paths checked all six directions at four elevation levels; equal-elevation ports equal exactly, shared elevated midpoint equal exactly in both directions; reversed edge paths identical. Visual appearance of grade connectors still unverified. |
| Donkey traverses the rendered multi-hex path including boundary | NOT TESTED (live visual) | Simulated donkey actually collected and delivered stone on the multi-hex mountain route; all sampled positions on the shared path, hub continuity and elevation transition verified; atlas centerline repaired. Actual runtime sprite placement and capture still needed. |
| Deterministic repeated generation | PASS | Native and fallback tile paths equal across independent systems for every legal mask tested. Atlas repair second run added zero pixels. |
| Original reciprocal-edge and pathfinding tests pass | PASS | All 12 simulation tests, including mountain access and route/economy scenarios, passed. |
| No unrelated features/balance changed | PASS | No simulation, manifest or building/transporter asset changes relative to current main. Scope restricted to visual road geometry/rendering, tests and evidence. |

## Test commands (actually executed)

| Command | Exit | Result |
| --- | ---: | --- |
| `npm run typecheck` | 0 | Both workspaces pass. |
| `npm test` | 0 | **37/37** tests across 7 files: 12 simulation + 25 web (8 new Prompt 01 tests). |
| `npm run build` | 0 | TypeScript and Vite production bundle pass; includes unchanged larger transporter/building atlases and repaired terrain atlas. |
| `python artwork/00b/repair_road_atlas.py` | 0 | Repaired 267 frames / 500 pixels, max 16 pixels/frame. |
| Same repair command again | 0 | 0 frames, 0 pixels; idempotent. |
| `python artwork/00b/validate_tiles.py` | 0 | 631 RGBA frames, 34 terrain variants, 100 routes, 190 arms, 15 river orientations, 12 historical donkey frames, 19 preview hexes; sim topology matches. Full projected centerline pixels present in all route/arm grades. |
| Python AST parse of changed Python files | 0 | Smoke harness, generator and repair/validator parse. |
| Seed-42 smoke fixture setup and stepping evaluated in Node using compiled sim | 0 | All requested case roads built; loaded donkey finished one trip in 792 × .05 s = 39.6 sim seconds. This verifies the setup independently of browser availability. |
| `CHROMIUM_PATH=/usr/bin/chromium python artwork/00b/browser_smoke_stage01.py` | 1 | Browser failed before opening app: launcher points to missing `/usr/lib/chromium/chromium`. No screenshots/video/runtime trace generated. Separate browser could not reach local preview (connection refused). |

Non-blocking environment warnings: npm unknown injected proxy config and Pillow deprecation for `getdata`; neither caused test failures.

## Visual evidence / annotated test map

The following actual seed-42 fixture positions were identified and successfully built using the game simulation APIs. The harness captures native close-ups (zoom 4), fallback examples and a series of loaded donkey route frames (zoom 3.2) plus JSON traces. Directions are 0 E, 1 NE, 2 NW, 3 W, 4 SW, 5 SE.

| Case | Hex (q,r) | Ports | Description |
| --- | --- | --- | --- |
| Plains | (-3,2) | 0 E / 3 W | Nearly straight through road |
| Forest | (-1,-2) | 0 E / 3 W | Woven through trees |
| Hills | (-4,-3) | 0 E / 3 W | Curves following relief |
| Mountain | (4,-2) | 0 E / 3 W | Legal authored horn pass on stone cargo route |
| Three-way | (0,3) | 0 E / 2 NW / 4 SW | Three connected branches |
| Six-way | (-5,6) | All | Six connected branches |
| Donkey route | (3,-2) to (8,-1) | via (4,-2),(5,-2),(5,-1),(6,-1),(7,-1) | Loaded stone on real road, including elevation transition |

**No new screenshots or recording are attached**: not possible in this execution environment. Do not substitute previous art-stage images or synthetic screenshots as Prompt 01 live evidence. In a Chromium-capable environment:

```sh
npm ci
npm run build
# Python Playwright and Chromium are required (set the installed executable).
CHROMIUM_PATH=/usr/bin/chromium python artwork/00b/browser_smoke_stage01.py
```

Inspect `docs/evidence/stage-01/native-*.jpg`, `fallback-*.jpg`, `route-frame-*.jpg` and `runtime-trace.json`. Confirm no visual gaps/obvious unintended kinks, especially at elevation changes; confirm actual donkey sprite anchor follows road ink. The frame sequence is not a video; a short recording is optional if available.

## Deviations and risks

- Native artwork shape was already implemented by 00b; changed only missing centerline ink and shared boundary geometry, not the authored routes. Native relief and elevation transitions can have intentional sharp turns; the visual acceptability of those turns is unverified.
- The minimum-ink repair adds a narrow colored pixel line only where the original overlay has transparent gaps. Some preview sheets generated before this fix are baseline examples, not current proof; the production atlas is repaired and the normal generator now reproduces the fix.
- The fallback cubic path is a rendering-only interpolation choice, not a change to simulation movement speed or distance. Arclength is sampled separately on each half of the existing sim edge; speed is not rebalanced in this stage.
- Prompt 00b's previously queued exact overview/interactive FPS benchmark remains open; no performance claim is made here.

## Next step

Owner visual acceptance and merge supersede the earlier pending disposition. The committed browser harness remains available for supplemental screenshot/trace capture; it was not rerun or represented as passed. Prompt 02 is the next queued development increment, pending owner approval to start.
