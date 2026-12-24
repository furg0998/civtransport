# Civ Transport · Native pixel terrain (00b)

**Review branch:** `art/00b-pixel-terrain`, based on 00b commit
`0cd944c0261f7b7286c4f90a35c310e55bec3bbc52c3b82776dabe1617383306`.

The Canvas 2D game uses these sprites by default. All six terrain types have
native art, with mountain pass topology enforced by both simulation and renderer.
All five transport types also have native animated pixel sprites, now drawn at 1.5×
world scale. All seven occupied building kinds have native pixel sprites.
Compare with `?art=legacy` for the original vector artwork, or
`?terrainCache=off` for the direct pixel renderer without its overview cache.
Use `?transport=legacy` to compare the old transport artwork while keeping pixel terrain,
or `?buildings=legacy` to compare the original building artwork independently.
All modes use the same gameplay restrictions.

## Preview
- [Approved donkey and proportional fleet reference](previews/fleet_scale_reference.png)
- [Fleet proportion playtest evidence](../../docs/evidence/fleet-proportions.md)
- [Donkey before/after readability comparison](previews/donkey_readability.png)
- [Donkey playtest evidence](../../docs/evidence/donkey-readability.md)
- [Building sprite catalogue (14 sprites)](previews/building_catalogue.png)
- [Building/transport size integration evidence](../../docs/evidence/art-buildings-integration.md)
- [Runner artwork in motion (GIF)](previews/runner.gif) — original Piskel animation by the project owner's son.
- [Animated fleet comparison (GIF)](previews/transport_fleet.gif)
- [All 240 native transport frame slots](previews/transport_catalogue.png)
- [Transport integration evidence](../../docs/evidence/art-00b-transport-integration.md)

- [New forest, hill, marsh and mountain artwork](previews/new_landforms.png)
- [Actual game and performance evidence](../../docs/evidence/art-00b-v3-integration.md)
- [Original 19-hex connected landscape (3×)](previews/landscape_3x.png)
- [Original terrain and road catalogue](previews/terrain_catalogue.png)
- [Earlier integration evidence](../../docs/evidence/art-00b-integration.md)
- [AI-generated style exploration](previews/style_reference.jpg) — concept art only.

The production sprites are drawn at native resolution by a deterministic
height-field rasterizer, not cropped or rescaled from the concept art.

## Sprite system

| Terrain | Variants | Surfaces & access |
|---|---:|---|
| Plains | 3 | Trail, dirt, cobble; all six edges |
| Forest | 3 | Trail, dirt, cobble; all six edges; pixel pine, mixed and broadleaf trees |
| Hills | 3 | Trail, dirt, cobble; all six edges; projected contour paths |
| Marsh | 3 | Trail, cobble; all six edges; reeds, pools and wet trail boards |
| Mountain | 6 | Trail, cobble; named two-port passes and single permitted entries |
| River | 16 | Bridge; all 15 two-port water orientations plus gorge |

There are 34 bases, 247 paired road overlays, 338 composable arm overlays,
12 historical directional donkey frames (six directions × two walking frames) and
631 frames in the original terrain/donkey catalog. The live renderer loads
the terrain atlas and the separate 240-frame transport atlas described below. All 64 road masks are supported for
plains, forest, hills, marsh and river, at their applicable surface grades.
Parcels with a common opposite-edge route use a dedicated overlay. Other
combinations use gently curved arms with a shared hub.

Road upgrades keep the terrain variant. The tile resolver supplies the same
authored projected path for route highlighting, construction previews and
vehicle motion.

## Mountain access is gameplay, not just artwork

`generate_tiles.py` emits both `manifest.json` and the small
`packages/sim/src/mountainTopology.generated.ts` contract. The simulation
selects a mountain by `(q-r) modulo 6`, independent of road state. The renderer
uses that exact same selection. The 00b eastern horn (4,-2) and saddle (5,-2)
remain the same variants.

| Mountain | Permitted through routes |
|---|---|
| Horn | W–SE, W–E |
| Saddle | W–SE, E–SW |
| Switchback | W–E, W–SE |
| North col | NE–SE, NW–SW |
| Ridge | W–NE, E–SW |
| Cirque | NW–E, SW–SE |

Each mountain permits an empty mask, a single access port, or **one** authored
two-port pair. A union of individually permitted ports does not imply a
traversable junction. Road previews, paid construction, public construction
and pathfinding reject invalid masks. The inspection menu identifies the
local openings, and road-build mode shows green new connections, blue
existing connections and red blocked edges. A neighboring terrain and road
grade must also permit the segment.

This intentionally changes road legality; prior unsupported mountain masks
are not grandfathered into new route planning. For malformed/imported states,
the renderer retains full legacy art rather than hiding roads, but the
simulation rejects such masks. There is no save migration in this increment.
Unusual river topology and missing atlases also use explicit legacy fallback.
The default world uses all atlas art, without any such fallback.

## Native transport sprites

