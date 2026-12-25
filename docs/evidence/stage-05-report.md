# Stage 05 — Civilisation development and economy validation

**Branch:** chatgpt/prompt-05-civilisation-economy  
**Base:** 58e46d781b932eae40804d8ea27d0dc8ff6883acea3fafc209da8fbaaaeba3df (Prompt 04 accepted).  
**Implementation commit:** e1bb7002fdc263cd1f6a341139700e9ccbb26698a2d12a3c0b3777f43b1f62c1.
**Disposition:** ready for owner/independent review; live browser and mobile inspection not tested. No merge or Prompt 06.

## Understanding and scope

The transport business earns money through individual deliveries; city AI selects, funds and completes its own work, and develops without any player input. Food supplied from outside supplements local supply. Two months of resilience are earned per twelve positive-surplus months; exact sufficiency is not surplus. Existing rates, costs, bonuses, project priorities and settlement scoring are prototype assumptions, not approved tuning. No design outline changed, no new transport feature, tech, or city-control UI introduced.

## Implementation findings and changes

- `packages/sim/src/engine.ts`: bank resilience on strictly positive surplus, preserve it at exact sufficiency, use the configured months/year; keep existing growth/shortage rates. Recheck foreign territory at project completion; stop an invalidated project with an informational event rather than build across an existing border. New settlement centres/starting houses and expansion sites avoid reserved building sites; starter houses avoid all existing cities' territories. Only report public-road completion if the connection succeeds. Correct the misleading existing city-delivery contribution comment.
- `packages/sim/src/config.ts`: name existing workshop ratio, shortage denominator floor and full-material progress bonus; no change to those prototype numeric values.
- `packages/sim/tests/civilisation.test.ts`: fourteen focused tests, separated into established requirements and observed prototype policies; includes exact resilience tests, deterministic independent development, genuine player deliveries and project timing, all four AI project types, territory/reservations, Mail, and all-five upkeep with sufficient funds.
- `artwork/00b/economy_evidence_stage05.mjs`: reproducible headless sim comparison; annual observations, AI project start/end and delivery events, independent settlement site and actual inter-city mail delivery. Diagnostic SVG shows nearest-centre ownership and overlapping radius claims. It is not an application screenshot.
- `docs/02-simulation-and-economy.md`: current implementation record and prototype assumptions audit; no change to design authority.

## Acceptance matrix

| Criterion | Result / evidence |
|---|---|
| No input: independent multi-year development | PASS — deterministic 144-month test with different caller step sizes; 120-month trace, no vehicles, cash unchanged, four researched technologies. |
| AI chooses construction/research | PASS — real monthly AI selects all four project types, research advances without sponsorship. |
| Player deliveries improve outcomes | PASS — comparable seed 42 runs below; actual wood delivery advances existing AI project, 156 cargo deliveries and 1,560 units. |
| No direct player selection of project | PASS (simulation/API) — project chosen only by monthly city AI; road building/buying/delivery do not replace it; buildStation rejects reserved site. Existing UI source exposes inspection, sponsorship and transport actions, not a city project selector. Live UI NOT TESTED. |
| Construction uses city wealth, material quota and elapsed time | PASS — four isolated AI selections deduct exact configured city cost, finish only after configured elapsed months, with no player debit. Fully supplied house takes 6 progress months versus 12 without supplies; real wood delivery fills quota. Materials accelerate, not a hard prerequisite, consistent with the outline. |
| Two months per positive-surplus year and cap | PASS — twelve positive months add exactly 2 within tolerance; exact balance adds zero; default 6-month cap and Granaries 12-month cap. |
| Provisional shortage rule | PASS — proportional drawdown, population protected until resilience is exhausted; see config and tests. |
| Hall Mail and intercity delivery | PASS — monthly generation tested; actual delivery in trace, invalid same-city order rejected without replacing valid order; Prompt 04 restrictions retained. |
| Territory ownership and overlapping claims | PASS (model) — nearest owner and first-city tie; both cities avoid foreign claims for new projects; newly foreign construction does not complete. SVG diagnostic map and tests. Live appearance NOT TESTED. |
| Farm/public road development | PASS — actual farm production and reciprocal public-road completion; both appear in trace. |
| Independent settlement outside previous claims | PASS — actual naturally founded city at (5,3), month 50; controlled starter-house/reserved-site test. 5–9 spacing retained. |
| Unresolved values identified, separate tests | PASS — implementation record table below and established/provisional test groups. |
| No unrelated rivals/military/citizen simulation | PASS — source diff limited to two sim files, tests, docs/evidence. |
| Existing transport/traffic/road/cargo access | PASS — 91 previous tests retained, including all five classes and Ox & Cart restrictions; new all-five upkeep test. |
| Actual browser capture and interaction | NOT TESTED — Chromium wrapper exists but executable /usr/lib/chromium/chromium absent. SVG is a diagnostic model view, not a screenshot; prior owner-manual browser acceptance and 00b benchmark caveat remain. |

