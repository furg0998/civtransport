# Branch 4 — Minimal Contextual UI & Tile Interaction

## Design Goal

Keep the screen open for the miniature living world. Avoid heavy permanent sidebars; instead, expand compact contextual menus directly from whichever hex or transporter the player selects.

## UI Elements (`packages/web/src/ui/appController.ts`)

1. **Minimal Top Floating HUD:**
   - Left pill: Company Funds (`$`), Game Date (`Y1 Jan`), Cities / Total Population, Civilisation Prosperity Score.
   - Right pill: Pause / `1x` / `3x` / `10x` speed controls, Tech Tree drawer toggle, Auto-Start Demo, Sprite Viewer and a **Tips** toggle.
2. **Hover Tooltips:**
   - Optional, enabled by default, with a HUD toggle to disable them.
   - Hovering a transporter shows its name, state, cargo/load status, completed trips and lifetime delivery earnings, plus a hint for assigning/managing its route.
   - Hovering a city shows population/housing, food surplus, wealth, City Hall mail stock and active-project progress/material needs.
   - Hovering a resource producer shows production and stockpile; terrain/building hovers show terrain and road details.
   - Road hovers identify the surface and speed multiplier, whether overtaking is allowed, and relevant construction/access hints.
   - During chained road construction, the tooltip shows the prospective segment cost or the blocking reason.
3. **Contextual Tile Popover (anchored beside selected hex):**
   - Shows live tile/city/resource stats (e.g., City Population/Housing, Food Surplus, Food Resilience meter, Wealth, Active Project progress; or Resource Production/Stockpile).
   - Dynamically shows only context-valid actions:
     - **Build Road from here** → enters chained Road Mode (hover adjacent hexes to preview dashed line + exact `$cost`, click to build instantaneously and keep extending; right-click or `Esc` to finish).
     - **Build Station** (`$65`) on valid empty tiles.
     - **Upgrade to Cobblestone Road** (`$30`) on eligible dirt roads once Cobblestone Roads tech is unlocked.
     - **Place Transporter** (shown whenever the tile has a road or building) → picker for **Human Runner**, **Pack Donkey**, **Pack Horse**, **Horse & Cart**, and **Ox & Cart**; placing the vehicle begins route assignment.
4. **Bottom Mode Banner:** Appears only during active Road Building or Route Assignment, with step hints and quick Cancel/Done (`Esc`).
5. **Compact Fleet Strip (bottom-left):** Appears once you own transporters, showing each vehicle's cargo and lifetime earnings; clicking selects it and highlights its route on the map.
6. **Tech Tree Drawer:** Toggled on demand from the top bar, displaying both Player Transport Techs (buyable) and Civilisation Techs (auto-researched with live progress bar + Sponsor button).

## Route Assignment

- Origin selection auto-suggests Food from a Farm, Wood from a Lumber Camp, Stone from a Quarry, and Mail from a City Hall.
- Mail is only valid for delivery to a different city; the simulation validates the rule rather than relying only on UI filtering.

## Context Menu Stability

Tile and vehicle menus retain their DOM when their rendered content has not changed, updating their position instead. This avoids replaying the pop-in animation and stealing hover/focus during routine refreshes.

## Planned contextual information (not implemented)

After the respective prompts are reviewed, the selected vehicle will expose stamina/actual speed and financial counters; on-demand cargo retention, distance/revenue and profit/trip or profit/time graphs will use shared simulation formulas and disclose estimate assumptions. Preserve compact contextual menus and map space. See [design extension](../outlines/05_transport_endurance_and_delivery_economics.md).

Planned Prompt 06a2 exposes cargo-specific effective units per trip in the existing purchase selector, route assignment and selected vehicle/fleet views; indicate weight-limited capacity in plain text and show actual load/effective limit (e.g. 1/1 Stone). Keep raw weight/strength optional, no mandatory calculations or extra permanent panel. See [design extension](../outlines/05_transport_endurance_and_delivery_economics.md#cargo-weight-and-carrying-strength-owner-approved-direction-2026-12-25).
