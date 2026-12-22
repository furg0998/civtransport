# Prompt 03 — Donkey Scale and Road-Following Fidelity

## Objective

Make the donkey feel like a tiny living detail in the illustrated landscape, and prove that it follows the actual rendered road.

The donkey is the initial vehicle and the visual centrepiece of the early transport experience.

## Read first

Read the design outlines, technical proposal, and accepted Prompt 01/02 reports. Also read the current transporter and cargo definitions in `packages/sim/src/config.ts`, `packages/sim/src/types.ts`, and the visual implementation notes in `docs/03-art-style-and-animation.md`.

## Design constraints

- The technical proposal's initial target is approximately 6×6 or 8×8 pixels. Treat this as a target to evaluate, not an excuse to make the donkey unreadable.
- The donkey should be small relative to a hex, road and terrain features.
- The visual scale must be evaluated at close, normal and overview zoom.
- Clicking/selection hit bounds must be independent of the visible sprite dimensions.
- The donkey must follow the same road geometry that the renderer displays.
- Movement should not cut corners, travel through terrain features, jump at tile boundaries or visibly kink at the centre of a two-port hex.
- Keep the current simulation movement state authoritative; do not make the sprite's animation determine simulation position.
- **Preserve all existing transporter and cargo types** (currently Runner, Donkey, Horse, Horse & Cart, Ox & Cart; Food, Wood, Stone and Mail). This prompt is limited to donkey scale/path fidelity; do not remove, rename or regress the other classes or their access rules.

## Bounded implementation

1. Measure the current donkey's rendered pixel bounds at the three requested zoom levels.
2. Adjust the visible sprite footprint towards the documented target while retaining a recognisable donkey silhouette.
3. Keep a separate, usable hit area for selection.
4. Align sprite orientation with travel direction.
5. Sample movement along the shared road path geometry from Prompt 01.
6. Add deterministic geometry tests for representative positions along a route, including a mountain and elevation transition.

Do not add new animation effects, new animals, wagons, vehicle classes or visual decoration unrelated to donkey legibility and path following.

## Acceptance criteria

- [ ] Actual sprite pixel bounds are reported at close, normal and overview zoom.
- [ ] The donkey reads as small relative to the landscape and road.
- [ ] It remains identifiable as a donkey at the intended gameplay zoom.
- [ ] Selection remains practical without enlarging the visible sprite.
- [ ] Sprite position follows the road path at multiple points within a hex.
- [ ] Movement is continuous across adjacent hex boundaries and elevation changes.
- [ ] The simulation position remains independent of renderer frame rate.
- [ ] Existing transporter classes, cargo presentations and vehicle-specific road restrictions remain intact.
- [ ] Existing transport and rendering behaviour has no unrelated regressions.

If the 6×6/8×8 target makes the donkey unrecognisable, show the evidence and recommend the smallest acceptable footprint. Do not silently choose a much larger size.

## Evidence required

Capture the same donkey at close, normal and overview zoom. Include a short traversal on a winding mountain road and across a boundary with different elevations. Provide a pixel measurement or overlay for the sprite bounds.

## Completion report

Create `docs/evidence/stage-03-report.md`. Do not begin Prompt 04.
