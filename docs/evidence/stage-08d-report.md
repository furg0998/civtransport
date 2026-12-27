# 08d — Integrated exploration, founding, and map-quality validation

Date: 2026-12-27. Tested code [9c8546f](https://github.com/furg0998/civtransport/commit/9c8546f3c862a2a4878e32d27d092edded3f71f55b1c63a979d82e2f0dd8bfeb). PR [#20](https://github.com/furg0998/civtransport/pull/20), unmerged. Previous stages [08b](stage-08b-report.md) and [08c](stage-08c-report.md).

## Methods and results

15 normal-fog simulations, seeds 40–44, 120 months each (1,800 months), 91 initially known out of 721 tiles. Equivalent **$2,500** test capital for all three scenarios (not actual $420 gameplay starting money). Baseline no player action; aligned roads only build one known route near the radius-five frontier; supplied multimodal builds one road/barge/road food relay plus wood/stone feeder orders where feasible. Same seed 42 roads repeated with equal JSON results. Monthly residents + travellers, births/deaths, cash, backed lots, delivered units/payment credits, valid road masks and fresh-water sites checked. No forced player city orders. The 20-seed map test is separate; coast/inland mixed in unit tests, inland compare in recorded audit.

| seed | baseline known | roads known | supplied known | supplied cities | deliveries | final cash |
|---:|---:|---:|---:|---:|---:|---:|
| 40 | 165 | 171 | 212 | 3 | 149 | 1796 |
| 41 | 166 | 184 | 192 | 3 | 141 | 1672 |
| 42 | 220 | 236 | 318 | 2 | 265 | 3349 |
| 43 | 152 | 154 | 254 | 4 | 143 | 1694 |
| 44 | 188 | 187 | 159 | 1 | 143 | 1734 |

**Map generation defect fixed:** v1 left the visible starter quarry cut off on 16/20 inland seeds (30–49); new hydrology protects only the two short starter approach hexes (2,-1) and (-1,-2). Convert otherwise unusable mountain/marsh on those approaches to local hills/forest. No automatic roads or bridges; player still pays to construct them. All 20 now have viable known bridge-free routes to all three starter producers and a fresh-water capital, with branching rivers and lakes maintained. Old hydrology explicitly retained as `geography:'waterways-v1'` QA/version selection; original legacy geography still available. 45–56 river hexes after fix vs 43–52 before. This is targeted, not a new procedural terrain algorithm.

**Balance remains unresolved.** None of the baseline/road-only cities expand to a second city in ten years (all end about 37.5 residents; founding gate is 48). Four of five supplied runs found settlements; seed 44 still does not. Four supplied networks end below $2,500 and only seed 42 repays investment in 120 months; barges earn credit ($92–717) but this does not certify each route profitable. Four road scenarios improve discovery; seed 44 loses one tile. Natural exploration can stall near river branches/rough terrain without bridges/food; this is a reason to assess connected land regions, actual attainable route profits and bridge crossings in the next map-generation pass, not lower gates arbitrarily. An accelerated seed-42 full-reveal QA case actually establishes a child at (3,4) and delivers 430 food units (43 completed final deliveries, $602 in barge credit) to it via two wharves and a seven-node water route. That proves mechanic viability but not affordability from $420 or optimal routes.

| acceptance | status | evidence |
|---|---|---|
| >=5 seeds, 120 paired months, deterministic, population and cash | PASS | [summary CSV](stage-08d/summary.csv), [full gzip JSON](stage-08d/audit.json.gz), [comparative map](stage-08d/discovery-comparison.png). Population and cash tolerance 1e-6/1e-5; all 15 scenarios reconciled monthly. 146 scouts depart, 145 return, one active; eight settlers found, zero stranded/cancel in natural runs (cancellation covered by unit test). Lots checked for backed holder units, unique active IDs and exact final-credit allocation; not a global producer-stock mass balance across capped production. |
| roads enhance reach, water-linked founding/delivery | PASS controlled; FAIL design goal of self-sufficient founding over tested period | Strip test/seed table and accelerated actual generated geography case. No baseline founding; proof of subsequent water-linked child delivery in full-reveal QA. |
| fresh-water settlements, no hidden shortcuts or illegal bridges, no negatives, deterministic lifecycle, regression | PASS automated | Tests plus invariants. |
| starter opportunities, economic viability | PASS corrected starter access; FAIL consistent profitability/independent founding | [Map audit](stage-08d/map-quality.json); [before-fix CSV](stage-08d/summary-waterways-v1.csv). All 20 corrected seeds have three legal trails. Funded relay viability not guaranteed. |
| exact 00b numerical overview target | PASS native Canvas2D; NOT TESTED actual browser/target hardware | 721 tiles, 1440×900 DPR1 .62, 25 running transports and 1–2 actual autonomous groups, 10 seconds, 300 frames, mean 6.71 ms, p95 12.21 ms (limits 25/33.3 ms). [Trace](stage-08d/renderer-trace.json), [overview](stage-08d/overview-with-parties.jpg). Browser/mobile/interactive pan/zoom not exercised, original caveat retained. |

## Verification/reproduction

- `npm run verify` exit 0: 136 sim + 65 web = 201 tests, typecheck + production build. `npm run test:regression` exit 0: 34 sim + 35 web = 69 tests.
- `node scripts/stage08-audit.mjs` exit 0 after build; includes deterministic repeat, full compressed trace, monthly/year-end metrics and rendered diagnostic SVG. PNG derived from its SVG with native Canvas2D. Full audit traces contain only QA/internal model state, not player-facing UI.
- `CANVAS_MODULE=<native canvas module path> node artwork/00b/canvas_smoke_stage08.mjs` exit 0. [Adventurer](stage-08d/adventurer-in-transit.jpg), [settler](stage-08d/settler-in-transit.jpg), [new city](stage-08d/new-settlement.jpg). Actual renderer screenshots, not live browser.
- Keep earlier real browser/mobile/target GPU and exact estimator reconciliation limitations. No claim of owner playtest or enjoyment.

## Recommended next map-generation work / owner checklist

1. Generate and compare 50–100 seeds for meaningful terrain/water topology, land regions, bridge opportunities, freshwater candidate density, industry diversity and route costs within the known radius. Protect viable starting opportunities, not a rigid optimal route; preserve strategic river barriers.
2. Compare natural routes that pay from the actual $420 bank to first wharf/barge unlock/investment. Use return on capital by vehicle and delivered food reliability rather than simply higher loads. Reject unprofitable initial networks as a balance criterion, not by forcing identical seeded economies.
3. Examine why exploration stalls at around 20–33% of 721 on road-only/no-road maps and why no autonomous city reaches founding threshold in these 10-year runs. Consider provisional food/settlement gates only after playtesting; preserve meaningful player contribution and autonomous behaviour.
4. Start a new game and test three contrasting seeds, build near/far road routes, observe scouts and settlers, test a bridge and wharf relay, verify cash and visible cargo. Compare at least one multi-hour normal play session before 09 industry design. Verify appearance, tooltip and tap selection on mobile, and GPU pan/zoom.
