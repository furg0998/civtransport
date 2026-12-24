# Prompt 06a — Transporter stamina and traffic recovery

## Read first
Read [the owner-directed extension](../../outlines/05_transport_endurance_and_delivery_economics.md), the original outlines, relevant technical docs, the tracker and accepted preceding stage reports. Follow the shared one-prompt rules in README.md. All numerical values are experiments in config, not final balance. Preserve accepted map/art, city autonomy and legal routes. Do not start the next prompt.

## Scope
Implement configurable constant/biological profiles, max/sustainable speeds, distance-based depletion and time recovery on accepted movement. Preserve base speed/terrain/road modifiers and restrictions. Audit current single-lane clamp; fix only as needed for deterministic actual progress and no passing. No new routes, rest buttons, cargo/economic changes or mechanical vehicles. Show stamina and current actual speed in selected vehicle details only.

## Acceptance criteria
- [ ] On identical unrestricted flat paths, full runner peak exceeds full pack horse; runner reaches its configured minimum after 4 hex-equivalents (within one fixed step), pack horse after 15; both stay at or above floor in free travel.
- [ ] Donkey and ox cart retain legacy traversal time within one fixed tick and never deplete; all five class access/capacity fixtures remain unchanged.
- [ ] On same trail/dirt/bridge edge a faster follower cannot cross the leader or move backwards even when the proposed step would overtake; reversing vehicle iteration order gives equivalent results within one tick. Cobble passing remains possible.
- [ ] A traffic-limited runner moving below its terrain-adjusted sustainable speed gains stamina; at zero movement it recovers at its configured stationary rate. Clearing the path permits acceleration; travelling slowly solely due to terrain does not falsely grant traffic recovery.
- [ ] Idle, blocked, loading/unloading/retry recover once per tick; zero-time arrival/order change leaves stamina unchanged; partially recovered return leg starts from current stamina.
- [ ] Identical total simulation time partitioned into 1x/3x/10x update calls produces equal stamina, logical progress and deliveries within fixed-step tolerance; pause/render/zoom do not alter results.
- [ ] Stamina stays finite in [0,1], no extra route recomputation on stamina change, no regressions of legal mountain masks or existing traffic/access tests.

## Evidence
Report deterministic CSV/JSON traces at 0/1/4/15/20/30 hexes, stationary 0/half/full recovery, and traffic queue before/during/after; capture actual selected runner and donkey UI; compare overview performance using the existing 00b benchmark protocol (30 FPS, mean ≤25 ms, p95 ≤33.3 ms; report unavailable scenarios as NOT TESTED).

Run focused tests, npm run typecheck, npm test and npm run build; record actual commands, outputs, fixture seed and commit. Write docs/evidence/stage-06a-report.md with PASS/FAIL/NOT TESTED for every criterion; update only this tracker row, open a PR and stop.
