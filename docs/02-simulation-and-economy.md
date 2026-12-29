# Branch 2 — Simulation Variables, Economy, Tech Trees & Scenario Evaluation

This document describes the current prototype implementation. Values are current prototype tuning, not automatically final balance decisions. The authoritative implementation is `packages/sim/src/config.ts` and `packages/sim/src/engine.ts`.

## Simulation Pacing

- Game month: `12` real simulation seconds.
- Fixed simulation step: `0.025` seconds, independent of render frame rate.
- Global transporter movement scale: `0.3` multiplied by each vehicle's configured speed.
- Minimum edge traversal cost: `0.4`.
- A transporter unloads in `0.7` of its configured loading time.
- Blocked loading/unloading retries after `1.0` second.

These are centralised in `SIM_CONFIG` so playtesting can tune them without scattering magic numbers through the engine.

## Transporters

Five vehicle classes are currently implemented:

| Vehicle | Purchase | Base speed (hex/s) | Capacity | Upkeep/month | Road access |
|---|---:|---:|---:|---:|---|
| Human Runner | $35 | 1.35 | 4 | $0.40 | Standard land roads |
| Pack Donkey | $75 | 0.95 | 10 | $0.80 | Standard land roads |
| Pack Horse | $130 | 1.80 | 12 | $1.40 | Standard land roads |
| Horse & Cart | $220 | 1.15 | 28 | $2.20 | Needs cobblestone on mountain/marsh |
| Ox & Cart | $340 | 0.72 | 45 | $3.20 | Cobblestone roads end to end |

Actual movement speed is the configured vehicle speed multiplied by the global movement scale and divided by the edge traversal cost. Pack Saddles increases donkey and horse capacity. Reinforced Cart Axles currently increases Horse & Cart capacity and reduces Horse & Cart upkeep; it does not affect the Ox & Cart.

On trail, dirt and bridge links, a transporter queues behind a same-direction vehicle on the same edge. Following limits are calculated from a shared tick snapshot in purchase order for equal positions: a follower cannot overtake or move backwards. Cobblestone links permit overtaking. This is a simple congestion rule, not a full traffic model.

## Cargo & Delivery Economy

| Cargo | Base pay/unit | Distance pay/unit/hex | Source in current prototype |
|---|---:|---:|---|
| Food | $1.70 | $0.35 | Farm |
| Wood | $2.00 | $0.42 | Lumber camp |
| Stone | $2.50 | $0.50 | Quarry |
| Mail | $6.00 | $0.80 | City Hall |

The current city-delivery payout is:

`units × (base pay + distance × distance pay) × 0.4 × applicable bonuses`

The `0.4` delivery payout scale is a global prototype tuning value. Current bonuses are:
- Food urgency: ×1.25 when the destination city's latest food surplus is below 2.
- Construction demand: ×1.30 when the destination city's active project still needs that cargo.
- Waystation Network: ×1.20 when the origin or destination is a station.

Delivering cargo to a city also increases its wealth by:

`(units / 100) × 2 × 4`

The final multiplier is `CITY_WEALTH_DELIVERY_MULT`; the current result is 8 city-wealth units per 100 delivered cargo units. Food deliveries contribute to the city's food supply for that month. Deliveries can also satisfy the material quota of the city's active construction project.

A non-city station can receive cargo into its bounded stockpile as a relay point. The player is paid when cargo is ultimately delivered to a city, not when it is staged at a station.

### Mail

- Each city generates mail at `population × MAIL_PER_POP` per month and accumulates it at its City Hall.
- Mail is generated and initially stockpiled at City Halls; the UI auto-suggests Mail when a City Hall is selected as the origin.
- The simulation requires a genuine City Hall belonging to its origin city and a destination tile belonging to a different city. Loaded Mail retains its actual origin when reassigned; changing the declared source cannot bypass this rule.
- Mail cannot be collected from or delivered to a station, including stations adjacent to or associated with city territory.
- New settlements receive a small starter mail stockpile and then generate mail as their population grows.

## City Growth, Wealth & Resilience

