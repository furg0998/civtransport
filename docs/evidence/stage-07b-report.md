# Stage 07b — Freshwater settlements and bridge legality

**Implementation commit:** `c13876917713230c31dbf745b8752f41d900ecf6217e66db993f867b1ada4c1f`. The integrated branch contains subsequent corrections and verification.

**Branch:** `feature/prompt-07-waterways` (owner requested all 07a–07g on one branch in sequence). The seven implementation commits are ordered; the final regression/evidence commit follows them. No merge or 08 work.

**Shared validation:** final `npm run verify` (typecheck, full npm test, production Vite build) and `npm run test:regression` are recorded in [verification summary](stage-07/verification.md). The focused `packages/sim/tests/waterways.test.ts` exercises all 07 stages. Legacy land tests explicitly request `geography: 'legacy'` without changing their expected outcomes. The actual browser attempt failed before launch: Playwright's /usr/bin/chromium wrapper could not find /usr/lib/chromium/chromium. No production browser screenshots, device interactions, consecutive runtime frames or 10-second FPS result are claimed. The 00b benchmark caveat and mean ≤25 ms / p95 ≤33.3 ms overview target remain outstanding.

**Review:** implementation is proposed for owner/integration review, not accepted or visually verified. Candidate numbers are experiments, not permanent balance.

## Understanding and choices

Freshwater predicate applies to new default-world settlements, preserving spacing/territory/reservation rules. Two-arm channels split their nonwet edges into two connected cyclic bank sectors; opposite-sector crossings are allowed, not just diametrically opposite edges. Conservative first release rejects crossing source/confluence hexes. Drafts may show a partial crossing but cannot be purchased or traversed until complete. Old fixtures run explicitly in legacy mode; there is no save import UI or retroactive refund/migration policy.

## Acceptance matrix

1. **PASS (simulation):** freshwater proximity checked for the capital, 120-month traces and actual city founding with forced growth preconditions; legacy settlement tests preserved. Sea-only/foreign and spacing fixture coverage is not exhaustive.
2. **PASS:** all six rotations of straight and bent channels test distinct banks, same bank, wet entry and incomplete paths. Full water and confluence excluded.
3. **PASS:** incomplete direct segment cannot commit; complete crossing preview and purchase debit once, reverse route works. Existing road planner transaction tests pass.
4. **PARTIAL / NOT TESTED:** legacy QA maps are versioned explicitly; no save importer exists, so legacy invalid purchased infrastructure migration not exercised. Default new maps enforce the strict rules, including upgrades. Public-road choices respect shared legality; old public road regressions pass.
5. **NOT TESTED:** actual desktop/touch previews; land/Ox tests passed.

## Changes and evidence

Sim: terrainAccess.ts, pathfinding.ts, engine.ts, waterways.test.ts. Shared bank mask authority; final crossing rules checked before purchase. No advanced lake bridge tech.

## Owner playtest

Draft from one dry bank via a river tile; verify confirm stays disabled until another legal bank is selected. Try same-bank, channel-following, adjacent full water, and ox restrictions.
