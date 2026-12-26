# Prompt 06 role-balance refinement — 2026-12-26

Implementation commit [78da767d](https://github.com/furg0998/civtransport/commit/78da767d96e9c97c596e923205d9c8179e28b4b7645aaa5f240ee8390bb6c9e1); no merge. Owner approved changes in response to pack horse dominance and confusing cargo/financial UI. Historical reports describe earlier configurations, not this one.

## Owner-approved transporter role balance (2026-12-26)

Supersedes the original capacity matrix and rough-terrain modifiers below. Preserve all earlier recovery, actual payload fatigue, legal access, cargo provenance and whole-dollar settlement rules. No payout, upkeep or purchase-rate retuning. The owner approved an experiment emphasizing economically distinct roles and a weight-class purchase UI that scales to future cargo types.

| Vehicle | Nominal space | Weight budget | Light (1) | Medium (2) | Heavy (3) | Very heavy (4) | Role |
|---|---:|---:|---:|---:|---:|---:|---|
| Runner | 6 | 8 | 6 | 4 | 2 | 2 | Cheap local courier |
| Donkey | 10 | 20 | 10 | 10 | 6 | 5 | Steady rough-terrain freight |
| Pack horse | 8 | 12 | 8 | 6 | 4 | 3 | Fast plains freight |
| Horse cart | 28 | 84 | 28 | 28 | 28 | 21 | Bulk on wider roads |
| Ox cart | 45 | 180 | 45 | 45 | 45 | 45 | Heavy bulk on cobble |

Terrain speed modifier trial: donkey hills 1.15, mountains 1.15, marsh 1.05; horse hills .7, forest .8, mountains .5, marsh .5; existing horse plains 1.1 retained. These affect edge traversal speed, not legality or terrain fatigue. Capacity technology remains proportional to rounded nominal space; upgraded pack horse space 10/weight budget 15. A fully weighted load still follows the previous fatigue rule.

Purchase UI uses four reusable classes with consistent icons: Light 🪶, Medium ⚖, Heavy ⚖⚖, Very heavy ⚖⚖⚖. Production/stock details (including City Hall mail), route selection, purchase and economic cargo labels share these classes; future cargo uses an existing class rather than adding a column. Purchase cards show role, integer purchase price and rounded annual upkeep; selected vehicle also displays annual upkeep. Actual monthly billing remains cumulative from fractional rates.

Economics shows purchase, annual upkeep, monthly operating profit, annual operating ROI (relative to transporter purchase), and estimated payback in game months; no payback for nonpositive net. Costs per illustrative trip remain rounded, but long-run operating rate uses raw accrued costs before display rounding to avoid assuming a recurring free upkeep cycle. Supply selector models steady production allocated to a single vehicle: choose sustainable integer loads, include idle waiting if even one unit takes longer to produce than a cycle. Not a stockpile forecast or exact simulated dispatch pattern; no competition, infrastructure costs, traffic, or city bonuses. Terrain choices include forest, marsh and hypothetical legal mountain passes; unsupported road/access combinations are unavailable. No guarantee of ROI; exhausted recovery cycles may cause small phase-related travel-time variation on long routes. Don't add new mechanics before owner playtest.


## Verification
- PASS: `npm run verify` (82 sim + 53 web = 135 tests, typecheck, build), `npm run test:regression` (34+33 = 67). Tests cover revised capacity and upgraded strength, actual weight and load conservation, fixed step, role comparison on hills/mountains/long mail, supply constraints/idle wait, nonpositive payback and cumulative cost rate. Browser harness updated for reusable class icons and supply-limited investment table; Python compilation passes, actual Chromium binary absent (previous user mobile/performance playtest applies to earlier revision only). No new browser or exact FPS result.
- PASS: `node artwork/00b/transport_balance_evidence.mjs /tmp/civ-balance-routes.json` — [route trace](stage-06review/role-routes.json). Profit per simulation minute (continuous upkeep accrual, full stock unless noted):

| Illustrative route | Runner | Donkey | Pack horse | Horse cart | Ox cart |
|---|---:|---:|---:|---:|---:|
| Short mail, 2 plains dirt | 166.75 | 102.33 | 203.99 | 404.48 | unavailable |
| Long mail, 10 plains dirt | 22.03 | 5.97 | 51.49 | 52.77 | unavailable |
| Long food, 10 plains dirt | 7.83 | 5.14 | 15.62 | 34.98 | unavailable |
| Stone, 5 hill trail | 5.41 | 6.77 | 2.06 | unavailable | unavailable |
| Stone, 5 mountain trail | 2.41 | 3.50 | -2.59 | unavailable | unavailable |
| Stone, 15 plains cobble | 9.84 | 11.49 | 15.14 | 77.07 | 83.29 |
| Mail, 2 plains dirt, 1 unit/month | 13 | 7.39 | 8 | 3.66 | unavailable |

Runner fastest estimated payback on short and supply-limited mail; horse fast on open land, donkey higher absolute margin on rough trails, ox higher bulk margin but cart lower payback due to cheaper capital. Not all niches are equally profitable; still experimental. Mountain costs are an illustrative uniform profile, not real generated-route feasibility. 
- PASS: `node artwork/00b/economics_evidence_stage06extensions.mjs /tmp/civ-balance-economy.json` — [updated economy](stage-06review/role-economy.json). Ten-year seed-42 all-donkey ending cash $1,525, 5 cities, 158 deliveries (prior $1,511, 156). Two-year actual food route net after purchase: runner $73 vs $31 prior, donkey $71, horse $47 vs $160 prior, horse cart $87. Runner loads 116 food units over 29 trips; horse loads 180 over 30. No payout or upkeep rate changes.

Review next: purchase grid on mobile, production labels, supply and payback tables, compare short mail with hilly/long bulk dispatch and station relays in actual play. No new load mechanic or maintenance fee added.

## Final acceptance (2026-12-26)

The owner reported the final revision looked good from testing and explicitly requested review and merge. Independent source and recorded-evidence review found no blocking defect in the reviewed capacity, endurance, cargo lots, payment settlement, operating ledger and profitability logic. PR #17, reviewed head [`16e8425`](https://github.com/furg0998/civtransport/commit/16e842524d1a63916ddefe68c76de1e0dc1736f2b3304581e52f02778040336b), was merged to main as [`887f30f`](https://github.com/furg0998/civtransport/commit/887f30f41b9853a11149767939a7eb3e073f36ca7969fb4130534035bbea2dbe). Stages 06, 06a, 06a2, 06b, 06c, 06d and 06e are accepted together; previous pending-review statements above reflect historical states. The approved latest refinements supersede earlier experimental rules and values where documented.

The updated actual ten-year trace reconciles cash: $420 opening + $1,760 delivery receipts − $152 roads − $225 vehicle purchases − $278 paid operating expenses = $1,525, with 158 deliveries and five cities. The contemporary neutral comparison is $2,285.60, not the original stage-05 $2,258.60 baseline (terrain speeds subsequently changed). The role-route estimates show useful niches but are not a guarantee of balance: illustrative profiles use rested starts and uniform terrain, not exact repeated-cycle steady state. The 135 full and 67 regression tests, typecheck/build are reported prior results rather than independently rerun in this review. Owner acceptance is not a specific new browser automation or exact 00b benchmark result. Keep both independent verification caveats and experimental balance status open. No new mechanics or 07/08 implementation authorized by this merge.
