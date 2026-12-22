# Prompt 04 — Independent Transport Orders and Multiple Vehicles

## Objective

Prove the central operating loop with multiple individually controlled transporters. Each vehicle must retain its own instruction, route, cargo and delivery state.

## Read first

Read the design outlines, technical proposal, accepted reports from Prompts 01–03, and the current implementation notes in `docs/02-simulation-and-economy.md` and `docs/05-transport-orders-and-pathfinding.md`.

## Established behaviour

A basic delivery instruction includes:
- origin: where goods are collected;
- destination: where goods are delivered;
- cargo: what is carried;
- repeat: whether the trip repeats.

The current prototype supports five transporter classes: Human Runner, Pack Donkey, Pack Horse, Horse & Cart and Ox & Cart. It supports Food, Wood, Stone and Mail. Vehicle definitions, capacities, movement modifiers, upkeep and road restrictions are in `packages/sim/src/config.ts`.

The transporter physically travels to the origin, collects available cargo, follows the road network, delivers it and triggers payment. The player can purchase multiple transporters and give each one its own directions.

Mail is a special case: it is generated at a city's City Hall and must be delivered to a different city. It cannot be delivered to a station or returned to its originating city. Other cargo may be staged at relay stations; payment occurs when it reaches a city.

The precise payment formula and more advanced route-control features remain prototype assumptions. Do not add waypoints, multi-stop routes, contracts or new payment bonuses in this increment unless the owner has explicitly decided them.

## Bounded implementation

1. Audit the existing vehicle state machine and order assignment behaviour.
2. Add focused tests proving that two or more transporters can run different orders concurrently.
3. Verify that cargo, route, state, earnings and repeat settings are isolated per vehicle.
4. Verify that changing one vehicle's order does not mutate another vehicle's order or cargo.
5. Verify that an unreachable destination produces a clear blocked state and never pays a city-delivery payment.
6. Verify that loading and unloading occur at the assigned locations.
7. Verify that each completed city delivery creates exactly one player payment and one corresponding delivery event/city contribution. Station staging must not pay prematurely.
8. Add focused coverage for the current vehicle roster, especially Ox & Cart's cobblestone-only route restriction.
9. Add focused coverage for Mail generation, City Hall loading, different-city destination validation, and successful delivery. Inspect whether the simulation itself enforces a City Hall origin; the current order validation does not explicitly check the origin building. If City Hall-only sourcing is intended, implement and test that restriction; otherwise document the broader rule.
10. Make the selected vehicle's order and current state inspectable in the UI if any of this information is currently hidden.
11. Preserve the single-lane following rule on trail/dirt/bridge links and passing on cobblestone links; add a deterministic test if practical.

Do not add new vehicle classes, cargo types, multi-stop routes, contracts, or balance changes. The existing five vehicle classes and four cargo types are the baseline to preserve and verify, not a request to expand scope.

## Acceptance criteria

- [ ] Two or more transporters can run different origin/destination/cargo instructions at the same time.
- [ ] Each transporter follows its own route.
- [ ] Each transporter carries only its assigned cargo.
- [ ] Changing one transporter's order does not affect another transporter.
- [ ] Repeat on/off works independently for each transporter.
- [ ] A blocked route does not produce cargo delivery or payment.
- [ ] A completed city delivery pays once, not once at loading and again at unloading.
- [ ] Station relay staging does not pay until cargo reaches a city.
- [ ] Mail can be loaded from a City Hall and delivered to a different city; invalid mail destinations are rejected by the simulation.
- [ ] Ox & Cart cannot be assigned to a route that includes non-cobblestone road tiles.
- [ ] Vehicle-specific access restrictions and capacity/upgrade rules remain intact.
- [ ] The UI clearly identifies the selected transporter and its own order/state.
- [ ] Tests use controlled world state and do not depend on fragile long-duration aggregate totals.

## Evidence required

Provide a reproducible scenario with at least two transporters:
- One carries food from a farm to a city.
- Another carries a different cargo on a separate valid route.
- Show both moving simultaneously, then show their separate cargo, states and earnings.
- Demonstrate Mail being sent from one City Hall to another city.
- Demonstrate an invalid Mail destination and an Ox & Cart route that lacks cobblestone; neither may produce a delivery payment.

Use deterministic test fixtures and include the relevant event/payment logs. Include the current transporter-economics test roster and explicitly report any class not covered.

## Completion report

Create `docs/evidence/stage-04-report.md`. Do not begin Prompt 05.
