# Adversarial Development Prompt Sequence

This folder contains small, independently reviewable prompts for Devin. The aim is to develop the game through a repeated two-AI process: Devin implements a bounded increment; ChatGPT independently reviews the implementation and evidence against the game design; the owner decides whether to accept, reject or revise it.

## How to use this sequence

1. Start with Prompt 00 on the reviewed baseline.
2. Give Devin exactly one numbered prompt at a time.
3. Do not ask Devin to continue to the next prompt automatically.
4. Review its code, tests, screenshots and report before proceeding.
5. If the increment fails, create a corrective prompt limited to the failure. Do not quietly widen the scope.
6. Keep accepted work on a known branch and record the exact commit reviewed.
7. Update this sequence when new design decisions are made. Never turn an open question into a settled rule without the owner's approval.

## Mandatory rules for every Devin implementation prompt

- Read the original design outlines in \`outlines/\` and the technical proposal in \`sources/\` before changing relevant systems.
- Treat those documents as the design authority. If implementation convenience conflicts with the stated game experience, explain the conflict instead of silently changing the game.
- Distinguish established decisions, provisional mechanics and unresolved questions.
- Do not invent game rules, balance values, user-interface behaviour or progression mechanics to fill gaps. If a missing decision blocks implementation, stop and ask for a decision.
- Do not add unrelated features, refactor unrelated systems, or perform speculative optimisation.
- Preserve the existing simulation/renderer separation.
- Do not claim a visual requirement is satisfied by a unit test alone.
- Do not claim tests passed unless the commands were actually run; include their output or an accurate summary.
- Keep each change small. Prefer one coherent behaviour over a broad feature bundle.
- Do not modify the design outlines to make the implementation appear compliant. Propose design-document changes separately.
- Do not merge or cherry-pick unrelated Devin branches as part of a prompt unless explicitly requested.

## Required completion report

For every prompt, create \`docs/evidence/stage-NN-report.md\` and include:

1. **Prompt and commit:** prompt number, branch, resulting commit SHA.
2. **Understanding:** restate the requirement in your own words before implementation; list any assumptions.
3. **Changes:** exact files and the reason each changed.
4. **Acceptance matrix:** every criterion marked PASS, FAIL or NOT TESTED, with evidence.
5. **Tests:** exact commands, exit codes and relevant output. Include new focused tests.
6. **Visual evidence:** screenshots at the requested camera zooms and scenarios. Store them under \`docs/evidence/stage-NN/\`. A screenshot must show the actual running application, not a mock-up.
7. **Deviations:** anything not implemented exactly as requested and why.
8. **Risks/open questions:** anything that still needs owner/reviewer judgement.
9. **Next step:** recommend whether this increment is ready for independent review. Do not begin the next prompt.

## Acceptance standard

- **PASS:** the observable behaviour matches the requirement and the evidence supports it.
- **FAIL:** behaviour contradicts the requirement, a regression exists, or evidence disproves the claim.
- **NOT TESTED:** no adequate evidence. This is not a pass.

A green build is necessary but not sufficient. A visually convincing screenshot is necessary for visual work but is not sufficient without the relevant interaction and regression tests.

## Prompt order

| Prompt | Focus | Why it comes here |
|---|---|---|
| 00 | Baseline audit, no code changes | Establish what is actually implemented before changing it. |
| 01 | Per-hex road geometry and continuity | Roads are the foundation of the transport game and currently have a visual/topological question. |
| 02 | Road-building interaction and preview | Once geometry is sound, make the player's entry/exit choices legible. |
| 03 | Donkey scale and movement fidelity | The donkey and the road must look and behave like one coherent system. |
| 04 | Independent donkey orders and multiple vehicles | Validate the core operational loop before broadening the simulation. |
| 05 | Civilisation/economy assumptions and regression | Check that transport supports an independent civilisation without prematurely locking provisional values. |

Only move to the next prompt after the current increment has been reviewed and accepted.
