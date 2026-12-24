# 00b pixel terrain v3 — all landforms, legal passes and cached overview

The original 00b geometry/small donkey scale is unchanged. The six terrain
types now have a consistent original pixel atlas. The mountain access rules
are generated from the same source definitions as the art, and enforced in
the road construction and simulation graph.

## Actual game screenshots

- [New terrain catalogue](../../artwork/00b/previews/new_landforms.png)
- [Donkey carrying stone through a mountain pass](art-00b-v3/01-mountain-delivery.jpg)
- [Blocked third road edge, with in-game access markers](art-00b-v3/02-blocked-mountain-junction.jpg)
- [Normal view: forest, hills, marsh, mountains and river](art-00b-v3/03-normal-landforms.jpg)
- [Cached overview of the complete 721-hex map](art-00b-v3/04-overview.jpg)

The suspended donkey position in these screenshots was reached through
actual simulation movement after a purchase, station construction, road
construction and cargo assignment, not manual coordinate teleportation.

## Automated validation

- Simulation: 12 tests passed (8 original scenarios and 4 access suites).
- Web: 10 tests passed (all road masks at applicable grades, six mountain
  contracts, 15 river port orientations, elevation-seam geometry, all 721
  default tiles covered, cache key and bounds).
- Asset validator: 631 RGBA frames, 34 terrain variants, 100 full route
  definitions, 190 arm definitions, 12 donkey frames. Declared edge
  endpoints have actual sprite ink and generated sim contract equals manifest.
- TypeScript and Vite production build passed.
- Browser smoke: all 12 road connection calls succeeded, cliff and third
  mountain port rejected without payment, correct inspector and road preview,
  and 10 stone successfully staged at the station beyond two mountain passes
  and a river bridge. No page errors.
- Cache verification: unchanged camera/pan reused the cache, new road and
  upgraded road each rebuilt it exactly once then reused the new layer.
- All 721 map tiles rendered through the atlas without fallback.
- Direction-aware potential road access checks found all three starter
  industries reachable in nine sample seeds and every fixed resource site
  reachable on default seed 42.

## Same-scenario overview benchmark

Compiled production Vite bundle, headless Chromium software rendering,
1440×900 DPR 1, zoom 0.45, all 721 visible hexes. Same seed, road network,
one donkey paused during a stone delivery. Sampled requestAnimationFrame
frequency and synchronous render duration over ~2.5 seconds.

| Renderer | FPS | Median render time | P95 render time |
|---|---:|---:|---:|
| Legacy vector | 16.5 | 51.7 ms | 57.9 ms |
| Complete pixel atlas (cache off) | 59.8 | 3.0 ms | 4.1 ms |
| Complete pixel atlas (cache on) | 60.3 | 1.1 ms | 1.6 ms |

The prior partial-atlas implementation recorded 24.0 FPS in a different
headless run. This comparison isolates the complete atlas versus the
additional static-layer cache: the atlas already nearly reaches the
browser's 60 Hz frame ceiling; caching reduces synchronous draw time by
roughly 63% in this run, providing time for other work.

Additional live-simulation run: 15 donkeys rendered (14 repeating assigned
orders plus the completed relay donkey), simulation speed 1×, cached overview:
60.1 FPS, median 1.1 ms, P95 1.7 ms. This exceeds the 30 FPS goal in this
short sample; neither this nor the paused comparison guarantees performance
on the user's desktop hardware, very large maps, fleets or long-running games.

## Reproduce

Run `npm run build` then `python artwork/00b/browser_smoke_v3.py` (Python
Playwright + Chromium; optional `CHROMIUM_PATH` override). The harness
serves the compiled local assets without an external server, compares
`?debug=1`, `?debug=1&terrainCache=off` and `?debug=1&art=legacy`,
and captures the screenshots above.

## Deliberate constraints / next review

- Mountain passes are permanent, coordinate-selected terrain features.
  No three-way mountain junctions; even cobblestone does not unlock a cliff.
  Both player and public roads obey this rule. Old invalid masks are refused
  by route planning rather than migrated; no save migration is included.
- Alternate seeds may isolate an outer resource behind mountain barriers
  (e.g. the outer quarry at -10,-1 on seed 21); this was not an issue for the
  default map or the three starter industries in the sampled seeds.
- River branching and bridge topology beyond the supported two-port water
  channels have not been expanded in this increment. Unusual topology retains
  explicit legacy fallback. Some gorge approach pixels can be occluded by banks.
- Buildings, other vehicles and UI labels remain vector art, intentionally.
  Forest and marsh vegetation is now static pixel art; marsh reeds no longer
  sway in the atlas renderer.
- The cache is a capped whole-world layer, not a chunked infinite-world
  renderer. Oversized/fallback worlds use the direct culled renderer. Rebuild
  is synchronous on a road edit; benchmark above measures steady-state hits.
