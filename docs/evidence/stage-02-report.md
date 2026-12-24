# Prompt 02 — Road-building interaction and preview

**Date:** 2026-12-25 AEDT  
**Branch:** `chatgpt/prompt-02-road-building` / [PR #13](https://github.com/furg0998/civtransport/pull/13)  
**Base:** [`e194f1a`](https://github.com/furg0998/civtransport/commit/e194f1aae6f3bd780718edb9c622de001e3880d3d57db6a9be26756a61967f3e) (owner-accepted Prompt 01).  
**Implementation commit:** [`8b016c4`](https://github.com/furg0998/civtransport/commit/8b016c44dceebb6fed180dd7b8c93a9c0ab74aa4f1e926cdd1cb6b496a4d647b)  
**Disposition:** Implementation, automated tests and build ready for review; **live visual/DOM acceptance NOT TESTED**. Do not merge without owner review or advance to Prompt 03.

## Understanding and assumption

Clicking adjacent hexes should plan the entry/exit geometry, not immediately and irrevocably purchase a link. The old chained builder charged on each click and silently re-anchored on a disconnected click, making the specified cancellation invariant impossible. This stage keeps the same adjacent-hex interaction and separates planning from one explicit instantaneous Build action. There is no construction timer.

Implementation decisions required by the prompt: plan an entire chain before committing; allow the player to inspect an unaffordable chain, but disable Build and reject it in the sim; Undo removes the last selected link; Cancel, right-click and Esc discard the complete draft. Selecting a surface re-quotes the entire draft and is rejected if incompatible. Existing grades/owners are preserved; players can plan successive routes with different grades. The city simulation continues independently, so unrelated city projects, deliveries or upkeep may still change the network/balance while planning. Cancelling never causes a *player-road* transaction.

## Changes

| File | Change |
| --- | --- |
| `packages/sim/src/engine.ts` | Extract shared edge check/cost/application helpers. Add `previewRoadRoute` to sequentially project touched tile masks/surfaces/owners on copies, and `buildRoadRoute` to validate the whole plan and displayed total before charging once, applying reciprocal masks, cancelling superseded projects and repathing blocked vehicles. No new balancing values, no change to terrain rules or public-road pricing. |
| `packages/web/src/ui/roadPlanner.ts` | Testable staged interaction state: start, hover candidate, append, surface selection, undo, cancel, confirm. |
| `packages/web/src/ui/appController.ts`, `styles.css` | Replace immediate per-click purchase with compact route controls, cost/invalid-state feedback, undo, Build/Cancel and tile ownership labels. Existing inspect/route assignment flows retained. |
| `packages/web/src/renderer/roadDraftGeometry.ts`, `canvasRenderer.ts` | Use the final projected masks with Prompt 01's exact native/fallback paths, not straight lines; delineate selected boundary ports and ownership; mountain-access hints account for pending connections; unaffordable/blocked hover is visibly marked. |
| `packages/sim/tests/roadRoute.test.ts`, `packages/web/tests/roadPlanner.test.ts` | 16 additional tests for pricing, atomicity, repeated existing roads, valid/invalid mountain/bridge paths, public ownership, stale quote, interaction semantics, and geometry agreement in both rendering modes. |
| `artwork/00b/browser_smoke_stage02.py` | Actual running-game interaction harness using canvas clicks and live HUD/buttons; captures seven screenshots and trace when Chromium is available. |
| `artwork/00b/browser_smoke_v3.py` | Update diagnostic cleanup to call the normal cancellation path, rather than resetting the removed anchor field. |
| `docs/04-contextual-ui.md` | Document implementation behavior (not a change to original design outlines). |

All checked-out runtime sources and four atlas assets were verified against main's Git blob hashes before edits. All 11 changed implementation blobs in the commit were verified after upload. No artwork, gameplay balance, worldgen or Prompt 01 geometry implementation changed.

## Acceptance matrix

| Criterion | Status | Evidence |
| --- | --- | --- |
| Player understands the two sides of every intermediate hex | NOT TESTED (live visual) | Projected two-port masks and exact entry/exit surface points tested; canvas port circles and hover direction labels implemented, but visual legibility requires actual play. |
| Preview matches final rendered geometry | PASS (geometry); NOT TESTED (live visual) | Both native and fallback fixture previews are deep-equal as point arrays to the final committed road paths including reciprocal ports and intermediate mountain hub. Atlas assets unchanged. Visual appearance, colours and overlays need owner inspection. |
| Displayed cost matches actual deduction | PASS (simulation/interaction model); NOT TESTED (DOM) | One quote used for banner/button and commit; tests compare against sequential single-edge purchases and reject stale quotes. Deterministic example below. |
| Construction immediate after confirmation | PASS (model); NOT TESTED (DOM/visual) | Confirmation updates all touched live masks, grades, owners, money and infrastructure metrics synchronously, no timer. Hovered-but-not-selected link cannot be committed. |
| Cancelling leaves money/connectivity unchanged | PASS (model); NOT TESTED (DOM) | Planner start, hover, append, undo and cancel leave actual roads and funds unchanged. Browser harness exercises Escape and Cancel. |
| Insufficient funds cannot create partial road | PASS | Fixture with enough money for first segment but not full route rejected atomically; disabled Build plus sim revalidation. No metric or tile changes. |
| Existing links not charged twice | PASS | Both existing public roads and repeated forward/reverse edges within draft cost zero for repeated traversals; repeat build charges zero. |
| All affected hex boundaries reciprocal | PASS | Exact mask projection matches single-edge baseline; tests cover mountain access, bridge grade and invalid/disconnected/out-of-bounds routes. |

Public/player distinction is contextual and in the road draft (gold for existing links with both endpoint tiles public, white other existing links, cyan new). The prototype's ownership is **tile-level**, not per-edge: a link joining mixed ownership is labelled as existing, and building a junction on a public tile does not claim it. No new ownership mechanic was invented.

## Test commands actually executed

| Command | Exit | Result |
| --- | ---: | --- |
| `npm run typecheck` | 0 | Both workspaces pass (Node 24.24.0). |
| `npm test` | 0 | **53/53** across 9 files, 20 sim + 33 web; previous 37 retained, 16 new. Initial fixture failed because a dirt road cannot be constructed on an unroaded mountain; corrected test to use the valid trail and added explicit dirt rejection/mixed-grade plains tests. Final rerun passes. |
| `npm run build` | 0 | TypeScript and Vite production build pass, native terrain/building/transporter art included. |
| `python -m py_compile artwork/00b/browser_smoke_stage02.py` | 0 | Harness parses. |
| Compiled sim Node spot-check | 0 | Seed 42, trail from (3,-2) through (4,-2) to (5,-2): starting $420, quote $83, final $337, masks [1,9,8] exactly match preview. |
| `CHROMIUM_PATH=/usr/bin/chromium python artwork/00b/browser_smoke_stage02.py` | 1 | Launcher points to missing `/usr/lib/chromium/chromium`; process exits 127 before opening the app. Separate local browser preview also refused connection. No screenshots, video, DOM results or visual pass claimed. |

The spot-check explicitly confirms the mountain route: hills, mountain, mountain; centre has E and W ports. The fixture permits the trail rather than illegally constructing dirt on an unroaded mountain.

## Visual evidence and repeatable check

Screenshots are outstanding, not substituted by mock-ups. In an environment with working Chromium:

```sh
npm ci
npm run build
CHROMIUM_PATH=/path/to/chromium python artwork/00b/browser_smoke_stage02.py
```

Expected artifacts at `docs/evidence/stage-02/`: start selection, hover mountain exit and cost, selected full route, actual completed route, second draft, cancellation and insufficient funds screenshots, plus JSON trace. Inspect at 1440×900 zoom 3.2. Confirm:
1. Select (3,-2), Build Road from here, Donkey Trail. Hover/click (4,-2), then (5,-2). Both ports of (4,-2) should read clearly, with terrain-shaped path and $83 total in a paused fresh seed-42 game.
2. Check that actual roads/funds are unchanged until Build; click Build and observe immediate new road and $337 balance.
3. Plan a different route, cancel with Escape; no payment or partial construction.
4. With only $1 in the debug fixture, an unaffordable draft is red and Build disabled.
5. Repeat the already connected route; total $0.
6. Check edge labels/circles, legibility over snow and existing roads, fallback mode, and compact banner at your preferred zoom/window size. This final visual judgement remains open.

## Risks / next step

- Quote is revalidated at confirmation because a city might have built a road or funds changed. If price differs, no money is spent until a new quote is reviewed. The simulation does not pause during normal planning.
- The chosen UI stages one road surface per route (existing road surfaces unaffected). Mixed new grades can be planned in successive transactions; no per-link grade editing added.
- Browser runtime and visual screenshot checks are outstanding. Prompt 00b exact overview FPS benchmark also remains open as recorded in prior reports.
- Request owner inspection of PR #13. Do not auto-merge or begin Prompt 03.

