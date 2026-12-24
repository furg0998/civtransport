# Prompt 06e — Contextual cargo and profitability graphs

## Read first
Read [the owner-directed extension](../../outlines/05_transport_endurance_and_delivery_economics.md), the original outlines, relevant technical docs, the tracker and accepted preceding stage reports. Follow the shared one-prompt rules in README.md. All numerical values are experiments in config, not final balance. Preserve accepted map/art, city autonomy and legal routes. Do not start the next prompt.

## Scope
Build on reviewed shared curves and ledger. Add on-demand cargo retention vs time, payout/unit vs distance at selectable speed, transporter profit/trip and profit/time vs distance comparing valid classes. Use shared simulation logic or deterministic shared scenario estimator; use 06a2 effective capacity, including technology, instead of nominal space; include return, turnaround, terrain-weighted fatigue and recovery assumptions; label capex, terrain, traffic and demand exclusions. Existing compact contextual UI only.

## Acceptance criteria
- [ ] All four cargo profiles can be selected; all valid five vehicle classes compare in a labelled distance graph; unsupported terrain/cargo shown as unavailable rather than invented cost.
- [ ] Full-load estimate uses actual cargo-specific capacity (runner Stone 1, Mail 4; ox both 45), matching 06a2's shared helper and upgraded capacities; label assumed load and unsupported zero-capacity cases.
- [ ] Graph samples at 2, 10 and 25 hexes match shared payout and operating-cost fixture calculations to display precision; chart values distinguish gross from profit and profit/time.
- [ ] Round-trip estimate includes empty return and configured loading/unloading; changing cargo, distance, speed or transport type updates plotted values and assumptions; negative profits are visible rather than clipped.
- [ ] Compare a same-physical-distance flat and hilly route using the shared terrain-weighted stamina and movement model; report terrain assumptions and show elapsed-time/profit differences without increasing payable distance. If only illustrative route profiles are supported, label them as such.
- [ ] Cargo retention graph represents exact grace, half-life/floor; changing speed changes estimated elapsed time, not cargo time curve itself.
- [ ] Actual selected vehicle earnings/costs clearly distinct from estimates; no guaranteed returns claimed; keyboard-operable selectors and accessible value table/units.
- [ ] Open/close panel without disturbing route assignment/road mode; no persistent map sidebar or per-render-frame recomputation; 00b performance protocol rechecked or explicitly NOT TESTED.

## Evidence
Runtime screenshots for Mail vs Stone and short/long distances including a negative-profit fixture; table of sample expected/actual plotted values, interaction smoke tests, benchmark and assumptions list.

Run focused tests, npm run typecheck, npm test and npm run build; record actual commands, outputs, fixture seed and commit. Write docs/evidence/stage-06e-report.md with PASS/FAIL/NOT TESTED for every criterion; update only this tracker row, open a PR and stop.
