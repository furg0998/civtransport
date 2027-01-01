# Stage 11.08 — Integration, browser and performance evidence

Owner authorised the entire 11.01–11.08 batch on one branch. Implementation [46515e1](https://github.com/furg0998/civtransport/commit/46515e1f3a38ab2e7400cea475d3842b5fe1a3c6236d89da10e9846cf24bc0d8), [PR #29](https://github.com/furg0998/civtransport/pull/29). Main base [93fc748](https://github.com/furg0998/civtransport/commit/93fc7487ca1f8b23c9635d6d564bc13e64a0ec84930608e96167de098eb62184). No simulation/tech/economy/terrain source, AWS hosting or deployment changes. 11.01–11.07 implemented; 11.08 validation executed, performance gap and incomplete failure/matrix coverage remain open. Do not mark accepted or merge automatically.

## Commands

Linux container, Node v24.24.0, npm 11.21.3, Vitest 3.2.7, Chromium 158 headless (software-rendered with --disable-gpu), Playwright Python. Browser route uses actual localhost Vite origin and isolated disposable profiles. Initial smoke runs revealed a prompt automation issue and horizontal overflow in mobile; fixed test prompt handling and CSS, reran. Exact final logs in [stage-11.08](stage-11.08/).

| Command | Exit | Result |
| --- | --- | --- |
| `npm ci` | 0 | 58 packages installed. |
| `npm run test:regression` | 0 | 36 sim + 35 web = 71 (subset). |
| `npm run verify` | 1 | Typecheck both passes, all 202 sim assertions pass; Vitest worker `onTaskUpdate` RPC timeout (existing long regional suite problem), so combined command stops before web/build. |
| `npm run test --workspace=@civtransport/web` | 0 | 122/122, 27 files. |
| `npm run build` | 0 | Both packages, Vite chunk-size advisory. |
| `npm run test --workspace=@civtransport/sim -- --exclude '**/regionalGeography*.test.ts'` | 0 | 189/189. |
| `npm run test --workspace=@civtransport/sim -- tests/regionalGeography.test.ts -t regional-v1` | 0 | 7/7. |
| `npm run test --workspace=@civtransport/sim -- tests/regionalGeography.test.ts -t regional-v2` | 0 | 6/6. |
| `CIV_SAVE_TEST_URL=http://127.0.0.1:5174/ CHROMIUM_PATH=/tmp/chromium python scripts/browser-save-smoke.py` | 0 | Native historical migration, desktop/clean mobile profile, downloads/picker/restore, second-tab stale and blocked retry, touch/keyboard, no page errors. |
| `CHROMIUM_PATH=/tmp/chromium python scripts/browser-save-performance.py` | 0 | Peaceful Huge 24-month controlled freight fixture; two matched ≥11s windows; real 60s active autosave. CPU-contention caveat. |
| `CIV_SAVE_TEST_URL=http://127.0.0.1:5175/ CIV_QA_MODE=conflict CIV_QA_SKIP_AUTOSAVE=1 CHROMIUM_PATH=/tmp/chromium python scripts/browser-save-performance.py` | 0 | Isolated second Huge conflict benchmark, same world setup/matched windows, no second full autosave wait. |

**324 passing tests in separate clean runs** (202 sim + 122 web; regression is a subset). The combined verify exit remains a real failure due to runner orchestration, not an assertion failure; do not claim monolithic green.

## Historical and browser checks

- Raw pre-10 snapshot fixture: source `eefcf414eaf75afdef7c95cd64e81b2b579e6244c7d60fee0257369c85b56778`, 9,023 bytes gzip, SHA256 `97f763e36378476e9bde9441a846ee97ab2bc0ada08d88a354cc016526cf4d88`.
- Raw post-10 snapshot: source `93fc7487ca1f8b23c9635d6d564bc13e64a0ec84930608e96167de098eb62184`, 14,633 bytes gzip, SHA256 `29c3d11541b9b44d659f7b5c9fab2049942cea26ebace26f02b98cfdc19db857`.
- [Browser JSON](stage-11.08/browser-results.json): native v1→v2 migrations produce exact codec output, retain original raw record and one slot on reload. PNG bytes 8,308 and 41,173. Desktop new Small peaceful, same-name independent import, rename, duplicate, manual save, return and load, actual live/committed downloads, actual file chooser, cancelled/invalid import unchanged, restore earlier backup, delete only selected slot, deliberate persistence via keyboard. Independent clean mobile profile imports the downloaded committed snapshot exactly, then taps continue/save/return; viewport 390×844 DPR2 and no horizontal overflow. Native second tab stale write rejected, blocked v1 database upgrade rejected then successful after closing other connection. No page errors.
- Deterministic fixed-step comparisons in `saveCodec.test.ts` and `portableSave.test.ts` (old/new fixture and fresh Huge); real mixed cargo mid-edge, expeditions and reservation, construction, research, conflict camp. Both modes represented. Existing sim tests cover all size generation and huge restore. Exact all-size × mode × historical schema × active damage/research combinations not separately tested. Native actual quota exhaustion, browser-level corruption injection, unload interruption, genuine mobile hardware/screen-reader and atlas fallback are NOT TESTED. Focused transaction tests cover failure/rollback and invalid latest/backup; do not equate fake-IDB faults with native quota behavior.

## Performance

Headless Chromium 158 Linux software rendering, 1440×900 DPR1, zoom .45. Controlled seeded cash (not normal game balance), actual road build + 12 donkey orders, 24 game months, 24,571 hexes, one city, 49 deliveries, 1,951 discovered tiles. Both measurements start from the same snapshot and camera on the Section 11 branch, one no-save and one actual manual save at ~5s. First run overlapped test processes; second conflict run isolated (no tests concurrently). This is **not** a comparison of production builds on representative hardware, nor a 30 FPS certification.

| Metric | Peaceful no-save | Peaceful save | Conflict no-save | Conflict save |
| --- | ---: | ---: | ---: | ---: |
| Duration (s) | 11.00 | 11.08 | 11.15 | 11.03 |
| Mean FPS | 21.18 | 18.95 | 20.18 | 20.04 |
| p95 frame (ms) | 66.7 | 100.0 | 66.7 | 66.7 |
| max frame (ms) | 166.7 | 300.0 | 166.7 | 166.7 |
| Snapshot capture (ms) | — | 86.7 | — | 66.3 |
| Thumbnail + IDB transaction (ms) | — | 634.7 | — | 577.5 |
| Total save (ms) | — | 722.8 | — | 644.4 |

Standalone thumbnail 37.4 ms peaceful / 15 ms conflict, 8,442 bytes each. Portable JSON serialization 284.6 ms / 276.3 ms; raw encoded payload 7,575,413 / 7,577,891 bytes. Latest plus three revisions at similar raw JSON payload size is about 30.3 MB (28.9 MiB) before compression; not actual IDB bytes. Native conflict-run origin estimate 1,490,944 bytes after latest + 2 backups, estimate covers origin and is neither exact allocation nor guarantee. Native peaceful real active autosave completed revision 3→4 with three backups and success indicator; no page errors. See [peaceful metrics](stage-11.08/performance-results.json) and [isolated conflict metrics](stage-11.08/performance-conflict-results.json).

**Performance acceptance remains FAIL/open in this environment**: 30 FPS was not reached even without saving. In the isolated conflict window the save had negligible average-frame impact, but first run had a noticeable long frame. Need owner gameplay device/browser and an accepted-main identical benchmark; broader mature multi-city/fleet stress plus sustained real quota profiling. No unrelated render optimization in this persistence batch.

## Evidence and checklist

| Criterion | Status |
| --- | --- |
| Historical/native migration, named slots, reload, save/auto/backups/export/import/corrupt and two-tab handling | PASS core flows; native quota/corruption/unload gaps noted. |
| Deterministic equivalence across supported v1 and huge, financial/ID/fog/research/cargo | PASS demonstrated fixtures and existing sim tests; complete matrix NOT TESTED. |
| Actual desktop/mobile controls and mature Huge comparison | PASS browser walkthrough in emulation; performance target FAIL headless, representative hardware NOT TESTED. |
| Node 22+, ci, regression, full verification and guide | PASS split tests/build + guide; combined verify FAIL RPC runner error. |

Screenshots: [desktop library](stage-11.08/02-library-desktop.jpg), [backups](stage-11.08/03-backup-preview.jpg), [mobile library](stage-11.08/04-library-mobile.jpg), [mobile menu](stage-11.08/05-menu-mobile.jpg), [local storage desktop](stage-11.08/06-storage-desktop.jpg), [local storage mobile](stage-11.08/07-storage-mobile.jpg), [Huge native autosave](stage-11.08/08-huge-autosave.jpg), [Huge conflict](stage-11.08/09-huge-conflict.jpg).

[Contributor guide](../adding-save-data.md) links from AGENTS and the documentation index. Storage version, migration, backup/concurrency, lossless codec and mandatory future state extension tests documented. Previous Section 10 verification caveats remain unchanged. No later stage, merge or deploy authorised.
