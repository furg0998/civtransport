# 11.04 — Fog-safe saved thumbnails

Implementation [ade1962](https://github.com/furg0998/civtransport/commit/ade1962bb17a3bf8162d70b284351928d0a361d09fea5bc3ac60fd543a15bc94), [PR #29](https://github.com/furg0998/civtransport/pull/29). Known terrain and city-centre-only projection, 256×160 PNG capped at 96 KiB, optional fallback, committed snapshot capture and managed object URLs.

| Criterion | Result |
| --- | --- |
| Fog-safe, independent of hidden world | PASS projection tests for equal hidden data and changed discovered state; actual migrated PNG sizes 8,308 / 41,173 bytes. Browser confirmed valid 256px width; no full map rendering reused. Actual pixel-equality measurement of adversarial hidden snapshots not independently run in Chromium. |
| Bounded and robust | PASS cap and optional fallback tests, source revocation on refresh/navigation; no per-frame work. Native no-canvas fallback not separately activated. |
| UI/size/performance | PASS native desktop/mobile images and no horizontal overflow; metadata list does not request latest snapshots. Huge controlled diagnostic: thumbnail 8,442 bytes, 37.4 ms standalone; hardware-specific. |
| No discovery/gameplay changes | PASS no sim files changed; existing fog and renderer tests pass. |

See [screenshots and benchmark](stage-11.08-report.md). Two targeted thumbnail tests and full suite pass.
