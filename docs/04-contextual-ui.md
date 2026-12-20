# Branch 4 — Minimal Contextual UI & Tile Interaction

## Design Goal

Keep the screen open for the miniature living world. Avoid heavy permanent sidebars; instead, expand compact contextual menus directly from whichever hex or transporter the player selects.

## UI Elements (`packages/web/src/ui/appController.ts`)

1. **Minimal Top Floating HUD:**
   - Left pill: Company Funds (`$`), Game Date (`Y1 Jan`), Cities / Total Population, Civilisation Prosperity Score.
   - Right pill: Pause / `1x` / `3x` / `10x` speed controls, Tech Tree drawer toggle, and an **Auto-Start Demo** button (instantly connects Farm, Forest, and Quarry with 3 transporters so you can watch the loop immediately or build from scratch).
2. **Contextual Tile Popover (anchored beside selected hex):**
   - Shows live tile/city/resource stats (e.g., City Population/Housing, Food Surplus, Food Resilience meter, Wealth, Active Project progress; or Resource Production/Stockpile).
   - Dynamically shows only context-valid actions:
     - **Build Road from here** → enters chained Road Mode (hover adjacent hexes to preview dashed line + exact `$cost`, click to build instantaneously and keep extending; right-click or `Esc` to finish).
     - **Build Station** (`$65`) on valid empty tiles.
     - **Upgrade to Cobblestone** (`$30`) on dirt roads once Cobblestone Roads tech is unlocked.
     - **Place Transporter** (shown whenever the tile has a road or building) → expands 2×2 picker for **Human Runner**, **Pack Donkey**, **Pack Horse**, and **Horse & Cart**, placing the vehicle right onto that road and immediately starting route assignment.
3. **Bottom Mode Banner:** Appears only during active Road Building or Route Assignment, with step hints and quick Cancel/Done (`Esc`).
4. **Compact Fleet Strip (bottom-left):** Appears once you own transporters, showing each vehicle's cargo and lifetime earnings; clicking selects it and highlights its route on the map.
5. **Tech Tree Drawer:** Toggled on demand from the top bar, displaying both Player Transport Techs (buyable) and Civilisation Techs (auto-researched with live progress bar + Sponsor button).
