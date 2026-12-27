# Stage 08 follow-up — game session, map sizes and saves

Implementation: [`31fdb68`](https://github.com/furg0998/civtransport/commit/31fdb68243a7226a0c4382bc062bc00f9940fa333c6e879e918b6dd9ad7f65b8), PR #20, pending owner review.

## Delivered

- Title screen, Continue and New Game; a randomly initialised editable seed (0–4,294,967,295), Random, and four finite map sizes.
- Small radius 15 (721 tiles), Medium 30 (2,791, new-game default), Large 60 (10,981), Huge 90 (24,571). Legacy/debug radius remains 15. Same size/seed/options/generator version reproducible.
- Game HUD menu suspends simulation while open. Resume, Save, Save and return to title, Load saved game, discard-confirmed return to title. One IndexedDB slot per browser origin. Starting another world never replaces it; atomic transaction completes before confirmation.
- Save contains exact map, exploration, fleet, orders, cargo/transfer histories, money, technologies, cities, settlement parties, reservations, events, all runtime clocks/ID sequences, and camera/playback settings. Reload restores these without procedural regeneration; does not replay delivery popups. Save version deliberately rejects incompatible schema.
- Viewport-bounded fog geometry and existing observed-only picker/cache; nearby tile scans for exploration, farm selection, and settlement candidate scoring. No mechanical or geography tuning. Title uses existing in-game art. Debug fixture remains accessible with `?debug=1`.

## Verification

- `npm run verify`: PASS, 141 sim + 73 web = 214 tests; TypeScript and production bundle pass.
- `npm run test:regression`: PASS, 34 sim + 35 web = 69 tests.
- New tests cover exact mid-motion resume (cargo, expeditions, reserved site, clocks, identifiers), unsupported/incomplete snapshots, independent copies, 12 size/seed combinations including extreme seed values, starter access and freshwater, deterministic same-size repeat, huge snapshot resumption, transactional IndexedDB adapter test double including quota-failure preservation, seed input and metadata, viewport hex enumeration.
- Existing 15-run 120-month exploration/settlement audit rerun; generated `summary.csv` is **byte-for-byte identical** to the accepted prior-feedback summary, with controlled freshwater-linked founding and relay intact.
- Actual production native Canvas2D hidden-state pixel invariants and fog picking/cache regression rerun, all assertions PASS; [trace](stage-08-game-session/fog-regression-trace.json).

## Performance evidence

[Native Canvas2D trace](stage-08-game-session/large-map-benchmark.json); 1440×900, DPR 1, overview 0.62, 25 funded repeating donkey orders, seed 42, 91 initially known tiles. Frames paced to 30 FPS. Smaller trials run 3s and Huge 10s; frame costs exclude pacing sleep.

| Size | Tiles | Frames | Mean ms | p95 ms | Snapshot JSON bytes |
|---|---:|---:|---:|---:|---:|
| Small | 721 | 91 | 8.07 | 12.73 | 189,743 |
| Medium | 2,791 | 90 | 10.04 | 10.92 | 655,059 |
| Large | 10,981 | 91 | 5.75 | 7.17 | 2,493,228 |
| Huge | 24,571 | 303 | 7.28 | 12.02 | 5,539,442 |

Huge generation 172 ms, snapshot 75 ms, validated in-memory restore 74 ms. Snapshot JSON size is an indicative serialization size, not a measured IndexedDB quota. IndexedDB chosen to avoid typical localStorage size limitations. Native capture [overview](stage-08-game-session/huge-overview.jpg) and [finite edge](stage-08-game-session/huge-map-edge.jpg); no hidden terrain rendered.

## Remaining checks and scope

- Live browser/mobile interaction and actual on-device IndexedDB persistence were **not independently verified**: Playwright launch failed before any page load because `/usr/lib/chromium/chromium` is missing (exit 127). Reproducible [browser smoke](../../artwork/00b/browser_smoke_game_session.py) supplied. Test continue after reload, save and quit, start new and load prior save, mobile layout. Adapter transactions tested with a test double, not real browser storage.
- Native render performance above is not browser/device FPS or a mature fully explored huge-map result. Real-browser performance on mobile and highly revealed maps remains to be measured.
- One manual save slot, no autosave/cloud sync. Clearing site data removes saves; changing the deployed website origin does not carry them over.
- Broader map generation work remains explicitly next: current max city count (five), freshwater, terrain and resource placement/density rules remain. Large maps provide exploration space but not yet size-scaled civilisation/population/industry content. Audit the wide map geography, river topology, route connectivity, resource density, placement and settlement progression separately.
