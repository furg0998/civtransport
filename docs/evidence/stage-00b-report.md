# Stage 00b — Smaller Hexes & Map Scale

**Prompt:** [`docs/prompts/00b-smaller-hexes-and-map-scale.md`](../prompts/00b-smaller-hexes-and-map-scale.md)
**Branch:** `devin/1797963557-prompt-00b` (based on `main` @ `843805b`)
**Session:** https://app.devin.ai/sessions/3e00140fb0a14104aac8c2899837fa7a
**Date:** 2026-12-23 (AEDT)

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

Rivers stay `river` terrain hexes, so the existing `HexTile` graph and A* (and bridges) keep working unchanged — no barge work was started. Road tiers (`trail`/`dirt`/`cobble`/`bridge`), terrain restrictions, five mountain variants, mountain pass overlays and PR #2 transporter sprites are preserved (see screenshots). `?debug=1` exposes `window.__civ` for camera/culling inspection only.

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

`npm test` → exit 0 (6 existing scenarios + 1 new world-scale test)
```
 RUN  v3.2.7 /home/ubuntu/repos/civtransport/packages/sim
 ✓ tests/scenarios.test.ts (7 tests) 116ms
 Test Files  1 passed (1)
      Tests  7 passed (7)
EXIT=0
```
New test: *"World scale: default radius-15 map is deterministic with a continuous one-hex river channel"* — asserts radius 15 / 721 tiles, every consecutive river tile is adjacent, both river ends sit on the map edge, the capital's surroundings stay dry, and two sims with the same seed produce identical terrain/building/decor. Scenarios A–F now run on the default radius-15 map (previously forced to radius 8) and still pass.

`npm run build` → exit 0
```
vite v6.4.6 building for production...
✓ 17 modules transformed.
dist/index.html                   0.41 kB │ gzip:  0.28 kB
dist/assets/index-CTDvWZkb.css    8.72 kB │ gzip:  2.31 kB
dist/assets/index-DNTmohxO.js   115.12 kB │ gzip: 33.96 kB
✓ built in 276ms
EXIT=0
```

Seed 42 / radius 15 terrain mix: forest 270, plains 218, hills 149, mountain 46, river 33, marsh 5.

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
| Close 3.2 | 126 / 721 | 2.4–3.4 ms / 3–7 ms | 33–47 |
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
| Viewport culling; panning/zooming smooth | **PASS (culling) / PARTIAL (60 fps)** — culling verified; 60 fps not reachable on this GPU-less VM for `main` either (see §4) |
| Headless determinism | **PASS** — new test |
| typecheck / test / build | **PASS** |

## 6. Out of scope / follow-ups

* Prompt 01 (Bezier road geometry), Prompt 02 (road-building UI) and river barges were not touched.
* Donkey sprites still use their pre-00b pixel size; Prompt 03 calibrates them to the 30 px hex.
