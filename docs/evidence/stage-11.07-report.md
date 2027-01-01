# 11.07 — Storage health and persistence

Implementation [7d83ab1](https://github.com/furg0998/civtransport/commit/7d83ab13506347604fd99183671cc4f5d67d9ed49df9c2d9156a049830a75068), [PR #29](https://github.com/furg0998/civtransport/pull/29). Origin-wide estimate and browser persistence with deliberate action, explicit recovery guidance, storage error taxonomy.

| Criterion | Result |
| --- | --- |
| Missing, malformed/rejected, granted/denied APIs | PASS three focused tests; status never invokes permission request; actual Chromium estimate/status and keyboard request. No promise or nag. |
| Quota / blocked preservation and recovery | PASS fake-IDB abort/injected quota rollback; actual blocked native upgrade retry; live recovery file export; explicit per-game deletion. Native physical quota exhaustion not forced. |
| Origin guidance and mobile | PASS [desktop](stage-11.08/06-storage-desktop.jpg) and [mobile](stage-11.08/07-storage-mobile.jpg) screenshots, storage status, profile/device/clear-site-data caveat and estimated quota. |
| Actual two-tab path | PASS native open v1 in second tab, blocked reported, close and retry success; actual stale write against same slot rejected. No cloud/network/backend changes. |

See [integration report](stage-11.08-report.md). API availability or protection denial does not stop normal saves where IndexedDB works.
