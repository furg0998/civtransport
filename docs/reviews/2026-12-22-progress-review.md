# CivTransport Progress Review — 2026-12-22

**Repository:** `furg0998/civtransport`  
**Baseline reviewed:** `b3b9b539d6e4c2096238aec3cb520b01d6b67d720967c9761d300b641f242d5a`  
**Prompt 00 branch head:** `d9292f5baae8640b494b3a56b9733336f57d69bbb0b39b702eb9ee23e084e3b1`  
**Prompt 00 report commit:** `d4ec0c281c52367fa4a1978cfcd3770121de5a9426b1d101bc09dd22a3ab218e`  
**PR:** [#4 — Prompt 00 baseline audit](https://github.com/furg0998/civtransport/pull/4)  
**Decision:** ACCEPTED; PR #4 merged.

## Workflow status

- Prompt `00`: `DONE`, independently accepted and merged in PR #4.
- Prompt `00b`: `NEXT`; no active Prompt 00b branch, session, report or PR was visible at review time.
- Prompts `01`–`07`: queued.
- PR #4 targeted `main`, was cleanly mergeable, and contained documentation plus 12 screenshot artifacts only. No gameplay code changed.
- Merge commit: `95544e9762a41a47b5c1a0e0723458b753a8c01fefb4e7c915622055ccca83a0`.

## Design authority and evidence inspected

Read the four original design outlines and the technical architecture proposal. Inspected Devin's stage-00 report, tracker, Prompt 00b, PR #4 metadata and changed-file list. Cross-checked claims against `geometry.ts`, `terrainArt.ts`, `engine.ts` and `config.ts`.

The stage report records `npm run typecheck` exit 0, `npm test` exit 0 (6/6), and `npm run build` exit 0. It identifies a real browser run and lists 12 screenshot files. The screenshot artifacts are present in the PR; their pixels were not independently rendered in this review environment, and the commands were not rerun independently. Runtime visual claims are therefore supported by Devin's evidence, not independently reproduced here.

## Acceptance matrix

| Criterion | Status | Assessment |
|---|---|---|
| Prompt 00 makes no code changes | PASS | PR #4 changed the evidence report, screenshots and tracker only. |
| Architecture map and audit questions | PASS | Detailed file/symbol mapping and answers supplied. |
| Design requirements mapped to implementation/tests | PASS | Requirement matrix included, with gaps identified. |
| Exact test/build results supplied | PASS (reported) | Outputs and exit codes included; not rerun independently. |
| Real visual evidence artifacts supplied | PASS (artifact presence) | 12 JPG artifacts listed and committed; pixels not independently inspected here. |
| Provisional values/open questions distinguished | PASS | Economic and routing uncertainties are explicitly preserved. |
| Next prompt recommendation aligns with tracker | PASS with clarification | Report says “Prompt 01” generically but clarifies that `00b` is next; queue order governs. |

## Findings

1. **Road geometry mismatch is source-supported.** `drawHexRoads` draws one centre-to-edge quadratic spoke per connected edge. A two-edge through-road therefore meets at a hub rather than forming one continuous entry-to-exit curve. Vehicle movement uses the same per-edge curves, so it follows those spokes, including their kinks. Route highlights and road-build preview are straight centre-to-centre lines rather than the rendered road.
2. **Road-building interaction differs from the stated direction.** The UI chains adjacent-hex clicks; the player does not explicitly select entry and exit sides of each hex. This is a genuine design mismatch.
3. **Donkey scale is materially larger than the technical proposal's target.** The reported measurements are plausible given world-scale sprite drawing and camera zoom. The 6×6/8×8 target is a guide dependent on display scale, not an absolute pixel count.
4. **City-wealth formula discrepancy is real but not a settled balance requirement.** `engine.ts` multiplies `CITY_WEALTH_PER_100_CARGO` by four and credits only the destination. Outline 03 describes an earlier illustrative two-units-per-100 rule split between origin and destination, explicitly not final. Preserve this as an issue for later economy review; do not rebalance during 00b.
5. **Prompt 00b contains a provisional technical assumption.** Reusing river hexes, the `HexTile` graph and A* for future barges is a proposal, not a confirmed barge/wharf design. The original outlines discuss river craft and navigable waterways broadly but do not establish that implementation architecture.

## Decision

**ACCEPTED.** Prompt 00 fulfilled its audit-only purpose with no code changes, a detailed evidence report, test/build output summaries and committed screenshot artifacts. PR #4 was cleanly mergeable and has been merged without changing gameplay code.

## Exact next action

Devin should take **Prompt 00b only** from current `main`: reduce hex scale, expand map radius, tune terrain proportions and viewport culling, preserve existing road tiers/mountain art/sprites, and provide three zoom screenshots plus exact test/build output. Do not include road-geometry redesign, explicit road-building interaction, donkey rescaling as a separate task, barges or wharves. Do not start Prompt 01 until Prompt 00b is independently reviewed and accepted.

## Links

- [PR #4](https://github.com/furg0998/civtransport/pull/4)
- [Stage 00 evidence report](https://github.com/furg0998/civtransport/blob/main/docs/evidence/stage-00-report.md)
- [Prompt tracker](https://github.com/furg0998/civtransport/blob/main/docs/prompts/TRACKER.md)
- [Prompt 00b](https://github.com/furg0998/civtransport/blob/main/docs/prompts/00b-smaller-hexes-and-map-scale.md)
