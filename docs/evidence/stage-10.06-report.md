# Stage 10.06 — Company enterprise

Owner-authorised batch; [PR #28](https://github.com/furg0998/civtransport/pull/28), branch `design/section-10-technology-tree`. Implementation checkpoint `5191b2c08a864acf9cd86a1ed94992b758e32cfc7bfc8655e71de6bd128ec3bf`; integrated verification uses the later 10.09 source. No merge or final acceptance.

- **PASS** — Paid explorer selects known home and frontier, walks incrementally, does not remove residents, returns, saves and charges exactly once; enterprise.test.ts.
- **PASS** — Six-month sapling maturation and save/resume; warehouse upgrade retains stock and rejects duplicate.
- **PARTIAL** — Fund sawmill, farm and quarry actions enforce company/national knowledge, jurisdiction, reservations and cash. No passive payout. Prospecting reveals known copper deposits.
- **NOT TESTED** — Full funding/processor two-leg chain with real UI, conflict scout recovery for player explorers, all placement and no-refund permutations, visual performance.

See [10.09 integration report](stage-10.09-report.md) for exact executed commands, counts, playtest checklist and outstanding evidence. PASS denotes tested assertion, PARTIAL an implemented feature with incomplete acceptance evidence, NOT TESTED no independent evidence.
