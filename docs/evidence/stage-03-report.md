# Prompt 03 — Donkey scale and road-following fidelity

**Date:** 2026-12-25 AEDT  
**Branch:** `chatgpt/prompt-03-donkey-fidelity`  
**Base:** [`f2ff06e`](https://github.com/furg0998/civtransport/commit/f2ff06e07ad84782a485f049808a514ea2fdb638f87ab27a32dacdcf81f07fed), including owner-merged Prompt 02 (PR #13) and mobile controls.  
**Disposition:** Ready for review. Actual production Canvas2D renderer captures and measurements, tests and build pass. Browser DOM/real-device touch verification unavailable; owner playtest still required.

## Baseline audit and bounded changes

Prompt 01 already shares canonical road geometry between the renderer and vehicle sampling. The intact native atlas has all five transport kinds and all 48 approved donkey frames unchanged; each donkey frame is exactly 6×6 native opaque bounds (19–22 nontransparent pixels). At 1.5× world scale this is 9×9 world pixels, not the transparent 24×24 destination cell.

The previous renderer independently sampled the path three times to infer heading. At the purely vertical projection connector between different elevations this could select a diagonal unrelated to the direction in which the donkey was crossing. The vector fallback used only the logical hex direction, even on curves. The old sprite selection box at overview zoom had only 4 CSS pixels of additional padding on each side, making a mobile tap on the little donkey difficult.

- `TileSystem.samplePose` shares the canonical half-path interpolation with `sample`, and samples the local authored/fallback road tangent for facing. Traversing the elevation-only connector uses the actual logical crossing bearing instead of a possibly misleading vertical screen-space angle. Both native and fallback sprites consume the same pose. Simulation position, pathfinding, gait phase, speed and cargo remain authoritative and unchanged.
- `vehiclePicking.ts` retains mouse padding, provides minimum 32×32 CSS px touch/pen targets around the silhouette's centre, prefers an actual-bounds hit over padded-only overlap, and otherwise takes the nearest centre. The touch policy applies only in normal inspect mode; road and order selection still pick hexes first. No change to sprite size, selection halo or artwork.
- Seven focused automated tests cover all six directions across elevations in both art modes, curve alignment, actual travelled steps and frame-independent fixed simulation stepping, and independent mouse/touch picking.
- No sim files, transport/terrain art, cargo definitions, road geometry, costs, vehicle access rules, or mobile pan/pinch mechanics were changed.

## Measured rendered pixel bounds

The images below are actual **production WorldCanvasRenderer** outputs, running with a real Skia Canvas2D backend in Node (`@napi-rs/canvas`), not a design mock-up or a magnified source atlas. Native atlas, building art and terrain cache load through the ordinary renderer. The evidence harness mirrors the exact production draw call into a transparent canvas at the same transform and measures nonzero alpha, excluding the selection halo. This avoids counting the transparent cell or an unrelated road pixel. It captures the same loaded donkey, direction NE, phase 2, at the same actual simulated position and at 1440×900 DPR 1.

| Zoom | Actual opaque raster bounds | Non-transparent pixels | Screenshot |
| --- | --- | ---: | --- |
| Close 3.2× | 28 × 29 px | 460 | [Close](stage-03/close.jpg) |
| Normal 1.3× (default) | 12 × 12 px | 80 | [Normal](stage-03/normal.jpg) |
| Overview 0.62× | 6 × 6 px | 20 | [Overview](stage-03/overview.jpg) |

The donkey is centred at the road contact anchor (720,450) in these captures; all dimensions are measured raster bounds, not nominal sizes. Pixel snapping can vary by subpixel position, device scale and browser rasterizer. At close zoom the load and animal are distinguishable and the donkey looks appropriately small relative to the mountains. At normal zoom the small brown/grey animal can blend into the trail, and at overview it is naturally more of a tiny moving marker than an identifiable animal. Do not change the approved artwork or scale without Glen's explicit visual review. A contrast adjustment could be explored later if he finds it hard to identify; it is not included here.

The actual renderer returns the same vehicle ID when selecting at the centre via mouse and 15 CSS pixels to the side via the touch policy at all three zooms. Actual mobile pointer event delivery is a separate browser check.

## Real mountain route and continuity

Seed 42; origin quarry (3,-2) to station (8,-1), stone cargo, via (4,-2),(5,-2),(5,-1),(6,-1),(7,-1). The harness buys a donkey and assigns its normal order; no position teleportation or fabricated path. It steps at the existing 0.025 s fixed interval until delivery. The 5 actual render frames below show a hills→mountain elevation join and a winding mountain road, with the same fixed 540×360 central crop of each 1440×900 canvas.

- [Before elevation transition](stage-03/grade-before.jpg) (~35% of edge)
- [At elevation transition](stage-03/grade-mid.jpg) (~50%)
- [After elevation transition](stage-03/grade-after.jpg) (~65%)
- [Mountain curve, first sample](stage-03/mountain-1.jpg) (~25% next edge)
- [Mountain curve, second sample](stage-03/mountain-2.jpg) (~60% next edge)

The renderer's recorded draw anchor exactly matched the canonical sampled road position in all eight captures (three scales and five route frames). Facing remains E through the grade connector, then changes to NE with the road's tangent. The complete trip took **39.6 simulated seconds**, delivered once, and the maximum distance between adjacent fixed-step render poses was **0.618 world pixels** (about 1.98 px at close zoom). Trace includes 159 samples and measured bounds/positions: [canvas-trace.json](stage-03/canvas-trace.json).

## Acceptance and verification

| Criterion | Status |
| --- | --- |
| Actual opaque pixel bounds at close, normal and overview | PASS — production draw measured through Skia; browser-specific raster bounds not checked |
| Small in the landscape | PASS in captured renderer evidence; exact approved art and scale unchanged |
| Identifiable at intended game zoom | Close is recognisable; normal is very small and low-contrast on trail. Owner visual judgement pending; no silent resizing |
| Practical selection without enlarging art | PASS via renderer pick and deterministic target tests; actual mobile/browser gestures NOT TESTED |
| Position follows same rendered geometry at multiple points | PASS — both art modes tested; actual native draw anchor matched all captures |
| Continuous elevation boundary and tile hub transitions | PASS — exact shared position, reverse samples, real trip and five rendered frames |
| Independent of display frame rate | PASS — equal simulation/vehicle/metrics after grouping 0.025s and 0.1s updates; sampling is read-only |
| Preserve current fleet, cargo and access | PASS — sim/atlas files unchanged; existing tests pass |
| No unrelated regressions | PASS for automated checks; browser/real device verification remains outstanding |

Commands actually executed:

- `npm run typecheck`: pass.
- `npm test`: **68/68 pass** (20 sim + 48 web across 11 files). An initial test fixture's fallback hill curve was too shallow to cross a discrete facing-sector boundary; replaced with an actual bend rather than changing the algorithm. Final full run passes.
- `npm run build`: pass (TypeScript and Vite).
- `CANVAS_MODULE=/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/@napi-rs/canvas node artwork/00b/canvas_smoke_stage03.mjs`: pass; 8 real renderer captures and JSON trace. No runtime dependency or package lock change.
- Source atlas alpha inspection using Pillow: all 48 donkey frames 6×6 native bounds, 19–22 opaque pixels. Atlas blob matches main before/after.
- `python -m py_compile artwork/00b/browser_smoke_stage03.py`: pass.
- `CHROMIUM_PATH=/usr/bin/chromium python artwork/00b/browser_smoke_stage03.py`: launcher exit 127 (missing `/usr/lib/chromium/chromium`). Browser harness never opened a page. No browser screenshot, DOM result or mobile device pass claimed.

Reproduce the renderer evidence with existing project dependencies and a locally available `@napi-rs/canvas` module:

```sh
npm ci
npm run build
CANVAS_MODULE=/path/to/@napi-rs/canvas node artwork/00b/canvas_smoke_stage03.mjs
CHROMIUM_PATH=/path/to/chromium python artwork/00b/browser_smoke_stage03.py
```

The browser check uses real canvas mouse and touch input in desktop/phone-sized viewports and verifies which vehicle was selected. Manual playtest: at normal/overview zoom, watch the donkey pass through mountain paths and try tapping just beside it; road-build and route-order modes should still select hexes, not the donkey. Confirm the enlarged touch target feels appropriate around nearby tiles/vehicles. No performance guarantee is inferred from these still-frame captures; the exact outstanding Prompt 00b benchmark remains open.

Stop here for owner review; do not start Prompt 04.

## Owner acceptance — 2026-12-25

The owner confirmed that the previously untested parts of Prompt 03 passed in their manual playtest and explicitly approved merging [PR #14](https://github.com/furg0998/civtransport/pull/14). The remaining manual mobile/pointer and visual legibility acceptance is recorded as owner-tested, not an independent automated browser run. The Chromium limitation above remains unchanged. PR #14 merged to `main` at [`3025ec2`](https://github.com/furg0998/civtransport/commit/3025ec22a18e3d68d777a86c1f6302bdd352385ee48d4fb863c4ca79d7d69a89); the tracker-only conflict was reconciled without gameplay changes. Prompt 04 remains queued pending separate start approval. The exact Prompt 00b performance benchmark remains open.