- Local food production: `FOOD_BASE_PRODUCTION + houseCount × FOOD_PRODUCTION_PER_HOUSE`, currently `9.5 + 0.55 per house`.
- Food demand: `population × FOOD_PER_POP`, currently `0.36 per person per month`.
- Monthly population wealth: `population × 0.16 + workshops × 3.0`, before applicable civilisation technology multiplier.
- A strictly positive surplus month adds `2 / 12` months of food resilience; exact sufficiency adds and consumes none. The default cap is 6 months; Granaries adds 6 months.
- A food shortage consumes resilience according to shortage severity. Population decline begins only after resilience reaches zero.
- Population growth depends on base growth, food surplus and a resilience threshold, and is bounded by housing capacity.
- Minimum city population is 10.

These formulas are implemented prototype rules. The original design outlines establish some directions (including resilience gained during sustained surplus) but do not settle every exact formula or threshold.

## Independent City Construction & Settlement

Cities select their own projects; the player does not directly choose the active project. Current project types and initial requirements are:

| Project | City wealth cost | Base duration | Material quota |
|---|---:|---:|---|
| House | 28 | 12 months | 24 wood |
| Workshop | 48 | 18 months | 24 wood + 18 stone |
| Farm | 22 | 10 months | 12 wood |
| Public road step | 18 | 6 months | 14 stone |

Construction progresses over time. Delivered quota increases progress speed, up to 2× when the full quota is delivered; Stone Masonry adds a further build-speed multiplier. City expansion sites and farm sites must be valid and outside foreign territory. A city supports one base farm plus one additional farm per 25 population.

A city with at least 48 population and 85 wealth can accumulate settler progress. When progress completes and a valid discovered freshwater site exists, it spends 65 wealth and dispatches a physical party of ten residents. On arrival a new city is founded with a City Hall and a starter house when a suitable adjacent tile exists. The normal-game cap is 15/25/35/50 cities on Small/Medium/Large/Huge maps respectively, counting outstanding site reservations. The world still starts with one capital; actual towns depend on successful autonomous settlement. Legacy economy comparison fixtures alone retain the five-city cap and instant founding.

## Dual Technology Trees

### Civilisation Tech Tree (researched by the civilisation; player sponsorship is available)

1. **Granaries** (55 research): +6 months food resilience cap and +15% farm yield.
2. **Managed Forestry** (70): +35% wood output from lumber camps.
3. **Stone Masonry** (95, requires Forestry): +35% quarry stone output and +25% city construction speed.
4. **Urban Planning** (120, requires Granaries and Masonry): +3 housing per house and faster new-settlement founding.
5. **Early Metallurgy** (160, requires Masonry): +25% city wealth generation.

### Player Transport Tech Tree

1. **Pack Saddles** ($120): +30% capacity for Donkeys and Pack Horses.
2. **Timber Bridges** ($140): -40% river bridge cost and +20% bridge speed.
3. **Cobblestone Roads** ($180, requires Pack Saddles): unlocks road upgrades to cobblestone (+40% speed; permits carts over mountain/marsh terrain).
4. **Reinforced Cart Axles** ($240, requires Cobblestone Roads): +35% Horse & Cart capacity and -25% Horse & Cart upkeep.
5. **Waystation Network** ($260, requires Timber Bridges): +20% payout and 40% faster loading at stations.

## Prosperity & Events

The simulation exposes a prosperity score based on total population, city wealth, number of cities, average food resilience and completed civilisation technologies. Recent simulation events are retained up to the configured maximum and include deliveries, construction, settlements, technology and informational events. Prompt 04 adds vehicle ID, cargo and units to delivery and relay events for verification; this is not a persistent cargo ledger.

## Test Coverage Snapshot

`packages/sim/tests/scenarios.test.ts` currently contains aggregate scenarios for no-player-input civilisation development, player-assisted growth/deliveries, transporter unit economics, technology effects and reciprocal road connectivity.

