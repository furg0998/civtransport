# Prompt 00 — Baseline Audit (No Implementation Changes)

You are working in the Civ Transport game repository. This is an adversarial review exercise, not a feature request.

## Objective

Audit the current branch as it exists. Establish what is actually implemented, what is only described in documentation, what is tested, and where the implementation may diverge from the intended game.

The design authority is:
- \`outlines/01_game_concept_and_design_pillars.md\`
- \`outlines/02_core_gameplay_and_transport.md\`
- \`outlines/03_civilisation_city_and_economy.md\`
- \`outlines/04_progression_and_design_decisions.md\`
- \`sources/05_technical_architecture_and_visual_implementation.md\`

## Hard constraints

- Make **no code changes**.
- Do not add features, refactor, rebalance or modify design documents.
- Do not assume that a feature is correct because it is described in a README.
- Inspect the implementation and tests directly.
- Separate confirmed design decisions from provisional values and open questions.
- If the current branch differs from the initial tech-demo baseline, identify its exact branch and commit.

## Audit questions

1. What is the actual runtime stack and how is the simulation separated from rendering?
2. How are hexes represented, how are six directions mapped, and how are reciprocal road connections maintained?
3. How does the player currently construct roads? Is the entry/exit choice for each hex explicit, implied by a chain of adjacent clicks, or something else?
4. How is a road visually drawn inside a hex with exactly two connections? What happens with three, four or six connections?
5. Does the rendered road form a continuous path across adjacent hexes, including elevation changes?
6. Does the donkey follow the exact same geometric path used to draw the road, or merely interpolate between hex centres and edges?
7. What is the donkey's actual rendered footprint at each supported zoom? Compare it with the 6×6/8×8-pixel target in the technical proposal.
8. What are the vehicle purchase, order, loading, movement, delivery, payment and repeat-order state transitions?
9. Can two donkeys independently execute different orders at the same time?
10. Which economy and civilisation values are fixed in code but explicitly provisional or unresolved in the design outlines?
11. Which behaviours have focused tests, which have only aggregate scenario tests, and which have no tests?
12. What are the three highest-risk mismatches between the game concept and the current implementation?

## Required output

Create \`docs/evidence/stage-00-report.md\`. Include:
- branch name and exact HEAD commit;
- a concise architecture map with file paths;
- a table mapping each major design requirement to implementation evidence and test evidence;
- specific code references (file and symbol; line numbers where practical);
- a list of confirmed decisions, provisional values and open questions;
- a ranked mismatch/risk list;
- the exact commands needed to run the application, tests and build.

For the road and donkey questions, include actual screenshots or a short screen recording from the running application. If you cannot run the application in your environment, say so explicitly and identify the evidence still needed. Do not fabricate screenshots or results.

Finish with a recommendation: READY FOR PROMPT 01, or BLOCKED with the precise reason.

Do not begin Prompt 01.
