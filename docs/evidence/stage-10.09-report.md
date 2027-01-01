# Stage 10.09 — Integration, Era Balance and Verification Report

Base `main` commit: `93fc748` (merged PR #28 `Section 10 — Technology trees and Ancient progression`).
Branch: `devin/1798568429-prompt-10.09`.
Node: `v24.22.3` (`npm ci --prefer-offline`).

> Historical evidence from Devin’s PR #30 at commit `06828d0`, before Section 11 and settlement pacing. The 120-month simulations represent ten game years. The original browser harness uses the old single-slot UI and IndexedDB schema; reproduce its measurements on that branch, not the combined named-save branch. See [combined integration verification](stage-10.09-combined-report.md) for the current compatibility checks.

## Bug Fixed During Integration Audit

- **Legacy v1 save migration (`packages/sim/src/engine.ts`)**: `readSnapshot` did not default `metrics.totalResearchSpent` when loading pre-Section-10 v1 snapshots lacking that field, which caused subsequent `researchPlayerTech` / `sponsorCivTech` calls to compute `undefined + cost = NaN`. Fixed in `readSnapshot` (`if (!Number.isFinite(restored.state.metrics.totalResearchSpent)) restored.state.metrics.totalResearchSpent = 0;`) and covered by new deterministic tests in `packages/sim/tests/technology.test.ts` alongside exhaustive Early Settlement & Ancient two-of-three branch-pair and Classical-blocked checks.

## Command Verification

| Command | Exit | Result |
| --- | --- | --- |
| `npm run verify` | `0` | PASS — `typecheck` (sim + web), **204/204** sim tests (27 files, including all `regionalGeography.test.ts` v1 & v2 suites), **94/94** web tests (21 files), and production builds (`@civtransport/sim` + `@civtransport/web`, 298/298 full tests). |
| `npm run test:regression` | `0` | PASS — **36/36** sim + **35/35** web = **71/71** regression tests. |
| `python3 artwork/00b/validate_transport.py` | `0` | PASS — 288 native RGBA slots (256 unique images), all 6 directions, 4 phases, load states, approved donkey & original Piskel runner intact. |
| `python3 artwork/07/validate_waterways.py` | `0` | PASS — 6 directions, 12 barge + 12 sailboat frames, 6 freshwater wharves, 6 coastal ports, all cargo piles. |
| Python Pillow building manifest audit (`artwork/00b/building_manifest.json`) | `0` | PASS — 15 building types, 30 non-empty frames inside 104×780 native atlas. *(Note: legacy `artwork/00b/validate_buildings.py` still hardcodes the original 7 types / 14 rects and fails on the 8 Section 10 building kinds; retained as follow-up.)* |
| `node scripts/audit-stage10.mjs` | `0` | PASS — 48 twelve-year (120-month) runs across 4 map sizes × 3 seeds × 2 modes × 2 stances + 3 Ancient-path runs + 40 comparative 24-month transport ROI runs. Artifacts: [`multi-seed-120m.json`](stage-10.09/multi-seed-120m.json), [`transport-roi-24m.json`](stage-10.09/transport-roi-24m.json). |
| `node scripts/browser-stage10-evidence.mjs` | `0` | PASS (UI/save/mobile) / FAIL (FPS target) — Real Chrome 156 via CDP against `vite preview` production bundle; 0 console errors, 0 page errors. Artifact: [`browser-evidence.json`](stage-10.09/browser-evidence.json). |

## Multi-Seed 120-Month Progression & Economy Audit

Executed via `node scripts/audit-stage10.mjs` on `regional-v2` across all 4 map sizes (`small` r=15, `medium` r=30, `large` r=60, `huge` r=90), 3 fixed seeds (`0, 42, 77`), matched `peaceful` vs `conflict`, and `no_aid` vs `assisted` (**48 runs × 120 months**):

- **Correction (2026-12-31)**: the first version of this audit built supply trails before checking that the chosen vehicle could use them, so some assisted runs paid for roads with no delivery. `scripts/stage10-fixtures.mjs` now checks vehicle/road compatibility and funds before building. The assisted figures below are from the corrected rerun; no-aid, Ancient-path and ROI figures did not change.
- **Population ledger reconciliation**: `0/48` runs exceeded `1e-9` error (exact conservation across births, deaths, expeditions, city garrisons, and training).
- **Organic Ancient progression**: `24/24` assisted runs reached Age 2 (Ancient) organically between **months 31–48** without debug unlocks, sea routes, or combat; `14/24` assisted runs completed two Ancient core branches within 120 months (Classical remained planned and unresearchable).
- **Independent civilisation baseline (`no_aid`)**: `24/24` no-aid runs independently reached National Age 2 (months 66–71) with 1 city (35.9–37.7 pop), while assisted runs expanded to **3–9 cities** (100–284 pop) and net operating profit of **$2,115–$3,185** over 120 months.
- **Multiple paths to Ancient (fresh seed 42, Small, Peaceful, no debug/sea/combat)**:
  - `Infrastructure + Enterprise`: Ancient at **month 17** (116 lifetime cargo, $355 research spent, $0 cash remaining).
  - `Transport + Infrastructure`: Ancient at **month 25** (215 lifetime cargo, $480 research spent, $11 cash remaining).
  - `Transport + Enterprise`: Ancient at **month 31** (270 lifetime cargo, $555 research spent, $7 cash remaining).

## Comparative Transport Role & Net ROI (24-Month Matched Fixtures)

All 8 vehicle roles tested on 6-hex corridors (`flat_dirt`, `flat_cobble`, `rough_trail`, `river` + 3-hex cobble feeder, `sea` + 3-hex cobble feeder) with `food` and `stone`:

| Corridor | Cargo | Role | Purchase | Units (24m) | Gross | Upkeep | Net (24m) | Payback |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `flat_dirt` | `food` | Runner | $35 | 48 | $83 | $10 | **$73** | 11.5m |
| `flat_dirt` | `food` | Handcart | $65 | 66 | $96 | $16 | **$80** | 19.5m |
| `flat_dirt` | `food` | Donkey | $75 | 70 | $105 | $19 | **$86** | 20.9m |
| `flat_dirt` | `food` | Pack Horse | $130 | 96 | $160 | $34 | **$126** | 24.8m |
| `flat_dirt` | `food` | Horse & Cart | $220 | 252 | $432 | $53 | **$379** | 13.9m |
| `flat_dirt` | `stone` | Handcart | $65 | 42 | $105 | $16 | **$89** | 17.5m |
| `flat_dirt` | `stone` | Donkey | $75 | 35 | $89 | $19 | **$70** | 25.7m |
| `flat_cobble` | `food` | Horse & Cart | $220 | 336 | $626 | $53 | **$573** | 9.2m |
| `flat_cobble` | `food` | Ox & Cart | $340 | 270 | $390 | $77 | **$313** | 26.1m |
| `flat_cobble` | `stone` | Horse & Cart | $220 | 252 | $580 | $53 | **$527** | 10.0m |
| `flat_cobble` | `stone` | Ox & Cart | $340 | 270 | $654 | $77 | **$577** | 14.1m |
| `rough_trail` | `food` | Runner | $35 | 32 | $48 | $10 | **$38** | 22.1m |
| `rough_trail` | `food` | Donkey | $75 | 40 | $48 | $19 | **$29** | 62.1m |
| `rough_trail` | `food` | Pack Horse | $130 | 42 | $63 | $34 | **$29** | 107.6m |
| `river` (6h + feeder) | `food` / `stone` | Barge | $500 | 528 / 407 | $374 / $421 | $120 | **$254 / $301** | 47.2m / 39.9m |
| `sea` (6h + feeder) | `food` / `stone` | Sailboat | $750 | 588 / 441 | $414 / $453 | $192 | **$222 / $261** | 81.1m / 69.0m |

**Balance observations for owner review (bounded tuning candidates, no silent redesign):**
1. `handcart` ($65) cleanly outperforms `donkey` ($75) on heavy `stone` over flat dirt/cobble (17.5m vs 25.7m payback) while staying excluded from rough forest trails.
2. `ox_cart` beats `horse_cart` on heavy `stone` over cobblestone ($577 vs $527 net) while `horse_cart` remains superior on lighter `food` ($573 vs $313 net).
3. On short 6-hex crossings, `barge` (40–47m payback) and `sailboat` (69–81m payback) have long capital payback due to split feeder credit and high monthly upkeep ($5/$8); they only become attractive on longer river/intercontinental corridors. Owner may consider lowering sailboat monthly upkeep or purchase cost if short coastal hops should pay back faster.

## Real Chrome Browser Verification (Desktop & Mobile) & Huge FPS Benchmark

Executed in real Chrome 156 (`http://localhost:29229` CDP) against production `vite preview` (`http://localhost:4173`), with **0 console errors** and **0 page errors**:

- **Desktop (1440×900, DPR 1)**: Start menu (`Small`/`Medium`/`Large`/`Huge`, `Peaceful`/`Conflict`, seed `42`), Quickstart deployment, live map rendering, Company & Nation Tech Tree drawer (all 47 tech buttons, live lifetime cargo counter, locked requirements, Classical/Medieval disabled as `Planned`), Save Game → full page reload → `Continue` enabled (`Small · Seed 42 · Y1 Jan · Peaceful`) → resumed live canvas.
  - Screenshots: [`desktop-start-menu.png`](stage-10.09/desktop-start-menu.png), [`desktop-gameplay-land.png`](stage-10.09/desktop-gameplay-land.png), [`desktop-tech-company.png`](stage-10.09/desktop-tech-company.png), [`desktop-tech-nation.png`](stage-10.09/desktop-tech-nation.png), [`desktop-huge-overview.png`](stage-10.09/desktop-huge-overview.png), [`desktop-huge-zoom062.png`](stage-10.09/desktop-huge-zoom062.png).
- **Mobile (390×844, DPR 2)**: Clean responsive HUD, `-`/`+`/`Home` touch controls, zero horizontal overflow (`scrollWidth = 390`), scrollable Tech Tree drawer updating live cargo counts.
  - Screenshots: [`mobile-gameplay.png`](stage-10.09/mobile-gameplay.png), [`mobile-tech-tree.png`](stage-10.09/mobile-tech-tree.png).
- **Huge Conflict 10s benchmarks (CPU-only VM, no GPU attached)**: a ten-year assisted Huge Conflict game (seed 77, radius 90, 24,571 tiles) is built by `createHugeConflictFixture` and opened through `Continue`. It holds 11 cities (346 pop), 31 vehicles of which **28 were running orders before and after timing**, 2 expeditions, 5 camps, 2 scouts and 7 infantry. The fleet was topped up with granted cash and cloned vehicles. All runs are `1440×900`, DPR 1, 1x speed.

| Run | Zoom | FPS | Mean | p95 | Max | Frames | Target (30 FPS, mean ≤25 ms, p95 ≤33.3 ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Steady overview | 0.45 | **10.7** | 93.69 ms | 116.7 ms | 133.4 ms | 107 | **FAIL** |
| Steady | 0.62 | **25.8** | 38.82 ms | 66.6 ms | 99.9 ms | 258 | **FAIL** |
| Interactive wheel zoom + keyboard pan | starts 0.62 | **32.6** | 30.65 ms | 50.0 ms | 66.7 ms | 327 | **FAIL** (mean and p95) |

  - The interactive run pans part of the map off screen, so it draws less than the steady runs and is not directly comparable.
  - **Correction (2026-12-31)**: the earlier `25.7–26.9 FPS` figures are withdrawn. The "28 active vehicles" run was idle vehicles on a Small 721-tile map, the interactive run left opposite pan keys held, and the "Huge overview" run was a new game without a fleet.
  - **Caveat**: software Canvas2D only. The cause of the drop at zoom 0.45 was not profiled, and GPU/target-hardware results are **NOT TESTED**. City populations are not near their caps in this fixture.
  - The script runs in a disposable browser context, so it does not touch saves in the Chrome profile.

## Acceptance Matrix

| # | Criterion | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Shared national unlocks/age/research pool across founding/save/load; no rivals | **PASS** | `packages/sim/tests/technology.test.ts` (9/9), `npm run verify` (298/298). |
| 2 | Lifetime cargo retained, exact cash, all 3 branch pairs (Early Settlement & Ancient), Classical planned/blocked, legacy v1 migration | **PASS** | Fixed `totalResearchSpent` v1 migration bug in `packages/sim/src/engine.ts`; verified all 3 pairs for Early Settlement & Ancient on both tracks in `technology.test.ts` + 3 live Ancient paths in `audit-stage10.mjs`. |
| 3 | ≥3 fixed seeds per map size, Peaceful/Conflict, no-aid vs assisted, 120-month audit, multiple paths to Ancient | **PASS** | 48 × 120-month runs in [`multi-seed-120m.json`](stage-10.09/multi-seed-120m.json): 24/24 assisted reached Ancient (months 31–48), 0 population errors, 3/3 fresh Ancient paths on seed 42. |
| 4 | Real UI playthrough (desktop & mobile), save/reload, locked/legal actions | **PARTIAL** | Real Chrome desktop & mobile playthroughs verified for land progression, Company/Nation tech trees, and Save/Continue reload with 0 errors and screenshots; processor-chain, housing/cobble, forestry/explorer, and intercontinental sea transfers verified by deterministic sim tests (`ancientProgression.test.ts`, `enterprise.test.ts`, `industry.test.ts`) rather than end-to-end manual UI clicks. |
| 5 | Comparative transport role & net ROI benchmark (all 8 roles) | **PASS** | [`transport-roi-24m.json`](stage-10.09/transport-roi-24m.json) compares runner, donkey, handcart, horse, horse_cart, ox_cart, barge, and sailboat on matched 6-hex corridors and cargo weights after upkeep, with bounded balance notes above. |
| 6 | Huge overview 10s 30 FPS benchmark + interactive pan/zoom | **FAIL (CPU-only VM); GPU NOT TESTED** | 28 running vehicles on Huge Conflict: 10.7 FPS at overview zoom 0.45, 25.8 FPS at zoom 0.62, 32.6 FPS interactive with p95 50 ms (`browser-evidence.json`). |
| 7 | `npm run verify`, `test:regression`, art manifest checks, report & tracker updated | **PASS** | `npm run verify` (exit 0, 298/298), `npm run test:regression` (exit 0, 71/71), transport & waterway validators + Pillow building manifest audit (15 types / 30 frames) pass. |
