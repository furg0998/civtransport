# Stage 11.01 — Save codec, compatibility and versioned fixtures

**Implementation**: `design/section-11-save-management`, commit [8ca1892](https://github.com/furg0998/civtransport/commit/8ca1892f6df44d52f9a3ba4414901785aa141ce680bddcb4ebea10e9a21d23dc), review [PR #29](https://github.com/furg0998/civtransport/pull/29).
Base: owner-directed Section 10 merge [93fc748](https://github.com/furg0998/civtransport/commit/93fc7487ca1f8b23c9635d6d564bc13e64a0ec84930608e96167de098eb62184); planning branch integrated with that main. 11.01 only. No gameplay, storage migration, UI or hosting work. Existing single-slot v1 writes stay unchanged.

## Understanding and changes

- [saveCodec.ts](../../packages/web/src/ui/saveCodec.ts): typed version/errors, plain-data guard, checks for specified reference/enum/numeric invariants, lossless JSON payload encoding/decoding. Existing simulation restoration remains the source of truth for its v1 cargo/deposit defaults; no generator replay. Browser title summary remains lightweight.
- [gameSave.ts](../../packages/web/src/ui/gameSave.ts): invoke codec validation on normal restore; name current independent schema and envelope version constants. The schema, title menu and active session controls remain unchanged.
- [saveCodec.test.ts](../../packages/web/tests/saveCodec.test.ts), `tests/fixtures/save-v1/*.json.gz` and [capture-save-fixture.mjs](../../scripts/capture-save-fixture.mjs): real old/new code-generated engine snapshots, focused error/continuation/huge tests.
- [Save version contract](../save-versions.md): matrix, migration ownership and exact historical fixture provenance. The payload tag design is an implementation choice for preserving explicit undefined and negative zero. No portable file magic/schema imposed yet.

## Acceptance

| Criterion | Status | Evidence |
| --- | --- | --- |
| Version matrix; actual pre-10 and current v1; preserve old world and completed research | PASS | `saveCodec.test.ts` pre-10 and Section-10 gzip fixtures; map coords/terrain/water/roads, fog, research IDs, financial history and inputs compared; source remains exact. |
| Exact snapshot/view and continuation, mixed lot provenance, active projects, clocks, IDs, both modes and Huge | PASS (headless fixtures) | Pre-10 ongoing expeditions and legacy unlock, Section-10 mixed barge mid-edge and seeded camp + surveying, Huge radius 90 (24,571 tiles) on current code. Strict snapshot equality at each fixed step; view and explicit scalar preservation. No screenshots or live browser FPS measurements. |
| Reject malformed/unsupported versions, bad view, duplicate tiles/IDs, invalid coordinates/references, prevent JSON loss | PASS (specified focused cases) | Error codes, invalid order/route/city/carrier IDs, unknown vehicle kind, unsafe JSON keys, invalid tags, nonfinite and cyclic values; invalid inputs unchanged. This is not exhaustive adversarial file validation, which belongs to 11.06. |
| Existing tests, new tests and verify | PASS split tests/typecheck/build; full command FAIL (runner error) | All 202 sim assertions passed but the unsplit command exited 1 on Vitest RPC timeout. Separate runs cleanly cover all 202 sim and 99 web tests. See exact logs. No assertion failures. |

## Reproduction and results

Environment: Linux container, Node v24.24.0, npm 11.21.3. No live browser interaction; no UI/storage schema change in this increment. No production Huge FPS claim. Native IndexedDB migration and cross-tab work are assigned to 11.02/11.08.

| Command | Exit | Result |
| --- | --- | --- |
| `npm ci` | 0 | 57 packages installed (npm script advisory). |
| `npm run test --workspace=@civtransport/web -- tests/gameSave.test.ts tests/saveCodec.test.ts` | 0 | 8/8. |
| `npm run test:regression` | 0 | 36 sim + 35 web = 71/71. |
| `npm run verify` | 1 | 202/202 simulation assertions, one Vitest-worker onTaskUpdate RPC timeout; stopped before web/build. |
| `npm run test --workspace=@civtransport/sim -- --exclude '**/regionalGeography*.test.ts'` | 0 | 189/189. |
| `npm run test --workspace=@civtransport/sim -- tests/regionalGeography.test.ts -t regional-v1` | 0 | 7/7 (other six skipped in this invocation). |
| `npm run test --workspace=@civtransport/sim -- tests/regionalGeography.test.ts -t regional-v2` | 0 | 6/6 (other seven skipped in this invocation). |
| `npm run test --workspace=@civtransport/web` | 0 | 99/99. |
| `npm run typecheck` | 0 | Both packages. |
| `npm run build` | 0 | Both packages; existing-style Vite chunk-size warning. |

Full split coverage = **301 tests**. Regression tests are a subset, not added
to that count. See `stage-11.01/` for actual outputs. Full verify was started
before the final fixture/validation additions; final focused, typecheck,
web and build commands were run on the final code, and final sim split
runs cover the unchanged simulation. Source-generated fixture SHA256:
pre-10 `97f763e36378476e9bde9441a846ee97ab2bc0ada08d88a354cc016526cf4d88`;
Section 10 `29c3d11541b9b44d659f7b5c9fab2049942cea26ebace26f02b98cfdc19db857`.

## Risks / next step

Additional validation intentionally does not prove route passability (a
legitimately damaged route can be blocked), and is not a full schema for
every optional/new field. Lower-level direct simulation restore is not the
untrusted-file entry point. Future import must enforce byte/decompression
limits before JSON parse and fully validate all nested structures. Existing
UI storage behavior is untouched, but live browser load/round trip was not
independently executed here. Keep Section 10 browser, performance and
multi-seed 120-month balance caveats open after its owner-requested merge.

Ready for independent review, not merged. Stop here; next increment is 11.02
(atomic named slots and native IndexedDB migration). Do not activate schema
v2 in the old single-slot UI.
