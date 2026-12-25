# Prompt 06 playtest refinement — 2026-12-26

Implementation commit [a020764d](https://github.com/furg0998/civtransport/commit/a020764da1427a13d2101ca95dd6557192131de6099e4f4918baa7ad1b4e5db0); same PR #17, no merge. Prior review evidence retained.

## Owner playtest refinement (2026-12-26)

Overrides the previous empty-travel and deferred load-fatigue rules. The owner observed loaded runners tiring and walking the entire return. Empty transporters now use their **fully rested terrain/road-adjusted speed** irrespective of current stamina; empty travel still recovers stamina at the existing rate. Only loaded movement is slowed by stamina, including the existing recovery latch until full. Traffic, terrain/access, station arrival +25 percentage points, recovery rates, cargo transit age, and constant-speed donkey/ox remain unchanged.

Actual payload affects depletion, not capacity or recovery: `loadFactor = 0.25 + 0.75 * min(1, carriedUnits * unitWeight / effectiveVehicleWeightLimit)` for loaded movement; empty has no depletion. Multiply only accepted terrain-weighted fatigue distance by loadFactor. The .25 minimum is experimental/configurable. Equal total weights on the same transporter incur equal fatigue, including full runner Mail (4×1) and Stone (1×4). Technology-adjusted strength is respected, partial loads are cheaper, and neutral comparison preserves legacy loaded fatigue. Loaded recovery remains sustainable speed until full; empty can run while recovering. The estimator uses this same helper and normal empty speed.

Cargo selection and labels use concise per-unit scale icons: Mail ⚖1, Food ⚖2, Wood ⚖3, Stone ⚖4; route buttons expose full weight-per-unit descriptions, and purchase/economics native selectors, fleet, selected transporter and producer details use the shared label. No separate cargo fatigue multiplier based on cargo name.


## Checks
- PASS: `npm run verify` — 80 simulation + 53 web tests = 133, typecheck, production build. `npm run test:regression` — 34 + 33 = 67. Actual route test verifies empty rested speed at 20% stamina with recovery latched, stamina rises, and no further depletion until fully recovered. Actual one-unit Mail/Stone orders over same legal path verify weight factor. Unit tests cover partial loads, equal payload, hill 2×, upgraded strength, and shared chart estimates/labels.
- PASS: `node artwork/00b/economics_evidence_stage06extensions.mjs /tmp/civ-weight-economy.json` — [updated trace](stage-06review/weight-economy.json). Seed 42 ten-year all-donkey scenario unchanged: $1511 cash, 5 cities, 156 deliveries. Two-year runner Food route: 29 trips, 58 units, $76 revenue, $10 running cost, $35 purchase, $31 net vs previous $3. No payout or upkeep rate retuning. 25-hex illustrative flat cobble horse: Mail loaded 28.825s, Stone loaded 30.45s, both empty 23.75s.
- NOT TESTED: new browser/mobile UI and exact performance benchmark. Previous user report that performance/mobile were fine applies to earlier revision. New weight icons and balance require owner playtest.


> Subsequent owner-approved capacity and terrain changes: [role balance evidence](stage-06-role-balance.md).
