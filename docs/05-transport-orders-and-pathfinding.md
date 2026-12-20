# Branch 5 — Transport Orders & A* Pathfinding

## Order Data Model (`VehicleOrder`)

Each transporter holds an independent order:
- `origin`: `HexCoord` (where to load goods — e.g., Farm, Lumber Camp, Quarry, or Station)
- `destination`: `HexCoord` (where to deliver — e.g., any City tile or relay Station)
- `cargo`: `'food' | 'wood' | 'stone'`
- `repeat`: `boolean` (defaults to `true` for continuous delivery loops)

## Player Assignment Workflow

1. Purchase a transporter from any roaded/city tile (or click an existing transporter on the map / Fleet strip → **Assign Delivery Route**).
2. **Step 1/2 (Origin):** Click the source tile. The UI auto-suggests the cargo type based on the origin building (`farm → food`, `lumber_camp → wood`, `quarry → stone`).
3. **Step 2/2 (Destination):** Hover any tile to see a live dashed **A\* route preview** across your road network. Click to confirm.
4. The vehicle immediately begins its state machine: `to_origin → loading → to_destination → unloading → (repeat)`.

## A* Pathfinding (`packages/sim/src/pathfinding.ts`)

- Operates strictly on the 6-bit hex road connectivity graph (`hasEdge(A, dir) && hasEdge(B, oppositeDir(dir))`).
- Enforces vehicle-terrain rules (`Horse & Cart` cannot enter `mountain` or `marsh` dirt roads until upgraded to `cobble`; `Runner`, `Donkey`, and `Horse` can use dirt trails).
- Edge cost accounts for terrain base cost, vehicle terrain speed modifier, elevation climbs (`+15%` uphill), cobblestone speed bonus (`-28%` travel time), and Timber Bridges bonus.
- Routes are cached on the vehicle and only recomputed when orders change or when new roads/upgrades unblock a `blocked` vehicle.

## Delivery & Payment Effects

- Loading pulls up to the vehicle's effective capacity from the origin tile (and adjacent resource tiles if loading at a Station).
- Unloading at a city credits player revenue, adds civilisation wealth, supplies monthly city food (if `food`), and fills active city construction quotas (if `wood` or `stone`).
- Unloading at a non-city Station deposits cargo into that station's stockpile, enabling multi-leg relay networks.
