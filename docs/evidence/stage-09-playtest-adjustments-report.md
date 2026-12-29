# 09 — owner playtest adjustments (2026-12-29)

Same branch and PR #25, after the seven-step implementation. Owner requested slower people, immediate city alerts when a scout or camp is seen, units visible anywhere explored, and expensive town-hall recruitment. The following changes supersede conflicting initial 09 defaults but do not advance the roadmap.

## Changes and decisions

- `conflict.ts`: scout movement 1.6 → 0.55, infantry 1.2 → 0.40 (base speed per terrain edge cost; terrain/road access still applies). The scout is comparable to an explorer; infantry is near the civilian runner's base movement. Give slower groups enough time to scout, raid, retreat and search (270/210/90/180 seconds); retain 72s muster, 12s training and existing combat/repair rules. Early warning fires on the scout's first explored tile, independent of the scout's own discovery of a city. An explored camp is a persistent threat; the nearest discovered city gets a reported location and can proactively send its defenders. Other nearby cities can still be alerted when scouts actually find them. No hidden camp coordinates are supplied and early warning alone never starts a raid.
- `engine.ts`: observed previously explored tiles show actual scout/infantry positions independently of active observer range; crossing into unknown terrain clips the next position until explored. Camp sighting updates before training on the fixed step (up to 0.25s interval). Public `previewInfantryRecruitment` / `buildInfantry` require an explored town hall. The warning, readiness and stock/status information is available for Conflict cities even at standby.
- `conflict.ts`, `operatingCosts.ts`: $300 direct recruitment, a deliberately expensive alternative (four $75 donkeys, 71% of the $420 starting funds). Cash substitutes for the ordinary recipe procurement; only one resident is reserved, normally trained in 12 simulated seconds, and remains under city AI. Shared cap 3, minimum 18 remaining residents, live hall and affordability are enforced. No physical freight is fabricated, revenue, upkeep or combat payout created. The separate optional `paidRecruitmentSpent` counter survives saves and contributes to net cash change. Existing saves without it default to zero for accounting.
- `appController.ts`, `economicsDialog.ts`: Build Infantry action at town hall with cost and disabled reason; garrison inspector provides Open Town Hall when a defender overlaps it, so the player can access the building. Separate defence spend in Conflict financials. Peaceful retains no recruitment controls.
- `conflict.test.ts`: five focused tests for early scout sight and no premature raid, explored camp warning, real autonomous clearance and return by a paid defender, payment/ledger/population/training/save validation and constraints, and explored-terrain unit motion/visibility without hidden next coordinates. All eight earlier tests remain unchanged and pass.
- Guide and outline record owner-approved revised policies; tracker retains pending review.

## Verification

| Requirement | Result |
|---|---|
| Slower scout and infantry speed, finite travel lifetimes | PASS (simulation/config and physical clearance fixture); visual feel needs owner testing |
| Scout seen in explored area alerts immediately, no early raid or hidden camp | PASS (focused fixed-step fixture) |
| Discovering a camp triggers warning before scout departure and autonomous unit clearance | PASS (actual fixed-step reveal/build/train/clear/return fixture) |
| Visible units in explored areas outside live line of sight, hidden next tile clipped | PASS (focused query fixtures for both scouts and infantry) |
| Paid build uses common queue, cash and resident conservation; no double charge; save resume and limits | PASS (focused tests including old save) |
| Actual desktop/touch town-hall button, marker motion at real game zoom | NOT TESTED: Chromium executable unavailable (wrapper exists, binary absent); code and production build verified |
| Huge-map renderer 30 FPS | NOT TESTED; prior caveat preserved |

Executed `npm run test:sim -- tests/conflict.test.ts`: 13 tests passed. `npm run verify`: 173 simulation + 86 web = 259 tests, typecheck and production build pass (existing bundle-size warning). `npm run test:regression`: 69 tests pass. Both verification and audit use actual sim, no fake browser evidence.

## Natural scenarios

Same seed, size, and freight policy runner as original 09g audit; no direct paid recruitment in these runs (the paid alternative is independently exercised in the deterministic fixtures). Results: `docs/evidence/stage-09g/scenarios-owner-adjustments.jsonl`. Camp clearances now include pre-emptive removal before a raid begins, so clears/raids is not a win-rate denominator.

| Policy | Runs | Orders | Raids | Camps cleared | City casualties | Rebel casualties | Damage | Repairs | Blocked vehicles (end) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| peaceful | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| none | 12 | 0 | 8 | 0 | 0 | 0 | 21 | 18 | 0 |
| timely | 12 | 70 | 9 | 33 | 11 | 6 | 21 | 18 | 2 |
| delayed | 12 | 110 | 23 | 31 | 13 | 10 | 52 | 35 | 6 |

All 48 runs completed; negative tile stock: 0; maximum absolute population ledger residual: 2.27e-13. Minimum final cities: 1. Peak camps: 5. Peak combined infantry: 8. Prior timely/delayed clears were 4/1 under the earlier policies. This revision deliberately allows camp destruction before raids and does not measure paired-supplied combat win probability. Keep experimental until owner playtest.

Recommended playtest: Start Conflict, locate a scout or explore a camp, verify the alert and tasks immediately, click a discovered town hall and fund a defender ($300); allow training, observe the slower movement and autonomous raid/camp response, and verify city remains in control. Inspect a defender overlapping a hall and open the hall from its inspector. Repeat in Peaceful to confirm no purchase action. No merge or deployment authorised.
