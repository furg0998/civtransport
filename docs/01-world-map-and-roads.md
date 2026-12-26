# Branch 1 — World Map, Terrain & Road Network

## Hexagonal Grid

- **Coordinates:** Pointy-top axial `(q, r)` with 6 canonical neighbor directions: `0: E (+1,0)`, `1: NE (+1,-1)`, `2: NW (0,-1)`, `3: W (-1,0)`, `4: SW (-1,+1)`, `5: SE (0,+1)`.
- **Default World:** Radius `8` (~217 hexes) generated deterministically from a seed (`seed = 42` default) in `packages/sim/src/worldgen.ts`.

## Persistent Terrain Types

No seasonal changes — terrain properties stay persistent as established in Outline 02:

| Terrain | Elevation | Base Road Cost | Move Cost | Cart on Dirt? | Special |
|---|---:|---:|---:|---|---|
| Plains | 1 | $14 | 1.00 | Yes | Buildable by cities |
| Forest | 1 | $22 | 1.25 | Yes | Hosts lumber camps; buildable by cities |
| Hills | 2 | $30 | 1.45 | Yes | Hosts stone quarries |
| Snow Mountain | 3 | $52 | 2.10 | No (needs Cobble) | Year-round snow peaks |
| Marshland | 0 | $38 | 1.85 | No (needs Cobble) | Difficult year-round |
| River | 0 | $48 | 1.15 | Yes (Bridge) | Automatically builds timber bridge |

## Logical vs. Visual Roads

- **Logical connectivity (`HexTile.roadMask`):** A 6-bit integer where bit `d` indicates a road connection across edge `d`.
- **Mutual agreement invariant:** Whenever hex `A` connects to neighbor `B` in direction `d`, `B` always sets bit `(d + 3) % 6`. Verified by Scenario E in `packages/sim/tests/scenarios.test.ts`.
- **Instantaneous player construction:** `GameSimulation.connectHexes(a, b)` deducts money and opens the road immediately.
- **Public vs. private roads:** Cities can build public dirt roads (`roadOwner: 'public'`) as they expand; players can connect directly onto public roads at no toll.
- **Road surfaces:** `trail` (Donkey Trail), `dirt` (Dirt Road), `cobble` (Cobblestone Road), and `bridge` (Timber Bridge, automatically selected on river tiles). Surface affects cost, speed and vehicle access.
- **Tier restrictions:** Dirt roads do not admit carts on mountain or marsh terrain. Cobblestone roads admit the Horse & Cart on those terrains. The Ox & Cart requires cobblestone roads on every tile along its route.
- **Traffic rule:** Trail, dirt and bridge links behave as single-lane links: a transporter queues behind a same-direction transporter on the same edge. Cobblestone links allow passing. This is a prototype movement rule, not a general traffic simulation.

## City Territory & Settlement Space

- Each city has a computed area of control with radius `SIM_CONFIG.TERRITORY_RADIUS` (currently 4 hexes from its centre).
- The nearest city centre owns a hex when territory ranges overlap. Ownership is calculated from city centres; it is not stored as a permanent owner field on each tile.
- City expansion, farm-site selection and new-settlement founding avoid foreign territory. New settlements must be outside existing city territory and within the configured settlement distance.
- The renderer draws a subtle city-coloured territory tint and dashed boundary. Hover information identifies the owning city.
- These rules are part of the current prototype branch and should be regression-tested before being treated as final design.

## Buildings in Current Prototype

`city_hall`, `house`, `workshop`, `farm` (Food), `lumber_camp` (Wood), `quarry` (Stone), and player `station`.

Cities can independently establish houses, workshops, farms and public-road extensions. Player stations remain separate transport infrastructure.

## Planned stamina-specific terrain modifiers (not implemented)

See [owner-directed terrain-weighted stamina](../outlines/05_transport_endurance_and_delivery_economics.md#terrain-weighted-stamina-owner-addition-2026-12-25). A hill counts as two plains hexes for fatigue, not for physical or payable distance. Separate configurable fatigue weights preserve existing move costs, road speeds, access rules and terrain geometry. See Prompt 06a; no gameplay or tile-art changes in this design revision.

## Planned replacement for waterways and settlement (not yet implemented)

The [07/08 waterways and exploration design](../outlines/06_waterways_and_exploration.md) supersedes the single river corridor assumption for future work: branch/outlet topology, full water/shore, separate water navigation, freshwater within two hexes for city centres and bank-to-bank-only crossings. See 07a and 07b for migration and tests. Current default map is already radius 15 (00b), not historical radius 8 above. The historical 08 mechanical prompt is now gated 14a.
