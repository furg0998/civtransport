# CivTransport Independent Progress Review — 2026-12-23

**Review date:** 2026-12-23 (AEDT, early review before the scheduled 09:17 run)  
**Repository:** `furg0998/civtransport`  
**Reviewed main commit:** [`f67556f608d2ba37a8becb172d5188099886188a5f06d437ba93e99643a37b7a`](https://github.com/furg0998/civtransport/commit/f67556f608d2ba37a8becb172d5188099886188a5f06d437ba93e99643a37b7a)  
**Prompt 00b PR head:** [`ca3d51dfd96cdbafe12b6b794d046db9c1108762bba95a210943e5f0c9eaa157`](https://github.com/furg0998/civtransport/commit/ca3d51dfd96cdbafe12b6b794d046db9c1108762bba95a210943e5f0c9eaa157)  
**PR:** [#5 — Prompt 00b: smaller hexes, radius-15 map, slender river, viewport culling](https://github.com/furg0998/civtransport/pull/5)  
**Devin session:** [3e00140f](https://app.devin.ai/sessions/3e00140fb0a14104aac8c2899837fa7a)  
**Decision:** **NEEDS CORRECTION — PR #5 left open and unmerged.**

## 1. Repository and schedule status

Branches observed (8): `main`, `review/adversarial-development-prompts`, `glensimon-testchanges`, `devin/1797737484-initial-tech-demo`, `devin/1797742466-mountain-terrain-art`, `devin/1797742468-transporter-sprites`, `devin/1797877222-prompt-00`, and `devin/1797963557-prompt-00b`.

- Latest `main` commit at review time is `f67556f`, a merge of `glensimon-testchanges`. The manual branch is therefore part of the baseline used by PR #5.
- PRs #1–#4 are merged; PR #5 is the only open PR. PR #5 targets `main`, is 3 commits ahead and 0 behind the reviewed main commit.
- Prompt 00 is done. Prompt 00b was marked `READY_FOR_REVIEW` by Devin. Prompt 01 remains queued; there is no Prompt 01 implementation branch or PR.
- Devin's tracker records the 23 December Prompt 00b session and its evidence report.
- PR #5 has one unresolved Devin Review thread identifying the same two world-generation placement defects. I independently confirmed them.
- No GitHub Actions workflow runs were returned for the PR head. The combined commit status contains only Devin Review, currently pending.

The review branch `review/adversarial-development-prompts` was 42 commits behind `main` with no unique commits ahead. It was safely fast-forwarded from `f2d334c` to `f67556f` before recording this review, preserving its history.

## 2. Design authority read

Read the original design outlines:
- `outlines/01_game_concept_and_design_pillars.md`
- `outlines/02_core_gameplay_and_transport.md`
- `outlines/03_civilisation_city_and_economy.md`
- `outlines/04_progression_and_design_decisions.md`

Read the technical proposal:
- `sources/05_technical_architecture_and_visual_implementation.md`

Also read the relevant current implementation records `docs/01-world-map-and-roads.md` and `docs/03-art-style-and-animation.md`, Prompt 00b, the tracker, the stage-00b report, and relevant source/tests.

Design constraints applied:
- The map is a hex grid; logical simulation and rendering remain separate.
- Terrain is persistent; roads/terrain have distinct visual layers.
- The intended world is a miniature illustrated landscape with legible zoom levels.
- Road tiers, mountain variants, bridges and existing transporters must remain intact.
- The original architecture says to render visible terrain only and prioritise simple, purposeful performance.
- The outlines do not establish that future boats must reuse the current road A* implementation. Water navigation, bridges, navigable edges and wharves remain design questions.

## 3. Evidence inspected

- PR #5 changed-file list and base/head comparison: 3 commits ahead, 0 behind; 17 changed paths including the stage report, six JPGs, tracker, worldgen/simulation code, geometry, terrain art and canvas renderer.
- Devin's `docs/evidence/stage-00b-report.md`, including the reported command output and performance table.
- All six committed stage-00b JPG screenshots were decoded and visually inspected: overview, normal zoom, mountain/road close-up, bridge/river close-up, minimum zoom and maximum zoom.
- Source inspected: `geometry.ts`, `canvasRenderer.ts`, `terrainArt.ts`, `worldgen.ts`, `engine.ts`, `config.ts`, and `scenarios.test.ts`.
- Existing manual-branch changes in the PR base were noted, including the fifth transporter (Ox & Cart), Mail cargo, tooltips and related UI. PR #5 does not purport to redesign these systems, but the supplied screenshots do not demonstrate Ox & Cart or Mail.

## 4. Acceptance matrix

| Criterion | Result | Assessment |
|---|---|---|
| Hex radius target ~28–32 px | **PASS** | Source sets `HEX_RADIUS = 30`; art offsets and elevation are scaled from the 52px reference. |
| Expanded map radius ~14–16 | **PASS** | Default radius is 15; expected tile count is 721. |
| Narrow, continuous river corridor | **PASS** | 33 adjacent river hexes; screenshots show a slender channel with edge-to-edge continuity and bridges. |
| Existing tiered roads, mountain variants, bridges and art remain legible | **PASS** | Visually supported by normal and close screenshots; the tested scenarios D/F are reported passing. |
| Viewport culling implemented | **PASS** | `collectVisibleTiles` bounds tile centres and exposes total/visible counts. Report shows 524–544/721 at default zoom and 126/721 at close zoom. |
| Fixed resource and terrain placements survive world generation | **FAIL** | Lumber camp at (9,-8) and southern marsh at (0,8) overlap the river path and are silently skipped. |
| Deterministic generation | **PASS (reported/test source)** | New test checks radius, river continuity and deterministic terrain/building/decor for seed 42. It does not cover all required fixed placements. |
| Typecheck, tests, production build | **PASS — Devin-reported only** | Report supplies exit 0 and 7/7 tests. Commands were not independently executed in this review environment. |
| Smooth panning/zooming and 60fps target | **NOT TESTED / PARTIAL** | No interactive retest on representative hardware. Reported rAF rates are 17–22fps at default zoom, 17–23fps overview/min zoom, and 33–48fps close/max zoom on a GPU-less VM. The VM limitation is credible, but the 60fps target is not demonstrated. |
| Regression of all manual-baseline features (notably Ox & Cart and Mail) | **NOT TESTED** | The new scenario suite's transporter-economics list still tests the original four vehicle kinds; stage screenshots show donkey/runner, not Ox & Cart or Mail. No regression is established, but preservation is not demonstrated. |

## 5. Confirmed defect — two placements silently lost

In `packages/sim/src/worldgen.ts`, the river is carved first and its coordinates are stored in `riverKeys`. The local `setTile()` helper then returns immediately when a fixed placement coordinate is in `riverKeys`, to protect river continuity.

Two newly added fixed placements overlap the river corridor:
- `setTile({ q: 9, r: -8 }, 'forest', 'lumber_camp')`: skipped, so no lumber camp/wood production is created there.
- `setTile({ q: 0, r: 8 }, 'marsh', 'none')`: skipped, so the intended southern marsh/reed terrain is not created there.

I independently reconstructed the deterministic waypoint/hex-line corridor and checked every fixed placement coordinate. These are the two overlaps among the fixed placements. The defect is also identified in an unresolved Devin Review thread.

The new test verifies that every river path coordinate remains river and that the world is deterministic. It does not assert the existence of the fixed outer-ring lumber camp or southern marsh, so 7/7 passing tests do not catch this regression.

**Required correction:** move both placements to nearby non-river coordinates that do not overlap other fixed sites; add assertions for the replacement lumber camp, its wood production/stockpile, and the marsh terrain. Keep the river continuity guard and test intact.

## 6. Additional qualifications

1. **Performance:** viewport culling works, but at whole-map zoom all 721 tiles remain visible and the reported render cost is 37–50ms. The report correctly does not claim 60fps. This is not a blocker for the current correction, but the 60fps target remains unverified on target hardware.
2. **Culling margin naming:** `collectVisibleTiles` subtracts `CULL_MARGIN_BOTTOM` from the top bound and adds `CULL_MARGIN_TOP` to the bottom bound. The margins are therefore applied in the opposite direction to their names. The screenshots show no obvious clipping and both margins appear generous; record as a low-severity code-review note, not a separate rejection reason.
3. **Barge/A* assumption:** a shared hex-tile map representation does not prove that the current road graph/A* supports water travel. Future barge work must define water-edge traversal, direction/current if relevant, bridge interaction, vehicle restrictions and wharves before selecting a pathfinding implementation. No barge implementation is required in 00b.
4. **Manual baseline:** the latest main merge added Ox & Cart and Mail. These should not be removed or regressed by later prompts. Their runtime behavior is not evidenced by the 00b screenshots; this is a coverage gap, not a confirmed regression.

## 7. Review action and decision

A formal **REQUEST_CHANGES** review was submitted on PR #5 (review ID `6467131290`). PR #5 remains open and unmerged. No implementation branch was merged.

Prompt 00b is now recorded as `CHANGES_REQUESTED` in the review tracker. Prompt 01 remains `QUEUED`.

The review branch prompt was clarified to:
- require assertions for all intended fixed resource/special-terrain placements after river carving;
- describe the river as a visual waterway rather than implying boat navigation already works;
- mark reuse of the existing road A* for barges as an undecided future design choice.

## 8. Exact next action

Devin should continue only Prompt 00b on PR #5:
1. Relocate the lumber camp and southern marsh to valid non-river coordinates.
2. Add regression assertions for both placements and their essential properties.
3. Rerun `npm run typecheck`, `npm test`, and `npm run build`; include actual outputs.
4. Refresh affected screenshots/report if the changed placements alter the map presentation.
5. Reconcile the tracker with the independent review and update PR #5.
6. Stop and request re-review. Do not start Prompt 01.

No further implementation or Devin session was started by this review.


---

# Re-review of PR #5 correction — 2026-12-23

**Reviewed main/base commit:** `9e850cb3f87cfefc5de0155c9948985a1e9b677626981e352b33da8907dce4d9`  
**Reviewed PR head:** `0cd944c0261f7b7286c4f90a35c310e55bec3bbc52c3b82776dabe1617383306`  
**PR comparison:** 8 commits ahead, 0 behind.  
**Devin Review status:** success. **GitHub Actions:** no workflow runs returned.  
**Decision:** **NEEDS CORRECTION — PR #5 remains open and unmerged.**

## Correction verification

The original world-generation defect is fixed in the current PR head:

- The lumber camp moved from `(9,-8)` to `(10,-8)`; source confirms forest terrain, `lumber_camp`, wood production rate and initial wood stockpile.
- The southern marsh moved from `(0,8)` to `(0,9)`; source confirms marsh terrain.
- The fixed sites are now collected in exported `FIXED_PLACEMENTS`.
- `generateWorld()` throws if a fixed placement overlaps a river tile rather than silently dropping it.
- The new world-generation test iterates all fixed placements and checks that they are not river coordinates, that each tile exists and has the expected terrain/building, and that farms/lumber camps/quarries have positive production and stockpile. It separately checks both relocated sites, original river coordinates, placement counts, and that a smaller radius-8 map does not throw.
- The radius-15/721-tile, river continuity, dry-capital and deterministic-generation tests remain present.

The correction is coherent with the design and addresses the specific defect raised in the first review. The report records `npm run typecheck`, `npm test` (8/8) and `npm run build` as successful. I inspected the relevant source/test and report, but did not independently execute the commands in this environment.

## Remaining acceptance gap — viewport smoothness

Viewport culling is implemented and the report provides visible/total tile counts. However, the prompt's acceptance criterion also requires panning/zooming to stay smooth, with a 60fps target. The submitted evidence does not establish this:

| View | Reported render time | Reported rAF |
|---|---:|---:|
| Overview, zoom 0.62 | 41–50ms average | 17–22fps |
| Normal, zoom 1.3 | 9–12ms average | 18–22fps |
| Close, zoom 3.2 | 2.4–3.4ms average | 33–47fps |
| Minimum zoom, 0.45 | 37–38ms average | 23fps |
| Maximum zoom, 4.0 | 1.8–2.5ms average | 41–48fps |

The GPU-less VM caveat may explain low absolute frame rates, but that does not demonstrate smoothness on representative hardware. Static screenshots at several zoom levels demonstrate visual legibility, not smooth interaction. In particular, the overview renders all 721 tiles and remains the heaviest view.

**PASS:** culling implementation and visible-tile instrumentation exist.  
**NOT TESTED:** 60fps on representative hardware and interactive pan/zoom smoothness.  
**NOT ACCEPTED:** the full viewport-smoothness acceptance criterion, until credible evidence is supplied or the owner explicitly revises that target.

No further caching/LOD work is prescribed automatically; first establish whether the target hardware actually exhibits jank. Do not broaden the increment without evidence.

## Review action

A second formal **REQUEST_CHANGES** review was submitted on PR #5 (review ID `6467580009`). The original placement finding is resolved; the remaining request concerns only missing performance evidence. PR #5 was not merged.

The main tracker was updated in commit `3ed0ffcb07667e2a51c409c7cff57771ba81d7d417cf7a87d638ed249a8bf3b3` to point at the corrected PR head and record the re-review. Prompt 01 remains queued.

## Exact next action

Before Prompt 00b can be accepted, provide credible representative-hardware evidence for overview, normal and close zoom plus actual pan/zoom interaction, or obtain explicit owner approval to revise the performance acceptance target. Keep the scope to Prompt 00b. Do not start Prompt 01 and do not merge PR #5 while this criterion remains unverified.


---

# Morning recheck — 2026-12-23

**Reviewed main:** `8e83f3bf69f886c5abab2427d6772c0657ff3630e8b66c79889d40988687d118`  
**PR #5 head:** unchanged at `0cd944c0261f7b7286c4f90a35c310e55bec3bbc52c3b82776dabe1617383306`.  
**Decision:** **NEEDS CORRECTION — no new acceptance evidence.**

The updated tracker, PR metadata, full changed-file list and patch, submitted reviews, review threads, status checks, stage report, Prompt 00b, design outlines, and relevant worldgen/test/renderer source were rechecked. The placement correction remains intact: `(10,-8)` lumber camp and `(0,9)` marsh are included in `FIXED_PLACEMENTS`; generation fails fast on river overlap; tests assert all fixed placements and production/stockpile. The renderer still has bounding-box viewport culling and visible-tile counters.

No new PR head or performance evidence has appeared since the previous re-review. The report still records 17–22fps at overview and normal zoom and explicitly does not establish 60fps. This run did not independently execute npm commands, reproduce interactive pan/zoom, or re-render screenshot pixels. GitHub reports Devin Review success but no GitHub Actions workflow runs. Therefore the prior performance blocker remains; do not merge PR #5 or start Prompt 01.

The review branch had no unique commits and was three commits behind main; it was safely fast-forwarded to the reviewed main head. The manual test branch was 13 commits behind main with no unique commits, so no manual-only work was found to reconcile.
