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

## Follow-up: wharf throughput, visible cargo and fleet management

- Wharf inspections show stock/capacity, net change and accepted cargo loaded/unloaded by type for the last completed calendar month, with current-month totals. Both road and water transfers contribute; a partially accepted unload counts only the actual transferred units. Counters roll over at calendar-month boundaries and do not generate cash or alter cargo attribution.
- Wharf yards display small, direction-aware pixel piles of food sacks, timber, stone and mail crates based on actual stored cargo. Nonzero types remain visible; pile count is a bounded approximate quantity representation (up to 12 piles), not an individual unit count. Drawn dynamically without invalidating static terrain caches.
- All transporters can be paused/resumed with their position, orders, cargo and loading progress preserved. Parked vehicles are bypassable by following road traffic (gameplay abstraction). Biological endurance recovers, applicable upkeep continues and loaded cargo still ages when away from a relay; dock/station waiting remains exempt. Clones start unpaused.
- Sell is only available for empty vehicles, with an explicit confirmation and a provisional resale price of 50% of purchase cost, rounded down. Sale receipts are separately classified as capital cash receipts, not delivery revenue or operating profit. Retired vehicles stop consuming upkeep and retain their historical operating ledgers. Any later final settlement for cargo they carried still credits their archived ledger and the original player payout remains single-counted.
- Expanded wharf and vehicle detail menus have viewport-aware scrolling. The company ledger exposes receipts and recent sold vehicles, including late credits.

Validation: `npm run verify` passed 120 sim and 61 web tests (181 total), typecheck and production build. `npm run test:regression` passed 34 sim and 35 web tests (69 total). Tests cover all road classes and barges, pause/resume and loading timeouts, blocked partial transfers and monthly rollover, empty-only sales, archived feeder credit reconciliation, cargo pile composition/Canvas commands at all six wharf orientations, financial/wharf details, and sold-carrier popup labels. Actual browser/mobile appearance and representative-hardware FPS have not been independently tested. These changes remain on PR #19 for owner retest; no merge, deployment or 08 implementation.

## Follow-up: native-pixel wharf and barge art

Owner approved the management refinements and requested improved pixel art. Added original, reproducible waterways artwork in `artwork/07`: six individually projected dock orientations with plank deck, freight shelter, stone-edged yard and mooring posts; six empty and six loaded shallow-draft wooden barges with shaded sides, gunwale, hold, cargo and upright boatman; four wake frames per direction (shown only during movement); and four material-specific cargo clusters. The existing stock-based, twelve-pile maximum and per-type visibility are unchanged. The sprite viewer now includes the barge. No economy, cargo, route, speed or capacity changes. Native artwork is drawn without rotation or image smoothing at the existing map anchor; manifest silhouette bounds follow the new boat shape. Old procedural art remains the loading/error fallback.

[Art contact sheet](waterway-art-preview.png): columns E, NE, NW, W, SW, SE; rows empty wharf, full mixed-stock wharf, empty moving and loaded stationary barges. These are original atlas composites on the game's meadow tile and water colour, not a live browser screenshot. Visually inspected at 2×. The generator reproduces the PNG/manifest byte-for-byte; production image is 12.3 kB. `npm run verify` passed 120 sim + 63 web = 183 tests, typecheck and production build; `npm run test:regression` passed 34 sim + 35 web = 69. Tests verify every atlas rectangle, fixed anchors, material-specific draws, wake suppression when stationary, picking bounds and retained fallback. Actual deployed map/mobile appearance and FPS still need owner retest. No merge or stage 08 work.

## Final owner acceptance — 2026-12-27

Owner explicitly accepted the final playtested artwork and gameplay revision (`bba462857c74e700648ceedaeeb43a2b394cfc58ab28c5a7c8256e124589555a`) and requested merge of PR #19. Verified the exact head's manually dispatched Deploy site workflow completed successfully, PR is mergeable and 12 commits ahead / 0 behind main before this acceptance-only documentation commit. All 07a–07g are accepted for merge. Prior implementation validation of 183 full tests, 69 regression tests, typecheck and production build is retained; no claim of a fresh test rerun, independent browser/mobile capture, exact representative FPS benchmark or wider estimator validation. Prompt 08a is the next eligible increment and remains queued pending owner start approval.
