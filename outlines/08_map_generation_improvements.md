# Map generation and world quality — proposed next milestone

**Status:** Owner approved starting this work following Prompt 08 and PR #21 (2026-12-28), with the clarification that maps need not be easily populated to their city caps. The first experimental generator, `regional-v1`, implements a bounded geography and resource pass plus comparative diagnostics; it is pending owner playtest. This does not schedule or approve later runnable Devin prompts. Preserve the single-capital start and independent civilisation; player controls transport, not settlement locations.

### Owner clarification: geography and research

Treat the map-size city limits as ceilings, not starting counts or guaranteed reachable settlement capacity. Guarantee a playable, freshwater starter region; do **not** carve roads, flatten every ridge, force the same number of cities into every world, or enlarge expedition budgets to pass a map test. Difficult terrain, separate catchments, inaccessible regions and distant resources should create meaningful targets for later technology. Future adventurer research could improve endurance/return reserve, mountain navigation or water access; settlement research may also need to extend the current 5–9 hex spacing range where freshwater sites are more widely separated. These are candidates for a later owner-approved tech-tree increment, not abilities added by this geography pass. The existing fog, legal crossings, and settlement requirements remain unchanged.

## Why this comes before further industry/technology work

The existing city limits are now 15/25/35/50 for Small/Medium/Large/Huge. The [city-cap audit](../docs/evidence/stage-08-qol-report.md) found:

| Map | Hexes | City cap | Greedy freshwater settlement chain (four sampled inland seeds) |
| --- | ---: | ---: | ---: |
| Small | 721 | 15 | 6–10 |
| Medium | 2,791 | 25 | 1–13 |
| Large | 10,981 | 35 | 1–10 |
| Huge | 24,571 | 50 | 2–9 |

The audit counts one spacing-only greedy arrangement, not a mathematical capacity maximum or an actual settlement forecast. Huge seed 42 has 298 eligible empty freshwater plains, yet the greedy chain connects only three centres including the capital. The present generator typically builds one main water corridor and two tributaries, independently of the huge increase in area, and its fixed resource placements concentrate around the initial region. The remedy is not to relax freshwater or settlement spacing, give every city identical resources, or spawn 50 towns immediately. Generate a world that can sustain settlement and varied transport opportunities.

## Proposed improvements

### 1. Generate coherent geographic regions

- Establish broad elevation and moisture fields before placing features: lowland plains/river valleys, wooded uplands, mountain ridges and passes, marshes near suitable lowland water. Blend broad regional patterns with smaller local variation; avoid isolated one-tile patches everywhere and a uniformly flat world.
- Rivers generally follow valley gradients and flow toward a meaningful outlet (map edge, freshwater lake or sea); author terrain and hydrology together so they do not cut inexplicable corridors across ridges. Preserve clear, legal mountain pass topology and existing terrain/art identifiers. No seasonal changes, terraforming or new terrain types needed in this pass.
- Keep some geographically difficult routes deliberately: an alternative across a ridge, a longer valley road, or a river route should have different costs and advantages.

### 2. Scale water systems with map area and settlement targets

- Divide large worlds into geographically plausible catchments, not a single oversized river. Generate multiple main river systems, tributaries, connected confluences, and freshwater lakes with banks/shore geometry. Choose enough basins to distribute viable sites; do not simply multiply the river count irrespective of terrain.
- Use a river/lake network as a settlement backbone, with accessible dry land on both banks and linked nearby valleys. Leave inland expanses and natural barriers; not all geography needs to be accessible in the early game.
- Preserve the existing rule that a settlement requires freshwater within two hexes (river or qualifying freshwater lake, not salt water). Lake shapes remain within the accepted initial size limit (roughly 6×6 full-water tiles). Seas/coasts are optional and never qualify as freshwater.
- Retain directional current/animation, ±20% downstream/upstream speeds, reciprocal channel connectivity, wharf access and initial bridge legality. No river-following bridges, open-water land paths, or early lake bridges.

### 3. Validate settlements as a connected network, not just a count

