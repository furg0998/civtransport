# CivTransport Progress Review — 2026-12-21

**Repository:** `furg0998/civtransport`  
**Reviewed branch:** `main`  
**Reviewed commit:** `effe8f65676cc3b8b88eb0d78b1ac94f5947bfc663005d9f86900a6cb4a9a41f`  
**Review outcome:** BLOCKED — waiting for the post-merge baseline audit (Prompt 00).

## Repository and workflow status

- `main` points to `effe8f6`, whose only change over the prior consolidation commit adds `docs/prompts/TRACKER.md` and `docs/prompts/00b-smaller-hexes-and-map-scale.md`.
- The tracker identifies Prompt `00` as `NEXT`, Prompt `00b` as `QUEUED`, and all later prompts as queued.
- No Devin implementation branch for Prompt 00/00b is present. The visible branches remain the three historical Devin branches, `main`, and `review/adversarial-development-prompts`.
- No open pull requests were returned. PRs #1–#3 are already merged, as recorded in the tracker and main's merge history.
- No stage-00 evidence report exists on main. There is no new Devin session recorded after the setup session on 2026-12-20.
- The latest main commit timestamp is 2026-12-20 08:45:32 UTC (19:45:32 AEDT). At this review, there is no repository evidence that today's Prompt 00 session has started or completed.

## Design authority checked

Read the original concept, core transport, civilisation/economy and progression outlines, plus the technical architecture proposal. Also checked the current map/road and art-style branch documents and the current `geometry.ts` and `worldgen.ts` source.

Key constraints reaffirmed:
- Player construction is immediate and costs money.
- The player runs a transport company; the civilisation develops independently.
- Deliveries are physical and visible, and payment follows completed delivery.
- Logical six-edge hex connectivity is separate from terrain-shaped visual road geometry.
- Individual donkeys have their own instructions and movement and should follow the rendered road path.
- The 6×6–8×8 px donkey target is a technical proposal, not a universal pixel size independent of display scale.
- Many economic rates and route-control details remain provisional/open.
- The technical architecture document's Godot 4/C# recommendation is explicitly an initial recommendation, subject to prototyping; the existing TypeScript/Canvas implementation is not rejected solely for differing from it.

## Current baseline observations

The current main source still contains:
- `HEX_RADIUS = 52` in `packages/web/src/renderer/geometry.ts`.
- `generateWorld(seed = 42, radius = 8)` in `packages/sim/src/worldgen.ts`.

The art/map documentation likewise describes the existing 52px radius and radius-8 world. Thus Prompt 00b's smaller-hex/wider-map work is not implemented on the reviewed main commit. The prompt itself is queued, not in progress.

Prompt 00b is sensibly bounded around scale, map radius, terrain proportions and viewport culling, with typecheck/test/build and three zoom screenshots required. Its future river-barge rationale is an additional direction, not an established rule in the original game outlines: the outlines discuss rivers and possible water transport at a broad level, but do not settle barges, wharves or reuse of the existing hex graph as the implementation approach. Treat that as a future proposal, not as authority to implement barges in 00b.

## Acceptance matrix for this review checkpoint

| Criterion | Status | Evidence / reason |
|---|---|---|
| Tracker identifies one next prompt | PASS | Prompt 00 is the sole `NEXT` item. |
| Devin status can be established | PASS | Tracker, branch list, latest commits and open-PR collection agree that no Prompt 00/00b implementation is recorded. |
| Original design authority reviewed | PASS | Original outlines and technical proposal inspected. |
| Post-merge runtime baseline independently verified | NOT TESTED | No Prompt 00 report, fresh screenshots or test outputs were available in the repository. |
| Smaller hex/map scale implemented | FAIL (not yet attempted) | Main still uses radius 52 and world radius 8; 00b is QUEUED. |
| Build, tests and browser behaviour verified for this checkpoint | NOT TESTED | No commands executed in a local checkout; no new test output supplied. |

## Findings and blockers

1. **Prompt 00 is still the required next action.** Do not skip directly to 00b. The purpose is to establish a post-PR#2/#3 baseline and catch regressions introduced by consolidation before changing map scale.
2. **No work is ready to merge.** There is no open PR or current Devin implementation branch to review.
3. **Do not infer visual compliance from documentation.** The art-style document claims that sprites follow the same Bezier road curve, but the post-merge runtime still needs direct inspection and visual evidence.
4. **00b's river-barge framing must remain provisional.** Keep the increment to scale and rendering performance; do not add barges/wharves or make waterway gameplay decisions without owner approval.
5. **Prompt 00 evidence remains the exact blocker:** actual application screenshots (or explicit inability to run), source/test mapping, exact commands and outputs, risks, and a clear recommendation.

## Decision and next action

**Decision: BLOCKED pending Prompt 00; no implementation accepted and nothing merged.**

Devin should take only `docs/prompts/00-baseline-audit.md` on a fresh branch from current main, make no code or design-document changes, and create `docs/evidence/stage-00-report.md`. The reviewer should then inspect that exact commit, the report, code, test output and visual evidence before marking Prompt 00 complete or allowing Prompt 00b to start.

## Evidence sources

- [Reviewed main commit](https://github.com/furg0998/civtransport/commit/effe8f65676cc3b8b88eb0d78b1ac94f5947bfc663005d9f86900a6cb4a9a41f)
- [Prompt tracker](https://github.com/furg0998/civtransport/blob/main/docs/prompts/TRACKER.md)
- [Prompt 00](https://github.com/furg0998/civtransport/blob/main/docs/prompts/00-baseline-audit.md)
- [Prompt 00b](https://github.com/furg0998/civtransport/blob/main/docs/prompts/00b-smaller-hexes-and-map-scale.md)
- [Initial tech-demo review](https://github.com/furg0998/civtransport/blob/main/docs/reviews/2026-12-20-initial-tech-demo-review.md)
