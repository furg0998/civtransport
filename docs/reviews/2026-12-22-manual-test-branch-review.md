# Manual Test Branch Review — 2026-12-22

## Scope and branch position

Reviewed the owner-authored manual test commit on `glensimon-testchanges`:

- Manual implementation commit: [`e6d7eeb`](https://github.com/furg0998/civtransport/commit/e6d7eeb5139f785f6f87f295b3ae94418e65763cde362b39172e000fd74e0a8f) — `add a bunch of changes manually`.
- Repository: `furg0998/civtransport`.
- The branch was initially 1 commit ahead and 5 commits behind `main`, with a diverged history.
- Documentation updates were committed on this same branch after the manual commit. No gameplay code was changed during this documentation pass.

This is a source review and documentation reconciliation, not a runtime acceptance review. The application, typecheck, build and test suite were not executed as part of this review.

## What the manual commit adds or changes

### Simulation and economy

- Moves simulation pacing, movement, delivery, road-cost, city-growth, construction, settlement, technology and scoring values into named `SIM_CONFIG` entries.
- Changes the month duration to 12 seconds and applies a global transporter movement scale of 0.3.
- Adds a minimum edge traversal cost, single-lane following gap, unloading factor and retry interval.
- Adds a global delivery payout scale, food urgency and active-project cargo bonuses.
- Adds city population/workshop wealth generation and configurable food production, demand, growth, decline and resilience rules.
- Adds city-funded project definitions and timing/material requirements for houses, workshops, farms and public-road extensions.
- Adds independent farm-site selection and a population-based farm limit.
- Adds city territory radius, foreign-territory checks, settlement site scoring and configurable founding thresholds.
- Adds a prosperity score and bounded recent-event history.

### Transport and cargo

- Adds `mail` as a resource/cargo type, produced monthly at City Halls in proportion to population.
- Validates that mail is delivered to a different city, not a station or its origin city.
- Adds the `ox_cart` vehicle class with capacity 45, purchase cost 340 and cobblestone-only road access.
- Renames the `cobble` road surface in player-facing text from “Wide Road” to “Cobblestone Road”.
- Adds same-direction queuing on trail, dirt and bridge links; cobblestone links allow passing.
- Applies a global movement scale and minimum edge cost to vehicle traversal.
- Keeps station relay staging unpaid until cargo reaches a city.

### Civilisation and world

- City Hall mail stockpiles and production are initialised in world generation.
- City construction now includes farms as well as houses, workshops and public roads.
- City expansion and farm placement avoid another city's territory.
- New settlements are founded outside existing city territory and receive starter population, housing and mail.
- City territory ownership is calculated by nearest city centre within the configured radius.

### Presentation and interaction

- Adds a fifth transporter sprite and mail cargo presentation to the Sprite Viewer.
- Draws city territory tint and dashed boundary edges.
- Adds hover tooltips for transporters, cities, resource producers, terrain, roads and live road-build cost/validity.
- Adds a Tips toggle, mail origin auto-selection and mail as an order cargo option.
- Avoids rebuilding unchanged context-menu DOM, reducing menu blink/focus disruption.

## Test coverage observed

The scenario test file changed by only two additions and two deletions in the manual commit. Static inspection shows the transporter unit-economics scenario still enumerates only Runner, Donkey, Horse and Horse & Cart. It does not yet include Ox & Cart.

The test file also has no focused test references for Mail, city territory, farm construction projects or single-lane vehicle following. These behaviours should be treated as implemented but not yet independently verified until deterministic tests are added and executed.

Recommended focused regression coverage:

1. Ox & Cart purchase, capacity, upkeep and rejection of any route containing a non-cobblestone tile.
2. Mail generation at City Hall, stockpile bounds, valid inter-city delivery, and rejection of station/same-city destinations. Decide whether Mail must be sourced only from a City Hall: the UI suggests City Hall, but current simulation order validation does not explicitly enforce that origin building.
3. City territory ownership including overlaps, and prevention of foreign-territory expansion/farm/settlement placement.
4. Completion of each city project type: house, workshop, farm and public-road extension.
5. Same-direction following on trail/dirt/bridge links and overtaking on cobblestone links.
6. Delivery payout scaling and urgency/project/waystation bonus calculations.
7. UI smoke coverage for the fifth transporter, Mail assignment and hover tooltip toggle.

## Documentation reconciled on this branch

The following documents were updated to match the current implementation:

- `docs/01-world-map-and-roads.md` — road surfaces, vehicle access, traffic and city territory.
- `docs/02-simulation-and-economy.md` — pacing, five vehicles, four cargo types, delivery formula, city economy, projects, settlement and technology.
- `docs/03-art-style-and-animation.md` — five transporter classes, Mail presentation and territory overlays.
- `docs/04-contextual-ui.md` — tooltips, Tips toggle, fifth vehicle and Mail assignment.
- `docs/05-transport-orders-and-pathfinding.md` — Mail rules, Ox & Cart access and traffic behaviour.
- `docs/prompts/03-donkey-scale-and-path-following.md` — explicitly preserves the existing roster and cargo types.
- `docs/prompts/04-independent-donkey-orders.md` — validates all existing vehicle/cargo behaviour instead of prohibiting already-implemented classes.
- `docs/prompts/05-civilisation-and-economy-assumptions.md` — includes the expanded prototype systems and separates implementation from final design approval.

## Integration recommendation

Do not merge this branch blindly while it is behind and diverged from `main`. First reconcile the five commits now on `main` with this branch, preserving both the manual gameplay changes and the newer tracker/review work. Then run:

```bash
npm run typecheck
npm test
npm run build
```

After the code passes, add the focused regression tests above and capture runtime evidence for the new UI and simulation behaviours. The manual values should remain configurable prototype assumptions until their gameplay effects have been observed and accepted.