- Generate potential settlement *sites*, not actual towns. A new world still has one capital, with its initial population/wealth and normal founding and expansion rules. Settlers and expeditions remain autonomous.
- Use the actual eligibility rules (dry buildable plains, freshwater, 5–9 hex nearest-centre spacing, exclusions/reservations and legal terrain transition), with the initial capital included.
- In generation-time QA only, construct a witness sequence of potential centres: each successive site must be within nine hexes of a previously included centre and at least five from every other selected centre, with a legal land/expedition connection. Account for rivers/bridge requirements explicitly; distinguish immediately viable no-bridge routes from those that require a legal future crossing. A count of eligible tiles or a single greedy packing does not prove capacity.
- Measure how far the witness grows toward the selected size's city cap, plus spare candidates, as a diagnostic only. Validate at least one starting reachable opportunity within the capital's early exploration budget. Repair a genuinely broken starting region deterministically, not a short witness elsewhere. A short chain can be intentional evidence of settlement or expedition research opportunities; report it rather than silently altering the displayed seed, widening founding rules, or flattening geography.
- Spread prospective settlements among radial zones/catchments; huge maps should have outlying regions with opportunities, not every possible town around the capital. A witness is diagnostic only; never reveal these sites or paths to the player in the fog or use them as omniscient settler orders. Actual city growth still depends on food, wealth, legal exploration, transport, time and player choices.

### 4. Distribute resources regionally so transport matters

- Preserve the capital's proven Food/Wood/Stone starter cluster or an explicitly equivalent, discovered starting cluster. Establish regional deposits/production opportunities outside that radius: food near fertile lowlands, timber in forests and stone near rocky hills/mountains; place legal loading sites and feasible approaches.
- Scale resource-site quotas and clusters with usable land and prospective city population, not with total area alone. Include a range of local (short, cheap deliveries), inter-town (higher revenue, longer travel), and distant heavy-bulk opportunities (potentially using a wharf and barge).
- Ensure the starting region has practical access to essentials and distribute opportunities across distant regions, but avoid each city having an adjacent farm, lumber camp and quarry: uneven abundance creates trade. Some valleys can be food exporters, uplands stone-rich and forest regions timber-rich. This should emerge from geography, with future city specialisation/industry chains built on it.
- Distinguish natural resources and placeable producer sites from already-developed industries. Keep production facilities consistent with the existing autonomous-city/industry rules; do not invent player-owned factories or give resources to towns for free. Track how many existing producers and future viable locations are generated per region.
- Protect starting producers and legal trail approaches before carving water. Test actual route quote/assignment using the existing building, pathfinding and cost authority; do not assume straight-line distance implies an affordable road.

### 5. Guarantee a good early game, without making the map easy

- Validate each seed has a dry freshwater capital with a viable expansion ring and a reachable first settlement region, and that the initial discovered territory contains at least one food, wood and stone delivery opportunity.
- Require legal early tracks to the starter producers without a bridge technology unlock or unaffordable investment. Demonstrate an actual first delivery using the current starting funds and unlocked transport options. Preserve starter food demand/wealth and city growth gates rather than subsidising the player to hide broken terrain.
- Preserve unexplored areas and the existing adventurer endurance rules. Prefer generating a limited early valley over granting extra discovery, teleporting expeditions or increasing endurance arbitrarily. Beyond the starter region, future tech-tree improvements can help adventurers and settlers overcome genuine geographic barriers.
- Beyond the starting region, challenge the company with rivers, hills, distance, bottlenecks, and resource asymmetry. Let roads/barge investment open genuinely new profitable routes.

### 6. Optional world presets after the default is solid

Expose seeded choices at new game only if the owner likes the default and the current renderer works at scale. Suggested modifiers: **Balanced** (default), **Inland Rivers**, **Lake Country**, **Mountain Valleys**, **Coastal**. Keep map size and seed; record preset and generator version for reproducibility. Do not reveal a playable hidden-map preview. Any preview should be a generic preset illustration, seed metadata or consented non-game QA image, not hidden terrain. Preserve old saves as stored worlds and keep historical generator versions for regression comparisons; new generation never regenerates saved state.

### 7. Audit map quality and performance

- Build a versioned headless validator that outputs seed, size, options/version, tile/terrain/water counts, fresh land percentage, valid individual sites, connected witness sequence and unreachable regions, per-region producer sites, startup viability/route quotes, water graph integrity and timing.
- Use sampled inland and coastal presets across each supported map size (proposed at least 20 deterministic seeds per size, including 0, 42, 77 and 4294967295 and any failed cases). Record failures before and after; replay exact seeds. Keep fixtures/historical comparisons intact.
- In addition to structural validation, simulate a subset of representative sizes and seeded player routes for a defined in-game period, comparing discoveries, actual towns, deliveries, cash, operating costs and population/settlement ledgers. Do not impose equal realised town counts or tune the economy to pass a geometry test.
- Keep generation work bounded with indexed hex-neighbour queries, local radius searches (e.g. freshwater range of two is a 19-hex disk instead of scanning the entire world), cached connectivity and seeded substreams for terrain/water/resources. Avoid an all-pairs route search or per-frame full-map rebuild. Measure generation and save/load time plus frame-time distribution including the 30 FPS overview target with 50-city/active-fleet scale. Test desktop and mobile UI and ensure progress/response during large-map generation.
- Capture actual fixed-seed maps with QA-only overlays for elevation, watershed, potential settlement witness, resources and viable starting routes. Retain normal fog-of-war behavior in the playable build.