## Measured seed-42 comparison: same 120 months

Three donkey routes: food/wood from day one, stone after month 12; ordinary starting funds, roads, purchases, repeat orders. Baseline: identical seed, no player actions. Values are measurements of current tuning, not promised balanced outcomes.

| Metric | No input | Assisted |
|---|---:|---:|
| Cities | 1 | 5 |
| Population (all cities, rounded) | 36 | 208.6 |
| Prosperity score | 389 | 1,202 |
| Completed deliveries | 0 | 156 |
| Units delivered | 0 | 1,560 |
| Player cash | $420 | $2,258.60 |
| Gross delivery revenue | $0 | $2,494 |
| Infrastructure spent | $0 | $152 |
| Vehicle purchases | $0 | $225 |
| Upkeep recorded | $0 | $278.40 |
| Civilisation techs | 4 | 5 |

Food 630 / wood 420 / stone 510 units. Capital resilience in assisted run ends low (0.167 months), demonstrating that growth can outpace food supply despite substantial profitability. After the 120-month comparison, a separate normal-road mail route carried 4 Mail to Stoneford for $20; it is excluded from the comparable metrics.

- [Machine-readable trace](stage-05/economy-trace.json): annual state, observed project selection/end records, settlement and selected delivery events (not persistent cargo history). All four completed project kinds observed; the precise final progress transition is covered by focused tests.
- [Diagnostic territory map](stage-05/territory-map.svg): actual seed-42 territory and first new settlement, including overlap dots. It shows the ownership policy, not browser art.
- Reproduction: `npm run build && node artwork/00b/economy_evidence_stage05.mjs`.

## Assumptions and still-open decisions

See the prototype inventory appended to [simulation and economy implementation record](../02-simulation-and-economy.md). The destination-only 8 city wealth per 100 accepted units is existing prototype tuning; the outline's illustrative 2 split across cities is not a confirmed formula. The zero-surplus policy is strictly no gain/no depletion (growth at exact sufficiency remains as before). If a new border makes a previously paid project illegal, completion is stopped and the event explains why; no automatic reimbursement is introduced, since cancellation/refund policy is unresolved (existing superseded-road cancellation also does not refund). The AI can still choose a stalled priority if no eligible site exists; a new priority fallback is not specified. Insufficient-cash upkeep is still clamped in the balance but credited to expense totals; this is explicitly queued for 06d. Relay stockpile loses provenance until 06b. Fog/exploration, broader industries and additional city policies are not implemented by this validation step.

## Executed commands

- `npm run typecheck` — exit 0 (sim + web).
- `npm test` — exit 0: 55 sim tests in five files (14 added), 50 web tests in nine files; 105/105 total.
- `npm run build` — exit 0: sim tsc, web tsc and Vite production bundle; 31 modules transformed.
- `node artwork/00b/economy_evidence_stage05.mjs` — exit 0; generated trace/map and assertions passed.
- Local executable `chromium --version` — exit 127, actual binary missing. No live capture claimed.

The local source/asset/test files used for execution were compared against the GitHub main blob hashes before modification; all packages and root build configuration matched exactly. Git clone could not establish trusted TLS; changes are published through authenticated GitHub connector against the verified base tree. No prior-stage files are reverted.

**Next:** owner reviews/plays Prompt 05; retain Prompt 06 queued until acceptance.

## Independent review and merge — 2026-12-25

Owner requested review and merge. Independent source and evidence review confirmed scope (two simulator source files, fourteen focused cases, docs and evidence only), positive surplus resilience and territory/reservation safeguards, preservation of prototype tuning and all prior transport systems. The recorded seed-42 trace confirms identical initial states and 120-month duration, all four AI project kinds, 156 deliveries/1,560 units and cash reconciliation ($420 + $2,494 − $152 − $225 − $278.40 = $2,258.60); actual separate Mail delivery earned $20 for four units. No new independent execution or live browser playtest is claimed. The earlier executed 105 tests, typecheck/build and headless evidence results remain the implementation evidence. The diagnostic SVG is not a browser screenshot. Cancellation/refund policy, food continuity interpretation, insufficient-cash upkeep, persistent provenance and exact 00b performance verification remain open. PR #16 merged into main at [`ac995be`](https://github.com/furg0998/civtransport/commit/ac995bed01506e38ed440b8e1a388f4cf591903f002405ed87bd01746842488f); Prompt 06 remains queued pending authorization to start.
