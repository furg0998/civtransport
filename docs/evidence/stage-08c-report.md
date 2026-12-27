# 08c — Settlers and independent city founding

Date: 2026-12-27. Code [9c8546f](https://github.com/furg0998/civtransport/commit/9c8546f3c862a2a4878e32d27d092edded3f71f55b1c63a979d82e2f0dd8bfeb), PR [#20](https://github.com/furg0998/civtransport/pull/20). Combined increment with owner authorization; no merge.

## Decisions
Normal play disables legacy instant sixteen-person founding. Historical economics tests retain that behaviour only under explicit `legacySettlement:true` QA option, recorded as legacy-created population. Existing 48-population/85-wealth/settler-progress gates, maximum five cities and 5–9 hex nearest-city spacing preserved. Ten residents commit once, at least 30 remain, supply sufficient after departure or resilience >=2; one active settler per home. Candidate must be observed dry plains with observed freshwater within two hexes, known legal route, empty and outside city territory, non-project/non-conflicting reservation. Target scoring keeps existing resource/fertility/water signals and mildly penalizes long travel. Other reservation centres must be at least five hexes away. 

Charge 65 city wealth once at departure (no player money). Cancel releases reservation immediately, but refunds the 65 and restores ten only upon physical home arrival. An interrupted crossing remains stranded until feasible, rather than teleporting. New city starts at 10 residents, wealth 30, food from current house/tech formula, mail production 0.6/mo, starter house if a legal observed unreserved neighbour exists. Retain original new-city starter mail stock and initial resilience. No player founding controls. Retain legacy historical test comparator; not a production switch.

| Criterion | Result | Evidence |
|---|---|---|
| Visible departure, exact ten, arrival creates ten; no duplicate | PASS | Focused strip test checks no child at dispatch, reservation and population, then child starts at ten; current city/growth ledger reconciles. |
| Reject gates, illegal land, conflict | PASS core; some cases source checked | Focused insufficient wealth/residents and unreachable freshwater tests; two-city competition one reservation; known freshwater and spacing checked at dispatch and arrival. Unknown and sea-only rules inherited from 08a/07a. |
| Abort, reserve release, physical return, once-only refund | PASS | Occupied target fixture: active traveller, cancel event, no refund before reaching home, exactly one return/refund after; 08b obstruction/recovery test. |
| Child food, housing, mail, independent delivery | PASS | New child demand = 3.6, mail = 0.6/month, legal starter house where available. Generated seed 42 accelerated full-reveal test fixture: real child at (3,4), road → barge → road delivery, 430 units delivered to new city, 43 completed deliveries, barge credited $602. |
| Concurrent scout and settler | PASS | Same seed normal fog test with both independent groups visible; population reconciles. [Settler capture](stage-08d/settler-in-transit.jpg), [new settlement](stage-08d/new-settlement.jpg). |

`npm run verify` exit 0: 201 tests, typecheck/build. `npm run test:regression` exit 0: 69 tests. [Full audit](stage-08d/audit.json.gz), [CSV](stage-08d/summary.csv), [renderer](stage-08d/renderer-trace.json). Native Canvas2D actual renderer captures; browser DOM, mobile, interactive pan/zoom NOT TESTED. No claim that owner has accepted the provisional gate or art.

Owner checklist: inspect green/ochre settler group and home population, watch settlement appear only after arrival, verify child can receive food/wood/stone; test route obstruction and site occupation, verify no inappropriate city or company cash changes.
