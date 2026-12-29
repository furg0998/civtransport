# CivTransport — agent instructions

## Start here

- Read [the game concept](outlines/01_game_concept_and_design_pillars.md), [technical docs](docs/README.md) and the relevant [development prompt/tracker](docs/prompts/README.md) before changing a game mechanic. The current implementation and owner-approved updates take precedence over historical proposals.
- This repo is a TypeScript npm workspace, not Angular or Godot. `packages/sim` is the deterministic, DOM-free simulation. `packages/web` is the Vite browser client with vanilla DOM UI and Canvas rendering. Import the public simulation API from `@civtransport/sim` in the web package; do not import the browser into sim.
- Keep mechanics, balance, and art changes scoped to the requested feature. Check the current branch and parallel work before editing shared files (especially world generation/engine). Do not merge or deploy without the owner's instruction.
- Preserve the independently developing civilisation, visible transport journeys, fog-of-war boundaries, native pixel art, mobile controls, seeded determinism and save compatibility. Do not expose undiscovered simulation state in UI queries. Avoid new per-frame whole-map work; large-map overview should target 30 FPS.

## Adding persistent data

Read [the save data contributor guide](docs/adding-save-data.md) before adding or changing simulation state, cargo, technology or actors. Maintain historical compatibility and deterministic continuation.

## Adding technology

Read [the technology extension guide](docs/adding-technology.md) before adding a technology. Never enable a planned node without its implemented effect, eligibility and tests. All towns share one national research state.

## Adding cargo

**Read [docs/adding-cargo.md](docs/adding-cargo.md) before implementing any new cargo.** It is the end-to-end checklist, including simulation, UI, artwork, save data and tests.

- Register intrinsic cargo properties in `packages/sim/src/cargoCatalog.ts`; the `ResourceKind` union, cargo lists and common label/weight/payment tables derive from this catalogue. Never repeat a list of all cargo IDs. Use `CARGO_KINDS`, `BULK_CARGO_KINDS`, `cargoRecord`, `emptyCargoStock`, and `producedCargoKinds`.
- Ordinary freight needs a real producer, a reason to deliver it, and an authored native cargo pile in the waterway atlas. Do not call registration alone a complete cargo feature. Do not copy another cargo's economics or sprite silently.
- Existing food resilience, destination-bound mail provenance, station/wharf capacity, shared mixed-cargo hold, final-delivery cash and distance-weighted carrier credits are intentional. Preserve them; ask before introducing new economy rules.
- Ensure every generic view uses the catalogue. Distinct behavioural exceptions should be explicit and tested. Do not change cargo IDs in saves without a migration.

## Adding conflict or military units
 
- Before implementing any conflict milestone, read [the owner-directed optional conflict design](outlines/09_rebel_conflict_and_civic_defence.md) and the authorised 09 prompt(s) in the [tracker](docs/prompts/TRACKER.md). The player is a transport operator, never a military commander. Peaceful mode must be inert and preserve existing gameplay.
- Only one initial combat type (infantry), plus a non-combat scout role. Use the original Piskel runner transporter art as the basis for the first military sprites; see the existing expedition art implementation. Do not replace the original runner/expedition assets.
- Read [docs/adding-military-units.md](docs/adding-military-units.md) for the actual simulation, art, save and test entry points. Future units/advanced conflict mechanics require owner approval.

## Verify and report

1. From the repository root use Node 22+ and `npm ci`.
2. Run `npm run verify` (typecheck both packages, all Vitest tests, production builds). Add or extend focused deterministic tests; never weaken existing assertions to hide regressions.
3. For UI/art work, inspect the actual browser at map and close zoom, mobile and desktop; also test both atlas loaded and procedural fallback. Existing evidence tools live under `artwork/00b`, `docs/evidence`, and `scripts`. Use real rendered evidence when available; distinguish mock Canvas tests from browser evidence.
4. Report exactly what changed, test commands/results, evidence and remaining limitations. Preserve prompt-tracker state for unrelated work. Put implementation on a reviewable branch/PR and leave merging to the owner unless asked.
