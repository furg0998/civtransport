# Stage 07g — Loading policy and waterway economics

> Original implementation evidence below. Owner playtest on 2026-12-27 revised cargo ageing and revenue attribution, and increased barge speed. See [updated checks and comparison](stage-07/owner-feedback.md).

**Implementation commit:** `fa410d234b8b213dbc56f16adcea3bd49772cd9c0f44179961eddb015190d71b`. The integrated branch contains subsequent corrections and verification.

**Branch:** `feature/prompt-07-waterways` (owner requested all 07a–07g on one branch in sequence). The seven implementation commits are ordered; the final regression/evidence commit follows them. No merge or 08 work.

**Shared validation:** final `npm run verify` (typecheck, full npm test, production Vite build) and `npm run test:regression` are recorded in [verification summary](stage-07/verification.md). The focused `packages/sim/tests/waterways.test.ts` exercises all 07 stages. Legacy land tests explicitly request `geography: 'legacy'` without changing their expected outcomes. The actual browser attempt failed before launch: Playwright's /usr/bin/chromium wrapper could not find /usr/lib/chromium/chromium. No production browser screenshots, device interactions, consecutive runtime frames or 10-second FPS result are claimed. The 00b benchmark caveat and mean ≤25 ms / p95 ≤33.3 ms overview target remain outstanding.

**Review:** implementation is proposed for owner/integration review, not accepted or visually verified. Candidate numbers are experiments, not permanent balance.

## Understanding and choices

Shared loading policy defaults to depart with available; full is no eligible integer unit fits; percent uses limiting space/weight fraction. Default finite threshold timeout 24 simulation seconds, editable; never departs empty from a pickup (relocation/empty return and no-load stops are distinct). Mixed estimator uses same configured capacity and current multipliers, fixed-step edge time, payment, and costs; labelled hypothetical direct/feeder scenarios. Simulation is the authority, estimator intentionally not a dispatch simulator.

## Acceptance matrix

1. **PASS:** actual road full timeout and barge percent timeout, limiting-weight/full/percent/default/empty helper fixtures; partial storage block separate from loading target. Test suite preserves old default behaviour.
2. **PARTIAL / NOT TESTED:** water examples 2, 10 and 25 hexes with downstream/upstream/calm, mixed/limited stock, costs, two wharves, optional illustrative feeder capex/time/costs, negative profit/payback and actual company ledger. Exact route-specific mixed/feeder queue and per-lot timing reconciliation to rounding precision and UI interaction not demonstrated. Estimate assumes useful distance equals illustrative path length and simplified feeder operations; no road-capex or queue model in UI scenario.
3. **PARTIAL:** 120-month chosen dry-road detour vs water chain demonstrates viable niche (below); limited urgent/sparse scenario estimates may be negative. Parameters shared and no land retuning. Comprehensive sensitivity matrix and optimized road-via-bridge alternative were not run.
4. **PASS (controlled comparison):** same seed-42 initial $10,000, normal generated geography, 120 months; recorded annual food/resilience/growth, throughput, cash, infrastructure and cost ledgers. Both cash reconciliations difference $0. Partial lot inventory logged; complete production-to-stock conservation across every world producer not demonstrated.
5. **NOT TESTED:** 25-active mixed-fleet 1440×900 DPR1 zoom .62 live 10-second benchmark + pan/zoom/mobile; browser unavailable.

## Changes and evidence

Sim: loadingPolicy.ts/profitability.ts/types.ts/engine.ts and shared tests. Web: contextual controls and economics dialog. [Machine-readable 120-month trace and estimate table](stage-07/economy-trace.json); replay with `node docs/evidence/stage-07/trace.mjs` after build. Seed-42 selected route: producer (-5,0), wharves (-5,-1) and (-1,1), capital (0,0), direct dry road 42 edges with no bridge versus 2 feeder road edges + directed water leg. Road: 140 wood, $206 revenue, $264 upkeep, −$58 operating profit, $8,905 cash (−$1,095 after capex). Water: 1,604 wood, $2,617 revenue, $1,128 upkeep, $1,489 operating profit, $10,303 cash (+$303). Selection deliberately favors water when dry-road detour is long; does not compare optimized legal bridge routes. Neither timeline produced new cities; forced founding/weather-free separate tests cover eligibility.

## Owner playtest

Try default/full/percentage on runner/cart/barge under limited production and full receiving wharf; inspect wait state, costs and tradeoffs. Compare short urgent Mail vs distant heavy bulk. Verify actual production screen and 30 FPS protocol before accepting performance.
