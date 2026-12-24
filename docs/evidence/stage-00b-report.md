# Stage 00b — Smaller Hexes & Map Scale

**Prompt:** [`docs/prompts/00b-smaller-hexes-and-map-scale.md`](../prompts/00b-smaller-hexes-and-map-scale.md)
**Branch:** `devin/1797963557-prompt-00b` (based on `main` @ `843805b`; merged with `main` @ `9e850cb` for the correction)
**Session:** https://app.devin.ai/sessions/3e00140fb0a14104aac8c2899837fa7a
**Date:** 2026-12-23 (AEDT)

## 0. Correction after independent review (2026-12-23)

The review on PR #5 found that the lumber camp at `(9,-8)` and the reed marsh at `(0,8)` were on `riverCorridor()` and were silently dropped by `setTile()`'s river guard. Fixes:

* The hand-placed sites now live in an exported `FIXED_PLACEMENTS` list in `worldgen.ts`. The lumber camp moved to `(10,-8)` and the marsh to `(0,9)`; both are next to the river and do not overlap any other fixed site.
* `generateWorld()` now **throws** if a fixed placement is on a river hex, so a placement can no longer be dropped without notice. The river guard still protects river continuity.
* New test *"World scale: every fixed resource site and terrain feature survives the river carve"* checks every `FIXED_PLACEMENTS` entry: not on the river, terrain and building match, and farms/lumber camps/quarries have positive production and stockpile. It also asserts the relocated lumber camp (forest, `lumber_camp`, wood production) and marsh (`marsh` terrain), and the counts 7 farms / 6 lumber camps / 5 quarries / 6 marshes. It also checks that `generateWorld(42, 8)` does not throw.
* Merged current `main` (`9e850cb`) together with the owner's own merge of `main` on this branch (`0afa585`). Settlement spacing keeps the owner's resolution: outside `TERRITORY_RADIUS` (4) and within `SETTLEMENT_MIN_SPACING`–`SETTLEMENT_MAX_SPACING` (5–9). Scenario F uses the default radius-15 map.
* Renamed the culling margins to `CULL_MARGIN_ABOVE_VIEW` / `CULL_MARGIN_BELOW_VIEW` (the open Devin Review thread). Behaviour is unchanged.
* All commands below and all six screenshots were re-run after the correction.

## 1. What changed

| Area | Before (`main`) | After |
| --- | --- | --- |
| `HEX_RADIUS` (`geometry.ts`) | 52 px | **30 px** (`ART_SCALE = 30/52`) |
| `ELEVATION_PX`, pass hub offset | 9 px | `9 * ART_SCALE` (~5.2 px) |
| Default camera zoom / wheel range | 1.05 / 0.55–2.4 | **1.3 / 0.45–4.0** (`DEFAULT_ZOOM`, `MIN_ZOOM`, `MAX_ZOOM`) |
| Map radius (`DEFAULT_MAP_RADIUS`) | 8 (217 hexes) | **15 (721 hexes)** |
| River | 9-tile hard-coded list, drawn as broad lake-like ellipses | `riverCorridor()` — deterministic `hexLine` chain through waypoints, 33 adjacent `river` tiles edge-to-edge; drawn as a slender channel (~34% hex width) with butt caps so neighbouring hexes join seamlessly |
| Settlement spacing | hard-coded 4–7 hexes | `SETTLEMENT_MIN_SPACING = 5`, `SETTLEMENT_MAX_SPACING = 9` in `SIM_CONFIG` |
| Rendering | every tile drawn every frame | viewport bounding-box culling (`collectVisibleTiles`, `renderer.stats`) |
| Terrain/feature art | authored at 52 px | features, buildings, mountains, pass markers and road strokes scaled by `ART_SCALE` / `ROAD_WIDTH_SCALE`; labels kept readable (`LABEL_SCALE = 0.8`) |
| Pine trees | ~11 path fills per tree | rasterised once into mip-levelled sprites (1.5/3/6 px per unit) and stamped with `drawImage` |

Rivers stay `river` terrain hexes and act only as visual waterways. Land roads cross them with bridges as before. This does **not** show that the existing road graph or A* can serve boats: navigable edges, bridge interaction and wharves are left to future barge work, which was not started. Road tiers (`trail`/`dirt`/`cobble`/`bridge`), terrain restrictions, five mountain variants, mountain pass overlays and PR #2 transporter sprites are preserved (see screenshots). `?debug=1` exposes `window.__civ` for camera/culling inspection only.

## 2. Commands and real output

```bash
export PATH=/home/ubuntu/.nvm/versions/node/v24.22.3/bin:$PATH
npm run typecheck && npm test && npm run build
```

`npm run typecheck` → exit 0
```
> @civtransport/sim@0.1.0 typecheck
> tsc -p tsconfig.json --noEmit
> @civtransport/web@0.1.0 typecheck
> tsc -p tsconfig.json --noEmit
EXIT=0
```

`npm test` → exit 0 (6 existing scenarios + 2 world-scale tests)
```
 RUN  v3.2.7 /home/ubuntu/repos/civtransport/packages/sim
 ✓ tests/scenarios.test.ts (8 tests) 169ms
 Test Files  1 passed (1)
      Tests  8 passed (8)
EXIT=0
```
New test: *"World scale: default radius-15 map is deterministic with a continuous one-hex river channel"* — asserts radius 15 / 721 tiles, every consecutive river tile is adjacent, both river ends sit on the map edge, the capital's surroundings stay dry, and two sims with the same seed produce identical terrain/building/decor. Scenarios A–F now run on the default radius-15 map (previously forced to radius 8) and still pass.

