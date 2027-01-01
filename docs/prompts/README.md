# Adversarial Development Prompt Sequence

This folder contains small, independently reviewable prompts for Devin. The aim is to develop the game through a repeated two-AI process: Devin implements a bounded increment; ChatGPT independently reviews the implementation and evidence against the game design; the owner decides whether to accept, reject or revise it.

## How to use this sequence

1. Start with Prompt 00 on the reviewed baseline.
2. Give Devin exactly one numbered prompt at a time.
3. Do not ask Devin to continue to the next prompt automatically.
4. Review its code, tests, screenshots and report before proceeding.
5. If the increment fails, create a corrective prompt limited to the failure. Do not quietly widen the scope.
6. Keep accepted work on a known branch and record the exact commit reviewed.
7. Update this sequence when new design decisions are made. Never turn an open question into a settled rule without the owner's approval.

## Mandatory rules for every Devin implementation prompt

- Read the original design outlines in \`outlines/\` and the technical proposal in \`sources/\` before changing relevant systems.
- Treat those documents as the design authority. If implementation convenience conflicts with the stated game experience, explain the conflict instead of silently changing the game.
- Distinguish established decisions, provisional mechanics and unresolved questions.
- Do not invent game rules, balance values, user-interface behaviour or progression mechanics to fill gaps. If a missing decision blocks implementation, stop and ask for a decision.
- Do not add unrelated features, refactor unrelated systems, or perform speculative optimisation.
- Preserve the existing simulation/renderer separation.
- Do not claim a visual requirement is satisfied by a unit test alone.
- Do not claim tests passed unless the commands were actually run; include their output or an accurate summary.
- Keep each change small. Prefer one coherent behaviour over a broad feature bundle.
- Do not modify the design outlines to make the implementation appear compliant. Propose design-document changes separately.
- Do not merge or cherry-pick unrelated Devin branches as part of a prompt unless explicitly requested.

## Required completion report

For every prompt, create \`docs/evidence/stage-NN-report.md\` and include:

1. **Prompt and commit:** prompt number, branch, resulting commit SHA.
2. **Understanding:** restate the requirement in your own words before implementation; list any assumptions.
3. **Changes:** exact files and the reason each changed.
4. **Acceptance matrix:** every criterion marked PASS, FAIL or NOT TESTED, with evidence.
5. **Tests:** exact commands, exit codes and relevant output. Include new focused tests.
6. **Visual evidence:** screenshots at the requested camera zooms and scenarios. Store them under \`docs/evidence/stage-NN/\`. A screenshot must show the actual running application, not a mock-up.
7. **Deviations:** anything not implemented exactly as requested and why.
8. **Risks/open questions:** anything that still needs owner/reviewer judgement.
9. **Next step:** recommend whether this increment is ready for independent review. Do not begin the next prompt.

## Acceptance standard

- **PASS:** the observable behaviour matches the requirement and the evidence supports it.
- **FAIL:** behaviour contradicts the requirement, a regression exists, or evidence disproves the claim.
- **NOT TESTED:** no adequate evidence. This is not a pass.

A green build is necessary but not sufficient. A visually convincing screenshot is necessary for visual work but is not sufficient without the relevant interaction and regression tests.

## Prompt order

| Prompt | Focus | Why it comes here |
|---|---|---|
| 00 | Baseline audit, no code changes | Establish what is actually implemented before changing it. |
| 01 | Per-hex road geometry and continuity | Roads are the foundation of the transport game and currently have a visual/topological question. |
| 02 | Road-building interaction and preview | Once geometry is sound, make the player's entry/exit choices legible. |
| 03 | Donkey scale and movement fidelity | The donkey and the road must look and behave like one coherent system. |
| 04 | Independent donkey orders and multiple vehicles | Validate the core operational loop before broadening the simulation. |
| 05 | Civilisation/economy assumptions and regression | Check that transport supports an independent civilisation without prematurely locking provisional values. |
| 06 | Repeatable evidence and regression process | Establish deterministic fixtures and evidence before economic changes. |
| 06a | [Transporter stamina and traffic recovery](06a-transporter-stamina.md) | Owner-directed extension, one bounded increment after the previous accepted stage. |
| 06a2 | [Cargo weight and carrying strength](06a2-cargo-weight-and-carrying-strength.md) | Establish effective cargo capacity and simple UI before cargo lot history and payment curves. |
| 06b | [Cargo lots, persistent provenance and station transfers](06b-cargo-lots-and-transfer-history.md) | Owner-directed extension, one bounded increment after the previous accepted stage. |
| 06c | [Cargo-specific time and distance payment curves](06c-time-sensitive-delivery-payments.md) | Owner-directed extension, one bounded increment after the previous accepted stage. |
| 06d | [Operating costs and financial reconciliation](06d-operating-cost-ledger.md) | Owner-directed extension, one bounded increment after the previous accepted stage. |
| 06e | [Contextual cargo and profitability graphs](06e-cargo-and-profitability-graphs.md) | Owner-directed extension, one bounded increment after the previous accepted stage. |
| 07a | [Branching rivers, lakes and seas](07a-branching-rivers-lakes-and-seas.md) | Owner approved drafting and sequence; eligible when this documentation PR is merged. |
| 07b | [Freshwater settlements and bridge legality](07b-freshwater-settlements-and-bridge-legality.md) | After 07a accepted |
| 07c | [Water pathfinding and current animation](07c-water-pathfinding-and-current-animation.md) | After 07b accepted |
| 07d | [Wharf construction and storage](07d-wharf-construction-and-storage.md) | After 07c accepted |
| 07e | [Barge purchase, movement and mixed cargo](07e-barge-purchase-movement-and-mixed-cargo.md) | After 07d accepted |
| 07f | [Multi-stop orders and multimodal transfers](07f-multi-stop-orders-and-multimodal-transfers.md) | After 07e accepted |
| 07g | [Loading policy and waterway economics](07g-loading-policy-and-waterway-economics.md) | After 07f accepted |
| 08a | [Fog of war and terrain discovery](08a-fog-of-war-and-terrain-discovery.md) | After 07g accepted |
| 08b | [Adventurers and expedition endurance](08b-adventurers-and-expedition-endurance.md) | After 08a accepted |
| 08c | [Settlers and independent city founding](08c-settlers-and-independent-city-founding.md) | After 08b accepted |
| 08d | [Exploration, settlement and early-era validation](08d-exploration-settlement-and-early-era-validation.md) | After 08c accepted |
| 09a | [Peaceful/conflict modes and rebel camp generation](09a-peaceful-conflict-modes-and-camps.md) | After post-08 regional map acceptance; owner approval to start required. |
| 09b | [Physical rebel scouts, fog and city warning](09b-rebel-scouting-and-city-alerts.md) | After 09a accepted and owner authorises start. |
| 09c | [Civic defence demand, deliveries and training](09c-defence-supplies-and-training.md) | After 09b accepted and owner authorises start. |
| 09d | [Single infantry type, automatic movement and combat](09d-infantry-movement-and-combat.md) | After 09c accepted and owner authorises start. |
| 09e | [Infrastructure damage, destruction and logistics recovery](09e-infrastructure-damage-and-repair.md) | After 09d accepted and owner authorises start. |
| 09f | [Autonomous counterattack, camp clearance and garrisons](09f-counterattacks-camp-clearance-and-garrisons.md) | After 09e accepted and owner authorises start. |
| 09g | [Runner-based art, integration, balance and extension guide](09g-conflict-integration-art-and-unit-guide.md) | After 09f accepted and owner authorises start. |
| 10.01 | [Technology foundation and migration](10.01-technology-foundation.md) | After 09 accepted and owner authorises Section 10 implementation. |
| 10.02 | [Dual technology tree interface](10.02-technology-tree-interface.md) | After 10.01 accepted. |
| 10.03 | [Research economy and shared national progression](10.03-research-and-progression.md) | After 10.02 accepted. |
| 10.04 | [Cargo catalogue, deposits and production chains](10.04-cargo-and-industry.md) | After 10.03 accepted. |
| 10.05 | [Ancient land transport and independent bridges](10.05-ancient-land-transport.md) | After 10.04 accepted. |
| 10.06 | [Player exploration, forestry and industry funding](10.06-player-enterprise.md) | After 10.05 accepted. |
| 10.07 | [City housing density and public road upgrades](10.07-city-redevelopment.md) | After 10.06 accepted. |
| 10.08 | [Ancient maritime transport and improved wharves](10.08-ancient-maritime.md) | After 10.07 accepted. |
| 10.09 | [Integration, era balance and agent extension guide](10.09-integration-and-balance.md) | After 10.08 accepted. |
| 11.01 | [Save codec, compatibility and versioned fixtures](11.01-save-codec-and-versioning.md) | After 10.09 accepted and owner authorises start. |
| 11.02 | [Multi-slot IndexedDB repository and legacy migration](11.02-indexeddb-named-slots-and-migration.md) | After 11.01 accepted and owner authorises start. |
| 11.03 | [Named world selection and session controls](11.03-named-title-and-session-controls.md) | After 11.02 accepted and owner authorises start. |
| 11.04 | [Fog-safe saved game thumbnails](11.04-discovered-map-thumbnails.md) | After 11.03 accepted and owner authorises start. |
| 11.05 | [Autosave, rolling snapshots and recovery](11.05-autosave-and-rolling-revisions.md) | After 11.04 accepted and owner authorises start. |
| 11.06 | [Portable import/export and validation](11.06-portable-save-import-export.md) | After 11.05 accepted and owner authorises start. |
| 11.07 | [Storage health and persistence controls](11.07-storage-health-and-persistence.md) | After 11.06 accepted and owner authorises start. |
| 11.08 | [Save integration, performance and contributor guide](11.08-save-management-integration-and-guide.md) | After 11.07 accepted and owner authorises start. |
| 14a | [Mechanical condition and reliability (gated)](14a-mechanical-condition-and-reliability.md) | Not eligible until milestone 14 and specific mechanical service approved |

Only move to the next prompt after the current increment has been reviewed and accepted. The [endurance and delivery economics extension](../../outlines/05_transport_endurance_and_delivery_economics.md) is authoritative for the new qualitative direction. Its experimental values and candidate policies must be explicitly identified in each report. The tracker is the execution source of truth; do not skip the single NEXT row, and do not automatically advance to a gated/TBD stage.

The [waterways and exploration extension](../../outlines/06_waterways_and_exploration.md) is the authoritative scope for 07 and 08. See the [strategic roadmap](../../outlines/07_development_roadmap.md) for the later strategic sequence. The [conflict and civic defence design](../../outlines/09_rebel_conflict_and_civic_defence.md) governs 09a–09g, now authored but QUEUED until explicit start approval. The preserved 14a mechanical spec is gated independently, not the automatic next task after 09g. All later strategic milestones need their own detailed approved prompts.


[Section 10 technology and early progression](../../outlines/10_technology_and_early_progression.md) defines the two age-based three-branch trees, catalogue and early gameplay slice. Prompts 10.01–10.09 are QUEUED for approval; later industry, maritime, redevelopment and advanced infrastructure remain gated extensions. No implementation is authorised by this planning change.

Owner clarification: player research requires cumulative terminal cargo delivered plus cash investment, not spendable experience; next age opens after two of three branches in the current age are complete. Industry funding earns no passive income; old bridges retain compatibility. All towns share the one national research tree; new settlements automatically inherit every completed national tech. Future nations and competing AI transport companies are deferred. See Section 10 for details; tracker remains QUEUED.

## Section 11 — Local named games and resilient saves

[Section 11 specification and repository audit](../../outlines/11_save_game_management.md) defines the in-place IndexedDB single-slot upgrade, versioning, title screen, thumbnails, autosave, backups, portable files and storage controls. All eight prompts are QUEUED until accepted Section 10 implementation and explicit owner start approval. No gameplay or infrastructure changes, no cloud saves. Previous strategic 11 expansion of industry is deferred as 11b, preserving all other milestone and prompt IDs. Keep existing saves and Section 10 migrations compatible; see the specification for provisional defaults and real-browser acceptance.
