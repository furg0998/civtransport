# 11.03 — Named title and guarded session controls

Implementation [19d7f98](https://github.com/furg0998/civtransport/commit/19d7f98527ceb448f8a609aca3ed0e0f428d24589edaa54ba09f51789ea54e38), [PR #29](https://github.com/furg0998/civtransport/pull/29). One active controller per game; generation guard, busy navigation, title library, new named game, rename/copy/delete/load and deliberate temporary-play option.

| Criterion | Result |
| --- | --- |
| Named games, independent snapshots, load/reload and management | PASS native desktop historical migration, new Small peaceful world, save/title, duplicate, rename, export/import with new ID and deletion. Huge roundtrip automated and separate browser benchmark. Exact snapshot from clean-profile portable import; same-name/seed separately tested. |
| Distinct failure states | PASS typed error mapping and focused store tests; actual malformed import and blocked upgrade. Temporary play and failed save-title implemented but native quota/permission failure UI not exhaustively injected. |
| Navigation/one controller, paused modal and view | PASS source guards and browser save/return/continue; automated snapshot/view and scheduler tests. Every navigation race not independently forced in real browser. |
| Desktop/mobile and accessibility | PASS headless 1440×900 and 390×844 DPR2 touch emulation, no horizontal overflow following CSS fix; persistence action keyboard activation tested. Screen-reader software not tested. |

Screenshots: [desktop](stage-11.08/02-library-desktop.jpg), [mobile](stage-11.08/04-library-mobile.jpg), [game menu](stage-11.08/05-menu-mobile.jpg). See [integration report](stage-11.08-report.md) for exact commands, counts and limitations.
