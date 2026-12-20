# Branch 2 — Simulation Variables, Economy, Tech Trees & Scenario Evaluation

## Tracked Simulation Variables

### Civilisation & City State (`City`)
- `population` & `housingCapacity` (City Hall = 10, each House = +12, or +15 with Urban Planning)
- `foodLocalProduction` (hybrid local yield: `9.5 + houseCount * 0.55`), `foodDemand` (`population * 0.36`), `foodDeliveredThisMonth`
- `foodResilienceMonths` & `foodResilienceCap`: gains `+2 months` per uninterrupted surplus year (`+1/6 mo` per surplus month), capped at `6` months (expanded to `12` months by **Granaries**). Consumed during shortages before population declines.
- `wealth`: generated from population (`pop * 0.16/mo`), workshops (`+3.0/mo`), and completed player deliveries (`+2` civ wealth per 100 cargo units scaled into city budget).
- `activeProject`: independent AI choice (`house`, `workshop`, or `public_road`) with material quotas (`wood` for houses, `wood + stone` for workshops, `stone` for roads). Delivering the quota accelerates construction up to **2x** (e.g., 12 months → 6 months).
- `settlerProgress`: once a city reaches `population >= 48` and `wealth >= 85`, it accumulates settler readiness and independently founds a new settlement (`city_hall` + starter `house`) on a fertile site 4–7 hexes away.

### Player Economy & Goods (`CARGO_DEFS`)
- **Food:** `$1.70/unit + $0.35/unit/hex`
- **Wood:** `$2.00/unit + $0.42/unit/hex`
- **Stone:** `$2.50/unit + $0.50/unit/hex`
- **Urgency bonuses:** `+25%` for food delivered to a tight/short city; `+30%` for wood/stone filling an active construction quota; `+20%` with Waystation Network at a Station.

### Dual Technology Trees

#### Civilisation Tech Tree (AI-researched, optionally player-sponsored for $90)
1. **Granaries** (55 pts): +6 months food resilience cap, +15% farm yield
2. **Managed Forestry** (70 pts): +35% lumber camp wood output
3. **Stone Masonry** (95 pts, req: Forestry): +35% quarry stone output, +25% city build speed
4. **Urban Planning** (120 pts, req: Granaries, Masonry): +3 housing/house, +40% faster new settlement founding
5. **Early Metallurgy** (160 pts, req: Masonry): +25% city wealth generation

#### Player Transport Tech Tree (Company investment)
1. **Pack Saddles** ($120): +30% capacity for Donkeys & Pack Horses
2. **Timber Bridges** ($140): -40% river bridge build cost, +20% bridge speed
3. **Cobblestone Roads** ($180, req: Pack Saddles): upgrade dirt roads to cobblestone (+40% speed, allows Horse & Cart over snow mountains & marsh)
4. **Reinforced Cart Axles** ($240, req: Cobblestone Roads): +35% Horse & Cart capacity, -25% cart upkeep
5. **Waystation Network** ($260, req: Timber Bridges): +20% payout & 40% faster loading at Stations

## Headless Scenario Test Findings (`packages/sim/tests/scenarios.test.ts`)

Running `npm test` validates 5 deterministic multi-year scenarios:

| Scenario | Horizon | Cities | Total Pop | Prosperity | Key Finding |
|---|---|---|---|---|---|
| **A. No Player Input** | 10 years | 1 (Alderbrook) | 36 | 393 | Civ survives and researches tech, but hits its local food ceiling (~36 pop) and cannot expand quickly. |
| **B. Player Delivers Food, Wood & Stone** | 10 years | 5 (4 new cities founded!) | 213 | 1,333 | Delivering food breaks the local ceiling, wood/stone double build speed, and the civ independently plants 4 new settlements while the player earns healthy profits. |
| **C. Transporter Unit Economics (2y, 4-hex farm route)** | 2 years | — | — | — | All 4 classes (Runner, Donkey, Horse, Horse & Cart) turn net profit within months; single-farm supply caps large carts, rewarding hub/station consolidation. |
| **D. Tech Tree Verification** | — | — | — | — | Confirms Pack Saddles capacity bump, Cobblestone Roads unlocking mountain cart routes, and Granaries doubling resilience cap (6 → 12 mo). |
| **E. Road Graph Invariant** | 3 years | — | — | — | 100% mutual 6-bit edge agreement across all tiles after player + AI public road construction. |
