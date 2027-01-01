# 10.09 follow-up integrated with named saves and settlement balance

Requested by the owner on 2027-01-01. The combined integration is for [Section 11, PR #29](https://github.com/furg0998/civtransport/pull/29), after the owner merged the settlement changes in PR #31; not deployed to main. The complete [PR #30](https://github.com/furg0998/civtransport/pull/30) head `06828d057455f485424b5db29d0a3a328a6d749c4874297383480ac9ce9fe424` is merged with existing settlement head `9c2b1768a351bcfe2ea2ea2cc808be1cc9c52adedf287261e331ae8c59a0aed8`.

## Scope

- Preserve all of Devin's audits, screenshots, scripts, research branch-pair tests and simulation legacy research-counter migration.
- Resolve tracker conflict by retaining accepted 10.01–10.09 and all Section 11 statuses while recording Devin's follow-up and the corrected FPS evidence.
- Section 11 validates a raw snapshot before `GameSimulation.fromSnapshot`, so Devin's migration alone would not permit an old missing counter through the browser. Accept absence only at the validator, leaving the simulation as the authority for defaulting the field to zero. Reject present negative, null, string and nonfinite values. Retain cash, already researched technology, and cargo.
- Test both the legacy IndexedDB migration and portable-file import into a new slot; verify subsequent research and save/reload. No change to technology, settlement or transport balance, save schema or renderer.

## Verification

`npm ci` and both workspace typechecks passed. Focused sim technology, settlement-policy and save suites passed 19/19; web named-save, portable-save and save-codec suites passed 23/23. The combined `npm run verify` reported 210/210 simulation tests passing, including all 13 geography assertions, but exited 1 due to a Vitest worker RPC timeout (`onTaskUpdate`), as previously observed on Section 11. Independently the full web suite passed 125/125, both production builds passed, and regression passed 71/71. Thus all 335 unique assertions reported passing, but the combined command itself is not a clean pass. The geography tests had passed in split runs on the pre-integration settlement branch.

Native Chromium via a disposable browser profile, using the actual Vite app: modify a historical pre-10 fixture to omit the research counter and supply enough cash and cargo to test research; write to the legacy single slot, load the real title screen and allow it to migrate, open the saved city, research Timber Bridges from the company tree, save to title and reload. Confirm exact cash movement 5000 → 4860, cumulative spending 0 → 140, unlocked technology retained, original record unmodified, no page errors. Reproduce from the root with a running local Vite dev server:

```sh
CHROMIUM_PATH=/path/to/chromium python scripts/browser-legacy-research-migration.py
```

[Browser result](stage-10.09-combined/browser.json), [test logs](stage-10.09-combined/).

## Historical evidence and open limitations

Devin's original [stage 10.09 report](stage-10.09-report.md) and artifacts are included unchanged apart from a provenance note. Its 48 ten-year trials and profitability figures predate the settlement pacing adjustment, and its single-slot browser evidence script is intended for the exact original branch, not the new named-save UI. The combined branch has not rerun that full audit or Huge performance benchmark: the historical 10.7 FPS at zoom 0.45 and 25.8 FPS at 0.62 fail the 30 FPS goal on CPU-only hardware. GPU results remain untested. No performance fix or transporter rebalance is claimed.
