# Adding technology

Technology is registered in `packages/sim/src/technology.ts`. The company
and the single nation each have three branches. Ages/branch completion are
derived from the persistent player/national unlock arrays, never duplicated
on city objects. Each core branch has a fixed, nonempty set; optional nodes
don't count. Planned core nodes cannot be treated as completed. The initial
registry and UI deliberately preserve historical research eligibility until
10.03 activates the cargo and age gates.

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
