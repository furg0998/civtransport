# Stage 07c — Water connectivity, currents and animation

**Implementation commit:** `073fa3e445f9f37d14b40233e3237c3737256c6f3cdb194e70bf70c45e906f8b`. The integrated branch contains subsequent corrections and verification.

**Branch:** `feature/prompt-07-waterways` (owner requested all 07a–07g on one branch in sequence). The seven implementation commits are ordered; the final regression/evidence commit follows them. No merge or 08 work.

**Shared validation:** final `npm run verify` (typecheck, full npm test, production Vite build) and `npm run test:regression` are recorded in [verification summary](stage-07/verification.md). The focused `packages/sim/tests/waterways.test.ts` exercises all 07 stages. Legacy land tests explicitly request `geography: 'legacy'` without changing their expected outcomes. The actual browser attempt failed before launch: Playwright's /usr/bin/chromium wrapper could not find /usr/lib/chromium/chromium. No production browser screenshots, device interactions, consecutive runtime frames or 10-second FPS result are claimed. The 00b benchmark caveat and mean ≤25 ms / p95 ≤33.3 ms overview target remain outstanding.

**Review:** implementation is proposed for owner/integration review, not accepted or visually verified. Candidate numbers are experiments, not permanent balance.

## Understanding and choices

Separate directed graph uses reciprocal wet masks, with time-optimal Dijkstra (zero-heuristic A*) and immutable generated topology; cached route by endpoints and speed, explicit invalidation API for future map imports. No sea travel. Shared multipliers 1.2 downstream, .8 upstream, 1.0 calm. Quantized animated ripple highlights follow incoming and outgoing arms.

## Acceptance matrix

1. **PASS:** known edges yield time ratios 1/1.2 and 1/.8, adjacent lake edge time 1; actual barge fixed-step peak speed sampled both directions.
2. **PASS (focused):** dry land is rejected, explicit graph only connects reciprocal ports, water travel does not inspect roads. Independent shortest-path implementation comparison and exhaustive confluence/disconnection fixtures **NOT TESTED**.
3. **PASS (code/fixture):** cache on route request; no route search in movement ticks; legacy road tests pass. Topology edits require explicit `invalidateWaterRoutes()` (no player water-topology editing now).
4. **NOT TESTED:** consecutive running visual captures; animation implemented but unverified.
5. **NOT TESTED:** stipulated overview benchmark and pan/zoom.

## Changes and evidence

Sim: waterRoutes.ts; web waterArt.ts/canvasRenderer.ts; focused tests. Candidate barge base speed chosen in 07e.

## Owner playtest

Zoom to two branches and follow ripples toward their junction/outlet; confirm boat does not use land/sea or get stopped by a bridge.
