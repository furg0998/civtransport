# Branch 0 — Application Structure & Stack ADR

## Architecture Decision: TypeScript + HTML5 Canvas 2D + Vitest (instead of Godot 4 + C#)

The original source proposal suggested Godot 4 + C#. For this tech demo and rapid iteration phase, we chose **TypeScript (strict mode) + Vite + HTML5 Canvas 2D + Vitest** with a strict two-package workspace split:

| Criterion | Godot 4 + C# | TypeScript + Canvas 2D + Vitest |
|---|---|---|
| Instant browser playability | Godot 4 C# does **not** support Web/WASM export | Runs natively in any browser via Vite |
| Headless economic scenario tests | Requires .NET SDK & test project setup | Pure TS `packages/sim` runs 5 multi-year scenarios in ~40ms via Vitest |
| 2D Settlers-style rendering | Strong, but needs GPU/desktop runtime | Layered Canvas 2D works crisply on HiDPI displays and headless/no-GPU machines |
| Portability to desktop/Godot | Native desktop only | Wraps cleanly in Tauri/Electron, or `packages/sim` ports 1:1 to C# because it has zero renderer dependencies |

## Monorepo Layout

```text
civtransport/
├── packages/
│   ├── sim/                 # Pure headless TypeScript simulation (ZERO DOM/Canvas imports)
│   │   ├── src/
│   │   │   ├── hex.ts       # Axial hex math & 6-bit edge connectivity bitmasks
│   │   │   ├── types.ts     # Core data contracts (tiles, cities, vehicles, techs, events)
│   │   │   ├── config.ts    # Data-driven terrain, vehicle, cargo, and tech definitions
│   │   │   ├── worldgen.ts  # Seeded deterministic hex map generator
│   │   │   ├── pathfinding.ts # A* road-graph pathfinder with vehicle-terrain rules
│   │   │   └── engine.ts    # GameSimulation fixed-timestep engine
│   │   └── tests/
│   │       └── scenarios.test.ts # Branch 2 economic & civ-growth scenario suite
│   └── web/                 # Vite browser client (renderer + minimal contextual UI)
│       └── src/
│           ├── renderer/
│           │   ├── geometry.ts       # Oblique 2.5D hex projection & Bezier road curves
│           │   ├── terrainArt.ts     # Settlers-style layered terrain, roads & buildings
│           │   ├── sprites.ts        # Animated directional transporter sprites
│           │   └── canvasRenderer.ts # Camera pan/zoom, hit-testing, popups & overlays
│           ├── ui/
│           │   └── appController.ts  # Minimal HUD, contextual tile menu & order flow
│           ├── styles.css
│           └── main.ts
├── docs/                    # Branch 0–5 documentation for future sessions
├── outlines/                # Original design outlines
└── sources/                 # Original technical architecture proposal
```

## Key Architectural Invariant

`packages/sim` must never import browser, DOM, or rendering APIs. All game rules, economic formulas, pathfinding, and city AI live exclusively in `packages/sim` so they remain deterministic, serializable, and testable headlessly.
