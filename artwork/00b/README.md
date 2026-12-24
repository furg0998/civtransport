# Civ Transport · Native pixel terrain (00b)

**Review branch:** `art/00b-pixel-terrain`, based on 00b commit
`0cd944c0261f7b7286c4f90a35c310e55bec3bbc52c3b82776dabe1617383306`.

The Canvas 2D game now uses these sprites by default. To compare with the
original renderer, open the game with `?art=legacy` (or `?debug=1&art=legacy`).
Neither the simulation nor its road legality and economics have changed.

## Preview

- [Connected landscape (3×)](previews/landscape_3x.png) — original 19-hex composition.
- [Native resolution](previews/landscape_native.png)
- [Original terrain and road catalogue](previews/terrain_catalogue.png)
- [AI-generated style exploration](previews/style_reference.jpg) — concept art only.
- [Actual game integration and browser evidence](../../docs/evidence/art-00b-integration.md)

The production sprites are drawn at native resolution by a deterministic height-field
rasterizer, not cropped or rescaled from the concept art.

## Sprite system

- 22 bases: three plains, three mountains and 16 river variants (all 15 two-edge
  channel orientations, plus an alternate gorge).
- 163 exact two-edge road overlays and 170 one-edge arms. Plains support all
  64 road masks at trail, dirt and cobblestone grades; river road masks use the
  existing bridge surface. Single entries and junctions use composable arms.
- Mountains support the authored passes and single access edges at the trail
  and cobblestone grades; there are no dirt-road mountain sprites.
- 12 directional donkey frames (six directions × two walking frames, five or
  six opaque pixels each).
- 367 frames in two texture atlases. The manifest carries native source rectangles,
  projected centerlines, terrain variants and available ports.

A road upgrade retains the selected terrain variant. The tile resolver selects
the appropriate mask/grade, caches the result, and supplies a shared path
for on-screen route highlighting and vehicle movement. Road construction
previews use the prospective mask and grade.

Forest, hill and marsh art remains the original vector art. For an unsupported
mountain mask, unusual river topology (other than two ports), or unavailable
atlas, the entire corresponding tile falls back to the old renderer. This
deliberately preserves existing simulation behavior and saved-world compatibility;
restricted mountain access is **not** currently enforced in the simulation.

## Geometry / integration contract

- Pointy-top radius 30 world-px; y scale 0.78; footprint 51.9615 × 46.8 px.
- 64 × 96 RGBA terrain/road cells, anchor (32, 65); 7 × 7 donkey cells, anchor (3, 4).
- Logical elevation remains 5.1923 px per tier. Art relief is separate from logical elevation.
- Directions match geometry.ts: 0 E, 1 NE, 2 NW, 3 W, 4 SW, 5 SE; opposite = (i+3)%6.
- `manifest.json` is the source of truth. Paths ending in `sprites/*.png` are
  **logical frame keys**: use the corresponding `spriteFrames[key].atlas` and `rect`.
  The generated loose PNGs are not required by the runtime.
- `access` is a union of possible ports, not proof that any two are connected.
  Use the authored `routes` for exact pairs and `arms` for individual ports.
  Do not draw an arbitrary connection through an atlas mountain peak.
- Centerlines are projected screen-local sprite pixels. Subtract anchor and
  add the logical tile center; split exact pair paths by arclength. At elevation
  seams, join neighboring endpoints through their average.
- The renderer uses nearest-neighbor Canvas 2D cropping, deterministic variants,
  painter order, and viewport culling. Texture images are decoded once.

## Generate / validate

From this directory with Python 3 + Pillow:

```sh
python generate_tiles.py
python validate_tiles.py
```

From the repository root:

```sh
npm ci
npm test
npm run typecheck
npm run build
```

See `packages/web/src/renderer/tileSystem.ts` and
`packages/web/tests/tileSystem.test.ts` for resolver and continuity logic.
The static preview catalogue depicts the original nine variants; the live
implementation includes the additional river orientations and road arms.
