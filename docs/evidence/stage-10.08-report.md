# Stage 10.08 — Ancient maritime

Owner-authorised batch; [PR #28](https://github.com/furg0998/civtransport/pull/28), branch `design/section-10-technology-tree`. Implementation checkpoint `c7accad749b40bf0ecd9da836aa5c4725ffa0c434f2f0e5956ea75e274f1d8e5`; integrated verification uses the later 10.09 source. No merge or final acceptance.

- **PASS** — Real two-node sea route with mixed cargo, one dock-to-dock transfer and no premature revenue; barges reject sea. Freshwater tests pass; vessel-specific route cache and capacity.
- **PASS** — Port purchase and upgraded shared storage (240), wharf upgrade preserves stocks and existing flows; native direction/load frame validation.
- **PARTIAL** — Reuses existing cargo lots, loading policy, repathing, cloning, pause/sale. Dedicated full land→sea→land terminal payout/reload/damage sequence not yet exercised for sailboat.
- **NOT TESTED** — Real intercontinent browser/mobile route, coastal economy balance, open-ocean range tuning and all repair/reload permutations.

See [10.09 integration report](stage-10.09-report.md) for exact executed commands, counts, playtest checklist and outstanding evidence. PASS denotes tested assertion, PARTIAL an implemented feature with incomplete acceptance evidence, NOT TESTED no independent evidence.
