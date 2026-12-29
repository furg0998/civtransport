# Stage 10.09 — Integration and balance (partial acceptance)

Owner-approved single-branch scope, [draft PR #28](https://github.com/furg0998/civtransport/pull/28). Source checkpoint 10.08 c7accad749b40bf0ecd9da836aa5c4725ffa0c434f2f0e5956ea75e274f1d8e5, followed by 10.09 integration fixes and tests. No changes to main. Do not merge on the basis of this report alone.

## Actual verification

Node v24.24.0. Commands run in the repository. See [logs](stage-10.09/).

| Command | Result |
| --- | --- |
| npm run typecheck | PASS at 10.08; also passes the typecheck phase of verify. |
| npm run verify | All 199 simulation assertions passed at 10.08, but command exit 1: Vitest worker RPC onTaskUpdate timeout after the long regional geography suites. Web/build not reached by that invocation. |
| npm run test --workspace=@civtransport/sim -- --exclude tests/regionalGeography.test.ts --testTimeout=20000 | PASS 189/189, after integration fixes. |
| npm run test --workspace=@civtransport/sim -- tests/regionalGeography.test.ts -t regional-v1 | PASS 7/7 selected; 6 v2 tests skipped here. |
| npm run test --workspace=@civtransport/sim -- tests/regionalGeography.test.ts -t regional-v2 | PASS 6/6 selected; 7 v1 tests skipped here. |
| npm run test --workspace=@civtransport/web -- --testTimeout=20000 | PASS 94/94. |
| npm run test:regression | PASS 36 simulation + 35 web = 71/71. |
| npm run build | PASS; Vite warns about main JS chunk >500 kB. |
| npm run test --workspace=@civtransport/sim -- --testTimeout=20000 tests/ancientProgression.test.ts tests/enterprise.test.ts | PASS 8/8. |
| python artwork/00b/validate_transport.py | PASS 288 slots, 256 unique images, unchanged approved donkey and original Piskel runner. |
| python artwork/07/validate_waterways.py | PASS six directions, 12 barge/12 sailboat frames, six freshwater and six coastal dock frames, all cargo piles. |
| Python Pillow building manifest audit | PASS 15 types, 2 variants each, all rectangles in native atlas. |
| Browser smoke harness | NOT TESTED: /usr/bin/chromium wrapper failed (missing /usr/lib/chromium/chromium, exit 127). No browser or mobile screenshots are claimed. |

All 296 assertions passed across the split final suite (202 simulation + 94 web), with no omitted geography tests.

Fresh seed-42 radius-15 regional game (default continental geography, peaceful), starter farm road and donkey only, no injected cash, flags or unlocks: real 40 accepted food units, month 7, company techs Timber Bridges, Surveying, Warehousing, $355 accumulated research investment, $9 cash remaining; Ancient unlocked through Infrastructure + Enterprise. National research empty at that early point. Classical node remains planned and rejected. See focused.txt.

## Acceptance matrix

- **PASS**: shared national research pool and inherited effects before/after settlement founding and save round-trip, no rivals. Lifetime cargo retained, exact cash and two-of-three Early Settlement branches tested for all pairs; gates live for both owners; later cards explicitly planned.
- **PARTIAL**: functional Early Settlement→Ancient progression proven on one seed and main mechanics have focused deterministic tests. Ancient branch pair completion and all old-save/live unlocked combinations have not been exhaustively exercised.
- **PARTIAL**: existing regional, conflict, route, production and economy tests exercised; 100-seed deposit audits and 120-month no-aid/assisted runs over three seeds per size and mode NOT TESTED.
- **PARTIAL**: housing and sea mixed transfer verified in simulated fixtures; full real UI playthrough for each chain, actual land→sea→land terminal payout and mid-sea damage/reload NOT TESTED.
- **PARTIAL**: provisional prices, thresholds and stats live in registry/config; comparative land/river/sea ROI, saturation and time to meaningful unlock across map seeds NOT TESTED.
- **NOT TESTED**: 10-second representative Huge overview with 25+ active transporters and near-cap cities/conflict actors; live browser desktop/mobile pan/zoom. Do not infer FPS from unit assertions.
- **PARTIAL**: typecheck, build, regression and split test suite results above; Full verify infrastructure timeout is not a clean pass; all tests executed successfully in split invocations. Extension guide updated.

## Owner playtest checklist

1. New game: build a farm route, deliver food, inspect both trees, research two branches and enter Ancient; compare cost/earnings and how quickly new options arrive.
2. Inspect and use handcart, new foot bridge and reinforced bridge; confirm legacy crossings keep compatibility.
3. Follow national industry research, deliver wood to sawmill and planks from sawmill to an actual city demand; check terminal payment and no passive income.
4. Fund a survey from a known town to a frontier; plant trees and watch maturity; fill and upgrade station; fund a producer within city jurisdiction.
5. Watch autonomous city house upgrade (+12, no new people instantly) and public road upgrades. Compare partial and complete deliveries.
6. Build coastal ports and buy sailboat, connect land feeders, cross a known sea passage and deliver to final city; inspect mixed stock/credit, pause/clone/sell and reload mid-route. Existing barges must stay freshwater.
7. Test on mobile and Huge maps in peaceful and conflict modes, including FPS and balance. Adjust provisional values after review.

No merge or advancement to Classical implementation authorized.
