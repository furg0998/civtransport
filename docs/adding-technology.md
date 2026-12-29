# Adding technology

Technology is registered in `packages/sim/src/technology.ts`. The company
and the single nation each have three branches. Ages/branch completion are
derived from the persistent player/national unlock arrays, never duplicated
on city objects. Each core branch has a fixed, nonempty set; optional nodes
don't count. Planned core nodes cannot be treated as completed. Company and national age gates are now live. For both owners, two completed nonempty core branches open the next age while unfinished earlier technologies remain available. All later age cards remain planned, even if the derived age advances.

1. Choose a stable typed ID (see `types.ts`), owner, age, branch, core/optional
   status, asset icon, requirements, cost and description. National knowledge
   can be required by player research. Future roadmap entries remain planned.
2. Implement and register the effect: continuous bonuses use existing
   `hasCivTech` / `hasPlayerTech` predicates or vehicle modifier helpers;
   one-off completion effects (e.g. urban planning) execute in the national
   completion dispatch only. Do not reapply effects on load or city founding.
3. Set availability to implemented only when the actual mechanic, native
   art, authoritative gate and tests exist. Starter knowledge is derived
   and free, not written to save unlock arrays. Validate the registry.
4. Use `previewPlayerResearch` and `researchSummary` in the browser; the
   simulation, not disabled HTML, guards mutation. All known town halls
   access the same national state. No tile discovery or private city data
   should be exposed via the national tree.
5. Keep version-1 stable IDs and validate migration. Lifetime cargo comes
   from persistent terminal-delivery counters, not limited delivery history.
6. Test prerequisites, rejected purchase atomicity, effects after save/reload,
   shared national effects across old and newly founded towns, and UI states.
   Run `npm run verify` and the regression suite. See Section 10 for planned
   nodes, and [adding cargo](adding-cargo.md) for transport-related work.


## Adding an Ancient-age mechanic

- Cargo and processors: follow [adding cargo](adding-cargo.md). Register the
  recipe, terrain, national prerequisite, finite input/output capacity and
  rate in `industry.ts`; use `processorInputCapacity` for delivery acceptance,
  not a second payment path. Only terminal acceptance increments lifetime
  deliveries. Register new cargo icons, native piles and save defaults.
- Buildings and upgrades: use typed optional tile metadata rather than new
  duplicate ownership. `houseLevel`, `warehouse`, `wharfUpgraded` and
  `dockType` default to legacy v1 behavior. Keep scalar capacity and lot
  history; timed city projects carry quotas and reservations. Regenerate
  `artwork/00b/generate_buildings.py`; update placement/cache keys for visual
  variants. City-funded redevelopment is independent of company research.
- Player enterprise: put the read-only quote and authoritative mutation in
  `engine.ts` (see `previewEnterprise`, `fundEnterprise` and explorer
  dispatch). Enforce discovery, geometry, reservations, knowledge and cash
  on the server-side simulation; the UI merely previews. Funding creates
  jobs for haulers and never produces direct company income.
- Land transport: define the kind, speed/weight/capacity/stamina/cost and
  sprite directions in `types.ts`, `config.ts`, `transport_art` and the
  atlas generator. Update exhaustive UI/renderer records. A bridge with
  absent grade is legacy; new foot bridges need reinforcement for carts.
  Never reinterpret existing road masks as an unlock.
- Water transport: use `isWaterVehicle`, `WaterRouter.find` with the actual
  vessel kind, reciprocal discovered channel edges and `dockWater(coord,kind)`.
  Never add sea routing to freshwater barges. Reuse the existing mixed hold,
  multistop load policies and station cargo lots; ports/wharves are relay
  points, not terminal paydays. Run `artwork/07/validate_waterways.py` after
  changing the authored atlas.
- Add tests for rejected commands preserving the full snapshot, old-save
  compatibility, one cash charge, one final payment, actual movement and
  capacity. Confirm browser layout and performance separately from sim tests.
