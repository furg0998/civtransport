# Prompt 08d — Exploration, settlement and early-era validation

## Read first
Read [waterways/exploration design](../../outlines/06_waterways_and_exploration.md), [roadmap](../../outlines/07_development_roadmap.md), [tracker](TRACKER.md), [shared rules](README.md), [evidence guide](../evidence/README.md), relevant source/docs and accepted earlier stage reports including final 06 role-balance refinements. Prerequisite: 08c accepted. Begin only as single NEXT (or recorded IN_PROGRESS); no unrelated changes, no next stage. Config defaults are provisional experiments.

## Scope
Validate integrated world expansion and transport incentives, tune only explicitly provisional expedition/settler/map parameters with disclosed before/after tests. Use equivalent starting conditions and ≥5 fixed seeds including 42; compare no/no-new-road, useful exploration roads, and supplied multimodal networks. Preserve independent growth: the player helps but is not the civilisation. Identify failure modes: deadlock (no revealed frontier), excessive founding, food starvation, inaccessible capital or economy, exploration spam, nonviable barge. Report remaining playability gaps, not next-era implementation.

## Acceptance criteria
- [ ] At least 120 game months per seed for paired scenarios. Record discovered fraction/time, cumulative expeditions, departures/returns/stranded groups, founding/cancellations, measured road vs offroad endurance/reach, city populations, births/deaths, food/resilience, wealth, deliveries and player cash. Determinism verified by repeated seed; population and lot/cash conservation over lifecycle.
- [ ] At least one reproducible scenario where strategically aligned roads measurably increase discovery range or time-to-discover vs no roads, and one viable water-linked settlement and subsequent cargo delivery. Civilisation can explore and expand without player command; no forced road purchase. If not demonstrated, report design/balance failure instead of fabricating a pass.
- [ ] Map freshwater eligibility holds for every city founded; no undiscovered leakage, invalid bridge, duplicate settlement, negative residents, endless blocked/looping expedition or rail/sea feature. Preserve accepted land transport and water-route throughput fixtures; explain all changed economic outcomes.
- [ ] Starter reachable opportunities remain viable across chosen seeds; report meaningful tradeoffs and any bottleneck, not a single optimised seed. Include owner checklist for multi-hour early-era playtest and risks; no claims about enjoyment without playtest.
- [ ] Run 00b exact benchmark where supported: 721 tiles, 1440×900 DPR1, zoom .62, ≥25 active transports plus representative explorers/settlers, 10s mean ≤25 ms/p95 ≤33.3 ms, plus interactive pan/zoom and mobile; actual measured data or NOT TESTED. Preserve all previous caveats.

## Required evidence
Seed-by-seed CSV/JSON and comparative maps, population and economics reconciliations, full benchmark artifacts, documented balance sensitivity and recommendations for later 09 industry design.

Run focused tests, npm run test:regression and npm run verify (or separately typecheck, full npm test, build); record commands, exit codes, counts, seed, fixture and commit. Capture actual production renderer evidence and browser/mobile checks if available; mark absent checks NOT TESTED. Retain exact 00b benchmark caveat/30 FPS target; compare relevant baseline. Write docs/evidence/stage-08d-report.md with PASS/FAIL/NOT TESTED per criterion, assumptions, deviations, files, trace artifacts and owner playtest checklist. Update only this tracker row/log, open PR and stop for review; no auto-merge or auto-advance.
