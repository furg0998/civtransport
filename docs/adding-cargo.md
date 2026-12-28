# Adding a cargo type

This guide applies to the current TypeScript/Vite implementation. An ordinary
freight cargo should require one catalogue entry, production/demand decisions,
original cargo art and focused acceptance tests—not a separate set of Angular
components or a new transport loop.

## 1. Register the intrinsic properties

Edit [cargoCatalog.ts](../packages/sim/src/cargoCatalog.ts). Use a stable,
lowercase ID (the key becomes the TypeScript `ResourceKind` and is saved in
orders, lots and history). All fields are required. Example only; not an approved
balance decision or an enabled cargo:

```ts
clay: {
  label: 'Clay', icon: '🏺', color: '#b77856', weight: 3,
  basePayPerUnit: 2.0, distancePayPerUnitPerHex: 0.42,
  timeProfile: { grace: 36, halfLife: 120, floor: .70 },
},
```

- Weight is abstract units per cargo unit; the four player-facing tiers are 1
  (light), 2 (medium), 3 (heavy), 4 (very heavy). Check vehicle capacities.
  Preserve the feather/weight-class UI rather than adding one capacity row per
  resource.
- Pay is base + distance value per unit; retention is a simulation-seconds grace
  period, half-life and floor in [payments.ts](../packages/sim/src/payments.ts).
  Choose values for the intended transport niche, test routes and compare profit.
- Icon is the DOM icon; color is the presentation/fallback palette. Neither is
  a replacement for the native pixel-art pile.
- `CARGO_DEFS`, `CARGO_WEIGHTS`, `CARGO_TIME_PROFILES`, `CARGO_ICONS`,
  `CARGO_KINDS` (all), and `BULK_CARGO_KINDS` (ordinary freight, **not mail**)
  are derived from the entry and available through the sim public API.
- Do not separately extend unions, hard-coded cargo arrays, exhaustive stock
  records or the UI filter options. Use `emptyCargoStock({ clay: 10 })` for
  complete stock counters, `cargoRecord(() => [])` for independent lists per
  cargo and `producedCargoKinds(tile)` to find the output of a producer.

## 2. Make the cargo exist in the playable world

The catalogue does not spawn cargo or invent a consumer.

- Decide the source (existing building or new industry), terrain/placement,
  initial stock, units/month, storage cap, unlock and any tech multiplier. In
  [worldgen.ts](../packages/sim/src/worldgen.ts) or construction/settlement logic in
  [engine.ts](../packages/sim/src/engine.ts), set
  `tile.productionRate.clay = rate` and `tile.stockpile.clay = initialStock`.
  Use the existing seeded generation pipeline, avoid placing on illegal terrain,
  and coordinate with ongoing map-generation work.
- The monthly production phase processes all registered non-mail cargo at
  `productionRate[cargo]`, respecting the normal tile stock cap. Explicit food,
  wood and stone tech multipliers are preserved; add a new one only if designed.
  Mail has its own city/population phase; do not double-produce it.
- An ordinary order uses the general producer/stock, destination city, station
  and wharf checks. Adjacent station pickup supports producer output. A new
  building type also needs explicit world placement, construction legality,
  display name, art etc. Review the named building checks in the engine
  (settlement site scoring, local industry, construction and starting fixtures).
  Do not blindly treat all buildings as industries.
- Decide the reason for delivery: city growth/consumption, a construction quota,
  a processing recipe, exports, or another owner-approved use. Ordinary final
  city deliveries already award money and city wealth; construction quotas
  are keyed by cargo and remaining quotas appear in recommended tasks.
  Giving a new cargo food-like resilience or mail-like destination constraints
  requires explicit mechanics and regression tests.
- Capacity, lots, loading policies, mixed barges, station transfers, ageing,
  distance/payment, credits and financial history already consume the cargo
  identity. Prefer these existing helpers to special-case copies. Keep ordinary
  stations per-cargo and wharves shared capacity; preserve final delivery as the
  only source of payout. See `capacity.ts`, `cargoLots.ts`, `wharfThroughput.ts`,
  `payments.ts`, `profitability.ts`, `engine.ts` under sim/src.

### Save compatibility

Full scalar records (tile stock, units delivered and both wharf flow periods)
are initialized from the catalogue. Loading version-1 saves backfills absent
cargo keys to zero, retaining existing quantities, lots, order and history IDs.
Sparse production/quota/lot maps may omit absent types. Unknown stock IDs or
invalid quantities are rejected rather than silently discarded. Do not rename
or remove an ID without a deliberate migration; audit additional saved
structures if introducing a new cargo-specific field. Test save/reload before
and after transport, including partially loaded vehicles and relay stock.

## 3. Browser/UI integration

The following common surfaces enumerate the catalogue or the tile's declared
production, so **do not add a new cargo list**:

| Surface | Code in packages/web/src |
| --- | --- |
| Source auto-pick, order buttons, barge load/unload defaults and options, production tooltips/details and station hover | `ui/appController.ts` |
| Shared labels, weight icon, descriptions | `ui/cargoLabels.ts` |
| Mixed hold and vehicle/order details | `ui/vehicleDetails.ts` |
| Station stock, wharf stock and throughput | `ui/stationDetails.ts`, `ui/wharfDetails.ts` |
| Fleet filters, task labels | `ui/operationsDialog.ts`, `ui/fleetList.ts` |
| Discovered sources and project quotas | `ui/recommendedTasks.ts` |
| Payment retention and profit estimates | `ui/economicsDialog.ts` |
| Native producer labels | `renderer/terrainArt.ts` |

