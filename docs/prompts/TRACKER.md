# CivTransport Prompt Tracker

Single source of truth for sequential, **one-prompt-per-session** development and independent OpenAI review.

## Rules of Engagement

1. **One prompt per session:** A new Devin session must read this file first, take **only** the single prompt currently marked `NEXT` (or `IN_PROGRESS` if resuming), and **never** roll into the following prompt automatically.
2. **Status transitions:**
   - `QUEUED` — Not started yet.
   - `NEXT` — Approved by the owner to start in the next Devin session.
   - `IN_PROGRESS` — Currently being worked on (record branch & session URL below).
   - `READY_FOR_REVIEW` — Devin finished implementation, tests, and evidence report, opened a PR, and stopped.
   - `CHANGES_REQUESTED` — OpenAI / owner review found issues to fix before advancing.
   - `DONE` — Reviewed by OpenAI, accepted by the owner, and merged to `main`.
3. **Baseline awareness:** The original prompts (`00`–`06`) were written against the initial tech demo. **`main` now already includes:**
   - [PR #1](https://github.com/furg0998/civtransport/pull/1): Initial tech demo, headless economy sim, and docs.
   - [PR #2](https://github.com/furg0998/civtransport/pull/2): Upgraded transporter sprites + Sprite Viewer.
   - [PR #3](https://github.com/furg0998/civtransport/pull/3): 5 deterministic mountain variants, terrain art polish, tiered roads (`trail` / `dirt` / `cobble` / `bridge`), terrain restrictions, speed modifiers, and mountain pass overlays.
   - `review/adversarial-development-prompts`: Original review and Prompts `00`–`06`.
   - **Important:** Do **not** revert or strip PR #2 or PR #3 features when executing Prompts `01`–`06`; adapt those prompts to preserve tiered roads, mountain variants, and upgraded sprites.

## Prompt Queue

| Order | ID | Prompt | Status | Branch / PR | Commit | Evidence Report | OpenAI Review |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `00` | [Baseline Audit (post-merge main)](./00-baseline-audit.md) | `DONE` | `devin/1797877222-prompt-00` / [PR #4 merged](https://github.com/furg0998/civtransport/pull/4) | [`d4ec0c2`](https://github.com/furg0998/civtransport/commit/d4ec0c281c52367fa4a1978cfcd3770121de5a9426b1d101bc09dd22a3ab218e) | [`docs/evidence/stage-00-report.md`](../evidence/stage-00-report.md) | Accepted 2026-12-22 |
| 2 | `00b` | [Smaller Hexes & Map Scale](./00b-smaller-hexes-and-map-scale.md) | `CHANGES_REQUESTED` | `devin/1797963557-prompt-00b` / [PR #5 open](https://github.com/furg0998/civtransport/pull/5) | [`0cd944c`](https://github.com/furg0998/civtransport/commit/0cd944c0261f7b7286c4f90a35c310e55bec3bbc52c3b82776dabe1617383306) | [`docs/evidence/stage-00b-report.md`](../evidence/stage-00b-report.md) | Placement correction verified; performance evidence outstanding 2026-12-23 |
| 3 | `01` | [Per-Hex Road Geometry & Continuity](./01-road-geometry-and-continuity.md) *(preserve road tiers)* | `QUEUED` | — | — | `docs/evidence/stage-01-report.md` | Pending |
| 4 | `02` | [Road-Building Interaction & Preview](./02-road-building-interaction.md) *(preserve road tiers)* | `QUEUED` | — | — | `docs/evidence/stage-02-report.md` | Pending |
| 5 | `03` | [Donkey Scale & Path Following](./03-donkey-scale-and-path-following.md) *(calibrate to smaller hexes)* | `QUEUED` | — | — | `docs/evidence/stage-03-report.md` | Pending |
| 6 | `04` | [Independent Donkey Orders](./04-independent-donkey-orders.md) | `QUEUED` | — | — | `docs/evidence/stage-04-report.md` | Pending |
| 7 | `05` | [Civilisation & Economy Assumptions](./05-civilisation-and-economy-assumptions.md) | `QUEUED` | — | — | `docs/evidence/stage-05-report.md` | Pending |
| 8 | `06` | [Evidence & Regression Process](./06-evidence-and-regression-process.md) | `QUEUED` | — | — | `docs/evidence/stage-06-report.md` | Pending |
| 9 | `07` | River Barges & Wharves *(prompt TBD after `06`)* | `QUEUED` | — | — | — | Pending |

 > **Owner note:** Prompt `00` was independently accepted and merged in PR #4 on 2026-12-22. Prompt `00b` remains `CHANGES_REQUESTED`: placement corrections are verified, but overview performance is below target. The active follow-up target is 30 FPS at zoom 0.62 across all 721 tiles; the prompt now specifies profiling-led improvements (static terrain/feature caching, territory ownership precomputation, road geometry caching, and overview LOD only if measured necessary). Do not start Prompt `01` until 00b is accepted. |


## Instructions for Each New Devin Session

1. Read `docs/prompts/TRACKER.md` and find the single row marked `NEXT`.
2. Create a new branch off `main` (`devin/<timestamp>-prompt-<id>`).
3. Update that row's status to `IN_PROGRESS` and add a row to the **Session Log** below.
4. Read the linked prompt file in full and complete **only** that prompt's bounded scope.
5. Run `npm run typecheck`, `npm test`, and `npm run build` (using Node v24 at `/home/ubuntu/.nvm/versions/node/v24.22.3/bin` if needed).
6. Write the stage evidence report (`docs/evidence/stage-<id>-report.md`) with real screenshots/test outputs, update the tracker row to `READY_FOR_REVIEW` with PR link & commit SHA, open a PR targeting `main`, and **stop**.

## Session Log

| Date (AEDT) | Prompt ID | Devin Session | Branch / PR | Outcome | Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-20 | Setup | [be100309](https://app.devin.ai/sessions/be100309b3b44ae089bd2816f7827b4c) | `main` (merged PRs #1, #2, #3 + review branch) | `DONE` | Consolidated all 4 branches and initialized `TRACKER.md` + `00b-smaller-hexes-and-map-scale.md`. |
| 2026-12-22 | `00` | [e7fda182](https://app.devin.ai/sessions/e7fda182ef62465b92e5034ef789b2b5) | `devin/1797877222-prompt-00` / [PR #4](https://github.com/furg0998/civtransport/pull/4) | `READY_FOR_REVIEW` | Audited main `b3b9b53` (no code changes). typecheck/test (6/6)/build pass; 12 runtime screenshots. Top risks: spoke road geometry kinks, implicit entry/exit road building, donkey 29×31 px at default zoom vs 6–8 px target. Recommendation: READY FOR PROMPT 01 (take `00b` next per queue). Note: git proxy returned HTTP 403 for fetch/push, so the branch was pushed via the GitHub API. |
| 2026-12-23 | `00b` | [3e00140f](https://app.devin.ai/sessions/3e00140fb0a14104aac8c2899837fa7a) | `devin/1797963557-prompt-00b` / [PR #5](https://github.com/furg0998/civtransport/pull/5) | `READY_FOR_REVIEW` | Implemented 30px hexes, radius-15/721-hex world, continuous 33-hex river, art scaling, viewport culling and pine sprite cache. Devin reports typecheck/build pass, 7/7 tests and six runtime screenshots. Independent review found two fixed placements silently skipped by river overlap; PR #5 now has REQUEST_CHANGES. |
| 2026-12-23 | `00b` fix | [3e00140f](https://app.devin.ai/sessions/3e00140fb0a14104aac8c2899837fa7a) | `devin/1797963557-prompt-00b` / [PR #5](https://github.com/furg0998/civtransport/pull/5) | `READY_FOR_REVIEW` | Moved lumber camp `(9,-8)`→`(10,-8)` and marsh `(0,8)`→`(0,9)`; generator now throws on river overlap; added all-fixed-placement production/terrain test; Devin reports typecheck/build and 8/8 tests pass; six screenshots refreshed. Settlement spacing retains owner's 5–9 resolution. |

## Independent Review Log

| Review date (AEDT) | Reviewed main commit | Prompt status observed | Evidence inspected | Criteria / findings | Decision | Next action |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-21 | [`effe8f6`](https://github.com/furg0998/civtransport/commit/effe8f65676cc3b8b88eb0d78b1ac94f5947bfc663005d9f86900a6cb4a9a41f) | `00 NEXT`; `00b QUEUED`; no Devin session or active PR recorded | Main branch/tree, recent commits, branch heads, PR collection, tracker, Prompts 00/00b, original design outlines, technical architecture, current geometry/worldgen and art/map docs | **PASS:** queue order and tracker are explicit; 00b is bounded and calls for visual/performance evidence. **NOT TESTED:** current runtime, tests, screenshots and post-merge baseline behaviour; no stage-00 report exists. **Finding:** current `geometry.ts` still documents 52px hex radius and `worldgen.ts` defaults to radius 8; 00b is queued, not underway. River barges are a future proposal, not an established core design decision. | `blocked` pending Prompt 00 audit; no implementation increment is ready to accept | Devin should take only Prompt 00, audit current main without code changes, provide actual screenshots or explicitly state inability, and produce `stage-00-report.md`. Do not start 00b until 00 is independently reviewed. |


| 2026-12-22 | [`95544e9`](https://github.com/furg0998/civtransport/commit/95544e9762a41a47b5c1a0e0723458b753a8c01fefb4e7c915622055ccca83a0) | `00 DONE`; `00b NEXT`; no active Prompt 00b branch/session/PR observed | PR #4, stage-00 report, 12 referenced screenshot artifacts (present; pixels not independently rendered here), tracker, Prompt 00b, original design outlines and technical architecture; source cross-checks in geometry.ts, terrainArt.ts, engine.ts, config.ts | **PASS:** audit-only scope; detailed architecture and design mapping; reported typecheck/build pass and 6/6 tests; screenshot artifacts committed; road and interaction mismatches corroborated by source. **NOT TESTED:** commands not rerun independently; screenshots not visually rendered in this environment. City-wealth formula discrepancy is real but the design formula is explicitly illustrative/provisional. | `accepted` — PR #4 merged; no gameplay code changed | Devin should start only Prompt 00b. Keep barges/wharves out of scope; graph reuse is a proposal, not an established design decision. |

| 2026-12-23 | [`f67556f`](https://github.com/furg0998/civtransport/commit/f67556f608d2ba37a8becb172d5188099886188a5f06d437ba93e99643a37b7a) | `00b READY_FOR_REVIEW`; PR #5 open; `01 QUEUED` | Devin's stage-00b report; all six JPG screenshots (pixels inspected); PR #5 file list and diff summary; unresolved Devin Review thread; current `worldgen.ts`, `geometry.ts`, `canvasRenderer.ts`, `terrainArt.ts`, `config.ts`, `engine.ts`, `scenarios.test.ts`; original four design outlines; technical architecture proposal; docs 01 and 03; branch list, recent commits, PR list and status checks. | **PASS:** hex radius 30; map radius 15 / 721 tiles; continuous 33-hex river; six runtime screenshots visually inspected; tiered roads, mountain variants, bridges and art scale visibly preserved; viewport culling implemented; PR is 3 commits ahead and 0 behind current main. **FAIL:** fixed lumber camp at `(9,-8)` and reed marsh at `(0,8)` are both on `riverCorridor()` and are silently skipped by `setTile()`'s river guard; no test asserts those placements. **NOT TESTED:** independent execution of typecheck/tests/build; 60 fps on target hardware; interactive panning/zooming outside Devin's captured sessions; behavior on a representative GPU. Devin reports typecheck/build pass and 7/7 tests, but no GitHub Actions run or successful status check is present (Devin Review status pending). **Design qualification:** river tiles remain part of the hex map, but reuse of existing road A* for future barges is not an established design decision; navigable water edges and vehicle semantics remain open. | `needs correction` — formal REQUEST_CHANGES review submitted on PR #5; leave unmerged. | Devin to relocate the two affected fixed placements to non-river hexes and add assertions for the lumber camp/building production and marsh terrain, rerun the three required commands, refresh affected screenshots/report if visuals change, update tracker and PR, then stop for re-review. Do not begin Prompt `01`. |

| 2026-12-23 (re-review) | [`9e850cb`](https://github.com/furg0998/civtransport/commit/9e850cb3f87cfefc5de0155c9948985a1e9b677626981e352b33da8907dce4d9) | `00b READY_FOR_REVIEW`; PR #5 updated to [`0cd944c`](https://github.com/furg0998/civtransport/commit/0cd944c0261f7b7286c4f90a35c310e55bec3bbc52c3b82776dabe1617383306); `01 QUEUED` | Updated worldgen, full relevant test section, revised stage-00b report, Prompt 00b, all 17 PR paths, current branch/base comparison (8 ahead/0 behind), commit diff, Devin Review status, review threads, overview and bridge/river screenshots. | **PASS:** lumber camp relocated to `(10,-8)` with wood production/stockpile; marsh relocated to `(0,9)`; all fixed placements are enumerated and asserted for non-river coordinate, terrain/building and production/stockpile; generator now throws on river overlap; radius-15 determinism/river tests remain; report records typecheck/build and 8/8 tests; screenshots show coherent expanded map and continuous channel. **NOT TESTED:** independent execution of npm commands; GitHub Actions (no workflow runs); real-device 60fps; interactive pan/zoom. **FAIL / NOT DEMONSTRATED:** prompt acceptance criterion for smooth panning/zooming: report records 41–50ms render at overview (17–22 rAF fps) and explicitly says 60fps is not established; normal zoom reports 9–12ms render but 18–22 rAF fps. Culling is implemented, but smoothness on target hardware is unproven. | `needs correction` — original placement defect fixed; formal REQUEST_CHANGES re-review submitted (ID `6467580009`) because the remaining performance acceptance criterion lacks evidence. PR #5 remains open/unmerged. | Provide credible representative-hardware performance and interactive pan/zoom evidence, or explicitly revise the target/acceptance criterion with owner approval. Do not start Prompt `01` until Prompt 00b is accepted. |
