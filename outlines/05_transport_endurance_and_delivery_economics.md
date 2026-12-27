# Transport endurance, cargo timing and profitability

> **Owner playtest refinement, 2026-12-27 (PR #19):** This supersedes earlier age and final-vehicle-only credit rules. Payment age excludes station/wharf waiting (including waiting aboard a docked carrier), barge travel ages at half rate, and final company payment is credited across all actual contributing vehicles by their loaded distance. See sections 2–4 and [feedback evidence](../docs/evidence/stage-07/owner-feedback.md).

## Owner-approved transporter role balance (2026-12-26)

Supersedes the original capacity matrix and rough-terrain modifiers below. Preserve all earlier recovery, actual payload fatigue, legal access, cargo provenance and whole-dollar settlement rules. No payout, upkeep or purchase-rate retuning. The owner approved an experiment emphasizing economically distinct roles and a weight-class purchase UI that scales to future cargo types.

| Vehicle | Nominal space | Weight budget | Light (1) | Medium (2) | Heavy (3) | Very heavy (4) | Role |
|---|---:|---:|---:|---:|---:|---:|---|
| Runner | 6 | 8 | 6 | 4 | 2 | 2 | Cheap local courier |
| Donkey | 10 | 20 | 10 | 10 | 6 | 5 | Steady rough-terrain freight |
| Pack horse | 8 | 12 | 8 | 6 | 4 | 3 | Fast plains freight |
| Horse cart | 28 | 84 | 28 | 28 | 28 | 21 | Bulk on wider roads |
| Ox cart | 45 | 180 | 45 | 45 | 45 | 45 | Heavy bulk on cobble |

Terrain speed modifier trial: donkey hills 1.15, mountains 1.15, marsh 1.05; horse hills .7, forest .8, mountains .5, marsh .5; existing horse plains 1.1 retained. These affect edge traversal speed, not legality or terrain fatigue. Capacity technology remains proportional to rounded nominal space; upgraded pack horse space 10/weight budget 15. A fully weighted load still follows the previous fatigue rule.

Purchase UI uses four reusable classes with consistent icons: Light 🪶, Medium ⚖, Heavy ⚖⚖, Very heavy ⚖⚖⚖. Production/stock details (including City Hall mail), route selection, purchase and economic cargo labels share these classes; future cargo uses an existing class rather than adding a column. Purchase cards show role, integer purchase price and rounded annual upkeep; selected vehicle also displays annual upkeep. Actual monthly billing remains cumulative from fractional rates.

Economics shows purchase, annual upkeep, monthly operating profit, annual operating ROI (relative to transporter purchase), and estimated payback in game months; no payback for nonpositive net. Costs per illustrative trip remain rounded, but long-run operating rate uses raw accrued costs before display rounding to avoid assuming a recurring free upkeep cycle. Supply selector models steady production allocated to a single vehicle: choose sustainable integer loads, include idle waiting if even one unit takes longer to produce than a cycle. Not a stockpile forecast or exact simulated dispatch pattern; no competition, infrastructure costs, traffic, or city bonuses. Terrain choices include forest, marsh and hypothetical legal mountain passes; unsupported road/access combinations are unavailable. No guarantee of ROI; exhausted recovery cycles may cause small phase-related travel-time variation on long routes. Don't add new mechanics before owner playtest.


## Owner playtest refinement (2026-12-26)

Overrides the previous empty-travel and deferred load-fatigue rules. The owner observed loaded runners tiring and walking the entire return. Empty transporters now use their **fully rested terrain/road-adjusted speed** irrespective of current stamina; empty travel still recovers stamina at the existing rate. Only loaded movement is slowed by stamina, including the existing recovery latch until full. Traffic, terrain/access, station arrival +25 percentage points, recovery rates, cargo transit age, and constant-speed donkey/ox remain unchanged.

Actual payload affects depletion, not capacity or recovery: `loadFactor = 0.25 + 0.75 * min(1, carriedUnits * unitWeight / effectiveVehicleWeightLimit)` for loaded movement; empty has no depletion. Multiply only accepted terrain-weighted fatigue distance by loadFactor. The .25 minimum is experimental/configurable. Equal total weights on the same transporter incur equal fatigue, including full runner Mail (4×1) and Stone (1×4). Technology-adjusted strength is respected, partial loads are cheaper, and neutral comparison preserves legacy loaded fatigue. Loaded recovery remains sustainable speed until full; empty can run while recovering. The estimator uses this same helper and normal empty speed.

Cargo selection and labels use concise per-unit scale icons: Mail ⚖1, Food ⚖2, Wood ⚖3, Stone ⚖4; route buttons expose full weight-per-unit descriptions, and purchase/economics native selectors, fleet, selected transporter and producer details use the shared label. No separate cargo fatigue multiplier based on cargo name.


## Owner playtest follow-up (2026-12-25)

Supersedes the original recovery and monetary settlement proposals below. The owner reported mobile play and performance felt fine, but normal use lacked recovery, status visibility and compact presentation. On the same review branch:

- Empty transporters travel at sustainable speed and recover at their configured rate; full empty transporters remain at sustainable speed without spending stamina. Loaded exhausted, resting or traffic-recovering transporters latch into recovery until 100%, moving sustainably while recovering. They do not stop/block roads. Donkey and ox remain constant-speed. Loading/unloading and waiting recover normally. Actual arrival at an assigned pickup or delivery endpoint grants 25 percentage points, capped at 100%; no grant for spawn, retargeting at the same coordinate, retry or intermediate tiles. No manual rest order is required in this iteration.
- Map stamina bars: all transporters via menu toggle, individual hover or selection (touch accessible). Green = stamina; blue = recovery. Cargo transit bar = remaining time-sensitive value (gold/red), based on effective onboard age, excluding station/wharf dwell and counting barge travel at half rate. Tooltip and selected vehicle show oldest known cargo transit age in seconds and value retained; unknown legacy age is explicit. Stations do not reset age; they enable faster relay choices.
- Final cargo payout rounds once after summing raw per-lot calculations to whole dollars; individual lot/unit calculations retain precision. Each running-cost category accumulates raw cost and charges the rounded cumulative dollar difference (never round each tick). Legacy comparator retains old fractional cost accounting. Actual balances/earnings/costs and graph values display whole dollars; payout illustration uses ten units rather than misleading rounded single-unit values. Estimates share recovery and payment logic, with prorated upkeep and rounded illustrative cycle costs.
- Compact icon/number groups, accessible table headers, and collapsible estimate assumptions. No new rest order, maintenance, station age reset, or changes to weight/access/city rules.


Status: implemented on PR #17; owner playtest follow-up above, pending combined review. Historical original proposal (2026-12-24). Reviewed against main 954af81f45a65ce7196ba68a6d92d0d81cd8f1759560ba91f994c6e2f9a5e340. The qualitative rules below incorporate the owner's discussion; formulas, parameters, additional UI and deferred mechanics are proposals for experiments, not final balance or approval to implement out of sequence.

## Goals and invariants

- A human runner starts fast, tires comparatively quickly, but can always continue at a reasonable sustainable speed. Pack horses sustain faster travel much longer; pack donkeys and ox carts maintain their own steady speeds. Different modes remain useful by speed, endurance, terrain access, capacity and cost, not by a linear upgrade ladder.
- Living transporters recover while stopped or slowed sufficiently by traffic. No manual rest micromanagement or mandatory rest-stop system initially. Arrival alone is not a stamina reset; loading, unloading and genuine waiting allow time-based recovery. Mechanical transport later uses a related condition/reliability model, not biological recovery.
- Cargo payment depends on delivered quantity, useful source-to-destination distance and elapsed delivery time; cargo types have distinct time sensitivity. Player operating profit and city prosperity are separate.
- Preserve individually visible vehicles with independent origin/destination/cargo/repeat orders, physically traversed legal road edges, instant paid player infrastructure, autonomous city development, hybrid food supply/resilience, existing map/art, two tech trees and existing road/access restrictions. No seasons, new vehicle/cargo classes or city management are introduced here.
- Maintain fixed-timestep deterministic simulation and renderer independence. Use logical hex-equivalent lengths, not pixels, wall-clock time or camera zoom. Keep state per vehicle/batch; do not scan delivery history each tick or reroute just because stamina changes.

## 1. Movement experiment

Extend vehicle definitions with maximum and sustainable free-travel speeds, endurance distance, rest recovery time and a recovery policy (constant, biological, future mechanical). Use existing speed and scale as baseline, not the earlier illustrative absolute donkey-relative numbers. Example initial profiles, **all experimental**:

| Current vehicle | Peak / current base | Sustainable / current base | Free-travel distance to floor (hexes) | Full stationary recovery (sim seconds) |
|---|---:|---:|---:|---:|
| Runner | 2.0 | 0.70 | 4 | 6 |
| Pack donkey | 1 | 1 | none | n/a |
| Pack horse | 1.3 | 0.90 | 15 | 12 |
| Horse & cart | 1.15 | 0.85 | 20 | 15 |
| Ox & cart | 1 | 1 | none | n/a |

Horse-cart profile is a proposed extension, not independently confirmed. Existing base speeds (1.35, .95, 1.80, 1.15, .72 hex/s in config) and global .3 movement scale remain configurable. The runner peak multiplier is experimentally revised from 1.8 to 2.0: the existing pack horse plains speed modifier is 1.1, so the old runner peak (2.43) lost to the horse's 2.574 on plains. With the revision, the runner peak is 2.70 vs 2.574 on identical plains roads before common scale/road factors, while the horse is faster at the floor. Capacity, access, terrain and tech modifiers are unchanged.

Candidate: stamina S in [0,1], start full on purchase. Free speed = min + (max-min)*S. Apply global movement scale and edge cost exactly once. At unrestricted travel, subtract terrain-weighted accepted fatigue distance/endurance (see below); floor S at zero. At traffic-constrained travel, compare actual nonnegative progress per dt to the terrain-adjusted sustainable speed; below it recover proportional to the shortfall (zero speed recovers at stationary rate), at it hold, above it deplete using terrain-weighted accepted fatigue distance, scaled by excess effort relative to free speed. At S=0, never divide by zero; natural unrestricted floor travel holds zero. Constant profiles bypass this logic and match legacy movement. Terrain by itself does not grant free rest just because a mountain reduces map speed. Clamp actual progress to remaining edge, do not count discarded overshoot, never reverse from following clamp. Stationary idle, blocked, load/unload/retry recover once per simulation tick, including empty return legs; no reset on order reassignment, waypoint, road upgrade or destination. Choose continuous linear model first; other curve shapes can be tuned after profiling. Explicit player rest orders, relay stables and dynamic path optimisation are later options, not required.

Current traffic loop in engine.ts advances before checking the leader and compares against the follower's proposed progress; a fast follower can leap past a leader or be clamped backwards, and update order matters. Audit with controlled fixtures. Use pre-step positions / accepted movement or another deterministic approach to prevent same-edge passing on trail/dirt/bridge, count accepted distance once, retain cobble passing. Do not broaden into a full collision system. A blocked vehicle can be stationary despite a positive sustainable free speed.

### Terrain-weighted stamina (owner addition, 2026-12-25)

The owner wants one hill hex to use as much stamina as two normal plains hexes. Treat this as the initial design target, with all numeric ratios still tunable through playtesting. Terrain affects both travel time and fatigue, but these are separate properties. The current `TERRAIN_DEFS.moveCost` (plains 1.0, forest 1.25, hills 1.45, mountain 2.1, marsh 1.85, river 1.15), vehicle terrain-speed modifiers, road-surface bonuses and uphill 1.15 traversal cost already determine speed and A* cost. Do not multiply those costs into fatigue again or change them in this increment.

| Terrain | Fatigue distance per traversed hex-equivalent | Rationale |
|---|---:|---|
| Plains | 1.0 | Baseline |
| Forest | 1.25 | Proposed modest penalty |
| Hills | 2.0 | Owner's requested starting ratio |
| Snow mountain | 3.0 | Proposed hardest sustained terrain |
| Marshland | 2.5 | Proposed soft/difficult ground |
| River (legal bridge crossing) | 1.0 | Proposed flat bridge baseline; never allow unbridged travel |

Store a separate configurable terrain fatigue multiplier (e.g. `fatigueMultiplier`); use 1.0 for baseline/neutral fixtures. Follow the existing destination-tile convention of `edgeTraversalCost(fromTile, toTile,...)`: each fraction of a logical edge counts according to the terrain being entered. For the first iteration use the same multiplier for all biological profiles that deplete stamina, regardless of direction or load; uphill speed penalty already exists. Road upgrades initially affect speed only, not fatigue multiplier; direction-sensitive gradients, road fatigue reduction, load and species-specific modifiers are future experiments, not additional requirements. Constant profiles (donkey and ox cart) ignore fatigue entirely and retain existing terrain-specific speeds and legal access.

For accepted movement fraction `delta` on an edge, fatigue distance = `delta * fatigueMultiplier(toTile.terrain)`. Unrestricted stamina loss = fatigue distance / endurance distance. Apply only to accepted nonnegative progress once, including empty return legs; do not charge for waiting, discarded overshoot or the tile occupied at spawn. For example a fully rested runner with endurance 4 loses .25 on one full plains edge, .50 on one full hill edge or .25 over half a hill edge, and reaches its floor after two hill edges, four plains edges or one hill + two plains edges. A full pack horse with endurance 15 needs 7.5 hill hex-equivalents instead of 15 plains. All examples assume unrestricted travel without recovery. In traffic, apply the weighted fatigue distance only to the depletion branch of the effort model; recovery remains time-based, using the terrain-adjusted sustainable-speed threshold, never raw map speed. A hill's lower free-travel speed is not rest.

Keep physical path distance, fatigue-weighted distance and payable source-to-destination hex distance distinct. A hill is still one actual hex, not two for payment, operating distance cost, road construction or pathfinding. Cargo ages by effective onboard time; difficult terrain can lower delivery revenue indirectly by slowing the journey. Relay storage and loading/unloading waits at wharves or stations are excluded; barges age onboard cargo at half the land rate (owner feedback 2026-12-27). The future graphs should label the terrain assumption and compare a flat route with a same-distance hilly route using shared simulation logic. No stamina-weighted pathfinder, new terrain art, access changes or compulsory rest introduced.

### Cargo weight and carrying strength (owner-approved direction, 2026-12-25)

Cargo weight is independent of stamina: a fatigued transporter never loses carrying capacity or has to drop its load. One order still carries one cargo type. Apply the weight constraint before introducing additional load-dependent movement or fatigue. The simulation understands weight; the player sees the number of cargo units they can carry.

| Existing cargo | Weight per unit (abstract units) | Player-facing classification |
|---|---:|---|
| Mail | 1 | Light |
| Food | 2 | Medium |
| Wood | 3 | Heavy |
| Stone | 4 | Very heavy |

| Transporter | Space (existing nominal capacity) | Weight limit | Mail | Food | Wood | Stone |
|---|---:|---:|---:|---:|---:|---:|
| Human Runner | 4 | 4 | 4 | 2 | 1 | 1 |
| Pack Donkey | 10 | 20 | 10 | 10 | 6 | 5 |
| Pack Horse | 12 | 24 | 12 | 12 | 8 | 6 |
| Horse & Cart | 28 | 84 | 28 | 28 | 28 | 21 |
| Ox & Cart | 45 | 180 | 45 | 45 | 45 | 45 |

All weights/limits are experimental configurable starting values; no kilograms or extra physical cargo types are required. Existing nominal capacity is cargo space, not a weight budget. Effective capacity for a cargo type = min(effective space, floor(effective weight limit / unit weight)); units remain integers, never round up past the limit. Derive it in a shared simulation helper used by loading, adjacent-producer pulls, relay station withdrawals/partial loads, purchase and selected-vehicle UI, and later profitability estimators. Enforce both constraints in the simulation, not merely the UI. The current `getVehicleCapacity(kind)` is nominal capacity with technology bonuses; audit all consumers and make the cargo-aware query explicit so legacy callers cannot accidentally use nominal space for cargo loading. Validate positive finite unit weights and nonnegative finite space/weight budgets; if a future valid profile cannot hold one unit, reject that cargo assignment with an explanation rather than enter endless loading retries.

**Technology compatibility (candidate policy):** current Pack Saddles applies +30% nominal capacity to donkey and pack horse; Reinforced Cart Axles applies +35% nominal capacity and -25% upkeep to Horse & Cart only. Preserve these bonuses, including existing nearest-integer space rounding. For the initial experiment use the same proportional effective weight limit as the rounded space ratio (better load support/distribution); e.g. upgraded donkey 13 space/26 weight, horse 16/32, Horse & Cart 38/114. Strength per space remains 1/2/2/3/4 respectively; future upgrades may improve space or strength independently. Ox & Cart and runner unchanged. This is a compatibility choice, not a claim that real saddles strengthen animals. Provide a neutral weight mode (all cargo weights 1) for legacy comparisons and explain changed delivery throughput instead of silently tuning scenario expectations. Do not change road eligibility, source/city/station inventories, unit production, storage limits, payment rates, upkeep, delivery quotas, or city benefits per delivered unit.

Player-facing design: in the existing contextual transporter purchase selector, allow an optional cargo filter/selection (preselect from the source tile if known); show actual integer "X Stone per trip", with a text hint "Weight limited" only when weight reduces nominal capacity, otherwise "Full capacity". Show actual carried amount versus effective capacity (e.g. 1/1 Stone) on selected transporter, fleet strip and route assignment, not 1/4 or raw weight math. Before a cargo is selected, show nominal space clearly labelled, or a concise per-cargo summary; do not imply every cargo fits at nominal capacity. Weight class can be shown in cargo details; numeric weights and strength/space can be optional details. Use same helper everywhere; retain purchase price, route access and existing compact UI; no extra mandatory dialogs, persistent sidebar or player weight calculations. Later estimated gross revenue/profit uses effective capacity, with actual load/stock/route limitations disclosed. This is an interface concept, not a requirement to reproduce a mock-up.

**Deferred load-fatigue experiment:** once capacity and economic impacts are reviewed, consider a configurable factor such as 0.75 + 0.25 * (carried weight / effective weight limit), clamped to [0.75, 1]. Multiply only the terrain-weighted fatigue-distance depletion term for biological profiles (never recovery, payable distance or upkeep); empty legs would sustain faster travel longer. Full-weight movement preserves 06a fatigue traces. This is illustrative, not implemented in Prompt 06a2; no change to movement/stamina or mechanical wear until a separate owner-approved stage. Constant-speed donkey/ox remain exempt.

## 2. Cargo identity and transfer

Persist cargo lots as part of simulation state: unique deterministic lot/parent ID, cargo type, quantity, original producing tile (and source city when applicable), first pickup simulation timestamp, optional intended final city (if already known), current holder/location, and station-use flag / bounded transfer audit trail. One order still carries one cargo type; it may contain several lots of differing age/origin. Producer stock can remain scalar until first pickup; station pull from adjacent producer creates a lot with that producer's coordinate and time, not the station's. Direct loads from existing relay stock retain original provenance. Do not start clocks at production for this first version; warehouse wait before first pickup and subsequent station/wharf dwell are excluded. Persist effective payment-age seconds and per-carrier physical loaded distance per lot in addition to the original timestamp.

Keep existing station capacity and adjacent-producer access; stage/unload partial amounts, split lots deterministically (FIFO proposed), preserve origin, first pickup, effective age, carrier distances and lineage on splits; each split owns its own contribution map. Coalesce only truly equivalent lots; never average ages. Source-to-city distance is hexDistance(original source, final delivered tile), not road length or number of legs; track actual leg distance separately for cost/diagnostics. A staging stop is not final settlement, awards no money/city wealth/food/quota/delivery count, and cannot reset age or increase payable distance. Final destination may be selected by the last existing route; record it on settlement, do not introduce contracts or multi-stop orders. Prevent delivery back to the actual source city for Mail, even after loaded order reassignment; preserve existing City Hall source intent and no Mail station staging (source validation gap belongs to Prompt 04). Reject illegal reassignments atomically, preserve existing same-cargo rerouting without resetting lot history.

Conserve units across producer, active vehicle, station, delivered accounts (apart from known production/consumption); stockpile/vehicle totals must have one authority, UI aggregates derived or synchronised with lots. No duplicate payments on partial unload, retries, reroute, repeated ticks or transfers. Persist in any existing serialisation path; if none, show state round-trip fixture, not a new save UI. Legacy scalar station/vehicle stock without known provenance must be explicitly migrated using a documented legacy fallback or rejected; never silently present fabricated original history as known. Bound history growth through aggregate metrics/recent traces; live lots must survive until final delivery.

## 3. Cargo payout curves (proposed initial experiment)

Keep existing base + distance-rate formula, distance floor of one hex for legitimate nonzero deliveries, payout scale, destination urgency/active project precedence and technology modifiers. Add a per-cargo time multiplier computed at final accepted city unload:
 
R = sum over accepted lots [quantity * (basePay + hexDistance * distancePay) * payoutScale * urgency * stationBonus * F(elapsed)].

Effective elapsed = sum of onboard seconds outside station/wharf dwell, with normal land rate 1.0 and barge rate 0.5. Retain actual first pickup to final delivery wall-clock separately. At a relay freeze age even if waiting with a partial load or blocked unloading; costs still accrue. Traffic and blocked time away from relays still age cargo. Quicker transport earns more through shorter effective time and trips per unit time; barge-specific age is an explicit gameplay balancing exception. No double counting distance travelled on detours.

Candidate F(t) = floor + (1-floor) * 2^(-max(0,t-grace)/halfLife). At grace F=1; one half-life after grace F=(1+floor)/2; late F approaches floor. Flat legacy/neutral multiplier F=1 must remain available for audit. Experiment in sim seconds (12 sim seconds/month currently), rate values in config only:

| Cargo (existing) | Grace seconds | Half-life seconds | Floor |
|---|---:|---:|---:|
| Mail | 6 | 12 | .05 |
| Food | 12 | 24 | .10 |
| Wood | 36 | 120 | .70 |
| Stone | 60 | 240 | .85 |

Future passengers, luxury goods, grain etc need their own profiles when introduced, not now. This function describes value retention, not physical spoilage. At equal distance/quantity, faster arrival is never less valuable; wood/stone may earn almost the same despite delay. At constant speed, distance and time interact; profit per trip and per time can have different optima. Test representative routes before claiming any transporter is optimal.

Waystation Network currently increases payout once if origin/destination is a station. Original producer provenance would otherwise erase that incentive. Proposed compatibility: independent station-used marker (includes loading from station/adjacent pull or actual staging), apply existing 1.2 multiplier at most once at final city delivery if tech eligible at settlement. Never multiply per leg. Existing station loading speed boost remains. This may change relay economics vs legacy and must be reported separately from time decay. Use exact/fixed precision monetary totals with display rounding for new payout mode so arbitrary lot fragmentation does not mint money; neutral legacy mode may keep old per-delivery rounding for baseline comparison. Explicitly quantify any rounding delta. No global rebalance or silently editing acceptance targets to make scenarios pass.

Preserve current city delivery contribution, food amount and construction quotas independently of payout; all accepted units still count even if late. Food spoilage, weighted city contribution, origin/destination wealth split and new demand rules remain separate owner decisions. Existing 8 wealth per 100 vs outline's illustrative 2 split is not resolved here.

## 4. Operating costs and meaningful profitability

Current monthly upkeep, totalEarned, totalUpkeepPaid, purchase and infrastructure costs already exist. Keep upkeep and axle discount; no new fuel/feed rate mandated yet. Add transparent operating ledger and configurable per-distance/per-time extra costs default zero (experimental only), charged once on all accepted movement, including empty returns; waiting accrues time cost if configured. Distinguish actual cash paid from accrued obligation if funds insufficient: current balance clamps to zero but records full upkeep as paid. Owner must decide debt/bankruptcy policy before changing cash semantics; interim report paid vs assessed/unpaid explicitly without inventing credit or debt collection. Do not silently count phantom payments. For each vehicle: revenue, assessed running costs, paid costs, operating profit (revenue minus assessed costs), purchase separately; company operating profit excludes capital, while net cash change includes actual spend and capex. Reconcile totals with ledger. On final city settlement only, attribute each lot’s raw payout by its carriers’ actual loaded distances, aggregate per vehicle and use deterministic largest-remainder rounding so credited whole-dollar shares sum exactly to the one company payout. No intermediate company payout or artificial transfer payment. Direct deliveries keep the whole payment. Display total above the last carrier, then split and animate shares to contributors; the ledger updates immediately independent of rendering. Network estimates aggregate all vehicles.

## 5. Future contextual graphs

Use shared pure sim functions (not a second UI-only economics formula). Cargo graph: normalized payment retention vs delivery time for selected cargo; revenue per unit vs useful distance at selectable travel speed/time. Transporter comparison: distance (hexes) vs gross revenue, operating profit/trip and operating profit/time including empty return, loading/unloading and rest assumptions. Show effective cargo-specific full-load capacity (not nominal space) and selected cargo assumptions, costs, base/terrain profile, time units, and explicitly exclude capex/demand/traffic unless modelled. Include actual vehicle/station performance separately from estimated graphs. Support negative profit, mark unsupported cargo/roads, never claim estimate is a guaranteed outcome. On-demand contextual panel, no permanent sidebar or per-frame graph recompute; table/accessible values and chart labels. Graphs are future work once actual formulas and ledger are reviewed.

## 6. Later eras: condition and reliability

Common abstraction can represent available performance as normalized condition, with vehicle-specific policy. Cars and trains wear with operation (distance/time/effort), retain a reasonable minimum performance when degraded, and recover only from servicing at eligible facilities, not parking or traffic. Reliability is distinct from condition: future probability/frequency of failure may depend on design and condition; deterministic test simulation first, no random breakdown or hard stops mandated. Slower running may reduce wear but does not repair. Later garages/maintenance depots, rest inns, horse swaps and transfer depots can use shared logistics interfaces. No new engine/rail vehicle, reliability penalties, breakdowns, servicing construction or infrastructure until era-specific approval.

## 7. Implementation dependencies and review

Read the [prompt tracker](../docs/prompts/TRACKER.md). The existing 00–06 sequence and road/animation benchmark caveat stand. New 06a–06e (including 06a2 weight-based capacity between stamina and cargo provenance) are queued after the evidence stage; 07 river barges remains a separate existing placeholder (not removed). Mechanical work 08 is gated by explicit later-era approval. Each increment should use deterministic fixtures, focused tests, before/after data, typecheck/test/build, real UI evidence where relevant, and stage report with PASS/FAIL/NOT TESTED. Keep 30 FPS overview target with existing 00b protocol and qualify unrun benchmarks. Changes to scenario outcomes must be explained rather than fixed by arbitrary tuning. No gameplay change is made by this design document.

## 8. Subsequent design update (2026-12-26)

Prompts 06–06e (including 06a2) are accepted; their final owner-approved refinements supersede historical experimental numbers. The [waterways/exploration extension](06_waterways_and_exploration.md) defines the owner-requested 07a–07g and 08a–08d sequence, including mixed cargo for barges and wharf transfers (not a blanket change to the single-cargo road order/Mail rules). The previous 07 placeholder is superseded; mechanical work originally numbered 08 is now [14a](../docs/prompts/14a-mechanical-condition-and-reliability.md), with the same later-era/service gate. See [roadmap](07_development_roadmap.md). Preserve prior evidence and accepted final settlement/ledger policies.

