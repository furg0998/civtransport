# Prompt 05 — Civilisation Development and Economy Validation

## Objective

Validate that the civilisation develops independently and that player transport contributes to its prosperity without turning the player into the city manager.

This stage is primarily about correctness, observability and separating confirmed design from provisional balance. It is not a request to expand the economy.

## Read first

Read all four design outlines, the technical proposal, accepted reports from Prompts 00–04, and the current implementation record in `docs/02-simulation-and-economy.md`.

## Established design directions

- The civilisation explores, settles, builds, researches and develops independently.
- The player operates a private transport company and does not directly choose city priorities.
- Player deliveries can improve city wealth and accelerate development.
- Cities use their own wealth, materials and time to construct buildings and public infrastructure.
- Food uses hybrid local production and transported supply.
- Food resilience gains two months per uninterrupted surplus year, subject to a cap that technology can increase.
- New settlements are established by the civilisation independently, not primarily around the player's network.
- The player can be profitable while the wider civilisation remains less prosperous.

## Current prototype systems to audit

The manual test branch now implements more than the original outline and earlier prompts described. Audit the actual code and tests for each item; do not assume implementation means correctness.

- **Configurable simulation pacing and economy:** fixed timestep, month duration, global vehicle speed scale, minimum edge cost, delivery payout scale, upkeep scale and loading/following timing.
- **Five transporters:** Runner, Donkey, Horse, Horse & Cart and Ox & Cart, with the Ox & Cart restricted to cobblestone roads.
- **Four cargo types:** Food, Wood, Stone and Mail. Mail accumulates at City Halls based on population and must travel to a different city.
- **Delivery incentives:** food urgency, active-project material demand and Waystation Network bonuses.
- **City economy:** population- and workshop-driven wealth, food production/demand, resilience, growth and decline.
- **Independent construction:** houses, workshops, farms and public-road extensions, with city-funded costs, material quotas and time-based progress.
- **Territory:** city areas of control, foreign-territory checks for expansion/farm sites, and settlement founding outside existing city territory.
- **Settlement founding:** population/wealth thresholds, settler progress, site scoring, initial settlement state and maximum city count.
- **Civilisation research and prosperity:** research generated from population/workshops, technology effects and the prosperity score.
- **Traffic:** same-direction following on trail/dirt/bridge links and passing on cobblestone links.

## Explicitly provisional or requiring owner confirmation

The original design outlines do not finalise every implementation detail. Treat exact values and algorithms below as prototype assumptions unless separately approved by the owner:
- exact food production and demand rates;
- exact population growth and decline formulas and thresholds;
- exact city wealth generation and delivery contribution multipliers;
- exact player delivery payout formula, global scale and urgency bonuses;
- exact cargo values and vehicle costs/capacities/speeds/upkeep;
- exact project selection priorities, costs, durations and material quotas;
- exact farm placement/count rules;
- territory radius, overlap ownership rule and settlement-site scoring;
- mail generation rate, stockpile cap and payment treatment;
- traffic following gap, movement speed scale and passing rules;
- exact resilience consumption/decay behaviour during shortages.

Do not describe these as final game-design decisions merely because they are centralised in `SIM_CONFIG`. Keep the values configurable and report their observed effects.

## Bounded implementation

1. Map each established design direction and each current prototype system to the relevant simulation behaviour and tests.
2. Identify all hard-coded economic values and thresholds that remain provisional or unresolved in the design notes.
3. Ensure tunable values are centralised/configurable where practical and clearly named as prototype assumptions.
4. Add focused tests for independent city development with no player input.
5. Add focused tests showing that completed deliveries can improve city outcomes without the player directly selecting city construction priorities.
6. Add tests for the established resilience gain rule and cap behaviour, and separately test the currently implemented shortage behaviour as a prototype rule.
7. Verify that city construction consumes city wealth, requires material delivery where configured, and takes simulation time; it must not become instantaneous player construction.
8. Verify that the player cannot directly choose a city's active project through ordinary player actions.
9. Add focused tests for city territory ownership/overlap, foreign-territory placement restrictions, farm project completion, public-road project completion, and settlement founding.
10. Add focused tests for Mail generation and inter-city delivery, including invalid destinations.
11. Verify that the Ox & Cart and other vehicle classes have the configured purchase, capacity, upkeep and road-access behaviour.
12. Do not change numerical balance merely to make existing scenario outcomes look better.

If a test requires a design rule that is not established, record the question and stop before inventing a permanent rule. You may test the current implementation as a prototype assumption without declaring it final.

## Acceptance criteria

- [ ] A no-player-input scenario shows the civilisation continuing to develop independently.
- [ ] The city chooses its own construction/research actions.
- [ ] Player deliveries can contribute to city wealth/development.
- [ ] Player delivery activity does not directly dictate the city's priorities.
- [ ] City construction takes time and uses city wealth/materials as configured.
- [ ] The two-month-per-surplus-year resilience gain is represented correctly.
- [ ] The currently implemented shortage/resilience behaviour is documented and tested as provisional.
- [ ] Mail accumulates at City Halls and can be delivered between different cities.
- [ ] City territory and expansion restrictions behave consistently, including overlapping territories.
- [ ] The city can independently establish farms and public-road extensions where valid sites exist.
- [ ] New settlements are founded independently and outside existing city territories.
- [ ] All unresolved values are identified as assumptions, not final design.
- [ ] Tests distinguish established rules from behaviours that remain unspecified.
- [ ] No rival companies, rival civilisations, military command or citizen-by-citizen simulation is added.

## Evidence required

Provide:
- a no-player-input multi-year report;
- a comparable player-assisted scenario;
- a trace of city project selection and completion for each implemented project type;
- a trace of deliveries and their city contribution, including Mail;
- a territory map showing ownership, overlap handling and a new settlement site;
- a table of provisional values and the code locations where they are configured;
- test output demonstrating the established rules and separately identifying prototype-only rules.

## Completion report

Create `docs/evidence/stage-05-report.md`. Do not begin Prompt 06 or add further game systems.
