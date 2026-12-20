# Branch 3 — Art Style, Tile Dimensions & Sprite Animation

## Visual Direction: Early *The Settlers* (Settlers II / III) with Polish

Warm, sunlit miniature living world rendered in layered 2D with an oblique 2.5D perspective — avoiding flat abstract strategy hexes while keeping full clarity from close-up zoom (`2.4x`) out to network overview (`0.55x`).

## Tile Dimensions & Projection (`packages/web/src/renderer/geometry.ts`)

- **Pointy-top hex radius:** `HEX_RADIUS = 52` px (hex width ≈ `90` px, unforeshortened height = `104` px)
- **Oblique foreshortening:** `HEX_Y_SCALE = 0.78` (rendered tile height ≈ `81` px)
- **Elevation relief:** `ELEVATION_PX = 9` px vertical lift per elevation tier (`0: river/marsh`, `1: plains/forest`, `2: hills`, `3: snow mountain`), with shaded lower bevel skirts on the 3 front-facing edges so hills and mountains pop out physically.

## Layered Rendering Pipeline

1. **Base terrain + elevation skirts:** Directional warm sunlight gradients, animated water ripples on rivers, peat pools on marshes, rounded hillocks on hills.
2. **Winding Bezier roads & bridges:** Each tile edge (`center -> edge midpoint`) uses a deterministic quadratic Bezier control point offset by terrain (`plains: 3px`, `forest: 9px`, `hills: 11px`, `mountain: 14px` switchback, `river: 0px` straight timber bridge). Roads render as 3 stacked strokes (earth border, warm sandy track, worn center highlight) or stone-curbed cobble / planked bridges.
3. **Terrain features & buildings:** Depth-sorted back-to-front (`r` ascending): layered pine trees arranged outside road corridors, snow-capped alpine peaks, red-roofed half-timbered houses, town halls with animated pennants, golden wheat farms, log-stacked lumber camps, terraced stone quarries, and blue-awning transport stations.
4. **Animated transporter sprites (`packages/web/src/renderer/sprites.ts`):**
   - Sample the **exact same quadratic Bezier road curve** as the visual road renderer so vehicles follow winding mountain paths seamlessly across hex borders.
   - Directional flip based on `facingDir`, soft elliptical ground shadow, subtle trailing dust puffs, 4-frame sinusoidal leg stride + vertical bobbing, and visible cargo packs colored by resource (`gold` Food, `brown` Wood, `grey` Stone).
   - **Four classes:** Human Runner, Pack Donkey (long ears + saddle panniers), Pack Horse (gallop stride), and Horse & Cart (draft horse + rotating spoked wooden wheel + piled cargo bed).
5. **Overlays & floating popups:** Dashed road-build cost preview, A\* route highlight, construction progress rings, and rising `+$XX` gold delivery popups.
