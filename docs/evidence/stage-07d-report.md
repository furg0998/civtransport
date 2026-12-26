# Stage 07d — Wharf construction and storage

**Implementation commit:** `09ecd1be82891671a355ea1700a0df0ef750a1d4707cee6596ef00b7ff98aa2`. The integrated branch contains subsequent corrections and verification.

**Branch:** `feature/prompt-07-waterways` (owner requested all 07a–07g on one branch in sequence). The seven implementation commits are ordered; the final regression/evidence commit follows them. No merge or 08 work.

**Shared validation:** final `npm run verify` (typecheck, full npm test, production Vite build) and `npm run test:regression` are recorded in [verification summary](stage-07/verification.md). The focused `packages/sim/tests/waterways.test.ts` exercises all 07 stages. Legacy land tests explicitly request `geography: 'legacy'` without changing their expected outcomes. The actual browser attempt failed before launch: Playwright's /usr/bin/chromium wrapper could not find /usr/lib/chromium/chromium. No production browser screenshots, device interactions, consecutive runtime frames or 10-second FPS result are claimed. The 00b benchmark caveat and mean ≤25 ms / p95 ≤33.3 ms overview target remain outstanding.

**Review:** implementation is proposed for owner/integration review, not accepted or visually verified. Candidate numbers are experiments, not permanent balance.

## Understanding and choices

Instant $100 provisional build on dry bank or eligible dry-centred shore; user selects a dock edge, distinct from road bits. A wharf is never a city destination even in city territory. Shared storage 120 whole units across all cargo. FIFO uses existing lot service; no station bonus introduced.

## Acceptance matrix

1. **PASS:** actual valid bank purchase and duplicate/occupied rejection, exact debit, explicit freshwater dock; additional orientation, unaffordable and reservation cases not exhaustively exercised.
2. **PASS:** separate endpoints, no road bits from wharf construction; dock-edge direct land access rejected. Land transport needs a legal road path to operate.
3. **PASS:** actual road deposits, mixed-wharf shared partial unload/space retry preserves load and no intermediate cargo revenue; end-to-end relay fixture.
4. **PASS:** road withdrawal and final city delivery preserved lot source and payment only at city; old station/direct Mail tests pass. Wharf Mail enabled separately in 07f.
5. **NOT TESTED:** runtime dock appearance and desktop/touch interactions.

## Changes and evidence

Sim: engine.ts, types.ts, config.ts; web buildingArt.ts, waterArt.ts, canvasRenderer.ts, application context UI and vehicleDetails.ts. Wharf dock is original small plank art rendered from dock orientation.

## Owner playtest

Build two wharves, connect a road to one, deliver two resource types. Fill storage, verify remaining lots stay on the transporter until a feeder clears space.
