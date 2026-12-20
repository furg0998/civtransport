# Prompt 02 — Road-Building Interaction and Preview

## Objective

Make the player's road-building actions clearly communicate which hex sides are being connected, what the resulting route will look like, and what it will cost.

This follows acceptance of Prompt 01. Do not change the underlying road geometry in this increment unless a defect blocks the interaction.

## Read first

Read the design outlines, technical proposal, and accepted Prompt 01 report.

## Required player experience

- Road construction is instantaneous and costs money only.
- The player plans a path by choosing adjacent hexes. For each intermediate hex, the incoming and outgoing sides define the road passing through it.
- The player must be able to see the entry and exit sides that the path will connect.
- The preview must show the actual terrain-shaped road geometry, not merely a straight line between tile centres.
- The player can see the cost before committing.
- Confirming construction immediately changes the road network and its visual appearance.
- Cancelling must not spend money or leave partial road connections.

If the current interaction does not provide a clear way to express this, implement the smallest interaction change that does. Do not invent a different road-planning model.

## Bounded implementation

1. Add a clear preview for the active road path, including the entry and exit edges of the current hex.
2. Show the total or incremental cost clearly and ensure it matches the amount actually deducted.
3. Make invalid moves, disconnected selections and insufficient funds visually obvious.
4. Support completing or cancelling a route without leaving unintended partial connections.
5. Keep public roads and player roads distinguishable if both are present.
6. Add interaction tests for successful construction, cancellation, insufficient funds and repeated/duplicate connections.

Do not add road upgrades, new infrastructure types, construction timers or city-controlled road tools.

## Acceptance criteria

- [ ] A player can understand which two sides a road passes through in every selected intermediate hex.
- [ ] The preview matches the final rendered road geometry.
- [ ] The displayed cost matches the actual money deduction.
- [ ] Construction is immediate after confirmation.
- [ ] Cancelling leaves both money and road connectivity unchanged.
- [ ] Insufficient funds cannot create a partial road.
- [ ] Existing connections are not charged for a second time.
- [ ] The road network remains reciprocal across all affected hex boundaries.

## Evidence required

Record a short interaction sequence showing:
1. selecting a start;
2. extending a route through at least three hexes including a mountain;
3. previewing the cost and path;
4. confirming construction;
5. cancelling a second route;
6. attempting a route without sufficient funds.

Provide before/after screenshots and focused automated test results.

## Completion report

Create \`docs/evidence/stage-02-report.md\`. Do not begin Prompt 03.
