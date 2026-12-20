# Initial Tech Demo Review — 2026-12-20

**Repository:** \`furg0998/civtransport\`  
**Reviewed branch:** \`devin/1797737484-initial-tech-demo\`  
**Reviewed commit:** \`056c6ba58e64358cc96af68543f27d0f528876edf12692370ce418eacefa530a\`  
**Purpose:** Establish a critical baseline against the agreed game concept before further feature development.

## Executive assessment

This is a substantial and promising prototype, not merely a technical stub. It has a browser-playable Canvas renderer, a separate headless TypeScript simulation package, seeded hex-world generation, reciprocal road-edge connectivity, pathfinding, individual transporter entities, delivery orders, player payments, city economics, civilisation research, and deterministic scenario tests.

The TypeScript/Canvas choice differs from the earlier Godot 4 + C# recommendation. The repository documents the reason: fast browser playability and simple headless testing. This is a defensible prototype decision, not automatically a problem. Revisit the engine decision only if concrete limitations appear.

The principal concern is not lack of features. It is whether the implemented mechanics and visual language actually express the intended game. The prototype has advanced several systems before some central design questions have been proven.

## Findings

### 1. Strong foundations

- \`packages/sim\` is separated from the browser renderer, supporting deterministic headless simulation.
- Axial hex coordinates and six reciprocal edge flags provide a clear logical road graph.
- A* respects road connectivity and vehicle-terrain restrictions.
- Vehicles are individual simulation records with their own order, position, cargo, state, earnings and route.
- Construction is immediate and player-funded.
- Deliveries are represented as physical transporter movement and completed-delivery events.
- Tests cover autonomous civilisation development, player-assisted growth, transporter unit economics, technology effects and reciprocal road-edge consistency.

These are worth preserving unless a later test demonstrates a problem.

### 2. Road topology and visual expression need proof

The design describes a player selecting entry and exit sides of a hex. The current UI appears to build by clicking adjacent hexes in sequence. That may be a usable way to express the same route, but the interaction needs to make the implied entry and exit connections clear.

More importantly, the current road renderer draws a separate curve from each tile centre to each connected edge. The vehicle interpolation similarly travels from tile centre to shared edge and then to the next tile centre. This can make every hex behave visually like a central hub, rather than showing one continuous road passing through the hex from its entry side to its exit side.

This is a high-priority validation item. A two-connection mountain tile should be inspected closely. The path should read as a continuous winding road across the tile, and a donkey should follow that same path without a visible kink, teleport or mismatch at the tile centre or border.

The current reciprocal-edge test proves graph consistency only. It does not prove the intended road geometry or vehicle/road visual alignment.

### 3. Transporter scale needs a deliberate visual comparison

The technical proposal gives an initial target of approximately 6×6 or 8×8 pixels for the donkey. The current Canvas drawing uses multiple shapes spanning a noticeably larger footprint. That may still look good, but it should not be accepted by assumption.

Capture the donkey at close, normal and overview zoom. Evaluate whether it feels like a tiny detail in a miniature landscape, whether it remains recognisable, and whether it dominates the roads or terrain. Do not enlarge it simply to make clicking easier; hit-testing and visual size are separate concerns.

### 4. The prototype is broader than the central loop requires

The current implementation includes Runner, Donkey, Horse and Horse & Cart, stations, player and civilisation technology trees, city construction, settlement founding and multiple economic mechanics.

These systems may eventually belong in the game. Their presence is not itself wrong, but they create a risk: a broad simulation can appear complete while the central experience — designing a road, assigning an individual donkey, watching it collect and deliver cargo, and receiving payment — remains insufficiently validated.

For the next increments, prioritise the road-and-donkey loop. Do not add more vehicle types, technology, industries or civilisation mechanics until the current loop is demonstrably correct and enjoyable.

### 5. Provisional design values have become implementation rules

The design outlines explicitly label a number of economic values and thresholds as illustrative or unresolved. The implementation nevertheless contains concrete cargo prices, city wealth rates, population thresholds, research costs, vehicle costs and other balance values.

Keep these values configurable and clearly labelled as prototype assumptions. Do not describe them as settled design decisions. Do not rebalance them merely because the current scenario tests expect the existing values.

The two-month-per-surplus-year food-resilience direction is established in the design notes, but its exact partial-shortage and decay behaviour remains open.

### 6. Test coverage is useful but not yet sufficient for design validation

The existing five scenario tests are valuable. They mostly test aggregate outcomes and invariants. They do not yet prove several player-visible behaviours:

- a two-connection road visually joins its selected entry and exit;
- a multi-hex road is visually continuous across tile borders and elevation changes;
- a donkey follows the exact rendered road path;
- an individual donkey can be selected and its own order inspected or changed;
- multiple donkeys can operate independently without sharing state or cargo;
- a completed delivery produces exactly one payment and one city contribution;
- an unreachable order fails clearly and does not silently deliver;
- the same seeded scenario produces the same simulation outcomes.

Add focused tests at the level of each increment rather than relying only on long multi-year scenario totals.

## Priority order

1. Establish a baseline audit and evidence package.
2. Validate and correct per-hex road geometry and junction appearance.
3. Make the road-building interaction and preview communicate the intended entry/exit design.
4. Validate the tiny donkey's scale and ensure its movement follows the rendered path.
5. Test individual orders and multiple independent donkeys.
6. Revisit city/economy mechanics while preserving the distinction between established decisions and provisional assumptions.
7. Establish a repeatable evidence and regression process for every subsequent increment.

## Review discipline

A feature is not accepted because it compiles, looks plausible in one screenshot, or passes a broad scenario test. It must satisfy the stated player experience and have evidence that can be independently checked.

Every implementation prompt should be completed separately. Devin must not roll into the next stage automatically. Each stage must include:
- exact files changed;
- commands run and their actual results;
- focused automated tests;
- screenshots or a short recording for visual behaviour;
- known limitations and unresolved assumptions;
- a concise explanation of how the result matches the game design, including any deviation.

The reviewer should be able to reject an increment without losing the work already accepted.