The historical aggregate transporter-economics scenario still enumerates the original four vehicle classes. Prompt 04 adds focused, deterministic independent-order tests for all five classes, Mail restrictions and monthly generation, single-lane road following, relay staging, capacity upgrades and delivery-only payments. See [stage 04 evidence](evidence/stage-04-report.md). Prompt 05 adds focused independent-development, resilience, AI project, territory, settlement, Mail and operating-cost baseline tests; see [stage 05 evidence](evidence/stage-05-report.md).

## Prototype vs. Design Authority

Treat this document as an implementation record. Where exact rates, priorities, thresholds or multipliers are not explicitly settled in the design outlines or by the owner, retain them as configurable prototype assumptions. Do not silently convert a code value into a permanent design decision.

## Planned extension (not implemented)

See [Transport endurance, cargo timing and profitability](../outlines/05_transport_endurance_and_delivery_economics.md) and [incremental prompts](prompts/README.md). Existing base + distance payout, urgency/project bonuses, waystation tech and separate city contribution are the compatibility baseline. The new stages add stamina, provenance/time curves, cost accounting and later graphs without rebalancing the current sim in this documentation change. The current relay scalar stockpile loses producer origin/time, and cash clamping can overstate paid upkeep; these are explicit future acceptance checks, not claims of fixes.

