# Adding persistent game data

## Contract

Read [save-versions.md](save-versions.md) for the v1 codec and historical fixture provenance. The current implementation uses independent version axes:

| Layer | Current | Purpose |
| --- | --- | --- |
| IndexedDB | schema 2 | `civtransport-local-saves`; `games/current` is retained unchanged; `gameMetadata`, `gameLatest`, `gameRevisions`, `saveSettings` hold named saves. |
| Save envelope | 1 | `savedAt`, simulation snapshot and camera/control options. |
| Simulation | 1 | `options`, `state`, `runtime`; compatible old v1 state is adapted by the existing simulation loader. |
| Portable file | 1 | `CivTransportSave` magic and independent file version, name and lossless envelope. |
| Slot revision | Monotonic, starts at 1 | A write token, not a schema number. Rename does not change simulation revision. |

Only the simulation owns gameplay and migration. Do not regenerate a world, replay research, count deliveries again, or recalculate player money while loading. Store simulation clocks, PRNG/ID counters, reservations, cargo provenance/credits, orders, damage, actors, research and unfinished projects as data, not UI, renderer caches, or class instances. Preserve explicit undefined, negative zero and scalar values through the lossless codec. Never trust portable IDs or markup; names on save cards are text, and engine-generated snapshot strings are checked against HTML delimiters. See `packages/web/src/ui/saveCodec.ts` for validation and its current limitations.

## Workflow for a new field

1. Define the field on the simulation's state or runtime DTO and initialize it during world creation. Decide whether it is derived or authoritative; do not save derived renderer caches.
2. Update `GameSimulation.snapshot()` and `GameSimulation.fromSnapshot()` and the existing v1 migration when a backwards-compatible default is possible. For incompatible data, introduce and test a new independent simulation/envelope version and explicit migration. Never silently default away valid old state.
3. Validate enum, number bounds, actor IDs and coordinate references at the untrusted restore boundary. Preserve historical references to retired vehicles and blocked routes. Check newly displayable strings and escape them in UI; the current restore guard rejects HTML markup in simulation strings.
4. New cargo follows [adding-cargo.md](adding-cargo.md); initialize old cargo records to zero without changing freight provenance, accounting or demand. New technology follows [adding-technology.md](adding-technology.md); preserve all historical IDs, sponsorship and active research. New actors follow [adding-military-units.md](adding-military-units.md); preserve movement progress, reservations and identity sequences.
5. Add a deterministic fixture with the new field mid-action, missing from a real old fixture, present with valid values, and corrupt or unsupported values. Assert strict snapshot and view equivalence after `createSavedGame` / `restoreSavedGame`, then compare several identical fixed simulation steps, including money, cargo and IDs. Test lossless JSON and gzip portable round-trip, migration, corrupt validation and restore from an earlier backup.
6. Run focused tests, `npm run test:regression`, `npm run verify`, and actual browser flows with native IndexedDB. Use `scripts/browser-save-smoke.py` with local Vite/Chromium. Record fixture commit source and sizes, exact commands/results, limitations and screenshots. Measure a representative mature Huge world over at least 10 seconds versus identical baseline; do not make an FPS claim from unit tests.

## Legacy research accounting

A pre-Section-10 v1 snapshot can omit `metrics.totalResearchSpent`. The simulation defaults it to zero on restore, and the Section 11 validator permits that absent field so automatic legacy-slot migration and portable imports can reach the simulation loader. A present invalid counter is still rejected at the browser save boundary. Existing finite nonnegative spending, player cash, cargo counters and unlocked technologies remain unchanged.

## Settlement pacing compatibility

The 2027-01-01 pacing update derives the rolling twelve-month national settlement quota from chronological existing expedition `found` events, not a save-time reset or a new version. The only new authoritative snapshot field is optional `Expedition.settlementWealthCost`. Newly dispatched settler parties record their exact escalating charge; old parties without the field already paid 65 and recover 65 on physical return. History and costs are validated before restore; existing settlements, routes, reservations and residents are never replayed, repriced or removed. The derived history cache is not persisted. Older saves with over-quota pending settlers wait at valid targets.

## Storage invariants

- `NamedGameStore.initialize()` migrates the single slot exactly once: the original, recovered named snapshot/metadata, and completion marker are read/written in one transaction; the original is never removed. Invalid records are retained and can be exported as explicitly non-playable forensic recovery data (unsupported structured-clone types cannot be losslessly encoded).
- Each new/imported/duplicated slot gets an independent UUID. A user may have identical names. Creation, latest revision replacement, thumbnail, backup rotation and deletion are transactionally consistent. Never clear other slots on quota errors. Await transaction completion, not request success. No asynchronous work unrelated to IDB inside a transaction.
- Writes, deletes and recovery compare the loaded revision to the current slot revision. A stale tab must reload or save as a new slot. Restore promotes an earlier valid revision as a new latest revision. Keep latest plus at most three previous successful, distinct snapshots; do not rotate on a no-op or failed transaction. Copies start their own history.
- The scheduler captures a detached snapshot, serializes active/manual requests, tracks dirty epochs and schedules after 60 seconds of running, visible active time. It makes a best-effort hidden save; tab close is not a guarantee. Same-slot live recovery is an explicit export, not a local overwrite.
- Thumbnails are generated from the committed snapshot's discovered terrain and known city centres only, 256 × 160 pixels, maximum 96 KiB, optional. Do not expose hidden actors, resources or locations or store renderer-sized images.
- Portable imports parse only a bounded stream (32 MiB gzip / 128 MiB inflated or plain JSON), validate versions and semantics, then preview and create a new slot. Never submit a file to a network service. Save names are display data, not filenames or storage keys. Use object URLs for export and revoke them.
- Browser storage is origin/profile/device scoped. Estimates are origin-wide, not a promised allocation. Persistence is a user-triggered request; not a guarantee against clearing data. Keep recovery exports on another storage medium. Private browsing and switching browser/device/origin do not share saves. No cloud backend or automatic cleanup.

## Key implementation paths

`packages/web/src/ui/{gameSave,saveCodec,namedGameStore,saveScheduler,saveThumbnail,portableSave,storageHealth,gameSession}.ts`. Keep all save validation/version logic at these boundaries rather than in view components.
