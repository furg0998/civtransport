# Branch 3 — Art Style, Tile Dimensions & Sprite Animation

## Visual Direction: Early *The Settlers* (Settlers II / III) with Polish

Warm, sunlit miniature living world rendered in layered 2D with an oblique 2.5D perspective — avoiding flat abstract strategy hexes while keeping full clarity from close-up zoom (`2.4x`) out to network overview (`0.55x`).

## Current native-art revision (25 December 2026)

The original branch-3 vector metrics below are historical. The live 00b
renderer now uses radius-30 hexes (approximately 52 × 47 world pixels) and a
native pixel terrain/road atlas. Per Glen's playtest, all five native
transporter types render **1.5× their previous width and height**; the road
anchor, paths, movement and six-direction animation frames stay unchanged.
The map and Sprite Viewer use the same scale and selection bounds.

Follow-up playtest: the original six-ink-pixel donkey was too abstract. The
redrawn reference donkey uses a 6×6 native silhouette (9×9 world pixels at
the existing multiplier), with visible upright ears, legs, muzzle, tail
and optional cargo. Glen approved the donkey reference on 25 December 2026.
The other four transporters are now authored to that scale: a narrow upright
runner, taller and longer pack horse, horse cart using matching horse anatomy,
and broad ox with a heavier wagon. All six directions, four phases and two
load states remain, and every approved donkey pixel remains unchanged.
See the [fleet reference](../artwork/00b/previews/fleet_scale_reference.png)
and [verification report](evidence/fleet-proportions.md).

All seven building kinds now use two deterministic native pixel variants
each, with transparent ground-anchored sprites: residential houses, civic
hall, wheat farm, lumber camp, stone quarry, transport station and workshop.
Live city/stockpile labels, construction and the static terrain cache remain
functional. See [the 00b artwork readme](../artwork/00b/README.md).
The legacy artwork remains available for comparison.

## Tile Dimensions & Projection (`packages/web/src/renderer/geometry.ts`)

- **Pointy-top hex radius:** `HEX_RADIUS = 52` px (hex width ≈ `90` px, unforeshortened height = `104` px)
- **Oblique foreshortening:** `HEX_Y_SCALE = 0.78` (rendered tile height ≈ `81` px)
- **Elevation relief:** `ELEVATION_PX = 9` px vertical lift per elevation tier (`0: river/marsh`, `1: plains/forest`, `2: hills`, `3: snow mountain`), with shaded lower bevel skirts on the 3 front-facing edges so hills and mountains pop out physically.

## Layered Rendering Pipeline

1. **Base terrain + faceted elevation skirts:** Directional warm sunlight gradients with 3-face lit bevel skirts on the lower hex edges and subtle upper-rim highlights; meadow grass tufts & wildflowers on plains, dappled mossy floors in forests, rolling sunlit hillocks & mossy boulders on hills, textured granite plinths & scree aprons on mountains, reflective multi-lobed peat pools on marshes, and animated cerulean ripples & sunlight glints on rivers.
2. **Tiered winding Bezier roads, bridges & mountain passes:** Each tile edge (`center -> edge midpoint`) uses a deterministic quadratic Bezier control point offset by terrain (`plains: 3px`, `forest: 9px`, `hills: 11px`, `mountain: 14px` switchback, `river: 0px` straight timber bridge). Three land road tiers visually communicate speed and vehicle access: narrow worn **Donkey Trail** (`trail`, `0.82x` speed, all land terrain, no carts), medium sandy **Dirt Road** (`dirt`, `1.0x` speed, blocked on mountain/marsh), and broad stone-curbed **Cobblestone Road** (`cobble`, `1.4x` speed, carts cross mountains/marsh). On mountain tiles with a road, peaks compact slightly and a visible winding foothill switchback trail with wooden stakes (or stone causeway for Cobblestone Roads) renders over the pass so pack-animal routes read clearly.
3. **Terrain features & buildings:** Depth-sorted back-to-front (`r` ascending):
   - **Five deterministic mountain variants** (`terrain === 'mountain'`), selected by a proper axial-hex 5-coloring (`(2q + r) mod 5`) so adjacent peaks never repeat the same silhouette, with per-tile `decorSeed` micro-variation and road-pass compaction when traversed by a road:
     - `alpine_horn`: Tall Matterhorn-style snow-capped central spire with flanking spurs, faceted sunlit/shaded rock slopes, and alpine foothill pines.
     - `twin_crags`: Two asymmetric granite crags separated by a snow-dusted high mountain saddle.
     - `stepped_slate`: Rugged asymmetric stratified slate ridge with stepped geological cliff shelves, fracture lines, and windswept snow ledges.
     - `pine_scree`: Weathered timberline granite crag with mossy lower shoulders, gravel scree fan, boulders, and a conifer skirt.
     - `glacial_spires`: High-alpine triple-needle cluster with deep snowpack and a sculpted glacial icefall couloir.
   - **Mixed woodlands & marshlands:** 3-tiered Settlers conifers mixed with sunlit broadleaf trees arranged outside road/building corridors, plus animated wind-swaying cattails and reeds in marshes.
   - **Buildings:** Red-roofed half-timbered houses, town halls with animated pennants, golden wheat farms, log-stacked lumber camps, terraced stone quarries, and blue-awning transport stations.
4. **Animated transporter sprites (`packages/web/src/renderer/sprites.ts`):**
   - Sample the **exact same quadratic Bezier road curve** as the visual road renderer so vehicles follow winding mountain paths seamlessly across hex borders.
   - Directional flip based on `facingDir`, soft elliptical ground shadow, subtle trailing dust puffs, 4-frame sinusoidal leg stride + vertical bobbing, and visible cargo packs coloured by resource.
   - **Five classes:** Human Runner, Pack Donkey, Pack Horse, Horse & Cart, and Ox & Cart. The Ox & Cart is the largest/heaviest transporter and is restricted by the simulation to Cobblestone Roads.
   - **Four cargo presentations:** Food (gold), Wood (brown), Stone (grey), and Mail (pale parchment/cream satchels and letters).
5. **Overlays & floating popups:** Dashed road-build cost preview, A* route highlight, construction progress rings, rising delivery/payment popups, and city territory overlays (subtle city-coloured tint with dashed boundaries). The contextual UI can display hover information for vehicles, cities, resource buildings, terrain, roads and current road-build cost/validity.
