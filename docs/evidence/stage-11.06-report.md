# 11.06 — Portable import/export

Implementation [622739e](https://github.com/furg0998/civtransport/commit/622739e411b32d57a38127c5406cf793499962e0ccf19a9cd1227f55350e4dc6), [PR #29](https://github.com/furg0998/civtransport/pull/29). File magic/version, independent new IDs, valid snapshot preview, bounded gzip/JSON, committed exports from title and separate live unsaved recovery export. No uploads.

| Criterion | Result |
| --- | --- |
| Real legacy/Section 10 portable round trips | PASS plain/gzip strict view/state and deterministic continuation for both actual fixtures; native desktop download and clean mobile profile exact imported committed snapshot, Unicode and same-name independent UUIDs tested. Invalid legacy raw export explicitly not playable (codec-compatible data only); unsupported structured-clone types fail instead of losing original. |
| Validation and bounds | PASS wrong magic, unsupported envelope/sim/portable, invalid coordinates, IDs/enums, unsafe text/keys, corrupt compressed stream, explicit limits (32 MiB compressed/128 MiB plain/inflated). Inflated-size tests use smaller injected thresholds to avoid allocating a 128 MiB bomb; guard identical. Validation is not a comprehensive adversarial sandbox for every optional future field. |
| Cancel/failure/no overwrite | PASS actual picker, cancel, bad file unchanged, new slot; fake IDB atomic failure; safe filename and deferred URL revoke. Native physical quota not forced. |
| Plain fallback / desktop/mobile | PASS fallback unit test; native actual downloads, picker, mobile import and live recovery export. Native no-compression API absent case not separately run. |

Recorded fixture compressed sizes: pre-10 9,023 bytes; Section 10 14,633 bytes. Exact fixture SHA/source in [save version contract](../save-versions.md) and [11.01](stage-11.01-report.md). See [integration evidence](stage-11.08-report.md). Six focused portable tests pass.
