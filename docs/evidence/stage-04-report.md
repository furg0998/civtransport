# Stage 04 — Independent transporter orders

**Status:** Implementation ready for owner review, not merged.  
**Baseline:** main `60f5ece` (Prompt 03 accepted and merged).  
**Scope:** [Prompt 04](../prompts/04-independent-donkey-orders.md). No Prompt 05 or later economics changes.

## What changed

- Each vehicle retains its own order, repeat flag, route, load, progress, state, earnings and completed trips. Assignment validates endpoint legality and path before replacing an existing order. If the delivery route is legal but the current vehicle cannot approach its pickup, the assignment remains visibly blocked and can recover when the missing connection is built.
- Reassignment retains actual loaded cargo, source and edge progress; a travelling vehicle finishes its current edge before following the new route. A loaded vehicle cannot change cargo. Unloading/loading require the actual destination/origin tile; one-time orders clear after the completed trip.
- Mail must originate at a genuine City Hall and reach a different city, never a station. Reassignment cannot hide the origin of loaded Mail. City Hall monthly mail generation remains population-based.
- Trail, dirt and bridge movement cannot overtake or reverse same-direction followers; a shared step snapshot sets following limits, with purchase order breaking equal-progress ties. Cobblestone overtaking remains legal. This conservative snapshot can defer follower movement by one fixed tick; no speed, economy or art tuning was changed.
- Station staging (including partial deposits) earns nothing and counts a trip only when unloading completes. Existing non-Mail city-associated destinations retain city-payment semantics. City delivery events include vehicle ID, cargo and units; bounded recent events are not the planned persistent ledger.
- Selected-vehicle UI shows named origin/destination, cargo assignment, actual cargo/capacity, one delivery vs continuous, blocked reason, earnings and trips. Draft defaults belong to the selected vehicle, not another vehicle's last settings.

## Executed evidence

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm test` | PASS — 91 tests (41 simulation, 50 web; 13 files), including 23 new focused tests |
| `npm run build` | PASS |
| Production Canvas2D renderer capture using `artwork/00b/canvas_smoke_stage04.mjs` | PASS — actual game engine, native art and shared road geometry |
| Live browser DOM, click/tap assignment interaction | NOT TESTED — Chromium launcher exists but executable `/usr/lib/chromium/chromium` is absent. Pure selected-detail/draft tests pass; owner browser/mobile playtest remains necessary. |

The [JSON trace](stage-04/order-trace.json) records actual simulation state, selected-detail strings, events and metrics; the screenshots are rendered production map images, not browser DOM screenshots.

- [Concurrent deliveries](stage-04/01-concurrent.jpg): at 1.900 seconds, the Pack Donkey has 10 Food on a one-time order; the Pack Horse has 12 Wood on a continuous order. Both are delivering; both have earned $0.
- [Food vehicle selected](stage-04/02-food-selected.jpg) and [Wood vehicle selected](stage-04/03-wood-selected.jpg): separate route overlays, captured from the same concurrent state.
- [After deliveries](stage-04/04-after-deliveries.jpg): at 12.275 seconds, Donkey earned $14 and is idle; Horse earned $18 and is travelling to pickup again. Total delivery revenue $32; individually attributed events record 10 Food and 12 Wood. This is a short deterministic scenario, not a profitability estimate.
- Mail: at 2.600 seconds a Runner carries 4 Mail and has earned $0; at 7.975 seconds it delivers to the other city and earns $12. Invalid station origin, same-city destination, station destinations (including city-associated station), and loaded Mail redirect all return explicit rejection; no invalid delivery payout.
- Ox & Cart: an intermediate dirt segment prevents assignment, with $0 delivery revenue at 2.000 seconds. After the route is upgraded, it delivers 45 Food and earns $50 at 16.275 seconds.

All five vehicle classes individually complete a controlled one-off Food delivery (distinct from the above seed-42 examples; route length and applicable bonus differ):

| Vehicle | Units | Delivery payout |
| --- | ---: | ---: |
| Human Runner | 4 | $3 |
| Pack Donkey | 10 | $8 |
| Pack Horse | 12 | $10 |
| Horse & Cart | 28 | $23 |
| Ox & Cart | 45 | $37 |

Tests also verify exact pickup stock decrements, city food and wealth contribution, station stock and no staging payment, partial relay delivery, independent repeated cycles, immutable assignments, loaded reassignment and broken-edge recovery, Mail origin/destination and generation, capacity upgrades, and following/overtaking on the relevant road grades. The historical four-vehicle aggregate economics test remains unchanged; these are targeted correctness checks, not a claim every vehicle is profitable.

## Review checklist

1. On the deployed game, place two vehicles on independent food and wood/stone routes, set one to repeat and the other to one delivery; select each in the fleet and map. Verify independent displayed cargo, route, state, repeat, earnings and trips.
2. Edit one while it is carrying cargo; verify the vehicle does not teleport or change cargo, and the other order is unchanged.
3. Confirm Mail between two City Halls/cities, attempt invalid Mail or Ox & Cart routes, and inspect blocked reasons. Stage non-Mail cargo at a non-city station and ensure no revenue until a city receives it.
4. Confirm tap interaction and detail panel readability on mobile. The current environment cannot perform this browser check independently.

Unchanged/deferred: stamina, cargo weight, persistent provenance and time-based payment curves, cost ledger, profitability graphs, city economy assumptions, art/terrain and performance targets. Existing relay scalar stock and upkeep clamping limitations remain for the queued extensions. All values are current prototype tuning, not new balancing decisions. No automatic merge or Prompt 05 work.

## Independent review and owner acceptance — 2026-12-25

The owner reported Prompt 04 complete and tested and authorized merge if review passed. Independent source review checked the order state machine, actual position/load preservation, path/vehicle restrictions, relay accounting, traffic following, selected-vehicle UI and focused test assertions against the prompt. The committed JSON trace corroborates separate concurrent cargo and repeat settings, $32 total city-delivery revenue ($14 Food, $18 Wood), invalid Mail/Ox routes with zero revenue, valid Mail and Ox deliveries, and successful controlled deliveries for all five vehicle classes. The 91 tests, typecheck and build are prior implementation results; not independently rerun here because local Git checkout failed TLS certificate validation. The earlier browser limitation remains; owner testing is recorded without claiming independent browser verification. City-adjacent stations still count as city destinations for non-Mail cargo under existing rules, unlike non-city relay staging. The main's newer stamina and 06a2 cargo-weight design was reconciled without changing tested code.

PR #15 merged at [`1875a56`](https://github.com/furg0998/civtransport/commit/1875a56aca524b932974ed7a1d71163fcdfde16b1596fdbea97f15d04276fa83). Prompt 05 remains queued, awaiting owner start approval; outstanding exact 00b benchmark remains open.
