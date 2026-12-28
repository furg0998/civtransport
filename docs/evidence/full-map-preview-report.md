# Full map preview — owner-requested map generation QA follow-up

## Scope

The game menu now has **View full map (testing)**. It opens a read-only, paused cartographic inspector, displaying actual generated tiles, terrain and water types, settlement/producer markers and selected-tile information. It fits all four world sizes in a desktop or portrait viewport; pan by drag, zoom by wheel/pinch or +/- buttons, and use Fit map to reset. Back/Escape returns to the game menu; Resume returns to the original view. It is intentionally not a permanent fog-of-war reveal or a copy of the 2.5D game sprites. Outside this inspector, no hidden simulation state is exposed. No game mechanics, observer budgets, saved-view schema, camera or gameplay discovery state change.

## Integration

PR #22 was behind the newly merged cargo-extension guide PR #23. The review branch incorporates main at `c7265235962df11a53dc06beb67c9ea5be081961f6f099e5bb30f6c8e4bfdc3e` and retains the regional generator. The one overlapping `worldgen.ts` change is resolved with the catalogue's `emptyCargoStock` helper preserved. The preview markers and production detail derive from the same cargo catalogue rather than creating another hard-coded cargo ID list.

- `packages/web/src/ui/gameSession.ts`: launch and dispose inspector from the regular game modal, with simulation tick paused as with other game menus.
- `packages/web/src/ui/fullMapPreview.ts`: dedicated viewport-local canvas drawing, fit/pick geometry, preview legend, touch/desktop gestures and resize handling. Redraw only on explicit user input or resize, not every game frame.
- `packages/web/src/styles.css`: responsive inspector modal and controls.
- `packages/web/tests/fullMapPreview.test.ts`: four focused deterministic tests.
- `packages/sim/src/worldgen.ts`: preserve main's catalogue stock initialization in the merge.

## Verification

`npm run verify` completed successfully on Node v24.24.0 with the already available workspace dependencies: 155 simulation tests (21 files) and 85 web tests (19 files), **240 total**; both typechecks and both production builds passed. Vite reported a non-failing bundle-size warning (519.69 kB main JS chunk).

| Acceptance item | Status / Evidence |
|---|---|
| Fit Small/Medium/Large/Huge in desktop and portrait view | PASS geometry and Canvas test double; all 24,571 Huge tiles drawn at fit |
| Read-only hidden-tile inspection | PASS actual hidden lake picked; discovery and full sim snapshot unchanged |
| Zoomed map drawing is viewport-local | PASS Huge zoomed viewport draws fewer than 1,000 tiles |
| Water/shore and catalogue-driven producer labels | PASS both current and historical geography generators |
| Menu entry, native browser modal and touch appearance | NOT TESTED in real browser: Chromium executable missing; source wiring and existing gesture tests verified |
| Existing simulation, cargo catalog and map generation tests | PASS full suite |

The map preview is not actual game pixel art and no native-browser FPS or screenshot claim is made. The existing game remains unchanged when the inspector closes. Owner should start a map, enter **Game → View full map (testing)**, inspect/zoom the outer regions, tap Fit map, Back and Resume; verify on desktop and mobile. Leave PR #22 unmerged until owner review.
