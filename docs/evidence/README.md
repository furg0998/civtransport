# Regression and evidence guide

Run from the repository root, on the exact branch/commit being reviewed. Record
`git rev-parse HEAD`, Node/npm versions, actual exit codes and operating system.
First run `npm ci`; dependencies are locked, not installed globally.

| Command | Purpose |
| --- | --- |
| `npm run test:sim` | All simulation tests including deterministic economy and civ growth |
| `npm run test:regression` | Focused road topology, atomic road planning, independent orders, tile/vehicle pose and mouse/touch regressions |
| `npm test` | Full sim and web Vitest suites |
| `npm run typecheck` | Separate TypeScript check |
| `npm run build` | Production build |
| `npm run verify` | Typecheck → full tests → build; non-zero exit on any failure |

## Reproduce visual and simulation evidence

All captures use genuine simulation plus production renderer/atlases, not mockups.
The capture runner refuses an existing output path; use a **new** folder every
time so the accepted evidence cannot accidentally be overwritten. A failed run
may leave partial output; do not use that as evidence of a completed run.

### Production Canvas2D (no Chromium required)

After `npm run build`, install the optional native Canvas dependency outside
the checkout (the core game and test suite do not depend on it):

```bash
npm install --prefix /tmp/civ-evidence-deps --no-save --package-lock=false @napi-rs/canvas@0.1.100
CANVAS_MODULE=/tmp/civ-evidence-deps/node_modules/@napi-rs/canvas npm run evidence:canvas -- /tmp/civ-capture-01
```

Use an equivalent absolute prefix on other platforms. The output contains
`roads/road-trace.json` and seven map images, `donkey/canvas-trace.json` and
eight road-following/scale images, and `orders/order-trace.json` and four
concurrent-order images. Non-zero exit means a dependency or assertion failed.
This tests production draw calls and records pixels; it does **not** exercise
the browser DOM, real input delivery, hardware performance or human legibility.

### Browser smoke (optional Python Playwright + Chromium)

Use a separate Python virtual environment, install `playwright`, and install a
working Chromium (for example `python -m playwright install chromium`). Set
`CHROMIUM_PATH` to its actual executable; Playwright can print that path:

```bash
npm run build
export CHROMIUM_PATH="$(python -c 'from playwright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()')"
npm run evidence:browser -- /tmp/civ-browser-01
```

Alternatively set `CHROMIUM_PATH=/path/to/chromium` for a system installation.
Set `PYTHON` to the desired Python executable if it is not `python3`.
The existing stage 01/02/03 harnesses exercise native/fallback route drawing
and actual movement, staged road clicks/cancel/payment, and mouse/mobile-touch
selection respectively. The runner aborts on the first failing harness. A
browser launch failure is NOT TESTED for the actual browser behaviors, not PASS.
Concurrent orders are covered by the Canvas harness + simulation tests; live
assignment/detail-panel interaction still needs manual playtesting.

## Fixed scenario coordinates (axial q,r, seed 42)

All fixture roads are bought with normal APIs; only test funds are increased.
The six road cases share `packages/sim/tests/evidenceFixture.ts` with an
automated fixture test; it deliberately fails if world generation changes.

| Case | Center | Directions / mask |
| --- | --- | --- |
| Plains | (-3, 2) | 0,3 / 9 |
| Forest | (-1, -2) | 0,3 / 9 |
| Hills | (-4, -3) | 0,3 / 9 |
| Winding mountain | (4, -2) | 0,3 / 9 |
| Three-way junction | (0, 3) | 0,2,4 / 21 |
| Six-way junction | (-5, 6) | 0–5 / 63 |

Donkey route: capital (0,0) → (1,0) → (2,-1) → quarry (3,-2) →
(4,-2) → (5,-2) → (5,-1) → (6,-1) → (7,-1) → station (8,-1).
Deliver Stone from quarry to station; capture a loaded donkey at close 3.2,
normal 1.3 and overview 0.62 zoom, with movement through elevation seams.
Concurrent fixture: Food donkey from farm (-3,1) to capital (0,0) once;
Wood horse from lumber camp (-1,-3) to capital repeatedly. Actual route
coordinates and orders are defined in the stage 04 Canvas script. Record both
loaded concurrently and separate trip/payment/repeat state. Mail, Ox and all
five transporter tests also run in that harness.

Do not assert historical payout or trip timing in future stages that
intentionally change economic rules: record the new values and compare with
the **accepted prompt**, preserving historical traces.

## Copy into every future stage report

- [ ] Prompt, branch, implementation commit, baseline and assumptions recorded.
- [ ] Exact changed files, scope boundaries and deviations documented.
- [ ] `npm ci` status (or verified existing dependencies + reason).
- [ ] Focused tests, full tests, typecheck and build: commands, counts, exit codes.
- [ ] Each acceptance criterion separately PASS / FAIL / NOT TESTED with evidence.
- [ ] Fixed seed, coordinates, route/vehicle/clock state and screenshot/trace paths.
- [ ] Manual inspection: terrain and roads coherent, vehicles visible at intended
  zoom, interaction and details legible on desktop/mobile, no apparent visual regression.
- [ ] Browser, device and performance checks distinguished from Canvas/model tests;
  carry forward any blocked checks and the exact outstanding 00b benchmark.
- [ ] No unrelated changes; open risks and provisional values explicitly marked.
- [ ] PR opened for review; owner decides acceptance; do not merge/start next prompt.

A passing screenshot command proves capture, not visual acceptance. A green
build is essential but does not settle player experience or balance.
