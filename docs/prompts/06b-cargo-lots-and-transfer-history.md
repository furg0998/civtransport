# Prompt 06b — Cargo lots, persistent provenance and station transfers

## Read first
Read [the owner-directed extension](../../outlines/05_transport_endurance_and_delivery_economics.md), the original outlines, relevant technical docs, the tracker and accepted preceding stage reports. Follow the shared one-prompt rules in README.md. All numerical values are experiments in config, not final balance. Preserve accepted map/art, city autonomy and legal routes. Do not start the next prompt.

## Scope
Implement lots as simulation state through existing direct and station relay flows, while keeping legacy payouts via explicit compatibility fields until 06c. Maintain existing order constraints and cargo-specific effective capacity accepted in 06a2. Preserve producer pickup origin/time, station flag, deterministic split/reload lineage; use current elapsedSeconds. No new transfer UI, multi-stop orders, payment curves, saving UI or Mail relay.

## Acceptance criteria
- [ ] Direct pickup records actual producer, quantity and fixed simulation time; rerouting same cargo, blocking and repeated ticks do not reset origin/time.
- [ ] Station pull from two adjacent producers yields distinct lots with true sources, including mixed ages when combined with existing stock; FIFO deterministic partial withdrawal preserves both identities and quantities.
- [ ] A station with only 3 units free accepts exactly 3 of a 10-unit lot on an eligible vehicle with effective capacity >=10, leaves 7 aboard, preserves source/time on both, and emits zero final payment, city wealth, food/quota or delivery count. Full-station retries do not duplicate cargo.
- [ ] A two-vehicle relay with station dwell preserves first pickup time and producer tile after reload; useful distance matches direct source-to-final tile (even though compatibility payout still uses legacy origin); final settlement credits each unit once.
- [ ] Mail cannot stage at a station or return to its actual source city through loaded same-cargo reassignment; invalid orders leave vehicle state and lots unchanged. Preserve Prompt 04 source-validation outcome.
- [ ] Mixed-origin/age lots of the same cargo type share one effective space/weight budget; all reloads, including adjacency pulls, preserve 06a2 capacity and UI semantics.
- [ ] Quantity conservation reconciles producer, vehicle, station and delivered units; current scalar UI totals reconcile; legacy mode direct and relay payout/bonuses remain unchanged for valid fixtures until 06c.
- [ ] Round-trip supported state serialization (or explicit fixture if no save feature) retains live lots and timestamps. Legacy unknown provenance handled explicitly; no unbounded per-unit event growth.

## Evidence
Provide machine-readable snapshots at pickup, partial stage, retry, mixed-source station loading, reload and final city settlement; include before/after inventory and legacy payment reconciliation, plus runtime screenshots of existing station/vehicle cargo state.

Run focused tests, npm run typecheck, npm test and npm run build; record actual commands, outputs, fixture seed and commit. Write docs/evidence/stage-06b-report.md with PASS/FAIL/NOT TESTED for every criterion; update only this tracker row, open a PR and stop.
