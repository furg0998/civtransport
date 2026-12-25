# Branch 5 — Transport Orders & A* Pathfinding

## Order Data Model (`VehicleOrder`)

Each transporter holds an independent order:
- `origin`: `HexCoord` (where to load goods — Farm, Lumber Camp, Quarry, City Hall for Mail, or Station)
- `destination`: `HexCoord` (where to deliver — a City tile or relay Station; Mail must go to a different city)
- `cargo`: `'food' | 'wood' | 'stone' | 'mail'`
- `repeat`: `boolean` (defaults to `true` for continuous delivery loops)

Mail orders have additional simulation validation: the destination must be a city and, when the origin is a city tile, must differ from that origin city. The UI auto-suggests Mail when a City Hall is selected. Each city generates mail monthly based on population and stores it at its City Hall. Note that the current simulation validation does not explicitly require the origin building to be a City Hall; decide whether that restriction is intended and add a focused test if so.

## Player Assignment Workflow

1. Purchase a transporter from any roaded/city tile (or click an existing transporter on the map / Fleet strip → **Assign Delivery Route**).
2. **Step 1/2 (Origin):** Click the source tile. The UI auto-suggests cargo based on the origin building (`farm → food`, `lumber_camp → wood`, `quarry → stone`, `city_hall → mail`).
3. **Step 2/2 (Destination):** Hover a destination to see a live dashed A* route preview across the road network. Click to confirm.
4. The vehicle executes its state machine: `to_origin → loading → to_destination → unloading → (repeat)`. An unreachable route enters a blocked state and does not generate a delivery payment.

## A* Pathfinding (`packages/sim/src/pathfinding.ts`)

- Operates strictly on the 6-bit hex road connectivity graph (`hasEdge(A, dir) && hasEdge(B, oppositeDir(dir))`).
- Enforces vehicle-terrain rules:
  - Runner, Donkey and Horse can use standard land roads.
  - Horse & Cart cannot use mountain or marsh dirt roads; those routes require Cobblestone Roads.
  - Ox & Cart requires cobblestone roads throughout its route.
- Edge cost accounts for terrain base cost, vehicle terrain speed modifier, elevation climbs (`+15%` uphill), cobblestone speed bonus and Timber Bridges bonus.
- Routes are cached on the vehicle and only recomputed when orders change or when new roads/upgrades unblock a blocked vehicle.

## Movement & Traffic

- The simulation uses a fixed timestep, independent of rendering.
- On trail, dirt and bridge links, a transporter cannot overtake a same-direction transporter on the same edge; it queues behind using a minimum following gap.
- Cobblestone roads allow passing.
- Vehicle movement speed is globally scaled for the current prototype and edge traversal cost has a lower bound, preventing effectively instantaneous crossings.

## Delivery & Payment Effects

- Loading pulls up to the vehicle's effective capacity from the origin tile. Stations can also pull eligible adjacent producer stock (Farm, Lumber Camp or Quarry).
- Unloading at a city credits player revenue, adds civilisation wealth, supplies monthly city food (if Food), and fills active city construction quotas when the cargo is required.
- Unloading at a non-city Station deposits cargo into its stockpile as a relay point. The player receives delivery payment only when cargo reaches a city.
- Mail is delivered only to a different city and contributes to delivery revenue and city wealth; it is not food or a construction material.

## Planned extension (not implemented)

[Design extension](../outlines/05_transport_endurance_and_delivery_economics.md) specifies deterministic stamina recovery based on accepted movement and waiting, not route resets; the current following loop needs a no-overtaking/no-backwards-progress regression fixture. Cargo lots will preserve original pickup identity and age through station stock, partial unloads and reassignments. Existing order shape, legal road graph, cached route behaviour and Mail restrictions remain authoritative for current gameplay. No new waypoints or direct vehicle-to-vehicle transfer are introduced.

Terrain-weighted fatigue is planned as a separate multiplier on accepted logical edge progress using destination terrain, matching the current traversal-cost convention. It does not change A* costs or route length. See [terrain-weighted stamina](../outlines/05_transport_endurance_and_delivery_economics.md#terrain-weighted-stamina-owner-addition-2026-12-25).
