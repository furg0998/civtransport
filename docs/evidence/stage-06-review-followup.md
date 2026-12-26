# Combined Prompt 06 review follow-up — 2026-12-25

User tested previous PR revision and confirmed mobile testing and performance feel fine; requested fixes for inaccessible stamina, insufficient recovery, cargo transit age, decimals, and verbose tables. Implementation commit [cea4dce6](https://github.com/furg0998/civtransport/commit/cea4dce6a8d1689a4a1055f306a8974c1aa114d938a6e71a1bff942c6f43f33b). Original reports remain historical. No merge requested.

## Owner playtest follow-up (2026-12-25)

Supersedes the original recovery and monetary settlement proposals below. The owner reported mobile play and performance felt fine, but normal use lacked recovery, status visibility and compact presentation. On the same review branch:

- Empty transporters travel at sustainable speed and recover at their configured rate; full empty transporters remain at sustainable speed without spending stamina. Loaded exhausted, resting or traffic-recovering transporters latch into recovery until 100%, moving sustainably while recovering. They do not stop/block roads. Donkey and ox remain constant-speed. Loading/unloading and waiting recover normally. Actual arrival at an assigned pickup or delivery endpoint grants 25 percentage points, capped at 100%; no grant for spawn, retargeting at the same coordinate, retry or intermediate tiles. No manual rest order is required in this iteration.
- Map stamina bars: all transporters via menu toggle, individual hover or selection (touch accessible). Green = stamina; blue = recovery. Cargo transit bar = remaining time-sensitive value (gold/red), based on original pickup time, including station dwell. Tooltip and selected vehicle show oldest known cargo transit age in seconds and value retained; unknown legacy age is explicit. Stations do not reset age; they enable faster relay choices.
- Final cargo payout rounds once after summing raw per-lot calculations to whole dollars; individual lot/unit calculations retain precision. Each running-cost category accumulates raw cost and charges the rounded cumulative dollar difference (never round each tick). Legacy comparator retains old fractional cost accounting. Actual balances/earnings/costs and graph values display whole dollars; payout illustration uses ten units rather than misleading rounded single-unit values. Estimates share recovery and payment logic, with prorated upkeep and rounded illustrative cycle costs.
- Compact icon/number groups, accessible table headers, and collapsible estimate assumptions. No new rest order, maintenance, station age reset, or changes to weight/access/city rules.


## Verification
- PASS: `npm run verify` — typecheck, 78 simulation + 52 web tests = 130, production build. `npm run test:regression` — 34 + 32 = 66. Recovery test verifies empty travel, sustainable recovery until full, actual endpoint bonus, no repeat bonus after reassignment and full at return. Cargo test verifies original pickup age/unknown inventory. Dollar tests verify raw assessed vs whole assessed, partition invariance and rounded final revenue.
- PASS: `CANVAS_MODULE=/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/@napi-rs/canvas CIV_STAGE04_OUT=/tmp/civ-recovery-canvas node artwork/00b/canvas_smoke_stage04.mjs`, actual [map bars capture](stage-06review/transport-bars.jpg) (not a browser UI screenshot). All five class flows and concurrent deliveries ran. 
- PASS: `node artwork/00b/economics_evidence_stage06extensions.mjs /tmp/civ-recovery-economy.json`; [revised trace](stage-06review/economy.json). Seed 42 ten-year default: ending cash $1511, revenue $1746, costs $278, capital $377, cities 5, deliveries 156. Two-year runner food: 17 trips, 34 units, $48 revenue, $10 costs, $35 purchase, net $3 (previous -$9.40). No rate retuning. Currency reassessment now follows cumulative integer rounding and may show $0 for fractional expenses until the threshold is crossed.
- Owner manual mobile/performance confirmation recorded for prior revision. NOT TESTED: new browser/mobile interaction, exact old 00b benchmark measured numbers, keyboard/focus behavior on changed UI. No new performance claims. 

Next owner playtest: toggle More → Bars; hover/select loaded/empty transporters; verify stamina green/blue and cargo gold/red, inspect station relay, observe repeat orders, review compact Economics figures. All remain READY_FOR_REVIEW.


> Superseding 2026-12-26 empty speed and weight-fatigue refinements: [follow-up evidence](stage-06-weight-followup.md).
