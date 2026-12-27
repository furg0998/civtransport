# Stage 07e — Barge purchase, movement and mixed cargo

**Implementation commit:** `bd2b16752bbcbf3f27c1ec554eec222cc24935a3dd36aaf01133df72f731a7e0`. The integrated branch contains subsequent corrections and verification.

**Branch:** `feature/prompt-07-waterways` (owner requested all 07a–07g on one branch in sequence). The seven implementation commits are ordered; the final regression/evidence commit follows them. No merge or 08 work.

**Shared validation:** final `npm run verify` (typecheck, full npm test, production Vite build) and `npm run test:regression` are recorded in [verification summary](stage-07/verification.md). The focused `packages/sim/tests/waterways.test.ts` exercises all 07 stages. Legacy land tests explicitly request `geography: 'legacy'` without changing their expected outcomes. The actual browser attempt failed before launch: Playwright's /usr/bin/chromium wrapper could not find /usr/lib/chromium/chromium. No production browser screenshots, device interactions, consecutive runtime frames or 10-second FPS result are claimed. The 00b benchmark caveat and mean ≤25 ms / p95 ≤33.3 ms overview target remain outstanding.

**Review:** implementation is proposed for owner/integration review, not accepted or visually verified. Candidate numbers are experiments, not permanent balance.

## Understanding and choices

River barge $500, $5/month upkeep, 60 nominal units / 200 weight, base 1.05 unscaled hex/s (× existing .30 global throttle = .315 neutral). Water-only vehicle uses shared fleet and operating ledger with no biological fatigue. Loads in selected filter order, FIFO within type, never separate capacity per type; explicit unload to wharf. Original small wooden hull/wake drawn directionally with existing vehicle selection.

## Acceptance matrix

1. **PASS:** purchases only at eligible wharf, assigned repeat/one-trip water route; actual mixed transport and directional speed tests, no fatigue. Reassign edge preservation logic implemented but barge-specific runtime reassign test **NOT TESTED**.
2. **PASS:** aggregate capacity fixtures for 20+20+20 mixed, 50 stone and integer extra capacity.
3. **PASS:** two and three resource types physically move aboard, 120 total wharf storage and partial unload/retry, no payout while staging.
4. **PASS:** actual downstream/upstream motion, calm path cost, upkeep included in ledger; no water-to-road movement. Bridge passage follows independent graph. Separate exact bridge/water runtime screenshot not tested.
5. **PASS:** legacy five-class access, stamina, operating costs, independent orders and regular Mail tests.
6. **NOT TESTED:** contextual purchase/fleet/orders and sprite visibility close/normal/overview and touch selection; implementation and build present.

## Changes and evidence

Sim config/types/capacity/engine/pathfinding; web sprites/tileSystem/transportArt/canvasRenderer/appController/vehicleDetails/economicsDialog. Focused simulation tests in waterways.test.ts.

## Owner playtest

Buy the barge at wharf; try 20 food/20 wood/20 stone, watch load/weight and upstream/return, verify no gold payment on unloading at wharf.