## Bounded increments (initial work approved; future stages not scheduled)

| Increment | Scope | Evidence gate |
| --- | --- | --- |
| A — Baseline validator | Build a reusable quality audit against current generator; measure seeds/sizes, reachable settlement witnesses, starter economy, resource geography and performance. | Reproducible machine-readable results and actual overview screenshots; preserve legacy fixtures. |
| B — Geographical/hydrology generator | Introduce a versioned terrain + watershed generator and bounded deterministic repair; protect early viable starter land, validate freshwater/site graph/route legality. | All selected seeds have viable starter geography; water/bridge/expedition tests pass; same seed reproduces same world. Report structural witnesses and barriers without demanding city-cap saturation. |
| C — Regional resource placement | Populate viable regional food, timber and stone opportunities and preserve existing starter contracts; test short and multimodal links. | Region distribution, actual road quotes and deliveries, route/stock/ledger evidence; no universal all-resources city or automatic free roads. |
| D — Integration and playability | Long-running civilisation and player scenarios; fog-safe views, save compatibility, large-map and browser/mobile performance. Preset UI only if explicitly approved. | Regression suite, measured 30 FPS target on a stated host/workload, visual QA, and owner playtest before advancing to industry chains. |

A separate owner decision is required before turning later increments into NEXT runnable Devin prompts. The numbers above are proposed validation targets, not confirmed game balance. Do not modify economy/payment, city autonomy or production chains during map work unless a separately approved requirement calls for it.


## First implementation scope: regional-v1

- The first implementation used `regional-v1` for new games; it remains available for historical comparisons (see regional-v2 below). Historical simulation defaults, `waterways`, `waterways-v1`, and `legacy` fixture layouts remain available; `?debug=1&geography=regional-v1` is an opt-in full-map QA comparison when combined with `discovery=all`. Old saves restore full stored worlds rather than replaying a different generator. Custom debug maps smaller than radius 15 retain the historical waterways fallback.
- Seeded multi-scale height/moisture regions precede water placement. The regional field influences terrain and drainage cost; it is not a physical rainfall/runoff simulator. Local lowlands alongside water are suitable for plains, forest or marsh, while upper rocky ridges remain hard to cross. A short protected starter valley includes the original three producer locations, trail approaches and an observed first settlement site; there are no free additional roads or towns.
- The regional grid selects jittered lowland lake anchors and bounded weighted drainage trees with separated headwater sources and shared downstream suffixes. Lakes are connected irregular bodies within a two-ring radius; sea water is optional and salt. The existing river/shore masks, current direction and crossing restrictions remain authoritative.
- Producers use local terrain and freshwater suitability with spacing and usable-land quotas, not identical town clusters. The number and distribution of sites are provisional balance parameters, subject to playtesting.
- The headless comparative audit `scripts/audit-regional-map.mjs` reports seed, options, terrain and water counts, separate lake bodies, confluences, resource distribution, early route quotes, bridge-free land reach, a spacing-only greedy witness on that component, and generation wall time. This witness ignores long-range endurance and fog; it is a diagnostic lower bound on spacing, not the mathematical maximum or a prediction of settlement. No audit data reaches the normal UI.

## Continental geography — regional-v2

Owner refinement: every new map is surrounded by continuous saltwater, with multiple distinct continents and narrow sea passages. Small/Medium/Large/Huge target 2/3/4/5 landmasses respectively. Seeded coastline variation gives a minimum two full sea tiles between landmasses, with three-tile passages and wider ocean entrances. Freshwater rivers and lakes are generated on the surviving land, including a watershed on each remote continent; they do not confer early access across the seas.

The start-menu generator is now `regional-v2`; `regional-v1` remains available for historical comparisons and persisted saves keep their original maps. The full-map testing inspector (Game → View full map) shows the actual geographic layout without changing in-game discovery. Initial capital, playable starter routes, existing city caps, settlement and exploration rules remain unchanged. Sea navigation/overseas settlement remain a future technology milestone; no ocean-crossing capability is granted by this change.
