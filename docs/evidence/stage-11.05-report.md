# 11.05 — Autosave, rolling snapshots and recovery

Implementation [93902db](https://github.com/furg0998/civtransport/commit/93902dbade94da8fe9aed374e725d9f36ec7b4506cdc656951e69cf5634bd7da), [PR #29](https://github.com/furg0998/civtransport/pull/29). Serial scheduler, dirty epoch, 60 seconds of active visible wall time, latest plus three earlier distinct successful revisions; hidden best effort, explicit manual recovery.

| Criterion | Result |
| --- | --- |
| Active-time autosave, no work on idle, single flight | PASS fake-clock and actual Chromium Huge autosave (revision 3 → 4 after real active interval, 3 backups, no page errors). Focused tests cover dirty/in-flight/disposal; native speed-by-speed, background/visibility races not exhaustively reproduced. |
| Three prior snapshots; independent slots; no-op and abort | PASS 5+ distinct writes, no-op, separate slots, stale/abort and retention tests; native actual three backups after autosave. |
| Recover as new revision | PASS native backup UI restores new revision; corrupt latest and invalid backup rejected/recovered in transaction tests. Native stale and blocked paths tested; native deliberately corrupt backup not tested. |
| Manual save + title and performance | PASS native save/return with correct local state; modal screens. Huge baseline 21.18 FPS, concurrent save window 18.95 FPS, max 300 ms, total save 722.8 ms in shared software-rendered headless environment. 30 FPS target not achieved in this diagnostic; not a device certification. |

See [backup screenshot](stage-11.08/03-backup-preview.jpg), [native autosave evidence](stage-11.08/performance-results.json), [integration report](stage-11.08-report.md).
