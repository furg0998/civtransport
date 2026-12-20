# Prompt 01 — Per-Hex Road Geometry and Continuity

## Objective

Make the road representation express the intended game: a road enters a hex through one side and exits through another, following a terrain-shaped path within that hex. The path should read as one continuous road across a sequence of hexes.

This increment is about road geometry and vehicle-path data only. Do not redesign the whole road-building UI yet.

## Read first

Read the four files in \`outlines/\`, \`sources/05_technical_architecture_and_visual_implementation.md\`, and the Prompt 00 audit report.

## Design constraints

- Logical road connectivity remains separate from visual road geometry.
- A two-connection hex must visually connect its two active sides as one continuous path. It must not look like two unrelated roads that both terminate at a central dot.
- Terrain influences the path: plains relatively straight; forests weaving; hills curving; mountains winding around slopes; river crossings using a bridge.
- The road must meet the corresponding road in the adjacent hex at the shared boundary without a gap or obvious kink.
- Junctions with three or more connections must remain traversable and visually understandable. Do not invent turn restrictions or one-way rules.
- Road construction remains instantaneous and player-funded.
- Preserve the existing logical graph and reciprocal edge invariant unless the audit demonstrates a concrete defect.

## Bounded implementation

1. Define the visual path for a hex from its active entry/exit sides.
2. For exactly two active connections, render a single continuous path between those two sides, with terrain-appropriate curvature.
3. For three or more connections, render a clear junction connecting all active sides. Avoid drawing an ambiguous collection of disconnected spokes.
4. Ensure the vehicle's world-position sampling uses the same road geometry, not a separately approximated curve.
5. Handle elevation differences at hex boundaries consistently.
6. Add focused automated tests for path endpoints, boundary continuity, determinism and junction connectivity. Keep rendering-specific geometry testable without a browser where practical.

Do not add new terrain types, road surfaces, transport types, economy rules or technologies.

## Acceptance criteria

- [ ] A plains hex with two opposite connections has one continuous, relatively straight road.
- [ ] A mountain hex with two connections has a visibly winding road between those sides.
- [ ] A forest and hill hex each show a distinct terrain-influenced path.
- [ ] A three-way and six-way junction connect all active edges.
- [ ] Two adjacent hexes meet at the exact same shared boundary point.
- [ ] A donkey traversing a multi-hex route follows the rendered path through each tile and across each boundary.
- [ ] Repeated generation with the same tile data produces identical road geometry.
- [ ] Existing reciprocal-edge and pathfinding tests still pass.
- [ ] No unrelated game features or balance values changed.

## Evidence required

Capture a small test map containing:
- one plains two-port road;
- one forest two-port road;
- one hill two-port road;
- one mountain two-port road;
- one three-way junction;
- one six-way junction;
- at least one route crossing an elevation change with a donkey on it.

Include close-up screenshots and a short route traversal recording if possible. Include an annotated explanation of which two edges each road connects.

## Completion report

Create \`docs/evidence/stage-01-report.md\` using the required format in \`docs/prompts/README.md\`.

If the existing representation cannot support this without a significant data-model change, stop and explain the smallest viable design options before implementing a speculative redesign.

Do not begin Prompt 02.
