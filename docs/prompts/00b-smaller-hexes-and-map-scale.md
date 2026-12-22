# Prompt 00b — Smaller Hexes and Map Scale

## Objective

Shrink the world hex scale and expand the map radius so that rivers read visually as slender waterways, mountain ranges and road networks gain finer tactical detail, and all subsequent road-geometry (Prompt 01), road-building (Prompt 02), and donkey-scale (Prompt 03) work is calibrated to the final hex size. Actual boat navigation is out of scope.

## Read first

Read `docs/prompts/TRACKER.md`, `docs/01-world-map-and-roads.md`, `docs/03-art-style-and-animation.md`, and `packages/web/src/renderer/geometry.ts`.

## Design constraints

- Keep rivers as `river` hex tiles (not edge borders) for a continuous visual waterway. This map representation does **not** establish that the existing road graph or A* implementation supports boats; future barge work must separately define navigable connections, bridge interaction, boat restrictions, and wharves before choosing its pathfinding model.
- Preserve existing tiered roads (`trail`, `dirt`, `cobble`, `bridge`), terrain restrictions, mountain variants, and upgraded transporter sprites already merged on `main`.
- Preserve headless simulation determinism and keep all existing Vitest scenarios passing (adjusting scenario map coordinates only if required by worldgen changes, and documenting any adjustment explicitly).
- Ensure every intended fixed world-generation placement survives the river carve. No resource building or terrain feature may be silently skipped because its coordinate overlaps a river tile; add explicit test assertions for the required starting and outer-ring resource sites and special terrain placements.
- Keep Canvas 2D rendering smooth (60fps target) by adding viewport culling for off-screen hexes if map radius increases significantly.

## Bounded implementation

1. Reduce `HEX_RADIUS` in `packages/web/src/renderer/geometry.ts` (target ~`28–32px`, down from `52px`) and tune `ELEVATION_PX`, camera zoom bounds, and default zoom.
2. Increase default `mapRadius` in `packages/sim/src/worldgen.ts` (target ~`14–16`, up from `8`) and adjust terrain/river/settlement spacing so the world feels richer while rivers form continuous slender channels.
3. Add simple viewport bounding-box culling in `packages/web/src/renderer/canvasRenderer.ts` so off-screen tiles are skipped.
4. Scale terrain feature proportions (mountains, trees, marsh pools, buildings) and road stroke widths cleanly to the new `HEX_RADIUS` without regressing visual legibility.
5. Verify with `npm run typecheck`, `npm test`, and `npm run build`.

Do not redesign two-port road Bezier geometry (Prompt 01), multi-hex road preview/confirm UI (Prompt 02), or river barges (future Prompt 07) in this increment.

## Acceptance criteria

- [ ] Hex tiles are noticeably smaller and the playable map covers a wider radius.
- [ ] Rivers read visually as narrow water channels rather than overly wide lakes; this is not a claim that boats can navigate them yet.
- [ ] All intended fixed resource buildings and special terrain placements exist at valid non-river coordinates after world generation; tests assert their presence and essential production/terrain properties.
- [ ] Mountain variants, forests, marshes, settlements, and tiered roads remain visually legible at close, normal, and overview zoom.
- [ ] Viewport culling skips off-screen tiles and panning/zooming stays smooth.
- [ ] `npm run typecheck`, `npm test`, and `npm run build` pass cleanly.

## Evidence required

Capture screenshots of the running application at:
1. overview zoom (showing full river corridor and wider map);
2. normal gameplay zoom (showing settlements, tiered roads, and river scale);
3. close zoom (showing mountain variants and road/terrain detail).

## Completion report

Create `docs/evidence/stage-00b-report.md`, update `docs/prompts/TRACKER.md` to `READY_FOR_REVIEW`, and stop. Do not begin Prompt 01.
