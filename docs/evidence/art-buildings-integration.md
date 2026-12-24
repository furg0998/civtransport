# Native settlement and resource buildings + larger transporters

**Base:** main at `954af81f45a65ce7196ba68a6d92d0d81cd8f1759560ba91f994c6e2f9a5e340`.
**Design revision:** Glen's 24 December 2026 playtest feedback.

## Delivery

- All five existing **native** transporter types render 50% wider and 50% taller
  (2.25× area), using a 24×24 destination cell instead of 16×16. The atlas
  still has its original 240 source frames, unchanged animation, load states,
  relative sizes and ground-contact anchor. Nearest-neighbour sampling remains
  enabled. Picking bounds, selection ring and the Sprite Viewer use the same
  world scale. The legacy vector fallback is intentionally unchanged.
- 14 new native RGBA building sprites: two variants each for house, city hall,
  farm, lumber camp, quarry, station and workshop. Authored in 52×52 cells
  with anchor (26,38), packed into one 104×364 atlas (8,425 bytes).
- The atlas and manifest are deterministic and regeneratable with Pillow.
  Buildings stay on their logical tiles; the placement scorer reads the
  existing road geometry to leave as clear a route corridor as practical.
  It caches its choice per tile/render plan. Dense junctions can still overlap
  projected roofs, and adding a road may shift the site art within the tile.
- City population and resource stockpiles are live labels, not baked artwork.
  Buildings remain outside the static terrain cache so they appear on project
  completion without a full terrain rebuild.
- Existing native forest terrain remains the same; the woods sprite is the
  lumber camp (trees, stacked logs and cut timber).
- No city growth, occupancy, transport movement, costs, cargo, roads or
  simulation rules changed. Independent comparison via `?buildings=legacy`.
  `?art=legacy` still selects old art globally.

## Visual evidence

- [Native building catalogue (4×)](../../artwork/00b/previews/building_catalogue.png)
- [City, mines, woods and farms, 2×](art-buildings/01-city-and-industries.jpg)
- [Whole map, 0.62×](art-buildings/02-overview.jpg)
- [All five transporters in Sprite Viewer, E/W and both load states](art-buildings/03-sprite-viewer.jpg)

The city screenshots are a browser fixture using seed 42: a station and
workshop are placed on otherwise empty neighbouring city tiles, the balance
is raised, and all five transport types are purchased for inspection.
This is not a change to the default starting world or to the city AI.

## Verification (24 December 2026)

| Check | Result |
|---|---|
| `npm test` | PASS: 12 sim + 17 web tests (29 total) |
| `npm run typecheck` | PASS |
| `npm run build` | PASS, all 3 atlases bundled |
| `python artwork/00b/validate_transport.py` | PASS: 240 identical-to-source native frames |
| `python artwork/00b/validate_buildings.py` | PASS: 14 frames; exact raster source, distinct variants, bounds and alpha |
| `python artwork/00b/browser_smoke_buildings.py` | PASS: production build in Chromium |

Browser smoke (1200×780 CSS pixels, DPR 1): all 7 building sprite rows
rendered, 15 visible occupied tiles at zoom 2.0, all 5 transport kinds drawn,
24×24 destination transport cells and 52×52 building cells observed directly
in Canvas draw calls. Runner picking, E/W Sprite Viewer, both load states,
the independent building fallback and overview cache hit were verified.
No uncaught page errors.

At 0.62× zoom the cached overview averaged 16.67 ms per animation frame
over 60 frame intervals with simulation running at 1× and an idle five-vehicle
fleet. This is a short headless smoke result, not a full active-route stress
benchmark or guarantee of 60 FPS on player hardware. The previous 30 FPS
overview target still applies.

## Reproduce

```sh
python artwork/00b/generate_buildings.py
python artwork/00b/validate_buildings.py
python artwork/00b/validate_transport.py
npm ci
npm test
npm run typecheck
npm run build
# Install Python Playwright and Chromium; optional CHROMIUM_PATH override.
python artwork/00b/browser_smoke_buildings.py
```
