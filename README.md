# Civ Transport Game

Playable tech demo and design documentation for a transport-network management game set within an independently developing civilisation.

## Running the Tech Demo

```bash
npm install
npm test          # Run headless Vitest economic & civ-growth scenario suite
npm run dev       # Start interactive browser demo at http://localhost:5173
npm run build     # Typecheck and build @civtransport/sim and @civtransport/web
```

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
- [Devin Prompt Tracker](docs/prompts/TRACKER.md)

### Technical Proposal
- [Technical Architecture & Visual Implementation](sources/05_technical_architecture_and_visual_implementation.md)
