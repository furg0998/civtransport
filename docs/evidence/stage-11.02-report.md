# 11.02 — Named IndexedDB slots and legacy migration

Implementation [a874f48](https://github.com/furg0998/civtransport/commit/a874f48d4722de5ec88fe10624f4d3a6eaa223348d1f3a94cd71369e124e93dc), [PR #29](https://github.com/furg0998/civtransport/pull/29). Separate database version 2 with named metadata/latest/revisions/settings, retains original `games/current`. See `namedGameStore.ts` and [guide](../adding-save-data.md).

| Criterion | Result |
| --- | --- |
| Actual historical fixture migration once, exact restored copy, original intact | PASS Chromium on pre-10 and Section 10; reload yields one slot. Concurrent fake-IDB migration, delete without resurrection, invalid/future raw and empty database tested. Native simultaneous migration/edit to old DB and aborted migration not separately reproduced. |
| Independent same-name, same-seed slots; rename/duplicate/delete | PASS focused transaction tests; desktop actual rename, duplicate, imported same-name, targeted delete, title reload. List reads metadata only. |
| Transaction abort/quota and revision protection | PASS injected fake-IDB rollback, stale expected revision, deleted slot, collision. PASS actual native stale write across two tabs. Native physical quota exhaustion not attempted. |
| Upgrade and old record | PASS native upgrade-blocked/close/retry on disposable v1 database held open in second tab; no destructive reset; migration marker and raw original retained. |

See [integration results](stage-11.08-report.md), [browser log](stage-11.08/browser.log), [historical fixture provenance](../save-versions.md). Full suite contains 9 store tests including .05 backups. No gameplay or hosting change.
