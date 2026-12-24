# 00b native tile renderer — integration evidence

The production game now loads the 00b pixel atlas by default. Use
`?debug=1&art=legacy` for the original renderer and `?debug=1` for the
new renderer. See [artwork/00b](../../artwork/00b/README.md) for the asset contract.

## Actual game screenshots

[Close: mountain trail and small pack donkey](art-00b/03-close-mountain-donkey.jpg)

[Overview: the complete 721-hex world](art-00b/04-overview.jpg)

These screenshots are from the compiled Vite game, not mockups. The smoke
harness pauses the game, builds a route across plains, hills, two mountain
templates and a river, purchases a donkey, assigns a cargo order and then
places the donkey at a known point on the mountain curve using the debug hook.
This makes the screenshot reproducible; it is not a full end-to-end delivery test.

## Validation

- Original simulation suite: 8 tests passed.
- Tile resolver suite: 7 tests passed, including every plains mask at each
  grade, every two-port river orientation and bridge mask, authored mountain
  routes and unsupported-mask fallback, arclength and elevation seams,
  and deterministic resolution of the 721-tile map without simulation mutation.
- TypeScript checks and Vite production build passed.
- Asset validation: 367 frames, 163 pair overlays, 170 arm overlays, 67
  pair route records, 124 arm records, 15 river orientations and 12 donkey frames.
- Chromium browser smoke test passed; 12 road connection calls and cargo
  order succeeded; both atlases loaded; no page errors.

## Overview comparison

Production bundle, headless Chromium software rendering, 1440×900 at DPR 1,
camera zoom 0.45, 721 visible tiles, paused simulation, same road/vehicle scenario.
Sampled requestAnimationFrame frequency and synchronous render duration over ~2.2 s:

| Renderer | FPS | Median render time | p95 render time |
|---|---:|---:|---:|
| Legacy | 15.4 | 54.1 ms | 68.2 ms |
| Pixel atlas | 24.0 | 14.3 ms | 18.9 ms |

342 tiles used atlas terrain (13 with roads); 379 still used legacy terrain.
One atlas donkey rendered. No mountain/river mask fallbacks in the constructed
scenario. Headless timing varies with host load and is not a desktop hardware
benchmark. The 30 FPS overview goal remains unverified and was not reached in
this run. The vector forest/hill/marsh rendering is a remaining optimization
candidate; the atlas is not a replacement for profiling.

## Reproduce

From repository root, build with `npm run build`. The optional
`artwork/00b/browser_smoke.py` uses Python Playwright and Chromium (set
`CHROMIUM_PATH` if using a non-default Chromium binary). The script serves
the built assets via Playwright routing, generates screenshots and logs the
same-scenario atlas/legacy measurements. It is separate from the normal
unit test suite.

## Next steps

1. Review the visual scale on real hardware and choose the desired blend of
   pixel and vector art. Convert hills, forest and marsh to atlas variants.
2. Expand authored mountain paths and define which routes may be combined.
   Then introduce shared simulation-level terrain edge/pair restrictions and
   UI feedback in a separate incremental change. For now unsupported mountains
   use complete legacy art rather than silently losing roads.
3. Add atlas variants for unusual river topologies and improve bridge visuals.
4. Profile the overview on target hardware; consider caching stable terrain
   layers in chunks, and separately measure simulation/UI/render/compositing cost.
