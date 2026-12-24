# Native transporter fleet — 00b pixel art

All five transport types now use native original pixel art on the game map.
Each type was designed in an independent child session against the same
16×16 transparent cell and (8,11) contact anchor, then integrated into a
single small texture. No 00b geometry or transport/economy balance changed.

## Artwork and actual game

- [Animated fleet comparison](../../artwork/00b/previews/transport_fleet.gif) — all six facings, four gait phases, empty and loaded, identical 9× native scale.
- [Every sprite frame in the source atlas](../../artwork/00b/previews/transport_catalogue.png)
- [In-game fleet on real routes](art-00b-transport/01-fleet-on-map.jpg)
- [Live Sprite Viewer, east-facing](art-00b-transport/02-fleet-viewer.jpg)
- [Live Sprite Viewer, east/west comparison](art-00b-transport/03-fleet-both-directions.jpg)

The GIF cycles all orientations and phases using the exact same frames as
the map. It is a rendering preview, not a separate set of game art.

| Type | Frames | Opaque pixels/frame |
|---|---:|---:|
| Human runner | 48 | 7–10 |
| Pack donkey | 48 | exactly 6 |
| Pack horse | 48 | 15–18 |
| Horse & cart | 48 | 26–33 |
| Ox & cart | 48 | 32–47 |

The cart hooves and wheel highlights animate, loaded vehicles carry visible
packs/cargo, and the two cart sizes/animals differ in silhouette and color.
The new atlas is 128×480 pixels (~5.1 KB PNG), and the 240 rectangles are
defined by `transport_manifest.json`. All five source modules and generator
are committed for deterministic iteration.

## Implementation

- Map and Sprite Viewer share one decoded texture.
- All vehicles follow the existing authored terrain road path; facing
  follows its projected tangent in six directions.
- Gait phase depends on real simulation movement progress rather than
  wall-clock time. Idle/loading/unloading/blocked vehicles use a standing
  frame, and pausing freezes the gait. Tiny vehicles remain selectable via
  silhouette-derived hit bounds plus screen-space padding.
- `?sprites=1` opens the live viewer, with 1×/4×/8×/12× zoom, six facings,
  east/west comparison and manual phase selection.
- `?transport=legacy` keeps pixel terrain and uses the old vector fleet.
  Transport asset failure does not disable terrain art. `?art=legacy`
  still selects the old renderer for both.
- Generic loaded vs empty artwork, rather than distinct per-resource crates;
  different cargo amounts do not alter sprite size.

## Verification

- Source/atlas validator passed all 240 frames: exact deterministic source
  match, binary alpha, fixed cells, unique rectangles, unique facings,
  phases and load states, measured native silhouette bounds.
- 25 automated tests passed (12 simulation, 13 web), including geometry,
  all frame rectangles, pause/idle/phase behavior and native selection bounds.
- TypeScript and Vite production build passed.
- Browser purchased and assigned real orders to all five types; all were
  selectable at their rendered ground coordinates, and every type completed
  a delivery. Both loaded and empty vehicles were visible simultaneously.
- Viewer rendered ten actual atlas canvases (empty and loaded for each
  type); switching phases and facings changed every cell; legacy
  transporter fallback rendered independently of the terrain atlas.
- No browser page errors.
- 25-vehicle active overview (5 of each kind, 721 visible map tiles, cached
  terrain, normal 1× simulation speed, headless Chromium 1440×900 DPR 1):
  two runs measured 58.2–60.3 FPS with median render time 1.2–1.4 ms,
  p95 2.3–3.2 ms. This exceeds 30 FPS in this short test, not a hardware
  guarantee or a long-run simulation benchmark.

Reproduce from repository root:

```sh
python artwork/00b/generate_transport.py
python artwork/00b/validate_transport.py
npm test
npm run typecheck
npm run build
python artwork/00b/browser_smoke_transport.py
```

The browser smoke harness requires Python Playwright and Chromium
(`CHROMIUM_PATH` optional). It serves the local compiled bundle.

## Deliberate art constraints

At native scale the runner and donkey use symbolic limb pixels, and diagonal
horses/carts are necessarily abstract. The donkey's four distinct frames
include one hoof-shade change rather than making its six-pixel silhouette
larger. The carts have representative rotating wheel highlights rather than
full smooth wheel rotation. The tiny art is intentionally not enlarged at
overview; use the Sprite Viewer for close inspection. No new vehicle types
or individual cargo-specific sprites were added in this change.
