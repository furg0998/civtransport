# Prompt 06 — Repeatable Evidence and Regression Process

## Objective

Make each future increment independently evaluable. This is a tooling and documentation increment, not a gameplay feature.

## Read first

Read \`docs/prompts/README.md\` and all accepted stage reports.

## Bounded implementation

1. Review the existing test and run scripts.
2. Ensure the repository has one documented command for installing dependencies, running focused simulation tests, running the full test suite, typechecking and building.
3. Add only the smallest missing automated checks needed to make the accepted road/vehicle behaviours repeatable.
4. If browser automation is already available, add a small number of stable smoke tests for the critical player flow. Do not introduce a large browser-testing framework without first explaining why it is necessary.
5. Add a deterministic scenario fixture with a fixed seed and clearly described map coordinates.
6. Provide a repeatable way to capture the key visual evidence: terrain, two-port road shapes, junctions, donkey at three zoom levels, and two concurrent deliveries.
7. Document which checks are automated and which still require human visual judgement.

## Acceptance criteria

- [ ] A new developer can follow the documented commands from a clean checkout.
- [ ] The full automated test suite has a clear pass/fail result.
- [ ] The build and typecheck are separately documented.
- [ ] Critical road and donkey behaviours have focused regression tests.
- [ ] The key visual scenarios can be reproduced with a fixed seed.
- [ ] Visual acceptance is not falsely claimed to be automated if it still requires inspection.
- [ ] No gameplay mechanics or balance values change in this increment.

## Required output

Update the project-level README only if the run/test instructions are inaccurate. Create \`docs/evidence/stage-06-report.md\` and include a short checklist that can be copied into every future stage report.

Do not begin new gameplay development as part of this prompt.
