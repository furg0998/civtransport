# Civ Transport Game --- Core Gameplay & Transport Systems

**Status:** Working outline; some mechanics are established and others
remain provisional.

## 1. Core gameplay loop

1.  Discover a transport opportunity: a city or industry needs goods
    moved.
2.  Plan a route through the terrain.
3.  Build or improve infrastructure.
4.  Purchase transport vehicles.
5.  Assign vehicles delivery instructions.
6.  Watch vehicles travel, collect cargo and deliver it.
7.  Receive payment for completed deliveries.
8.  Expand capacity, improve the network and pursue new opportunities.

## 2. Building infrastructure

A defining rule: **player construction is instantaneous and costs
money.**

-   Roads, bridges and other player infrastructure become available
    immediately after purchase.
-   There is no player-side construction workforce or construction
    timer.
-   This keeps the player's attention on network design and operation.
-   This contrasts with civilisation construction, which uses city
    wealth, materials and time.

The exact cost model for different terrain and infrastructure types
remains to be designed.

## 3. Hexagonal map and road construction

The map is based on hexagonal tiles. Each hexagon has up to six possible
connection sides.

The player constructs a road within a tile by selecting an entry side
and an exit side. A tile can eventually support more connections, up to
all six sides.

Potential benefits: - Clear, deliberate route geometry. - Natural
support for bends, junctions and branching routes. - Terrain can
restrict viable connections. - The same connection model may later
support railways, canals or other networks.

A useful distinction to explore is a road passing through a tile versus
a junction connecting three or more sides.

## 4. Vehicles and delivery behaviour

The initial example is an individual donkey.

A basic delivery cycle: 1. The player purchases a donkey. 2. The player
assigns an origin, destination and cargo instruction. 3. The donkey
travels to collect available cargo. 4. It follows the route. 5. It
delivers the cargo at the destination. 6. The player receives payment.

The player can purchase additional donkeys to increase delivery capacity
and frequency. Vehicles should be individually visible in the world.

### Initial vehicle instructions

-   Origin: where to collect goods.
-   Destination: where to deliver goods.
-   Cargo: what to carry.
-   Repeat: whether to continue the delivery cycle.

**Provisional route-control approach:** vehicles automatically find a
viable route along the player's network, while the player can specify
waypoints. This is a recommendation, not a confirmed decision.

## 5. Terrain and transport capability

Terrain should create meaningful constraints without requiring seasonal
simulation.

Examples: - Snow-covered mountains remain snow-covered year-round. -
Mudflats and marshland remain difficult terrain year-round. - Deserts
remain arid. - Rivers have persistent depth and navigability
characteristics.

Different vehicles and infrastructure have different requirements: -
Foot travellers and pack animals can use narrow, steep paths. - Donkeys
and other pack animals can reach places unsuitable for carts. - Horse or
ox carts need wider routes and more manageable gradients. - Railways
require suitable alignments and substantial dedicated infrastructure. -
Engineered roads, bridges, cuttings and tunnels progressively overcome
more difficult terrain.

These are intended as gameplay distinctions; exact limits and costs
remain to be balanced.

## 6. Technology and eras

Transport progression may include: - Ancient: foot travel, pack animals,
carts, basic roads, river craft and sailing ships. - Medieval: improved
animal transport, caravans, wagons, bridges, canals and harbours. -
Industrial: steam locomotives, railways, steamships and major engineered
routes. - Motor age: cars, buses, trucks, diesel trains and aviation. -
Modern: container shipping, high-capacity freight, pipelines and
automated logistics. - Optional future: autonomous vehicles, drones,
maglev and space transport.

Older transport should remain situationally useful rather than becoming
automatically obsolete.

## 7. Open design questions

-   Are vehicles assigned cargo contracts or do they collect available
    goods under standing instructions?
-   How is cargo availability represented at a location?
-   How is delivery payment calculated?
-   Can vehicles carry multiple cargo types or make multiple stops?
-   How do roads, bridges and other infrastructure connect across tile
    boundaries?
-   What are the exact vehicle-terrain compatibility rules?

## 8. Owner-directed endurance and delivery economy extension (2026-12-24)

The directional decisions on stamina, recovery, useful delivery distance, elapsed-time-sensitive cargo payments and persistent relay history are now recorded in [Transport endurance, cargo timing and profitability](05_transport_endurance_and_delivery_economics.md). This resolves the earlier open payment-direction question (quantity, distance and elapsed time), not the exact balance or contract/waypoint questions. Donkeys and ox carts are steady, runners tire quickly, and pack horses have longer endurance. Mechanical condition/reliability is a future extension. Current delivery and road rules remain in force until the relevant reviewed implementation stage.

## 8. Waterways and mixed-cargo extension (2026-12-26)

The [owner-directed waterways design](06_waterways_and_exploration.md) resolves mixed cargo for barges (joint space and weight limits), branching rivers with ±20% currents, wharves and relay logistics, and prohibits longitudinal river bridges and early lake bridges. Road orders retain the accepted single-cargo default; multiple-stop barge orders and load policies will be staged separately in prompts 07a–07g. Unresolved earlier questions remain outside that scope.
