# Prompt 08a — Fog of war and terrain discovery

## Read first
Read [waterways/exploration design](../../outlines/06_waterways_and_exploration.md), [roadmap](../../outlines/07_development_roadmap.md), [tracker](TRACKER.md), [shared rules](README.md), [evidence guide](../evidence/README.md), relevant source/docs and accepted earlier stage reports including final 06 role-balance refinements. Prerequisite: 07g accepted. Begin only as single NEXT (or recorded IN_PROGRESS); no unrelated changes, no next stage. Config defaults are provisional experiments.

## Scope
Introduce persistent shared civilisation/player discovery state separate from true world. Binary undiscovered/discovered, initial radius 5 around capital (provisional; starter industry and route opportunities must be accessible); preserve deterministic fully revealed regression fixture. Reusable reveal API triggered by observation by civilisation units (actual adventurers 08b). Render unknown terrain with neutral fog at all zooms. Player construction, vehicle purchase/order/route preview, wharf placement, pathfind and selections expose only discovered nodes and edges. World simulation can continue outside visible region, but hidden data must not be exposed to player; no hidden-route shortcuts. Do not add adventurers, settlers, re-fogging/line-of-sight or player-controlled reveal in production.

## Acceptance criteria
- [ ] Seeded initial discovery matches radius rule (or documented starter adjustment); base capital and playable food/wood/stone opportunities visible, remote region hidden. Unknown→discovered monotonic, idempotent reveal independent of frame rate; fixed-state serialization or existing save round-trip retains visibility. QA full-reveal option is explicitly test/debug-only.
- [ ] All hidden terrain/resources, buildings, cities, ownership, water direction/ripples, fleets and map events are masked in map, hover, selection, minimap, city/industry menus, orders, notifications and previews; no leak through prices/path reasons/geographic location, actual screenshot and DOM tests where possible.
- [ ] Attempted road/bridge/wharf purchase, vehicle purchase and order on unknown tile rejected with no cost/state change; known endpoints whose only route passes through unknown tiles unavailable until reveal. Same action on known legal tiles works.
- [ ] Reveal API can expose one tile and neighbours by controlled fixture; new water/road/industry visuals and connectivity become available seamlessly; no regeneration or underlying resource/population adjustment; current normal/overview caching remains effective.
- [ ] Existing 07/06 delivery tests run in full-reveal fixture without hidden-UI side effects; 30 FPS benchmark and mobile pan/zoom/inspect test on normal fogged map.

## Required evidence
Known/unknown/revealed state snapshots and screenshots at zooms, blocked construction and endpoint menu/hover checks, deterministic map visibility trace, benchmark.

Run focused tests, npm run test:regression and npm run verify (or separately typecheck, full npm test, build); record commands, exit codes, counts, seed, fixture and commit. Capture actual production renderer evidence and browser/mobile checks if available; mark absent checks NOT TESTED. Retain exact 00b benchmark caveat/30 FPS target; compare relevant baseline. Write docs/evidence/stage-08a-report.md with PASS/FAIL/NOT TESTED per criterion, assumptions, deviations, files, trace artifacts and owner playtest checklist. Update only this tracker row/log, open PR and stop for review; no auto-merge or auto-advance.