Planned Prompt 06a2 adds configurable cargo weights and carrying limits, retaining nominal capacity as cargo space. Effective capacity is cargo-specific, including existing tech bonuses; station/producer stockpiles remain in cargo units. [Design and experimental matrix](../outlines/05_transport_endurance_and_delivery_economics.md#cargo-weight-and-carrying-strength-owner-approved-direction-2026-12-25). No change to current movement or payment code in this revision.


## Stage 05 prototype assumptions inventory

These are implementation choices, not final design authority. The established qualitative rules remain in the outlines. Wherever possible current values are named in `config.ts`; initial world fixture values and selection algorithm choices remain in their respective implementation files rather than adding speculative balancing switches.

| Area | Configuration/code location | Prototype policy or value |
|---|---|---|
| Timing and traffic | SIM_CONFIG pacing; engine.step, followingLimits; pathfinding | 12s/month, 12 months/year, 0.025s step, 0.3 movement scale, 0.4 edge minimum, 0.22 following gap, 0.7 unload factor, 1s blocked retry; trail/dirt/bridge queue, cobble passing. |
| Roads/terrain | ROAD_DEFS, TERRAIN_DEFS, terrainAccess, roadSegmentCost | Existing access masks, grade/terrain speed and price tables; cost 8 minimum, 0.5 start and 0.45 junction factors; bridge/upgrade/station prices 48/16/30/65 before applicable modifiers. |
| Transport | VEHICLE_DEFS, getVehicleCapacity, stepMonth | All five costs, speeds, capacities, load times and terrain modifiers in definitions above. Upkeep and capacity scales are experimental; upkeep reconciliation with insufficient funds deferred to 06d. |
| Delivery payments | CARGO_DEFS, SIM_CONFIG, completeDelivery | Base + straight-line hex distance (minimum 1) times units, global 0.4, urgency threshold 2/1.25, project 1.30, station tech 1.20; rounded cash; no relay revenue. Exact time curve deferred. |
| City delivery contribution | CITY_WEALTH_PER_100_CARGO, CITY_WEALTH_DELIVERY_MULT | Currently 2 × 4 per 100 units, destination only; outline's 2 split is illustrative, not implemented/final. |
| Food/resilience | FOOD_*, RESILIENCE_*, DEFAULT_RESILIENCE_CAP, GRANARIES_*; stepMonth | 9.5 + 0.55/house local food, demand 0.36/pop; strictly positive surplus earns 2/12, cap 6 (+6 tech). Exact sufficiency preserves reserve. Shortage draws proportional severity (floor denominator 1; capped at 1), population falls 0.5/month once reserve reaches zero, minimum 10. Continuity is operationalised month-by-month, not a separate annual streak counter. |
| Population/wealth | POP_GROWTH_*, WEALTH_PER_*, METALLURGY_* | Growth 0.35 + surplus ×0.14 (cap 1.6) +0.25 reserve bonus at ≥2; housing cap. Wealth 0.16/pop+3/workshop, metallurgy ×1.25. |
| Project priorities and time | HOUSE_*, HOUSING_*, WORKSHOP_*, HOUSES_PER_WORKSHOP, FARM_*, PUBLIC_ROAD_*, PROJECT_MATERIAL_SPEED_BONUS; stepCityConstruction | Housing shortage margin 6 first, then workshop after 3 houses and less than 1 per 2 houses, farm, public road; exact costs/durations/quotas in table above. Full materials +100% progress, masonry ×1.25. Materials speed, not prerequisite. Site choice and no-site fallback not final. |
| Territory | TERRITORY_RADIUS, CITY_EXPANSION_RADIUS, isForeignTerritory, territoryOwnerAt/find*Site | Radius 4, local expansion radius 3; nearest display owner, ties earlier city; all other claims restrict city building even in overlap. Reservations protect pending non-road buildings; a newly foreign project stops, no new reimbursement policy. Public roads avoid foreign claims; player roads remain independent. |
| Farms and resource stock | FARM_SITE_MAX_DIST, POP_PER_EXTRA_FARM, FARM_PRODUCTION_RATE, FARM_INITIAL_STOCK, MAX_TILE_STOCKPILE; worldgen | Near radius 6; 1+floor(pop/25); output 12/month, initial stock 15, generic stockpile 80; any nearby farms count regardless of owner. Fixed initial farm/lumber/quarry rates 12/11/9, stocks 30/28/24. |
| New settlements | FOUNDING_*, SETTLER_*, SETTLING_*, MAP_SIZES/cityLimitForRadius, LEGACY_MAX_CITIES, SETTLEMENT_* and SITE_*; stepSettlementFounding | ≥48 pop and ≥85 wealth, progress 9.5/month or 14 with Urban Planning, goal 100, city spends 65; cap 15/25/35/50 (legacy QA: 5); spacing 5–9 outside all existing radius-4 claims; score by resources, river, plains. Initial 10 pop (legacy QA: 16), 30 wealth, 1 reserve, 3 mail, optional legal starter house; exact scoring and starter values provisional. |
| Mail | MAIL_PER_POP, NEW_CITY_STARTER_MAIL, MAX_TILE_STOCKPILE; worldgen/stepMonth, mailDestinationError | 0.06/pop/month, max 80; capital starts with 5, new cities 3. Hall-to-other-city only, not station. |
| Research/prosperity | CIV_TECHS, PLAYER_TECHS, all tech modifiers, RESEARCH_*, SPONSOR_*, PROSPERITY_* | Separate tech tracks, independent eligible civ order with 0.08/pop and 1.4/workshop; sponsorship $90→45 research points; five current techs per track. Score weights 1.5 pop, .25 wealth, 35 city, 12 average reserve, 25 civ tech. No final victory threshold. |
| Starting world | worldgen.ts generateWorld; SIM_CONFIG.STARTING_MONEY | Seeded fixed prototype map and capital (26 pop, 34 housing, 45 wealth, 1.5 resilience, 2 houses), $420 player cash; city hall and houses initial fixture, not final era balance. |

No player-side industry ownership or direct city project selection, rival civilisation, military control, cargo-weight/stamina changes, new payment curves or cost accounting introduced. Exact settlement priority/scoring, project cancellation refunds, farm ownership and resilience decay severity remain open. All later stages remain queued.


## Section 10 planned changes (not implemented)

The existing global civ research and immediate player purchases described above are the audited 09 baseline. [Section 10](../outlines/10_technology_and_early_progression.md) retains the owner-confirmed shared national research tree and automatic new-town inheritance, and proposes owner-confirmed lifetime total accepted cargo delivered plus monetary investment (no spendable XP), two completed branches of three to advance each age, age/branch registry, finite processor input terminals and city luxury demand. Do not treat these proposals as active simulation or supersede existing delivery/cost rules until the respective prompts are accepted.
