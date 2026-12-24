# Prompt 06d — Operating costs and financial reconciliation

## Read first
Read [the owner-directed extension](../../outlines/05_transport_endurance_and_delivery_economics.md), the original outlines, relevant technical docs, the tracker and accepted preceding stage reports. Follow the shared one-prompt rules in README.md. All numerical values are experiments in config, not final balance. Preserve accepted map/art, city autonomy and legal routes. Do not start the next prompt.

## Scope
Expose existing monthly upkeep and vehicle/company financial counters through a consistent ledger. Add optional configurable distance/time costs default zero, count empty returns and waiting as specified, preserve current purchase/infrastructure accounting and axle upkeep discount. Do not change bankruptcy/debt behaviour without owner decision: distinguish assessed vs actually paid and unpaid if cash clamped. No graph UI yet.

## Acceptance criteria
- [ ] With extra cost rates zero and sufficient cash, legacy upkeep and balances match baseline to monetary precision; Horse & Cart axle discount retained, Ox & Cart unaffected.
- [ ] Configured per-distance cost is charged once for accepted movement (including empty return, never proposed/overshoot or reversed distance); per-time cost once per simulated interval including configured waiting. 1x/3x/10x totals equal within precision.
- [ ] Insufficient-funds fixture: e.g. balance 1, assessed upkeep 3 yields paid 1, unpaid 2 and balance 0 under current clamp; no new debt collection. Report legacy counter discrepancy explicitly.
- [ ] Vehicle operating profit = revenue minus assessed running costs, separate capital and actual cash paid. Company cash delta reconciles opening cash + revenue - actual expenses - vehicle/infrastructure purchases and other existing spend (research etc).
- [ ] Two-vehicle relay credits final revenue once, records both vehicles' costs; company aggregates reconcile and no intermediate revenue minted.
- [ ] No new cargo payment or city rules; preserve independent orders, paused-time behavior and existing financial metrics or explicitly migrate their semantics without mislabelling.

## Evidence
Provide an auditable ledger for direct round trip, relay, idle month, axle tech and insufficient funds. Include exact input, expected/actual balances and numerical profit reconciliation; document unresolved debt and purchase amortisation.

Run focused tests, npm run typecheck, npm test and npm run build; record actual commands, outputs, fixture seed and commit. Write docs/evidence/stage-06d-report.md with PASS/FAIL/NOT TESTED for every criterion; update only this tracker row, open a PR and stop.
