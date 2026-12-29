# CivTransport Technical Documentation

Logical documentation for each exploration branch of the initial tech demo, designed to give future sessions and contributors complete context.

## Exploration Branches

- [Branch 0 — Application Structure & Stack ADR](00-architecture-and-stack.md)
- [Branch 1 — World Map, Terrain & Road Network](01-world-map-and-roads.md)
- [Branch 2 — Simulation Variables, Economy, Tech Trees & Scenario Evaluation](02-simulation-and-economy.md)
- [Branch 3 — Art Style, Tile Dimensions & Sprite Animation](03-art-style-and-animation.md)
- [Branch 4 — Minimal Contextual UI & Tile Interaction](04-contextual-ui.md)
- [Branch 5 — Transport Orders & A* Pathfinding](05-transport-orders-and-pathfinding.md)

## Contributor guides

- [Adding technology](adding-technology.md)
- [Adding persistent game data](adding-save-data.md)
- [Save version and fixture contract](save-versions.md)

- [Adding a cargo type (simulation, UI, sprites and acceptance checklist)](adding-cargo.md)
- [Adding military units (simulation, original runner art, saves and tests)](adding-military-units.md)
- [Repository-wide agent instructions](../AGENTS.md)

## Planned design and development

- [Transport endurance, cargo timing and profitability](../outlines/05_transport_endurance_and_delivery_economics.md)
- [Waterways, exploration and settlement design](../outlines/06_waterways_and_exploration.md)
- [Optional rebel conflict and civic defence (09a–09g)](../outlines/09_rebel_conflict_and_civic_defence.md)
- [Section 10 — Technology and early civilisation progression](../outlines/10_technology_and_early_progression.md)
- [Section 11 — Local named games, migration and resilient saves](../outlines/11_save_game_management.md)
- [Longer-term development roadmap](../outlines/07_development_roadmap.md)
- [Incremental Devin prompts and tracker](prompts/README.md)

## Quickstart

```bash
npm install
npm test          # Run headless Vitest economic & civ-growth scenario suite
npm run dev       # Launch playable tech demo at http://localhost:5173
npm run build     # Typecheck and build both packages
```
