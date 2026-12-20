# Prompt 05 — Independent Civilisation and Economy Assumptions

## Objective

Validate that the civilisation develops independently and that player transport contributes to its prosperity without turning the player into the city manager.

This stage is primarily about correctness, observability and separating confirmed design from provisional balance. It is not a request to expand the economy.

## Read first

Read all four design outlines, the technical proposal, and the accepted reports from Prompts 00–04.

## Established design directions

- The civilisation explores, settles, builds, researches and develops independently.
- The player operates a private transport company and does not directly choose city priorities.
- Player deliveries can improve city wealth and accelerate development.
- Cities use their own wealth and time to construct buildings and public infrastructure.
- Food uses hybrid local production and transported supply.
- Food resilience gains two months per uninterrupted surplus year, subject to a cap that technology can increase.
- New settlements are established by the civilisation independently, not primarily around the player's network.
- The player can be profitable while the wider civilisation remains less prosperous.

## Explicitly unresolved or provisional

The design outlines do not finalise:
- exact food production and demand rates;
- exact population growth and decline formulas;
- city wealth generation and delivery contribution formulas;
- the final delivery payment formula;
- cargo value weighting;
- city project selection priorities;
- exact resilience decay and partial-shortage handling;
- whether the player owns or establishes industries.

Treat existing code values for these as prototype assumptions unless a later owner-approved decision says otherwise.

## Bounded implementation

1. Map each established direction to the relevant simulation behaviour and tests.
2. Identify all hard-coded economic values and thresholds that are provisional or unresolved in the design notes.
3. Ensure those values are centralised/configurable where practical and clearly named as prototype assumptions.
4. Add focused tests for independent city development with no player input.
5. Add focused tests showing that completed deliveries can improve city outcomes without the player directly selecting city construction priorities.
6. Add tests for food resilience's established gain rule and cap behaviour, without inventing the unresolved shortage/decay rules.
7. Ensure city construction consumes city resources/wealth and takes simulation time; it must not become instantaneous player construction.
8. Ensure the player cannot directly choose a city's active project through ordinary player actions.
9. Do not change numerical balance merely to make the existing scenario outcomes look better.

## Acceptance criteria

- [ ] A no-player-input scenario shows the civilisation continuing to develop independently.
- [ ] The city chooses its own construction/research actions.
- [ ] Player deliveries can contribute to city wealth/development.
- [ ] Player delivery activity does not directly dictate the city's priorities.
- [ ] City construction takes time and uses city resources/wealth.
- [ ] The two-month-per-surplus-year resilience gain is represented correctly.
- [ ] All unresolved values are identified as assumptions, not final design.
- [ ] Tests distinguish established rules from behaviours that remain unspecified.
- [ ] No rival companies, rival civilisations, military command or citizen-by-citizen simulation is added.

If a test requires an unresolved rule, stop and ask for the design decision rather than inventing one.

## Evidence required

Provide:
- a no-player-input multi-year report;
- a comparable player-assisted scenario;
- a trace of city project selection and completion;
- a trace of deliveries and their city contribution;
- a table of provisional values and the code locations where they are configured;
- test output demonstrating the established rules.

## Completion report

Create \`docs/evidence/stage-05-report.md\`. Do not begin Prompt 06 or add further game systems.
