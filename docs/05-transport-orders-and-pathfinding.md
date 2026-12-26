# Branch 5 — Transport Orders & A* Pathfinding

## Order Data Model (`VehicleOrder`)

Each transporter holds an independent order:
- `origin`: `HexCoord` (where to load goods — Farm, Lumber Camp, Quarry, City Hall for Mail, or Station)
- `destination`: `HexCoord` (where to deliver — a City tile or relay Station; Mail must go to a different city)
- `cargo`: `'food' | 'wood' | 'stone' | 'mail'`
- `repeat`: `boolean` (defaults to `true` for continuous delivery loops)

Mail orders must originate at a genuine City Hall and terminate at a non-station tile belonging to a different city. The UI auto-suggests Mail when a City Hall is selected. Each city generates mail monthly based on population and stores it at its City Hall. Loaded Mail retains its actual origin when reassigned, and cannot be redirected back there.

## Player Assignment Workflow

1. Purchase a transporter from any roaded/city tile (or click an existing transporter on the map / Fleet strip → **Assign Delivery Route**).
2. **Step 1/2 (Origin):** Click the source tile. The UI auto-suggests cargo based on the origin building (`farm → food`, `lumber_camp → wood`, `quarry → stone`, `city_hall → mail`).
3. **Step 2/2 (Destination):** Hover a destination to see a live dashed A* route preview across the road network. Click to confirm.
4. The vehicle executes its own state machine: `to_origin → loading → to_destination → unloading → (repeat)`. Invalid origin/destination or inaccessible delivery routes are rejected without replacing an existing order. A valid delivery route with an unreachable approach from the vehicle's current position remains assigned in a blocked state with a reason; it earns nothing until the route is restored and a city delivery occurs.
5. Reassigning a loaded transporter preserves its load, origin and current directed edge/progress; it cannot switch cargo until emptied. It completes the currently traversed edge before taking the new route, or blocks at the next hub if the new route is unreachable. A one-time order clears after completion; repeat orders start another cycle independently.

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
- On trail, dirt and bridge links, a transporter cannot overtake a same-direction transporter on the same edge; it queues behind using a minimum following gap. A shared tick snapshot and stable purchase-order tie-break enforce no overtaking and no backwards movement; the follower waits or advances to its limit.
- Cobblestone roads allow passing.
- Vehicle movement speed is globally scaled for the current prototype and edge traversal cost has a lower bound, preventing effectively instantaneous crossings.

## Delivery & Payment Effects

- Loading pulls up to the vehicle's effective capacity from the origin tile. Stations can also pull eligible adjacent producer stock (Farm, Lumber Camp or Quarry).
- Unloading at a city credits player revenue, adds civilisation wealth, supplies monthly city food (if Food), and fills active city construction quotas when the cargo is required.
- Unloading at a non-city Station deposits cargo into its stockpile as a relay point. The player receives delivery payment only when cargo reaches a city. Partial relay deposits retain the remaining cargo aboard and complete the trip only once the entire load is deposited.
- Mail is delivered only to a different city and contributes to delivery revenue and city wealth; it is not food or a construction material.

## Planned extension (not implemented)

[Design extension](../outlines/05_transport_endurance_and_delivery_economics.md) specifies deterministic stamina recovery based on accepted movement and waiting, not route resets; Prompt 04 provides a no-overtaking/no-backwards-progress regression fixture; future stamina must use accepted movement. Cargo lots will preserve original pickup identity and age through station stock, partial unloads and reassignments. Existing order shape, legal road graph, cached route behaviour and Mail restrictions remain authoritative for current gameplay. No new waypoints or direct vehicle-to-vehicle transfer are introduced.

Terrain-weighted fatigue is planned as a separate multiplier on accepted logical edge progress using destination terrain, matching the current traversal-cost convention. It does not change A* costs or route length. See [terrain-weighted stamina](../outlines/05_transport_endurance_and_delivery_economics.md#terrain-weighted-stamina-owner-addition-2026-12-25).

## Planned multimodal extension (07, not implemented)

See [waterways and exploration design](../outlines/06_waterways_and_exploration.md). Land routes remain on the road graph; barges navigate a directed river/lake graph and carry mixed lots subject to shared space/weight. Wharves stage cargo without payment and preserve payout provenance; multi-stop orders, loading instructions and destination-bound wharf Mail (only with verified City Hall→different city) are separate reviewed increments. Ordinary road stations retain current Mail restrictions. No future mechanical-era feature is authorised by 07/08.
