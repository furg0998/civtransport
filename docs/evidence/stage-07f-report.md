# Stage 07f — Multi-stop orders and multimodal transfers

**Implementation commit:** `ad4071a3a5ffa3f10abd621656b3ed21f45da593ff89fa51d2a4fa67b50d6690`. The integrated branch contains subsequent corrections and verification.

**Branch:** `feature/prompt-07-waterways` (owner requested all 07a–07g on one branch in sequence). The seven implementation commits are ordered; the final regression/evidence commit follows them. No merge or 08 work.

**Shared validation:** final `npm run verify` (typecheck, full npm test, production Vite build) and `npm run test:regression` are recorded in [verification summary](stage-07/verification.md). The focused `packages/sim/tests/waterways.test.ts` exercises all 07 stages. Legacy land tests explicitly request `geography: 'legacy'` without changing their expected outcomes. The actual browser attempt failed before launch: Playwright's /usr/bin/chromium wrapper could not find /usr/lib/chromium/chromium. No production browser screenshots, device interactions, consecutive runtime frames or 10-second FPS result are claimed. The 00b benchmark caveat and mean ≤25 ms / p95 ≤33.3 ms overview target remain outstanding.

**Review:** implementation is proposed for owner/integration review, not accepted or visually verified. Candidate numbers are experiments, not permanent balance.

## Understanding and choices

Ordered wharf stops have independent load/unload filters, repeat, explicit Mail final City Hall, and no simultaneous load/unload of same cargo at a stop. Real road feeder→wharf→barge→wharf→road final city delivers via accepted per-lot payment. Direct Mail unchanged; relay Mail genuine source and city identity, original pickup and finalCity preserved on splits. No ordinary station Mail.

## Acceptance matrix

1. **PASS:** three-stop route collects two resource types and Mail, physically moves and stages, retains independent stop/edge state; partial full-storage retry. Exhaustive repeat/reassignment cases not tested.
2. **PASS:** end-to-end road→wharf A / wharf B → barge → wharf C → road→city; three final deliveries only, food 10/wood 6/mail 4; zero intermediate payment. Distinct cargo lot snapshots in executable fixture.
3. **PASS (simulation):** original-source/pickup provenance and final delivery history, cash reconciles in 120-month scenario. Whole-network cash vs vehicle revenue separated. Full at-each-stop trace not exported independently.
4. **PASS:** genuine Mail with explicit intended recipient, wrong or forged final-city lot assignments rejected, direct source/destination regressions pass. Exhaustive wrong-city reassignment/legacy-save Mail fixtures not tested.
5. **NOT TESTED:** actual desktop/touch multi-stop editor, next-stop clarity and interactions; legacy road UI regression tests pass.

## Changes and evidence

Sim: engine.ts/types.ts and focused tests; web appController.ts/styles.css. Per-stop editor allows choosing wharves on map, filtering cargoes, final Mail city and removing last stop.

## Owner playtest

Create A→B→C, load wood at A and stone at B, unload both at C. Confirm road cargo pickup preserves start time and no early pay; test Mail intended for a specific other City Hall.
