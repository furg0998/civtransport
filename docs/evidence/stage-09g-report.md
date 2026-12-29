# 09g — optional conflict integration and review evidence

**Review status:** Implemented on the owner-authorised ordered 09a–09g branch. Not accepted or merged. Conflict remains labelled **experimental**; Peaceful is default. Keep the existing transport/economic/settlement systems independent of conflict when disabled.

## Implementation

- New game and save metadata distinguish Peaceful and Conflict. Legacy saves default to Peaceful. Conflict persists its seed, timers, scouts, alerts, training, infantry, damage, repair and search state.
- Real runner atlas frames (original transport manifest and PNG unchanged) are used for scout and both infantry variants at 1.25× the runner scale, with distinct triangular, striped-square and forked banners, infantry equipment, stationary phase and fallback. Renderer integrates observed camp and damage markers, unit selection/inspection and alerts without command controls.
- City requests include separate tracked defence and civic repair freight; ordinary cargo orders, final payment and carrier credit still apply. City-owned repairs require city wealth and wait for nearby threats to recede; player-owned repair is paid by player. Integrity affects land links, building production/availability, housing, loading and storage.
- Provisional defaults chosen for review: 12-month grace, maximum eight camps (one per two cities, rounded up), 6–15 hex origins, finite waves of two rebels, maximum three trained infantry per city, 20 wood + 10 stone + one resident per infantry (minimum resident floor 18), supply urgency 1.5×, training 12 simulated seconds, muster 72 seconds (was 18). City defenders now pursue currently friendly-observed rebels around home and take 20% less damage within three hexes of their city, to favour local defence without guaranteeing a win. One guard remains at home when possible; counterattack uses observed clues, then scouts physically and returns.
- [Unit extension guide](../adding-military-units.md) is linked from both AGENTS and technical docs. No second playable military unit or research technology added.

## Final verification

- PASS: `npm run verify`: both typechecks, 168 sim + 86 web = **254 tests**, production builds. Vite reports a chunk-size warning, not a failed build.
- PASS: `npm run test:regression`: 34 sim + 35 web = **69 tests**.
- PASS (focused fixtures): deterministic camps/legacy-default, scouting and physical report with JSON resume, real freight allocation/payment, training/roster/population reconciliation, a wounded defender casualty and city victory against two raiders, physical counterattack and garrison return, road damage and paid restoration, art draw calls and saved mode metadata. These are controlled fixtures, not proof of a full natural live playthrough.
- PASS (in-process Peaceful comparison): identical default/explicit Peaceful 120-month states and initial matched map; no conflict state/activities. Independent exact pre-09 golden snapshot not rerun.
- NOT TESTED: actual browser screenshots at normal/close zoom, touch interaction, loaded/fallback atlas visual inspection, saved game across every individual military phase. The browser smoke runner was attempted; Chromium wrapper failed with `/usr/lib/chromium/chromium: not found` (exit 127). `scripts/browser-conflict-smoke.py` is an unvalidated harness for a browser-capable environment. Its controlled debug fixture is not a naturally generated game.
- NOT TESTED: representative Huge 25-vehicle production renderer mean/p95 and interactive GPU 30 FPS benchmark; historical performance caveats remain. Scenario elapsed time is simulation wall time, not FPS. Prior 08 settlement/multimodal balance not independently reassessed.

## Long-run audit

Run from root after `npm run build --workspace=@civtransport/sim`:
```sh
node scripts/audit-conflict.mjs > docs/evidence/stage-09g/scenarios.jsonl
```

Regional-v2 geography, all four map sizes, seeds 0, 42, 77; each 120 months under Peaceful (no support), Conflict (no support), timely support (initial food/wood/stone and observed alerts; legal route quotes/builds, actual bought donkeys with repeat orders and paid repairs), delayed support (starts at month 24). No free defence supplies. Three matched seeds per size, 48 runs. An inability to construct affordable legal routes or deliver enough supplies counts as a real logistical constraint; delivered total freight is not equivalent to three fully trained soldiers. The earlier 18s-muster trial is `scenarios-before-tuning.jsonl` (16 rows, quick single seed); the 72s-muster prior to the final defender tuning is `scenarios-before-defender-tuning.jsonl` (48 rows).

| Policy | Runs | Orders | Raids | Camps cleared | City casualties | Rebel casualties | Damage | Repairs | Blocked vehicles at end |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| peaceful | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| none | 12 | 0 | 14 | 0 | 0 | 0 | 42 | 36 | 0 |
| timely | 12 | 61 | 33 | 4 | 13 | 10 | 83 | 70 | 7 |
| delayed | 12 | 71 | 43 | 1 | 9 | 2 | 124 | 93 | 15 |

All 48 complete; 0 runs report negative tile stock. Maximum absolute population-ledger residual 3.41e-13; minimum final cities 1. Peak camps 5, peak combined infantry 6. Timely support: 4 clears across 33 raids; delayed: 1 clears across 43 raids. These are aggregate ratios, not paired fully-supplied wave win rates. All Peaceful rows are conflict-free. The audit records orders, city growth, population, wealth, food balance, discovered tiles, cash, payouts, upkeep, deliveries, conflict counters, path checks and elapsed time. Individual blocked durations, fully-supplied raid denominators, per-cargo throughput and complete per-event logs are **not measured**.

**Balance: partial pass / review needed.** The controlled three-versus-two fixture wins with a casualty; the natural freight audit shows repair and clearance but insufficient clearances relative to raids. Unsupplied attacks end rather than delete cities or civilian carriers. Do not promote experimental status yet; specifically playtest the availability of defence freight and the time/cost trade-off, and measure properly supplied waves separately. No claim that the suggested >50% supplied-raid clearance criterion has been established.

## Owner playtest checklist

1. Start a small seeded Peaceful game, check no warnings, military options or conflict markers; save/continue and check mode.
2. Start Conflict (experimental) at the same seed; verify the scout is visible only on approach and the warning precedes the raid; open Recommended tasks and city inspection.
3. Supply wood/stone through regular orders, verify payout, observe infantry training and resident reduction. Watch city and rebel sprites, combat and injuries. Verify touch and desktop selection/zoom and pause.
4. Observe damage, blocked freight and paid repairs; confirm roads reconnect, city repairs are autonomous and extra materials contribute to recovery.
5. Let a surviving city detachment follow clues, clear a camp, return to garrison. Save/reload at different phases. Repeat with no or delayed supply.
6. Run Huge with a representative fleet and verify overview frame performance; tune the provisional values only after owner feedback. Do not advance to technology without this stage being reviewed.
