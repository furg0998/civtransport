# Settlement growth balance — playtest follow-up (2027-01-01)

Branch: `balance/settlement-growth`, stacked on `design/section-11-save-management` at db303aaa4766e7434fb649168871f17a17414378b2ee3687fad7f25ac39a0603. Implementation: [PR #31](https://github.com/furg0998/civtransport/pull/31).

## Scope
- A nationwide rolling-year limit of two successful foundations. Pending reservations count against departure capacity. Older saves that contain excess active expeditions or foundations remain loadable; waiting parties cannot found until the rolling window permits it.
- New settlers target viable locations 5–9 hexes from the donor and cannot leapfrog a closer established city. This is a geometric frontier rule, not a permanent capital ban. Exploration is unchanged.
- Initial requirement: 54 population, 140 wealth (100 spent, 40 retained). Each existing/committed additional city adds 3 required population and 15 wealth/charge, capped at tier 12 (90 population, 320 wealth, 280 spent). Ten residents still migrate. No new save schema is needed: optional recorded charge preserves refund correctness; rolling history comes from existing founding events.
- City Hall shows nationwide recent settlements and the next requirement. Values are provisional, not a final gameplay balance recommendation.

## Reproducible growth audit

Build the baseline simulation separately and the changed simulation with `npm run build`. Run:
```sh
node scripts/audit-settlement-growth.mjs /path/to/baseline/dist/index.js packages/sim/dist/index.js
```

Small, fully discovered continental maps (seeds 42, 71, 123). The first experiment intentionally supplies each city with fixed high population, cash, food and progress each month. This stresses the settlement gates; it is not an organic playthrough.

| Seed | Original year 1 | Paced year 1 | Original year 3 | Paced year 3 | Original max in 12 months | Paced max |
|---|---:|---:|---:|---:|---:|---:|
| 42 | 7 | 3 | 7 | 7 | 6 | 2 |
| 71 | 7 | 3 | 7 | 7 | 6 | 2 |
| 123 | 10 | 3 | 11 | 7 | 10 | 2 |

The second audit ran for 120 game months, adding 20 food/month and fulfilling active construction quotas directly while allowing population, money, progress and other simulation state to evolve.

| Seed | Original first founding month | Paced first founding month | Original cities after 10 years | Paced cities after 10 years |
|---|---:|---:|---:|---:|
| 42 | 43 | 48 | 8 | 6 |
| 71 | 42 | 47 | 8 | 7 |
| 123 | 41 | 46 | 11 | 7 |

[Raw audit output](settlement-growth/stress-results.json) includes all counts and rolling-window maxima. These are synthetic scenarios, not tests of player transport economics. A normal human playthrough and large-map long-term balance check are still needed.

## Automated and browser checks
- `npm ci`, both workspace typechecks, both production builds, and regression suite (36 sim + 35 web) passed.
- Focused settlement/expedition/city-limit/save tests: 21 passed; all non-geography simulation assertions: 195 passed; all web tests: 123 passed.
- The single combined `npm run verify` hit two assertion timeouts (long-running conflict/waterway tests) and a Vitest worker RPC timeout. Conflict/waterways passed in the separate simulation run. The v1 geography group reported all seven assertions passed but an RPC timeout; v2 geography passed six assertions cleanly. Rerunning v1 in two smaller invocations (Huge alone and the other six) passed cleanly. Across the split simulation and web runs, all 331 unique assertions passed (208 sim, 123 web). See logs for exact durations.
- Native Chromium, actual Vite app with normal atlas, mobile-sized viewport and blocked-atlas fallback: City Hall summary and next requirement visible, no recorded page errors. Screenshots: [desktop](settlement-growth/desktop.jpg), [mobile](settlement-growth/mobile.jpg), [fallback](settlement-growth/fallback.jpg). This checks interface and fallback, not real-device touch operation or extended gameplay.
- Recorded logs and browser JSON: [evidence directory](settlement-growth/).
