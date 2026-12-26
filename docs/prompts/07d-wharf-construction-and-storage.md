# Prompt 07d — Wharf construction, land access and storage

## Read first
Read [waterways/exploration design](../../outlines/06_waterways_and_exploration.md), [longer-term roadmap](../../outlines/07_development_roadmap.md), [tracker](TRACKER.md), [shared rules](README.md), [evidence guide](../evidence/README.md), relevant existing source/technical docs and accepted stage reports (especially final 06 role-balance refinements). Prerequisite: 07c accepted. Only begin when this is the single NEXT (or your recorded IN_PROGRESS) row. Keep existing mechanics except the explicit scope; do not implement the next stage. Explain any conflicts first. Config defaults in the design are provisional experiments.

## Scope
Add wharf as player-owned, instant paid access/storage point on a valid dry or eligible shoreline land sector; explicit dock edge to river/lake node and land access endpoint. Show native pixel-art dock facing water and contextual build preview with cost, legality and stock totals by weight class. Use config candidate wharf $100 and 120 shared storage units; document values. Reuse existing inventory/lot/station relay services for non-Mail road pickup/dropoff. Wharf staging is never a city delivery even if inside city territory. Do not create barge or multi-stop orders yet, nor silently introduce Mail staging; wharf fixture exercises dock access.

## Acceptance criteria
- [ ] Legal riverside and lakeside bank fixtures construct instantly for exact configured price; duplicate/occupied/reserved, dry inland, sea-only or inaccessible docking, unsupported water-edge and insufficient funds reject atomically without debit or mutation. Player city coexistence follows existing ownership rules.
- [ ] Wharf can exist unroaded but road vehicle cannot service until legal land route attached; dock side links only to connected river/lake channel. Land path must not enter water; water endpoint cannot become a land-road shortcut; no water road bits.
- [ ] Road delivery to wharf of Food/Wood/Stone uses shared capacity across all cargo types; a partially full wharf accepts only available units, leaves remaining lots aboard; FIFO withdrawal preserves source/age/identity; zero cash/city wealth/food/quota/delivery count at any wharf transfer.
- [ ] Road transport wharf→city uses accepted final payout once with preserved provenance; ordinary stations, road tariffs, Mail origin/destination rules and station bonus unchanged. No duplicate entries on retry, zero-time stock duplication or storage overfill.
- [ ] Runtime purchase preview and contextual inventory display (stock/remaining, cargo icons, facing orientation) work on desktop/touch without clutter; explain blocking and cost.

## Required evidence
Wharf placement screenshots across bank orientations, rejected preview example, deposit/partial retry/withdraw/final payout snapshots, ledger reconciliation and tests of occupied/affordability cases.

Run focused tests, npm run test:regression and npm run verify (or separately typecheck, full npm test, build); record actual commands, exits, counts, seed, fixture and resulting commit. Use actual production renderer screenshots/trace for visual features, plus real browser/mobile interactions when available; explicitly mark blocked checks NOT TESTED. Preserve 00b benchmark caveat and 30 FPS overview target; compare relevant before/after. Write docs/evidence/stage-07d-report.md with criterion-by-criterion PASS/FAIL/NOT TESTED, assumptions, deviations, files, machine-readable artifacts and owner playtest checklist. Update only this row/log; open PR and stop, no auto-merge or advancing.
