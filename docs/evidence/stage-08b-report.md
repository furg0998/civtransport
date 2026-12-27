# 08b — Autonomous adventurers and expedition endurance

Date: 2026-12-27. Implementation [9c8546f](https://github.com/furg0998/civtransport/commit/9c8546f3c862a2a4878e32d27d092edded3f71f55b1c63a979d82e2f0dd8bfeb), PR [#20](https://github.com/furg0998/civtransport/pull/20). Owner explicitly requested combining 08b–08d after 08a; no merge.

## Behaviour and provisional choices
- City-owned groups commit five residents once, minimum 18 remaining, wealth 25, resilience 1, positive/sufficient post-departure food, one group per city and eight-month attempt cooldown. 26 endurance, 0.55 hex/sec, observation radius one. The shared knowledge map is updated at tile arrival, not from a planned path. Full-reveal debug maps do not dispatch scouts.
- Known-only shortest-cost routes. Authored mountain port pairs and bank/bridge legality govern movement. Costs are symmetric half-tile segments so plains-to-plains costs 1, forest-to-forest 1.5, hills 2, mountain 3, marsh 2; compatible reciprocal cobble/dirt/trail edges cost .4/.5/.7 (bridge .5). Mixed terrain uses the mean. Only actual accepted fractional movement debits endurance; each next edge requires a reachable known return path and reserved cost from that edge's destination. A changed/blocked edge preserves progress; retry at 12-second intervals, no instant return or death. The movement cost at edge entry is locked for that edge.
- Deterministic outward frontier scoring from known dry endpoints; road savings compete with reach/novelty, no hidden industry target. Failed dispatch searches are throttled. Civilization population ledger includes births/deaths; travellers excluded from residential food/mail/wealth calculations until return. Display separate city-owned group count and status. Blue pennant vs ochre/green settlers, original tiny procedural pixel art, no company action buttons.

## Acceptance
| Criterion | Result | Evidence |
|---|---|---|
| Gate, cap, exact five and once-only restore, resident + traveller reconciliation | PASS | `expeditions.test.ts` controlled strip, repeat ticks, 120-month monthly reconciliations; 145 returns out of 146 departures across all scenarios, one outbound at cutoff, no stranded groups. |
| Road preference, reach, legal offroad/water | PASS controlled; variable natural maps | Aligned-road strip test reaches further than off-road; open water blocked, known route only. Actual natural roads increase discovery in 4/5 seeds, reduce by one tile in fifth. |
| Fractional debit/return reserve/blocked recovery | PASS | Tests compare each advance's cost + reserve against endurance, preserve mid-edge position/progress after blocking, restore legal route; no exhausted or negative group. |
| Physical discovery, no hidden routing, throttle | PASS | Observation event tile IDs within radius of actual position; advance trace contains only known endpoints; 120-month repeat seed deterministic. |
| Pixel sprite, status, inspect | PASS renderer/model; NOT TESTED actual DOM/mobile | [Adventurer capture](stage-08d/adventurer-in-transit.jpg), [renderer trace](stage-08d/renderer-trace.json). Actual native Canvas2D hit-test confirmed; menu code updates without replacing DOM on each update, browser unavailable. |

## Tests/evidence
`npm run verify` exit 0 (136 sim + 65 web = 201 tests, typecheck/build); `npm run test:regression` exit 0 (34 sim + 35 web = 69). Focused 8 expedition/map tests. Machine-readable [full compressed audit](stage-08d/audit.json.gz) includes departure, advance (reserve/cost), return, observation, founding/cancel events plus monthly snapshots. [CSV](stage-08d/summary.csv). Native benchmark 6.71 ms mean / 12.21 ms p95 at overview, 25 transporters plus 1–2 groups, 300 frames, 1440×900/DPR1/zoom .62. Exact live browser/GPU/touch and representative owner device benchmark NOT TESTED. See [08d](stage-08d-report.md).

Owner playtest: inspect blue party, see group leave and population decrease, discover tiles at arrival, select party during movement, watch home return; compare road investment toward a fog boundary. Verify appearance and touch-target priority.
