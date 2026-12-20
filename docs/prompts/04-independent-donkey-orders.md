# Prompt 04 — Independent Orders and Multiple Donkeys

## Objective

Prove the central operating loop with multiple individually controlled donkeys. Each donkey must retain its own instruction, route, cargo and delivery state.

## Read first

Read the design outlines, technical proposal and accepted reports from Prompts 01–03.

## Established behaviour

A basic delivery instruction includes:
- origin: where goods are collected;
- destination: where goods are delivered;
- cargo: what is carried;
- repeat: whether the trip repeats.

The donkey should physically travel to the origin, collect available cargo, follow the road network, deliver it and trigger payment. The player can purchase more donkeys and give each one its own directions.

The precise payment formula and more advanced route-control features remain unresolved. Do not add waypoints, multi-stop routes, contracts or new payment bonuses in this increment unless the owner has explicitly decided them.

## Bounded implementation

1. Audit the existing vehicle state machine and order assignment behaviour.
2. Add focused tests proving that two or more donkeys can run different orders concurrently.
3. Verify that cargo, route, state, earnings and repeat settings are isolated per vehicle.
4. Verify that changing one donkey's order does not mutate another donkey's order or cargo.
5. Verify that an unreachable destination produces a clear blocked/failed state and never pays a delivery.
6. Verify that loading and unloading occur at the assigned locations.
7. Verify that each completed delivery creates exactly one player payment and one corresponding delivery event/city contribution.
8. Make the selected donkey's order and current state inspectable in the UI if any of this information is currently hidden.

Do not add new vehicle classes, new cargo types, multi-stop routes, contracts, or balance changes.

## Acceptance criteria

- [ ] Two donkeys can run different origin/destination/cargo instructions at the same time.
- [ ] Each donkey follows its own route.
- [ ] Each donkey carries only its assigned cargo.
- [ ] Changing one donkey's order does not affect another donkey.
- [ ] Repeat on/off works independently for each donkey.
- [ ] A blocked route does not produce cargo delivery or payment.
- [ ] A completed delivery pays once, not once at loading and again at unloading.
- [ ] The UI clearly identifies the selected donkey and its own order/state.
- [ ] Tests use controlled world state and do not depend on fragile long-duration aggregate totals.

## Evidence required

Provide a reproducible scenario with two donkeys:
- Donkey A carries food from a farm to a city.
- Donkey B carries wood from a lumber camp to a different valid destination.
- Show both moving simultaneously, then show their separate cargo, states and earnings.
- Show a third invalid/unreachable order and demonstrate that it cannot generate payment.

Use deterministic test fixtures and include the relevant event/payment logs.

## Completion report

Create \`docs/evidence/stage-04-report.md\`. Do not begin Prompt 05.
