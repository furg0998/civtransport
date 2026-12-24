# Civ Transport · Native pixel terrain (00b)

**Review branch:** `art/00b-pixel-terrain`, based on 00b commit
`0cd944c0261f7b7286c4f90a35c310e55bec3bbc52c3b82776dabe1617383306`.

The Canvas 2D game uses these sprites by default. All six terrain types have
native art, with mountain pass topology enforced by both simulation and renderer.
Compare with `?art=legacy` for the original vector artwork, or
`?terrainCache=off` for the direct pixel renderer without its overview cache.
Both modes use the same gameplay restrictions.

## Preview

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
12 directional donkey frames (six directions × two walking frames) and
631 frames in two texture atlases. All 64 road masks are supported for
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

## Geometry / integration contract

- Pointy-top radius 30 world-px; y scale 0.78; footprint 51.9615 × 46.8 px.
- 64 × 96 RGBA terrain/road cells, anchor (32, 65); 7 × 7 donkey cells, anchor (3, 4).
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
```

From repository root:

```sh
npm ci
npm test
npm run typecheck
npm run build
# Optional: install Python Playwright and Chromium first.
python artwork/00b/browser_smoke_v3.py
```

See the [v3 evidence](../../docs/evidence/art-00b-v3-integration.md) for
test results and limitations. The generator and runtime share the same
mountain access contract, which the asset validator checks against every
mountain template. Building artwork remains the existing vector style.