The five transport types use authored, deterministic sprites
in `transport_art/`: runner, donkey, horse, horse cart and ox cart. Each has
6 directions × 4 movement phases × 2 load states, for 240 frames total.
Cells share a 16×16 transparent canvas and road-contact anchor (8,11);
the runtime draws the cell at 24×24 world pixels (1.5× in width and height)
with nearest-neighbour sampling. The road-contact point is unchanged, and
selection bounds scale with the silhouette. The donkey readability revision
replaces the six-opaque-pixel icon with a 6×6 native silhouette (19–22 opaque
pixels), rendered at 9×9 world pixels with the same anchor and multiplier.
Glen approved this reference on 25 December 2026. The other four transporters
are now drawn proportionally, with a narrow upright runner, a longer and taller
pack horse, shared horse anatomy for the horse cart, and a broad, heavy ox
wagon. The donkey frames are pixel-for-pixel unchanged. The cart sprites share
chassis and wheel drawing helpers. See the [fleet scale reference](previews/fleet_scale_reference.png).
Generic pack/cargo colors distinguish
loaded from empty; individual food/wood/stone/mail art is not yet separate.

The runner uses the original four-frame Piskel artwork supplied by the project
owner's son, retained in `transport_art/runner.piskel`. Its unused 32×32 canvas
is cropped with a common 5×7 bounding box and aligned to the existing ground
anchor, with no scaling or recolouring. East/NE/SE share the right-facing
profile; west/NW/SW share its mirror. A small satchel is added in transparent
pixels only for loaded frames. The Sprite Viewer plays this gait at the source
7 FPS; map animation retains the progress-based timing. The 48 runner slots
contain 16 unique images; the other four transporters remain unchanged.

The animation frame follows actual simulated travel progress through the
shared terrain paths. Idle, loading, unloading, paused and blocked vehicles
do not walk in place. The renderer resolves a nearest six-way tangent
from the projected road path, and hit bounds are derived from the native
sprite silhouettes. The separate transport atlas can fall back to the
original vector transport without disabling the terrain atlas.
The in-game Sprites button (or `?sprites=1`) previews the production atlas
with all six directions, play/phase controls and equal zoom across types.

## Building atlas

Two authored variants for each occupied building kind: houses, city hall, farm,
lumber camp, quarry, station and workshop (14 total). Stored in a single
transparent 104×364 RGBA atlas with 52×52 cells and a common ground anchor
(26,38). Drawn directly at world-pixel size. Variants are selected deterministically
from tile coordinates and decor seed. The forest terrain art is unchanged;
the lumber camp depicts an active wood gathering/stacking site.

The renderer reads the existing projected road centerlines to choose an
offset site for occupied tiles with roads. It does not modify roads, building
ownership or simulation positions. In dense junctions a tall silhouette
can still cover part of the road visually. City names and live resource
stockpiles remain separate label overlays. Building sprite placement is cached
per tile/road plan, but buildings are drawn outside the static terrain cache
so construction completion appears immediately.

## Geometry / integration contract

- Pointy-top radius 30 world-px; y scale 0.78; footprint 51.9615 × 46.8 px.
- 64 × 96 RGBA terrain/road cells, anchor (32, 65); 16 × 16 live transporter source cells, anchor (8, 11), rendered at 1.5×; 52 × 52 native building cells, anchor (26,38).
- Logical elevation remains 5.1923 px per tier. Art relief is separate from logical elevation.
- Directions match `geometry.ts`: 0 E, 1 NE, 2 NW, 3 W, 4 SW, 5 SE; opposite = (i+3)%6.
- Paths ending in `sprites/*.png` are **logical frame keys**: use the corresponding
  `spriteFrames[key].atlas` and `rect`. Generated loose PNGs are local only.
- Centerlines are projected screen-local sprite pixels. Subtract anchor and
  add logical tile center; split exact pair paths by arclength. Join neighboring
  endpoints through their average at elevation seams.

## Overview terrain cache

At zoom 0.85 and below, the renderer caches static terrain and roads in
one bounded native-resolution canvas, preserving global painter order.
Camera pans and dynamic vehicles, building labels and stockpile updates
don't invalidate the layer. Terrain, elevation, decor seed, mask or grade
changes do. Oversized maps (>4096 px dimension or 6 million pixels) and
worlds with legacy fallback art retain viewport-culled direct rendering.
The normal and close views continue to draw the atlas directly.

## Generate / validate

From this directory with Python 3 + Pillow:

```sh
python generate_tiles.py
python validate_tiles.py
python generate_transport.py
python validate_transport.py
python generate_buildings.py
python validate_buildings.py
```

From repository root:

```sh
npm ci
npm test
npm run typecheck
npm run build
# Optional: install Python Playwright and Chromium first.
python artwork/00b/browser_smoke_v3.py
python artwork/00b/browser_smoke_transport.py
python artwork/00b/browser_smoke_buildings.py
python artwork/00b/browser_smoke_donkey.py
```

See the [v3 evidence](../../docs/evidence/art-00b-v3-integration.md) for
test results and limitations. The generator and runtime share the same
mountain access contract, which the asset validator checks against every
mountain template. The earlier terrain/donkey previews and evidence remain historical (before the 1.5× size adjustment and building artwork).
