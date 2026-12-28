# Civ Transport Game

Playable tech demo and design documentation for a transport-network management game set within an independently developing civilisation.

## Contributor and agent guidance

Read [AGENTS.md](AGENTS.md) and the [cargo extension guide](docs/adding-cargo.md) before extending the game.

## Running the Tech Demo

From a clean checkout, with Node.js 22+ and npm:

```bash
npm ci                 # Install from the committed workspace lockfile
npm run dev            # Start interactive browser demo at http://localhost:5173
npm run test:sim        # All focused headless simulation tests
npm run test:regression # Road, route, vehicle and input regression subset
npm test               # Entire simulation AND web test suite
npm run typecheck       # Check both workspaces independently of the build
npm run build           # Compile simulation and bundle the web app
npm run verify          # Typecheck, full tests, then build (fails on first error)
```

The normal entry point opens a title screen. Choose Small, Medium (default), Large or Huge and an unsigned 32-bit world seed, or generate a random seed. The in-game **Game** menu saves or loads one local browser save, or returns to the title. Saves use IndexedDB and are specific to the browser and website; starting a new game does not overwrite a save. The existing fixed-seed evidence entry point is `?debug=1`.

For fixed-seed screenshot/trace capture, optional browser checks and the
reusable independent-review checklist, see [Regression and evidence guide](docs/evidence/README.md).

## Documents

### Tech Demo Documentation (Branches 0–5)
- [Documentation Index](docs/README.md)
- [Branch 0 — Application Structure & Stack ADR](docs/00-architecture-and-stack.md)
- [Branch 1 — World Map, Terrain & Road Network](docs/01-world-map-and-roads.md)
- [Branch 2 — Simulation Variables, Economy, Tech Trees & Scenario Evaluation](docs/02-simulation-and-economy.md)
- [Branch 3 — Art Style, Tile Dimensions & Sprite Animation](docs/03-art-style-and-animation.md)
- [Branch 4 — Minimal Contextual UI & Tile Interaction](docs/04-contextual-ui.md)
- [Branch 5 — Transport Orders & A* Pathfinding](docs/05-transport-orders-and-pathfinding.md)

### Original Design Outlines
- [Game Concept & Design Pillars](outlines/01_game_concept_and_design_pillars.md)
- [Core Gameplay & Transport Systems](outlines/02_core_gameplay_and_transport.md)
- [Civilisation, Cities & Economy](outlines/03_civilisation_city_and_economy.md)
- [Progression, Decisions & Open Questions](outlines/04_progression_and_design_decisions.md)
- [Transport Endurance, Cargo Timing & Profitability (planned)](outlines/05_transport_endurance_and_delivery_economics.md)
- [Optional rebel conflict and civic defence (planned)](outlines/09_rebel_conflict_and_civic_defence.md)
- [Longer-term development roadmap](outlines/07_development_roadmap.md)
- [Devin Prompt Tracker](docs/prompts/TRACKER.md)

### Technical Proposal
- [Technical Architecture & Visual Implementation](sources/05_technical_architecture_and_visual_implementation.md)
