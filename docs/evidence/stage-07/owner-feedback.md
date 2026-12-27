# Prompt 07 owner playtest refinements — 2026-12-27

Owner tested the original branch and requested changes to barge speed, cargo time penalty and attribution of final delivery earnings. This is a review revision, not acceptance of the new version. PR #19 remains unmerged. No exploration work.

## Design and implemented choices

- Barge still-water speed 0.315 → 0.42 hex/s (+33⅓%); downstream 0.504; upstream 0.336. The ±20% multipliers, costs and capacity are unchanged. Tune these experimental values again based on playtesting.
- Every live cargo lot tracks effective payment age separately from its original pickup timestamp. Road transit is 1×, barge transit 0.5×. Station/wharf storage and docked/at-station waits (including threshold loading or blocked unloading) freeze effective age; waiting still consumes real simulation time and applicable operating costs. Blocked time away from a relay still ages onboard cargo. Legacy unknown provenance keeps neutral time retention.
- Each lot accumulates its actual loaded physical hexes per transporter, independent of payable useful source-city distance. The ledger apportions raw per-lot payout by carried distance; one rounded final payout is then apportioned by largest remainder across carriers. Same carrier's legs aggregate; splits copy their map so subsequent movement cannot contaminate sibling lots. Tiny rounded dollar payments may leave a carrier with $0. Empty return earns nothing. A direct delivery receives its full payment; zero-distance / unknown contribution falls back to the delivering vehicle. The player's balance and city benefits change only on final city settlement, never on a transfer. Actual vehicle profit uses credited revenue less its own costs.
- Existing cargo retention bars and estimates use effective age. Water estimator distinguishes actual cycle time from discounted effective loaded time; feeder loaded time is an explicit illustrative input, not an exact dispatch simulation.
- Canvas renderer presents the single total above the delivering vehicle, then after 0.65s splits positive credited shares and animates them over 1.25s toward each carrier's live location. Direct deliveries retain a single floating total. UI does not mutate or delay financial settlement.

## Tests

- PASS: `npm run verify` — 101 simulation + 55 web tests = 156, typecheck and production build.
- PASS: `npm run test:regression` — 34 sim + 33 web = 67.
- PASS: actual road/wharf/barge/wharf/road chain; 60s waits at each wharf do not change age; loaded barge wait frozen; 1s on a water leg adds 0.5s of age. Each carrier earns only on final city arrival and credits sum exactly to company payout. Direct land routes, split ledger independence and deterministic rounding, legacy unknown age, current speeds and estimate waits tested. Station elapsed/payout regression deliberately updated to no additional decay for dwell.
- PASS: pure renderer animation phase/target position tests; final shares sum to total.
- NOT TESTED: actual browser/mobile appearance of split-flight labels and previous 30 FPS benchmark. Chromium executable unavailable; owner visual retest needed. No claim of exact estimator-vs-dispatch reconciliation.

## Replayed economics

Rerun `node docs/evidence/stage-07/trace.mjs --owner-feedback` after building. See [new seed-42 trace](economy-trace-owner-feedback.json) and [original trace](economy-trace.json). The selected route is held fixed across comparisons (42-edge dry-road detour without bridge, same two wharves, two short feeder roads). Each run starts with $10,000 and lasts 120 months.

| Measurement | Original | Revised |
|---|---:|---:|
| Road-only final delivery revenue | $206 | $206 |
| Road-only net cash change | -$1,095 | -$1,095 |
| Multimodal wood delivered | 1,604 | 1,574 |
| Multimodal revenue | $2,617 | $2,620 |
| Multimodal net cash change | +$303 | +$306 |
| First cart credits | $0 | $394 |
| Barge credits | $0 | $1,878 |
| Final cart credits | $2,617 | $348 |

Revised credited operating profits: first cart $130, barge $1,278, final cart $84 (before capex). Company credit reconciliation and cash reconciliation both exactly $0. Throughput is slightly lower in this controlled run; production and batch timing interact with faster movement. This establishes credit sharing, not a general improved throughput claim. No optimized road-via-bridge case.

Long-distance illustrative 25-hex downstream mixed holds: outbound 66.25s → 50s. Mail + stone gross $201 → $295; food + stone gross $211 → $270. At 10 hexes, outbound 26.5s → 20s. These figures are estimates assuming useful distance equals water path length, not guaranteed revenue.

## Owner retest

Try a land-only relay and a mixed road/water relay. Verify the full amount appears on final delivery, shares fly to earlier vehicles, each vehicle's profit is credited, and player cash rises only once. Run a long Mail/food trip and observe cargo value while waiting at either wharf. Check visual readability on mobile and tune barge speed/age multiplier after playtesting.

## Follow-up: clone transporter (owner request)

Added `cloneVehicle(sourceId)` and a contextual Clone transporter button showing the normal purchase price. Clones spawn at the original order's first pickup/first wharf, restart the copied itinerary, and are selected and centred for the player. Road origin/destination/cargo/repeat/loading/final-city intent and barge stops, per-stop load/unload filters, repeat, loading and Mail destination are copied by value. No cargo, financial balances, fatigue, trip progress, or history are copied. Purchase validation and assignment precede registration and charging; failure consumes no money, ID, event or vehicle. Current transient unmatched Mail stock does not invalidate a previously assigned route at clone time; actual load still requires genuine matching lots. An idle transporter without an active order cannot be cloned using this action; a completed one-shot order has been cleared under existing behaviour. The normal purchase action is still available.

Validation: `npm run verify` passed 110 sim and 56 web tests (166 total), typecheck and build. `npm run test:regression` passed 34 sim and 34 web tests (68 total). Added parameterised real road-transport tests for all five kinds; multi-stop mixed-cargo/Mail barge clone, invalid docks, cost and no-op failure; UI details affordability/active-order gate. Actual browser button layout and mobile interactions remain untested, as does the 30 FPS benchmark. No merge; all stage 07 work awaits owner retest.
