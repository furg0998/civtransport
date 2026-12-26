# Prompt 14a — Future mechanical condition and reliability (gated)

## Read first
Read [the owner-directed extension](../../outlines/05_transport_endurance_and_delivery_economics.md), the original outlines, relevant technical docs, the tracker and accepted preceding stage reports. Follow the shared one-prompt rules in README.md. All numerical values are experiments in config, not final balance. Preserve accepted map/art, city autonomy and legal routes. Do not start the next prompt.

## Scope
Renumbered from original Prompt 08 (no change to the accepted mechanical design). Do not start until earlier milestones are accepted, milestone 14 is explicitly authorised, and owner approves a mechanical-era vehicle and service design. See [the long-term roadmap](../../outlines/07_development_roadmap.md). A barge is not a mechanical-era vehicle. First implement the common performance-policy abstraction for an approved vehicle or isolated test fixture: normalized condition, wear under operation, minimum free performance, recovery only on servicing. Reliability as separate configurable property/diagnostic; random breakdowns, garages, railway signalling, fuel and new production are out of scope absent separate approval. If no approved mechanical mode exists, stop and request decision rather than add game vehicles.

## Acceptance criteria
- [ ] Biological and constant classes retain 06a traces within fixed-step tolerance.
- [ ] Mechanical fixture degrades with configured distance/time/effort, reduced effort reduces wear, condition clamped [0,1]; floor sustainable free speed positive.
- [ ] Parked, blocked or slow mechanical vehicle never repairs; eligible servicing restores condition at configured rate; invalid servicing has no effect.
- [ ] Reliability is not silently treated as stamina or random breakdown behavior; tests deterministic; no extra reroute on condition change.
- [ ] Maintenance time/cost enters existing ledger only under approved policy, and elapsed cargo time never resets; otherwise explicit NOT TESTED/deferred.

## Evidence
Controlled condition/wear/service curves and before/after biological regressions; document owner-approved service eligibility and rates, or block implementation until approved. No speculative vehicle or infrastructure feature.

Run focused tests, npm run typecheck, npm test and npm run build; record actual commands, outputs, fixture seed and commit. Write docs/evidence/stage-14a-report.md with PASS/FAIL/NOT TESTED for every criterion; update only this tracker row, open a PR and stop.
