# Integrated milestone 07 verification — 2026-12-26

All seven stages implemented sequentially on feature/prompt-07-waterways, based on main after PR #18. PR #19 remains open for owner review. The integration commit records final checks and cross-stage corrections.

## Executed checks

| Command | Result |
| --- | --- |
| `npm run verify` | PASS: typecheck, 98 sim tests (including 16 focused waterways tests), 53 web tests, production Vite build; 151 total |
| `npm run test:regression` | PASS: 34 sim and 33 web tests; 67 total |
| `node docs/evidence/stage-07/trace.mjs` | PASS: deterministic seeded hydrology and 120-month controlled comparison; see JSON outputs |
| Browser launch | BLOCKED: Playwright's Chromium wrapper could not find /usr/lib/chromium/chromium |

No browser interaction, screenshots, mobile interaction, representative GPU or 30 FPS overview benchmark are claimed. The previous benchmark protocol (1440x900 DPR 1, zoom .62, 25 active mixed-fleet vehicles, ten seconds, mean <=25 ms and p95 <=33.3 ms, including pan/zoom checks) remains outstanding. Automated checks do not substitute for owner playtesting.

Waterway pricing/capacity are candidate values. The controlled economy comparison uses a deliberately selected dry road detour without a bridge; it is not an optimized road-vs-water balance study. Neither run spontaneously founded new cities; separate tests force founding conditions and verify eligibility. Exact route-specific mixed/feeder estimator reconciliation and broader scenario sensitivity are partial. See stage 07g report.

Final cross-stage corrections: reject forged/wrong-city cargo lot deliveries; assert barge directional speeds and actual loading policy; test real freshwater city founding; make legacy geography a debug query rather than the default map.
