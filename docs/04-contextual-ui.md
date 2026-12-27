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
   - During staged road planning, the tooltip shows the prospective entry/exit directions, incremental cost and total, or the blocking reason. The canvas shows feedback even when Tips are off.
3. **Contextual Tile Popover (anchored beside selected hex):**
   - Shows live tile/city/resource stats (e.g., City Population/Housing, Food Surplus, Food Resilience meter, Wealth, Active Project progress; or Resource Production/Stockpile).
   - Dynamically shows only context-valid actions:
     - **Build Road from here** → enters staged Road Mode. Hover adjacent hexes to see the terrain-shaped path and exact proposed cost; click to append. The chosen route shows connected sides, total cost and existing/public links. **Build** confirms the entire draft instantly; Undo removes the last selection, and Cancel/right-click/`Esc` discard the whole draft without charging or building. The selected surface applies to newly roaded tiles only; existing grades and owners are preserved.
     - **Build Station** (`$65`) on valid empty tiles.
     - **Upgrade to Cobblestone Road** (`$30`) on eligible dirt roads once Cobblestone Roads tech is unlocked.
     - **Place Transporter** (shown whenever the tile has a road or building) → picker for **Human Runner**, **Pack Donkey**, **Pack Horse**, **Horse & Cart**, and **Ox & Cart**; placing the vehicle begins route assignment.
4. **Bottom Mode Banner:** Appears only during active Road Building or Route Assignment, with step hints and Cancel (`Esc`). Road planning adds a visible total, Undo and an affordability-gated Build button.
5. **Transporters window:** On demand from the HUD (More on narrow/touch screens); no permanent fleet strip. Filter by name, type, status and cargo, and sort name, type, status, load, trips, earnings or operating profit. Selecting a row closes the window and centres the map on the transporter with its normal context controls.
6. **Tech Tree Drawer:** Toggled on demand from the top bar, displaying both Player Transport Techs (buyable) and Civilisation Techs (auto-researched with live progress bar + Sponsor button).
7. **Recommended tasks window:** On demand from the HUD. Up to 16 live, ranked suggestions from known food deficits, visible construction quotas and city-to-city mail; identify available stock, source/destination, distance, existing donkey-road connectivity and active land service where relevant. Link to source and town inspection; never reveal hidden terrain, dispatch a vehicle or promise profit. Recompute only while open, at most once per second. Farm map labels use a wheat icon and stock count. Stations show per-cargo stockpile gauges and live cargo piles in the world, using the wharf cargo artwork and the station's own per-cargo limit.

## Road planning (Prompt 02)

The simulation quotes and validates the entire selected sequence against projected masks using the same cost and access rules as single-edge construction, including mountain passes and bridges. The renderer previews those projected masks with Prompt 01's shared path geometry (native and fallback). Port circles identify the connected sides. Cyan marks new links; gold marks existing links whose endpoint tiles are both public; white marks other existing links. Ownership is also shown in the contextual tile information. The prototype retains tile-level ownership, not per-edge ownership.

A draft never mutates the live network. Unaffordable drafts can be inspected but cannot be built. A nonadjacent or terrain-blocked click leaves the draft unchanged. On confirmation the simulation revalidates the entire path, recalculates its price, rejects stale quotes, charges once and applies all reciprocal links together. Changes due to independently developing cities are reflected in the live quote.

## Route Assignment

- Origin selection auto-suggests Food from a Farm, Wood from a Lumber Camp, Stone from a Quarry, and Mail from a City Hall.
- Mail must be collected from a City Hall and delivered to a different city, never a station; the simulation validates the rule rather than relying only on UI filtering.
- The selected vehicle shows its independent route (named origin and destination), assigned cargo and one-time/continuous setting, actual cargo and capacity, state, blocked reason, completed trips and lifetime delivery earnings. An edited order starts from that vehicle's own cargo/repeat settings; a vehicle carrying goods cannot switch cargo. A blocked assignment is displayed distinctly from a started route.

## Context Menu Stability

Tile and vehicle menus retain their DOM when their rendered content has not changed, updating their position instead. This avoids replaying the pop-in animation and stealing hover/focus during routine refreshes.

## Planned contextual information (not implemented)

After the respective prompts are reviewed, the selected vehicle will expose stamina/actual speed and financial counters; on-demand cargo retention, distance/revenue and profit/trip or profit/time graphs will use shared simulation formulas and disclose estimate assumptions. Preserve compact contextual menus and map space. See [design extension](../outlines/05_transport_endurance_and_delivery_economics.md).

Planned Prompt 06a2 exposes cargo-specific effective units per trip in the existing purchase selector, route assignment and selected vehicle/fleet views; indicate weight-limited capacity in plain text and show actual load/effective limit (e.g. 1/1 Stone). Keep raw weight/strength optional, no mandatory calculations or extra permanent panel. See [design extension](../outlines/05_transport_endurance_and_delivery_economics.md#cargo-weight-and-carrying-strength-owner-approved-direction-2026-12-25).

## Touch and small-screen controls

- Tap a hex or transporter to inspect it; drag the map with one finger to pan. Pinch with two fingers to zoom around the moving midpoint.
- A drag, pinch, cancelled contact or release over an overlay must never select a hex, append a road draft or assign an order. A small amount of tap jitter is tolerated.
- The on-screen **− / + / Home** buttons zoom out/in around the view centre and return to the initial camera view without changing the simulation.
- On a narrow window or touch-first device, the HUD stays compact; secondary tools (Transporters, Tasks, Economics, Sprites, Tips and Auto-Start Demo) are under **More**. Tile and vehicle details open in a scrollable bottom panel, the on-demand fleet table scrolls horizontally, and build/order controls occupy a separate bottom area with large tap targets.
- Road planning uses successive taps on adjacent tiles; Undo, Build and Cancel remain explicit buttons. Delivery assignment uses successive origin and destination taps with the existing cargo/repeat controls.
- Mouse drag, hover tooltips, scroll-wheel zoom, WASD/arrow panning, Escape and right-click cancel remain available on desktop.

Regression checks: `npm test` exercises the gesture state machine and camera anchor maths. After `npm run build`, run `python artwork/00b/browser_smoke_mobile.py` (requires Python Playwright with Chromium) to exercise portrait and landscape touch input, road planning, delivery assignment, and desktop mouse/keyboard input against the production bundle.

### Selecting tiny transporters (Prompt 03)

Transporter selection uses invisible silhouette bounds rather than enlarging the
art. Mouse inspection retains 4 CSS pixels of padding; a touch or pen tap in
inspect mode gets a minimum 32×32 CSS-pixel target regardless of map zoom or
device pixel ratio. An actual-bounds hit wins over a padded-only hit, then the
nearest centre wins. Road planning and order picking still target hexes.

