# Stage 07a — Branching rivers, lakes and seas

**Implementation commit:** `3b2dd13e88fb239ca92ccc0fc58c9c8e9ab2aad3c36257d011ef280654bfa844`. The integrated branch contains subsequent corrections and verification.

**Branch:** `feature/prompt-07-waterways` (owner requested all 07a–07g on one branch in sequence). The seven implementation commits are ordered; the final regression/evidence commit follows them. No merge or 08 work.

**Shared validation:** final `npm run verify` (typecheck, full npm test, production Vite build) and `npm run test:regression` are recorded in [verification summary](stage-07/verification.md). The focused `packages/sim/tests/waterways.test.ts` exercises all 07 stages. Legacy land tests explicitly request `geography: 'legacy'` without changing their expected outcomes. The actual browser attempt failed before launch: Playwright's /usr/bin/chromium wrapper could not find /usr/lib/chromium/chromium. No production browser screenshots, device interactions, consecutive runtime frames or 10-second FPS result are claimed. The 00b benchmark caveat and mean ≤25 ms / p95 ≤33.3 ms overview target remain outstanding.

**Review:** implementation is proposed for owner/integration review, not accepted or visually verified. Candidate numbers are experiments, not permanent balance.

## Understanding and choices

Replace the old fixed corridor on new worlds; protect the original starter placements, 721 tile map and native road/terrain architecture. Seed-dependent deterministic BFS channels avoid protected positions; the default lake is a connected centre plus up to three neighboring full-water tiles (within 6×6), shore hexes retain dry centres. Coastal option has explicit sea and river mouth. Small radius <3 intentionally produces the legacy land arrangement without hydrography; 3–5 is best effort; radius 15 is the supported normal map.

## Acceptance matrix

1. **PASS:** 20 documented mixed inland/coastal seeds (30–49), 721 cells each and reproducible output; smaller radii 1, 2, 3, 5, 8 generate without placement exceptions.
2. **PASS:** reciprocal channel links and outlet-reaching acyclic river graph, with a confluence per tested normal map. Adjacent unlinked water does not form navigable edges.
3. **PASS (simulation):** lake/full-water/shore and sea classification. Shape bounds follow construction (body center plus adjacent tiles); static art is implemented but not visually inspected.
4. **PASS:** capital within two freshwater hexes and every listed fixed terrain/building retained at original coordinate; no deliberate relocations. Original inventories/rates unchanged.
5. **PASS (simulation):** full water road masks rejected; shore masks restrict wet edges in combined stage; river/full-water land building checks remain fail-closed. Existing land fixture passes.
6. **NOT TESTED:** native visual continuity and close/normal/overview captures.

## Changes and evidence

Sim: hydrology.ts, worldgen.ts, types.ts, index.ts; web: waterArt.ts, tileSystem.ts, canvasRenderer.ts, terrainCache.ts; preserved legacy test choices; waterways.test.ts. [Hydrology manifest](stage-07/hydrology-manifest.json) includes coordinates, wet masks, flow and freshwater-distance histograms plus every original placement.

## Owner playtest

Inspect 42 inland and `?coastal=1` coastal at normal/overview and zoom in on junctions and the lake shore; verify starter sites remain accessible.