Verify that the actual new cargo is displayed and selectable in each relevant
view, including mobile. Recommended tasks do not invent demand: add a sensible
opportunity rule only when needed (the current special food and mail rules
remain). City hall is still a special mail producer; if a new cargo is produced
there or has a special destination, extend its contextual UI explicitly.
Check no hidden city/producer or future terrain is revealed. If using a new
industry, also review `describeOrderLocation`, building/render label paths
and `spriteViewer.ts` for any new building-specific presentation.

## 4. Original pixel art (required)

### Cargo stock piles (both station and wharf)

Author a distinctive original material shape, not just a recolored existing
icon, at the current native pixel scale. The existing art pipeline is
[artwork/07/generate_waterways.py](../artwork/07/generate_waterways.py):

1. Add the cargo ID to `cargo_kinds` in catalogue order and implement its
   `cargo(kind)` branch (Pillow). Unknown kinds raise an error; no implicit
   mail sprite. Work in the 64×56 transparent cell using the 32,34 anchor;
   make the tiny pile legible, with a darker face, brighter top and material
   detail. Keep original frames stable and preserve the wharf/boat/wake rows.
   Extra cargo cells automatically use more rows (six columns).
2. From the repo root run `python artwork/07/generate_waterways.py` (Pillow
   installed). Commit **both** `waterways.png` and `waterway_manifest.json` with
   the generator. Verify the added frame is nonempty, distinct and within the
   PNG bounds. The browser's `renderer/waterwayAtlas.ts` typecheck deliberately
   requires a manifest entry for every registered cargo; the art test
   checks unique in-bounds frames against the actual PNG.
3. `renderer/waterArt.ts` uses the entry for live piles in both yards. A
   generic colored crate fallback draws while the atlas loads. If a
   material-specific fallback is valuable, extend `drawCargoPile`.
   The yard distribution uses stock amounts; if the game expands beyond 12
   simultaneously stocked materials, revisit pile layout/clutter rather than
   assuming the current compact yard can fit unlimited distinct piles.

### On vehicles and producer buildings

- Native land transport sprites use **empty/loaded** frames (not per-cargo),
  from `artwork/00b/generate_transport.py`, its `transport_art/` helpers,
  `transport_manifest.json` and the transport atlas. Native barges likewise
  use empty/loaded hull sprites. An ordinary cargo does not require regenerating
  every direction and gait frame. If unique vehicle cargo art is requested,
  explicitly design that change; preserve animation anchor, directions, phase
  and hit bounds. The procedural legacy runner/donkey/horse/cart paths in
  `renderer/sprites.ts` use a generic colored crate for new ordinary freight;
  verify they still visibly carry cargo rather than looking empty.
- Native production badges use catalogue labels/colors and the source's
  declared outputs; food keeps its compact native wheat icon. Legacy building
  drawings in `renderer/terrainArt.ts` have building-specific decorations.
- If introducing a **new industry building**, add its `BuildingKind`, generator
  and manifest entries in `artwork/00b/generate_buildings.py`,
  `building_manifest.json`, `atlases/buildings.png`, and verify
  `renderer/buildingArt.ts` and the procedural building fallback. Read
  [art style and animation](03-art-style-and-animation.md). Inspect in-game
  pixel size and at overview zoom; do not substitute a large photo/emoji
  for the native sprites.

## 5. Acceptance checklist and evidence

- [ ] Catalogue entry complete; typecheck requires matching art manifest key.
- [ ] New producer actually appears on a suitable discovered map, produces at
  the stated rate, respects storage and any unlock.
- [ ] A vehicle that can carry it loads, delivers, gets exactly one final payout
  and records cargo history and city effects. Transfer via station and (where
  appropriate) mixed barge through wharf; verify conserved quantities, shared
  space/weight, no relay cash, credits and retention.
- [ ] Order selection, tooltips, stock/throughput, vehicle details, fleet filters,
  recommendations with a real demand, and economic estimates show the new
  type without duplicated lists. Check desktop and mobile.
- [ ] Sprite frame, real visual stock accumulation/clearance and loaded vehicle
  state are visible; inspect both native atlas and fallback.
- [ ] Existing version-1 save restores with zero new stock/metrics, new save
  round-trips, existing cargo IDs, mail rules, balance and fog are unchanged.
- [ ] Run `npm run verify` (typecheck, all sim/web Vitest tests, full builds).
  Add a specific test of the new producer and purpose as well as the reusable
  `packages/sim/tests/cargoCatalog.test.ts` and
  `packages/web/tests/waterwayArt.test.ts` catalogue-wide regressions.
  Record browser screenshots or a short trace if the change adds art/UI;
  identify any skipped checks instead of claiming validation.

Keep new-cargo work on a separate reviewable branch. Summarise decisions and
balancing evidence for the owner; do not merge without instruction.
