# Branch 1 — World Map, Terrain & Road Network

## Hexagonal Grid

- **Coordinates:** Pointy-top axial `(q, r)` with 6 canonical neighbor directions: `0: E (+1,0)`, `1: NE (+1,-1)`, `2: NW (0,-1)`, `3: W (-1,0)`, `4: SW (-1,+1)`, `5: SE (0,+1)`.
- **Default World:** Radius `8` (~217 hexes) generated deterministically from a seed (`seed = 42` default) in `packages/sim/src/worldgen.ts`.

## Persistent Terrain Types

No seasonal changes — terrain properties stay persistent as established in Outline 02:

| Terrain | Elevation | Base Road Cost | Move Cost | Cart on Dirt? | Special |
|---|---|---|---|---|---|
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
- **Public vs. private roads:** Cities build public dirt roads (`roadOwner: 'public'`) as they expand; players can connect directly onto public roads at no toll.
- **Surfaces:** `'dirt'`, `'cobble'` (upgradable after researching Cobblestone Roads), and `'bridge'` (auto-selected on river tiles).

## Buildings in Initial Scope

Limited to the core loop: `city_hall`, `house`, `workshop`, `farm` (Food), `lumber_camp` (Wood), `quarry` (Stone), and player `station`.