`npm run build` → exit 0
```
vite v6.4.6 building for production...
✓ 17 modules transformed.
dist/index.html                   0.41 kB │ gzip:  0.28 kB
dist/assets/index-yY48HZAe.css    9.66 kB │ gzip:  2.49 kB
dist/assets/index-D9tEd8yj.js   135.26 kB │ gzip: 39.58 kB
✓ built in 479ms
EXIT=0
```

Seed 42 / radius 15 terrain mix (after merging `main`'s mountain ranges and the correction): forest 258, plains 213, mountain 96, hills 115, river 33, marsh 6.

## 3. Runtime screenshots (Vite dev server, Chrome 1440×900, DPR 1)

Setup for screenshots: `http://localhost:5173/?debug=1`; roads were built through the sim API (`connectHexes` / `researchPlayerTech` / `upgradeRoad`, funds topped up to $5000) to show every tier — cobble Capital→east, dirt to the farm and across the river (auto `bridge`), trail to the quarry and up onto the mountain pass, trail south to the marsh — then **Auto-Start Demo** was clicked to spawn transporters.

| # | View | File |
| --- | --- | --- |
| 1 | Overview, zoom 0.62 — whole radius-15 map, full edge-to-edge river corridor | ![overview](stage-00b/01-overview-zoom-0.62.jpg) |
| 2 | Normal gameplay, zoom 1.3 — settlement, tiered roads, bridge, slender river vs hex scale | ![normal](stage-00b/02-normal-zoom-1.3.jpg) |
| 3 | Close, zoom 3.2 — mountain variants, mountain pass overlay, cobble/dirt/trail detail, sprites | ![close mountains](stage-00b/03-close-zoom-3.2-mountains-roads.jpg) |
| 4 | Close, zoom 3.2 — bridge over the river channel, seamless river joins, marsh trail | ![close bridge](stage-00b/04-close-zoom-3.2-bridge-river.jpg) |
| 5 | Minimum zoom 0.45 | ![min](stage-00b/05-min-zoom-0.45.jpg) |
| 6 | Maximum zoom 4.0 — capital, cobble junction, donkey/runner sprites | ![max](stage-00b/06-max-zoom-4.0-capital.jpg) |

## 4. Culling & performance

Measured in the same browser (`renderer.render()` wall time per frame and rAF rate over ~180 frames). **Caveat:** the Devin VM has no GPU — Chrome rasterises in software and the rAF rate is capped well below 60 fps even for `main`, so absolute numbers are a lower bound; compare relatively.

| View | Visible / total tiles | render() avg / p95 | rAF fps |
| --- | --- | --- | --- |
| `main` baseline, zoom 1.05 (radius 8) | 217 / 217 | 5.1–6.5 ms / 7–13 ms | 25–33 |
| Overview 0.62 | 721 / 721 | 41–50 ms / 49–107 ms | 17–22 |
| Normal 1.3 (default) | 524–544 / 721 | 9–12 ms / 11–20 ms | 18–22 |
| Close 3.2 | 126–128 / 721 | 2.4–3.4 ms / 3–7 ms | 33–47 |
| Min 0.45 | 721 / 721 | 37–38 ms / 45–57 ms | 23 |
| Max 4.0 | 85 / 721 | 1.8–2.5 ms / 3–6 ms | 41–48 |

* Culling is active: at default zoom ~25% of tiles are skipped; close zooms draw 12–17% of the map.
* Before the pine-sprite cache, the default view took **58–95 ms** per frame (CPU profile: 81% in `drawPineTree` fills). The sprite cache brought it to ~10 ms, in line with `main`.
* Remaining cost at whole-map zooms (0.45–0.62) comes from drawing all 721 tiles; render time there is 6–8× `main`'s default view, but on this GPU-less VM the frame rate is close to the `main` baseline. A cached static terrain layer or a coarser level of detail is the next step if real hardware shows jank at overview zoom; it is not done here (out of scope).

## 5. Acceptance criteria

| Criterion | Result |
| --- | --- |
| `HEX_RADIUS` ~28–32 px | **PASS** — 30 px |
| Map radius ~14–16 | **PASS** — 15 (721 hexes) |
| Rivers read as slender channels, stay `river` hex tiles | **PASS** — screenshots 1, 2, 4; test asserts continuity |
| Terrain/road features scale with hex size; tiers, restrictions, mountain variants, pass overlays, sprites preserved | **PASS** — screenshots 2–4, 6; scenarios D/F pass |
| Every fixed world-generation placement survives the river carve | **PASS** — new placement test; generation throws on overlap |
| Viewport culling; panning/zooming smooth | **PASS (culling) / PARTIAL (60 fps)** — culling verified; 60 fps not reachable on this GPU-less VM for `main` either (see §4) |
| Headless determinism | **PASS** — world-scale test |
| typecheck / test / build | **PASS** |

## 6. Out of scope / follow-ups

* Prompt 01 (Bezier road geometry), Prompt 02 (road-building UI) and river barges/boat navigation were not touched.
* 60 fps was **not** established: this VM has no GPU, so it needs checking on representative hardware.
* Donkey sprites still use their pre-00b pixel size; Prompt 03 calibrates them to the 30 px hex.
