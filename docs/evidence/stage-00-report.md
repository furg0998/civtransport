# Stage 00 — Baseline Audit Report (post-merge `main`)

**Prompt:** [`docs/prompts/00-baseline-audit.md`](../prompts/00-baseline-audit.md)
**Branch:** `devin/1797877222-prompt-00` (docs-only; **no code changes**)
**Audited `main` HEAD:** [`b3b9b539d6e4c2096238aec3cb520b01d6b67d720967c9761d300b641f242d5a`](https://github.com/furg0998/civtransport/commit/b3b9b539d6e4c2096238aec3cb520b01d6b67d720967c9761d300b641f242d5a) ("Add independent CivTransport progress review 2026-12-21").
Source code (`packages/**`) is byte-identical to the previous main commit `effe8f6`; `b3b9b53` only adds `docs/reviews/2026-12-21-progress-review.md` and a review-log table in `TRACKER.md` (verified with the GitHub compare API: 2 files changed, both docs).
**Baseline vs. initial tech demo:** `main` = PR #1 (tech demo) + PR #2 (transporter sprites, Sprite Viewer) + PR #3 (mountain variants, tiered roads `trail`/`dirt`/`cobble`/`bridge`, terrain restrictions, mountain pass overlays) + prompt/review docs.
**Session:** https://app.devin.ai/sessions/e7fda182ef62465b92e5034ef789b2b5
**Date:** 2026-12-22 (AEDT)

---

## 1. Commands (run exactly as below)

Node v24 lives at `/home/ubuntu/.nvm/versions/node/v24.22.3/bin` on the Devin VM.

```bash
export PATH=/home/ubuntu/.nvm/versions/node/v24.22.3/bin:$PATH   # node v24.22.3
npm ci
npm run typecheck      # tsc --noEmit for sim + web
npm test               # vitest run in packages/sim
npm run build          # tsc (sim) + tsc --noEmit && vite build (web)
npm run dev            # vite on http://localhost:5173  (Sprite Viewer: http://localhost:5173/?sprites=1)
```

### Actual output (this session)

`npm run typecheck` → exit 0
```
> @civtransport/sim@0.1.0 typecheck
> tsc -p tsconfig.json --noEmit
> @civtransport/web@0.1.0 typecheck
> tsc -p tsconfig.json --noEmit
EXIT=0
```

`npm test` → exit 0
```
 RUN  v3.2.7 /home/ubuntu/repos/civtransport/packages/sim
 ✓ tests/scenarios.test.ts (6 tests) 72ms
 Test Files  1 passed (1)
      Tests  6 passed (6)
   Duration  450ms (transform 103ms, setup 0ms, collect 125ms, tests 72ms, environment 0ms, prepare 87ms)
EXIT=0
```

`npm run build` → exit 0
```
vite v6.4.6 building for production...
✓ 17 modules transformed.
dist/index.html                   0.41 kB │ gzip:  0.28 kB
dist/assets/index-CTDvWZkb.css    8.72 kB │ gzip:  2.31 kB
dist/assets/index-D80oXx5L.js   111.61 kB │ gzip: 32.63 kB
✓ built in 341ms
EXIT=0
```

The app was run with `npm run dev` (Vite on port 5173) and driven in Chrome (1440×900 viewport, `devicePixelRatio = 1`) via Playwright over CDP. All screenshots below are real captures from that run; nothing is mocked.

---

## 2. Architecture map

| Layer | Files | Key symbols | Notes |
| --- | --- | --- | --- |
| Hex math | `packages/sim/src/hex.ts` | `HEX_DIRECTIONS`, `DIRECTION_NAMES`, `hexNeighbor`, `oppositeDir`, `directionBetween`, `hasEdge`/`addEdge`/`listEdges` | Pointy-top axial `(q, r)`; 6-bit road mask per tile. |
| Data types | `packages/sim/src/types.ts` | `HexTile`, `Vehicle`, `VehicleState`, `VehicleOrder`, `City`, `SimState` | Plain data; no rendering types. |
| Tunables | `packages/sim/src/config.ts` | `SIM_CONFIG`, `ROAD_DEFS`, `TERRAIN_DEFS`, `VEHICLE_DEFS`, `CARGO_DEFS`, `CIV_TECHS`, `PLAYER_TECHS` | All economy/terrain/vehicle numbers. |
| World gen | `packages/sim/src/worldgen.ts` | `generateWorld(seed = 42, radius = 8)` (L33) | Deterministic RNG; fixed capital/farm/forest/quarry layout. |
| Pathfinding | `packages/sim/src/pathfinding.ts` | `canVehicleEnterTile` (L13), `edgeTraversalCost` (L33), `findRoadRoute` (A*, L71) | Operates on the logical road graph only. |
| Simulation | `packages/sim/src/engine.ts` | `GameSimulation` (L47): `connectHexes` (L210), `buyVehicle` (L349), `assignOrder` (L399), `step` (L510, fixed 0.025 s), `stepVehicles` (L600), `completeDelivery` (L719), `stepMonth` (L821) | Headless, no DOM imports. |
| Tests | `packages/sim/tests/scenarios.test.ts` | Scenarios A–F | Only test file in the repo. |
| Entry | `packages/web/src/main.ts` | `new GameSimulation(42, 8)`; `?sprites=1` → Sprite Viewer | rAF loop, `dt` capped at 0.1 s. |
| Geometry | `packages/web/src/renderer/geometry.ts` | `HEX_RADIUS = 52` (L7), `HEX_Y_SCALE = 0.78`, `ELEVATION_PX = 9`, `hexToWorld`, `hexEdgeMidpoint`, `getRoadHub`, `getRoadCurveControl`, `sampleVehicleWorldPos` (L142) | Shared by road drawing and vehicle placement. |
| Renderer | `packages/web/src/renderer/canvasRenderer.ts` | `WorldCanvasRenderer.render` (L132), `drawRoadBuildPreview` (L311), `drawRouteHighlight` (L365); camera default `zoom: 1.05` (L51) | Canvas 2D, painter-sorted, full redraw every frame (no culling). |
| Terrain/roads art | `packages/web/src/renderer/terrainArt.ts` | `drawHexBase` (L183), `drawHexRoads` (L429), `drawMountainPassOverlay` (L1156), `drawHexFeatureAndBuilding` (L1329) | Procedural vector art. |
| Sprites | `packages/web/src/renderer/sprites.ts` | `drawVehicleSprite` (L46), `drawTransporterSprite` (L89), `VEHICLE_HIT_BOUNDS` (L29) | Vehicles drawn at `scale: 1.0` in world units. |
| UI | `packages/web/src/ui/appController.ts` | `AppController`, `handleCanvasClick` (L296), wheel zoom clamp `0.55..2.4` (L284–287), `runQuickStartDemo` (L525) | DOM HUD/menus over the canvas. |
| Sprite viewer | `packages/web/src/ui/spriteViewer.ts` | `SpriteViewerController` | Close-up sprite inspection (PR #2). |

---

## 3. Audit questions

### Q1 Runtime stack and sim/render separation
TypeScript 5.7 npm workspaces: `@civtransport/sim` (pure TS, Vitest) and `@civtransport/web` (Vite 6 + Canvas 2D, no framework). The web package imports the sim via `@civtransport/sim`; the sim has no DOM/canvas imports. `GameSimulation.step()` uses a fixed 0.025 s step (engine.ts L510–529) so throughput is speed-independent; the UI multiplies `dt` by 1×/3×/10× (appController L112). The renderer reads `sim.state` directly each frame (no snapshot/interpolation layer). This differs from the Godot 4/C# proposal in `sources/05_*`, which is itself labelled an initial recommendation.

### Q2 Hex representation, directions, reciprocity
Axial pointy-top coordinates keyed `"q,r"` in `Map<string, HexTile>`. Directions (hex.ts L10–17): `0 E (+1,0)`, `1 NE (+1,-1)`, `2 NW (0,-1)`, `3 W (-1,0)`, `4 SW (-1,+1)`, `5 SE (0,+1)`; `oppositeDir = (d+3)%6`. Each tile has a 6-bit `roadMask`. `connectHexes` (engine.ts L210) always sets **both** `ta.roadMask |= dir` and `tb.roadMask |= opposite` in one call; `findRoadRoute` additionally requires both bits (pathfinding.ts L125–130). There is no road-removal API, so reciprocity can only be broken by direct state mutation. Covered by test Scenario E.

### Q3 How the player builds roads
Click a tile → context menu **Build Road from here** → Road Mode banner with surface buttons (Donkey Trail / Dirt Road / Wide Road). Then each click on an **adjacent** hex calls `connectHexes(anchor, clicked, false, surface)` and moves the anchor to the clicked hex; clicking a non-adjacent hex silently re-anchors (appController.ts L299–327). So entry/exit sides are **implied by a chain of adjacent clicks**; the player never explicitly selects the entry and exit sides of a single hex, which is the stated design direction (`outlines/04` table "Road construction: Select entry and exit sides of a hexagon"; `sources/05` §Road construction). Construction is immediate and costs money (matches design). Hover preview is a **straight dashed line between hex centres** with cost label (`drawRoadBuildPreview`, canvasRenderer L311–363) — not the curve that will be built. See screenshot 03.

### Q4 Road drawing inside a hex (2, 3, 4, 6 connections)
`drawHexRoads` (terrainArt.ts L429–513) draws, **for every set edge independently**, a quadratic Bézier "spoke" from the tile centre (`hexToWorld`) to the shared edge join point, with control point from `getRoadCurveControl` (terrain-dependent bend: plains 3, forest 9, hills 11, marsh 8, river 0; mountain uses a fixed shoulder offset and a hub moved 9 px down). A hub dot is painted at the centre. Consequences:
- **2 connections:** two separate spokes meeting at the centre. There is no single entry→exit curve, so the road has a **tangent discontinuity (kink) at the centre**. Measured with the real `geometry.ts` functions in the browser:

  | Terrain | Straight-through (E–W, 0–3) | Straight-through (NE–SW, 1–4) | 120° bend (0–2) |
  | --- | --- | --- | --- |
  | plains | 15.2° | 18.0° | 52.1–54.9° |
  | forest | 43.6° | 50.9° | 49.8–57.1° |
  | hills | 52.1° | 60.3° | 49.4–57.6° |
  | marsh | 39.1° | 45.8° | 50.1–56.8° |

  (Angle between incoming tangent of one spoke and outgoing tangent of the other at the hub; 0° = smooth.)
- **3/4/6 connections:** a star of spokes into one hub dot. There is no junction-specific geometry; screenshot 05 shows the 4-way capital junction as four bent spokes.
- Mountain tiles skip `drawHexRoads` and draw the same spoke model in `drawMountainPassOverlay` (L1156+) on top of the peaks, using the shifted `getRoadHub`.

### Q5 Continuity across hexes and elevation
Positional (C0) continuity holds: both tiles use the **same join point** = average of the two tiles' edge midpoints (which differ by `ΔElevation × 9 px`). Measured gap between `sampleVehicleWorldPos(t=0.5−ε)` and `(t=0.5+ε)` for plains (elev 1) → hills (elev 2): **1.9e-7 px**. Tangent (C1) continuity across the edge is **not** guaranteed, because each tile computes its own control point (different bend sign/amount per tile), so visible kinks also appear at hex boundaries. Roads are drawn in pass 2 before terrain features, so trees/buildings/mountain art (pass 3) can overdraw road segments; elevation "skirts" are drawn in pass 1 and do not occlude roads. Screenshot 08 shows the plains→hills(quarry)→mountain trail; visually continuous, but the trail on the mountain is a short spur ending at the pass hub.

### Q6 Does the donkey follow the drawn road geometry?
**Yes, for the road itself.** `drawVehicleSprite` → `sampleVehicleWorldPos(tileA, tileB, dir, edgeProgress)` (geometry.ts L142–172): `t ∈ [0, 0.5]` follows tile A's spoke (hub → control → join) and `t ∈ [0.5, 1]` follows tile B's spoke (join → control → hub), using the same `getRoadHub`/`getRoadCurveControl`/join point as `drawHexRoads` and `drawMountainPassOverlay`. Caveats:
- Speed is uniform in Bézier parameter `t`, not arc length, so on-screen speed varies within a spoke.
- The vehicle also inherits the kink at each hub.
- The **selected-vehicle route highlight** (`drawRouteHighlight`, canvasRenderer L365–386) and the **road-build preview** use straight centre-to-centre lines, so they do not match the drawn road (screenshots 03, 07).
- Sprite facing is only left/right (`facingDir ∈ {2,3,4}` → left), so it is not derived from the curve tangent.

### Q7 Donkey footprint vs. 6×6 / 8×8 px target
Vehicles are drawn in world units at `scale: 1.0` and then scaled by the camera zoom (`0.55`–`2.4`, default `1.05`). Measured bounding box of non-transparent pixels drawn by the real `drawTransporterSprite` (idle frame, no selection halo, no dust; DPR 1):

| Vehicle | zoom 0.55 (min) | zoom 1.05 (default) | zoom 2.4 (max) |
| --- | --- | --- | --- |
| **Pack Donkey** | **16 × 17 px** | **29 × 31 px** | **66 × 70 px** |
| Human Runner | 9–11 × 14 px | 16–21 × 27 px | 35–46 × 62 px |
| Pack Horse | 19 × 17 px | 35 × 31 px | 79 × 71 px |
| Horse & Cart | 29 × 18 px | 54 × 33 px | 122 × 75 px |

The donkey is ~2–2.8× the 6–8 px target even at minimum zoom and ~4–5× at default zoom. With `HEX_RADIUS = 52` a hex is ~90 px wide in world units, so at default zoom the donkey is about a third of a hex width. The design goal (`sources/05` §6: "deliberately small relative to the world … 6×6 or 8×8 pixels, depending on the final artwork and display resolution") is not met. The proposal's own caveat means the target is a guide, not a fixed pixel count. Hit-testing (`VEHICLE_HIT_BOUNDS`) is in world units and matches the large sprite.

### Q8 Vehicle state transitions
`VehicleState = idle | to_origin | loading | to_destination | unloading | blocked` (types.ts).
- **Purchase** `buyVehicle` (engine.ts L349): tile must have a road or building and be enterable by that vehicle kind; deducts `VEHICLE_DEFS[kind].cost`; spawns `idle`, no order.
- **Order** `assignOrder` (L399): validates origin supplies cargo (station / production / stock), destination is a city or station, and an A* route exists. Then `routeVehicleTo(origin, 'to_origin')`, or straight to destination if already carrying the same cargo.
- **Move** `stepVehicles` (L600): `edgeProgress += speedHexPerSec / max(0.4, edgeCost) × dt`; on arrival at end of route → `loading` (timer = `loadTimeSeconds`) or `unloading` (timer × 0.7).
- **Load** `tryLoadCargo` (L687): takes `min(capacity, floor(stockpile))`; stations also pull from adjacent farm/lumber/quarry. If 0 loaded, retries every 1 s (stays `loading`).
- **Deliver/pay** `completeDelivery` (L719): to a city → payout `round(units × (basePay + dist × distPay) × urgency × stationBonus)`, where `dist` is hex distance (not route length). Adds city wealth and project quota. To a station → cargo staged, **no payment** until a later city delivery.
- **Repeat**: if `order.repeat` → `to_origin`; else `order = null`, `idle`.
- **Blocked**: no route → `blocked`; `repathBlockedVehicles` (L542) retries after road build/upgrade/tech.
- **Upkeep**: monthly in `stepMonth`; `playerMoney = max(0, money − upkeep)` (L857), so upkeep is silently forgiven when broke.

### Q9 Can two donkeys run different orders simultaneously?
**Yes, in the sim and in the running app.** Each `Vehicle` owns its `order`, `route`, `state`, `cargo*` and timers; `stepVehicles` iterates them independently. There is no collision/occupancy or shared-stockpile reservation between vehicles. In the run (screenshots 04–07) **Pack Donkey #1 (Food, farm −3,1 → capital)** and **Pack Donkey #2 (Wood, lumber camp −1,−3 → capital)** plus **Human Runner #3 (Stone)** operate concurrently and each accrues its own earnings (fleet strip: $432 / $403 / $356 at Y2 Feb). Test coverage is only aggregate (Scenario B runs 3 concurrent donkeys but asserts only totals); no focused test asserts per-vehicle independence.

### Q10 Values fixed in code that the outlines call provisional or open
| Code value | Where | Outline status |
| --- | --- | --- |
| `SECONDS_PER_MONTH = 10` → 2 real minutes per game year at 1× | config.ts L13 | `outlines/04`: "earlier working estimate was about **five** real minutes per game year". Mismatch of an estimate. |
| City wealth per delivery `(units/100) × CITY_WEALTH_PER_100_CARGO × 4` (= 8 per 100, destination only) | engine.ts L779 | `outlines/03` §5: illustrative "2 per 100, **split between origin and destination**, not confirmed". Code comment claims "per outline 03", but the value is 4× and is not split. |
| Payout formula `basePayPerUnit + distance × distancePayPerUnitPerHex`, urgency ×1.25/×1.3, station ×1.2 | config.ts L236–258, engine.ts L742–768 | `outlines/02` §7 / `04` §6: "How is payment determined?" is **open**. |
| Food production `9.5 + houses × 0.55`, demand `pop × 0.36`, growth/decline coefficients | engine.ts `stepMonth` | `outlines/03` §3: "exact production rates, demand rates and growth formula remain to be balanced". |
| Resilience `+2/12` per surplus month, cap 6 (+6 Granaries) | config.ts L20–21, engine.ts `stepMonth` | Direction confirmed (2 months per surplus year, tech raises cap); partial-shortage/decay treatment **open**. |
| Vehicle costs/speeds/capacities/upkeep; road costs and multipliers; terrain move costs | config.ts L38–226 | Illustrative; no outline values. |
| Settlement founding thresholds (pop ≥ 48, wealth ≥ 85, rate 9.5/14) and `MAX_CITIES = 5` | engine.ts L1101+, config.ts L25 | New settlements by the civ is confirmed; thresholds unspecified. |
| Sponsor civ tech `$90 → 45 pts` | config.ts L23–24 | `outlines/04` §3: "proposed mechanic, not yet fully specified". |
| Automatic A* routing, no waypoints, single origin→destination, single cargo | engine.ts `assignOrder` | `outlines/02` §4: auto-route + waypoints is a "recommendation, not a confirmed decision"; multi-stop/waypoints **open**. |
| Prosperity score weights | engine.ts L1244–1257 | `outlines/04` §4 lists possible measures only. |
| `HEX_RADIUS = 52`, map radius 8 (217 hexes) | geometry.ts L7, worldgen.ts L33 | Not specified; Prompt 00b proposes smaller hexes and a larger map. |

### Q11 Test coverage
| Behaviour | Focused test | Aggregate only | None |
| --- | --- | --- | --- |
| Reciprocal 6-bit road masks | Scenario E | | |
| Terrain road restrictions, surface tiers, upgrades, speed ordering | Scenario F | | |
| Tech effects (Pack Saddles, Cobblestone, Granaries cap) | Scenario D | | |
| Civ develops without player | Scenario A | | |
| Delivery payment, growth, settlement founding, profitability | | Scenarios B, C (totals/thresholds) | |
| Vehicle state machine transitions (load wait, unload, repeat, blocked → repath) | | B, C (indirect) | ✔ no transition-level asserts |
| Two vehicles with independent orders | | B (3 donkeys, totals only) | ✔ |
| Station staging / no-pay relay; stockpile cap | | | ✔ |
| Payout formula values, urgency/station bonuses | | | ✔ |
| Upkeep clamping at $0 | | | ✔ |
| Pathfinding optimality / A* heuristic admissibility | | | ✔ |
| **All web code**: geometry, road drawing, vehicle path sampling, picking, UI road-building | | | ✔ (no web tests at all) |
| Donkey on-screen size | | | ✔ |

### Q12 Highest-risk mismatches (ranked)
1. **Road geometry model (spokes to centre) vs. "per-hex entry→exit road".** Each edge is drawn as an independent centre spoke, so a 2-connection hex has a 15–60° kink at the centre and further kinks at hex edges. Junctions are spoke stars. Vehicles inherit the kinks, and preview/route overlays are straight lines that do not match the road. This blocks the design goal of terrain-shaped continuous roads (`sources/05` §Road visual path; Prompt 01).
2. **Road construction interaction.** Roads are built by chaining adjacent clicks with implicit entry/exit. There is no per-hex entry/exit selection and no curved preview of the exact result (`outlines/04` decision table; Prompt 02).
3. **Donkey scale.** The donkey is 29×31 px at default zoom and 16×17 px at minimum zoom, against a 6–8 px "small detail in a large landscape" target. Hexes are 52 px radius on a radius-8 map, so the world reads as a small board with large units (Prompts 00b and 03).

Further risks: a civ wealth-per-delivery multiplier that contradicts its own "per outline 03" comment (Prompt 05); no web/geometry tests, so visual regressions are only caught manually (Prompt 06); no culling or level of detail, so larger maps (00b) will redraw every hex each frame.

---

## 4. Requirement → implementation → test evidence

| Design requirement (source) | Implementation evidence | Test evidence | Status |
| --- | --- | --- | --- |
| Player runs transport company inside independent civ (`outlines/01`, `03` §1) | `stepMonth`, `stepCityConstruction` (L927), `stepSettlementFounding` (L1101) run with no player input | Scenario A | Implemented |
| Player construction instantaneous, costs money (`04`) | `connectHexes` deducts cost and sets masks immediately | Scenarios B–F (indirect) | Implemented |
| Select entry & exit sides of a hex (`04`, `sources/05`) | Chained adjacent clicks (`handleCanvasClick` L296) | None | **Mismatch** |
| Up to six connections per hex (`04`) | 6-bit `roadMask` | Scenario E | Implemented (logic) |
| Visual path consistent with logical connections; bends, 3/4/6-way junctions (`sources/05`) | `drawHexRoads` spokes per set bit | None | Partial — consistent but kinked spokes |
| Road surfaces/bridges (`sources/05`) | `ROAD_DEFS`, `TERRAIN_DEFS`, bridge auto-placement | Scenario F | Implemented |
| Vehicles individually visible, bought & assigned (`02`, `04`) | `buyVehicle`, `assignOrder`, `drawVehicleSprite` | Scenarios B, C | Implemented |
| Origin / destination / cargo / repeat instructions (`02` §4) | `VehicleOrder` | B, C | Implemented |
| Payment on completed delivery (`01`, `02`) | `completeDelivery` pays only at city | B, C (totals) | Implemented; formula provisional |
| Cargo counted on completed delivery (no load/unload exploit) (`03` §5) | Wealth/metrics only in city branch of `completeDelivery`; station staging unpaid | None | Implemented, untested |
| Donkey ~6–8 px, small vs. world (`sources/05` §6) | Sprite 29×31 px at default zoom | None | **Mismatch** |
| Donkey follows road path (`sources/05`) | `sampleVehicleWorldPos` shares road Béziers | None | Implemented (with kinks) |
| Terrain constraints: donkeys on steep paths, carts need wide roads (`02` §5, `04` §2) | `canVehicleEnterTile`, `allowedRoadSurfaces` | Scenarios D, F | Implemented |
| Food resilience: 2 months per surplus year, cap raised by tech (`03` §4) | `stepMonth` resilience; Granaries +6 | Scenario D (cap only) | Implemented; decay unspecified |
| Two tech tracks; civ sponsorship (`04` §3) | `CIV_TECHS`, `PLAYER_TECHS`, `sponsorCivTech` | Scenario D | Implemented (sponsorship provisional) |
| Company profit vs. civ prosperity distinct (`04` §4) | `playerMoney` vs. `getProsperityScore` | Scenario B | Implemented (weights provisional) |

---

## 5. Confirmed decisions, provisional values and open questions

**Confirmed in the outlines (and implemented):** immediate paid player construction; income from completed deliveries; individually visible vehicles; donkey as the first vehicle; hex map with up to 6 connections; persistent terrain (year-round snow, difficult marsh); independent civ with city-level simulation; independent settlement founding; hybrid food; resilience meter (2 months per surplus year, tech-raised cap); two tech tracks.

**Confirmed but not implemented as specified:** per-hex entry/exit road selection; small (≈6–8 px) donkey.

**Provisional (in code but illustrative in the outlines):** all numbers in `config.ts`; civ wealth per delivery (also inconsistent with the illustrative rule); time scale (2 min/year vs. ~5 min/year estimate); civ-tech sponsorship; auto-routing without waypoints; prosperity weights; Godot/C# stack recommendation (the TS/Canvas stack is a valid prototype).

**Open questions (from `outlines/02` §7, `04` §6):** contracts vs. standing orders; specified vs. any-available cargo; payment formula; multi-cargo/multi-stop; waypoints; partial loads; cross-tile infrastructure connection rules; exact vehicle–terrain compatibility; resilience decay under partial shortage; equal vs. differing cargo value; river barges/wharves (Prompt 07, future proposal only).

---

## 6. Visual evidence (real captures, `npm run dev`, Chrome 1440×900, DPR 1)

| # | File | What it shows |
| --- | --- | --- |
| 01 | [`01-initial-default-zoom.jpg`](stage-00/01-initial-default-zoom.jpg) | Fresh game, seed 42, radius 8, default zoom 1.05, mountain variants. |
| 02 | [`02-autostart-running-default-zoom.jpg`](stage-00/02-autostart-running-default-zoom.jpg) | After **Auto-Start Demo** (roads to farm/forest/quarry, 2 donkeys + runner) at 3×. |
| 03 | [`03-road-mode-preview-straight-line.jpg`](stage-00/03-road-mode-preview-straight-line.jpg) | Road Mode with Donkey Trail selected; quarry (3,−2) → mountain (4,−2) preview is a **straight dashed line** labelled "Donkey Trail $36". |
| 04 | [`04-network-default-zoom.jpg`](stage-00/04-network-default-zoom.jpg) | After building the trail onto the mountain (−$36) and a dirt spur (0,0)→(0,1)→(0,2)→(1,2), giving a 4-way capital junction. |
| 05 | [`05-capital-junction-zoom-2.4.jpg`](stage-00/05-capital-junction-zoom-2.4.jpg) | Max zoom: capital 4-way junction drawn as four bent spokes into one hub; donkey ≈66 px tall. |
| 06 | [`06-donkey-follow-frame-1`](stage-00/06-donkey-follow-frame-1-zoom-2.4.jpg), [`-2`](stage-00/06-donkey-follow-frame-2-zoom-2.4.jpg), [`-3`](stage-00/06-donkey-follow-frame-3-zoom-2.4.jpg) | Successive frames (0.7 s apart): Food and Wood donkeys travelling on the drawn road curves at the same time. |
| 07 | [`07-selected-vehicle-route-highlight-zoom-2.4.jpg`](stage-00/07-selected-vehicle-route-highlight-zoom-2.4.jpg) | Selected Pack Donkey #1: blue dashed route highlight (straight centre-to-centre polyline) beside the curved road. |
| 08 | [`08-quarry-mountain-pass-elevation-zoom-2.4.jpg`](stage-00/08-quarry-mountain-pass-elevation-zoom-2.4.jpg) | Plains (elev 1) → hills quarry (elev 2) → snow mountain (elev 3) trail; road continuous across elevation steps; runner at quarry. |
| 09 | [`09-min-zoom-0.55.jpg`](stage-00/09-min-zoom-0.55.jpg) | Min zoom 0.55: whole radius-8 map; donkeys still ≈16 px. |
| 10 | [`10-sprite-viewer.jpg`](stage-00/10-sprite-viewer.jpg) | `?sprites=1` Sprite Viewer (PR #2 still present). |

PR #2 and PR #3 features were observed working on `main`: upgraded sprites and the Sprite Viewer; five mountain variants; trail/dirt/cobble/bridge tiers with the Road Mode surface selector; terrain restriction messages; the mountain pass overlay.

Not captured: cobble (Wide Road) and bridge segments in the running app (they need tech/river routes; covered by Scenarios D/F in tests only), and a 6-way junction (spoke model shown with 4-way).

---

## 7. Recommendation

**READY FOR PROMPT 01** (via the tracker order: Prompt **00b** is queued next and should be taken first).

The baseline builds, type-checks and passes all 6 tests, and the app runs with PR #2/#3 features intact. Roads, donkeys and zoom levels were captured from the running app. No blocker prevents the next increment. The three ranked mismatches (spoke road geometry, implicit entry/exit construction, oversized donkey) are exactly what Prompts 01, 02 and 03 target, and 00b's hex/map scale change should land before 03's donkey calibration.
