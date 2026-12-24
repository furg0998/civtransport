# Civ Transport · Pixel terrain prototype (00b)

**Review branch:** `art/00b-pixel-terrain`, based on 00b commit `0cd944c0261f7b7286c4f90a35c310e55bec3bbc52c3b82776dabe1617383306`.
This is a reviewable art-only experiment. It does **not** alter the live renderer, simulation, road tiers, prompt tracker or PR #5.

## Preview

- [Connected landscape (3×)](previews/landscape_3x.png) — a 19-hex composition, magnified with nearest-neighbour.
- [Native resolution](previews/landscape_native.png) — intended asset scale, before camera zoom.
- [Terrain and road catalogue](previews/terrain_catalogue.png) — nine variants and applicable grades at 2×.
- [AI-generated style exploration](previews/style_reference.jpg) — concept art only, not a seamless atlas.

The game sprites were constructed at their native pixel resolution with a deterministic height-field rasteriser, not cropped or rescaled from the concept sheet. This allows exact logical anchors and route paths. The native result is an initial art direction sample; the concept sheet is an aspirational visual reference.

## Deliverables

| Asset | Count |
|---|---:|
| Road-free terrain | 9 (3 mountains, 3 plains, 3 river channels) |
| Independent transparent road overlays | 150 |
| Pack donkey frames | 12 (six directions × two walking frames; 5–6 opaque pixels each) |
| Texture atlases | 2 |

- Plains: all 15 unordered edge pairs × trail/dirt/cobble × three variants = 135 overlays.
- Mountain: two specifically authored edge pairs × trail/cobble × three variants = 12 overlays. No dirt roads on mountains.
- River: one bridge alignment per variant = 3 overlays. No unsupported land road crossing water. Each river has explicit channel ports; this does not implement barge navigation.
- Junctions, forests, marsh, additional river orientations and mountain variants (including the other two 00b silhouettes) are follow-up work, not implied by this prototype.

## Geometry / integration contract

- 30 world-px pointy-top radius; y scale 0.78; footprint 51.9615 × 46.8 world px.
- 64 × 96 RGBA terrain/road atlas cells, anchor (32, 65). Art rises above the ground plane.
- 7 × 7 donkey cells, anchor (3, 4).
- Existing logical geometry continues to own tile elevation (5.1923 px per tier), tile placement, picking and road legality. Do not apply the old 52px reference-art scale to these assets.
- Directions match geometry.ts: 0 E, 1 NE, 2 NW, 3 W, 4 SW, 5 SE; opposite = (i+3)%6.
- `manifest.json` is the source of truth. The paths ending in `sprites/*.png` are **logical frame keys**, not individually shipped PNGs; use `spriteFrames[key].atlas` and `rect` to find the source texture/sub-rectangle. The generator also emits individual PNGs in a local sprites/ directory if desired.
- For each terrain, `access` is a union of ports; **do not assume every pair in that union is traversable**. Choose a record in `routes` (reverse its centerline for reverse travel). No invented path across a cliff. These are candidate *art* restrictions, not changes to economic/gameplay rules.
- `centerline` coordinates are already projected screen-local sprite pixels, including elevation relief of the depicted mountain. Convert to world coordinates by adding tile center minus anchor. Carved passes are part of the base art and do not change when the player upgrades a road. Use the same sampled centerline for road drawing, route highlight, preview, and vehicle motion.
- At tile seams with unequal logical elevations, bridge the two port endpoints through their average join, as the current 00b renderer does. The map preview demonstrates a small transition strip. A live implementation will require explicit depth/occlusion and route-continuity validation.
- For Canvas 2D use `imageSmoothingEnabled=false`, draw native-sized atlas crops, and retain viewport culling and cached textures. Render background terrain first, then the matching road overlay; respect painter order for overhanging peaks. No per-frame image decoding. Test at default 1.3×, min 0.45×, max 4×; no performance claim is made by these static previews.

## Generate / validate

Python 3 + Pillow 13. `python generate_tiles.py` emits the transparent sprites, compact atlases, manifest and static previews. It is deterministic, uses fixed seeds and source-defined heightfields and corridors. The concept reference was generated separately with an image model; it is not an input dependency. `python validate_tiles.py` checks atlas bounds, alpha, route endpoint alignment, restrictions, and the 19-hex preview routes.

## Suggested next step for Devin

Do not replace the current rendering path wholesale. Add an opt-in art prototype renderer for the nine assets, including a three-tier comparison on plains, a two-tier mountain pass, and bridges at the three channel templates. Demonstrate a 19-hex scene at all three zooms, and a donkey visibly following one exact projected curve through an elevation seam. Check the distinction between art relief and logical elevation; preserve PR #5 tests and benchmark 30 FPS overview on the same harness. Keep gameplay changes to prompt 01/02/03 and subsequent work separate.

Review concerns: native mountain art has sharper crags and less vegetation than the generated concept sheet. Cobblestone visually dominates on the steep switchback; thinner stone roads or a retained causeway may read better. The 19-hex sample uses only one river orientation, with bend/gorge variants shown in the catalogue. Some road paths terminate at the map boundary by design. No visual integration or live FPS test has been run yet.
