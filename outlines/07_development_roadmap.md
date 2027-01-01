# CivTransport — Longer-term development roadmap

**Status:** Updated 2026-12-29 after owner acceptance of 09. Section 10 design and 10.01–10.09 prompts drafted, QUEUED pending explicit implementation authorisation. Section 11 save management design and prompts 11.01–11.08 drafted and QUEUED following accepted Section 10; later milestones remain strategic backlog; preserve independent civilisation and transport-company distinction.

## Current development sequence

| Milestone | Goal / dependency |
| --- | --- |
| 00–06e | Accepted baseline: world/roads, five transporters, city economy, stamina, cargo weight and provenance, time-sensitive payouts, costs, profitability and evidence. |
| 07 | Waterways and multimodal transport: branched rivers, lakes, optional sea, water-dependent settlements, bridge legality, currents, wharves, mixed-cargo barges, logistics and economic balance. |
| 08 | Fog of war, adventurer expeditions, population-funded settlers, and independent city expansion. |
| Post-08 map generation | Accepted owner-playtested map branch ([PR #22](https://github.com/furg0998/civtransport/pull/22)): [regional-v2 continental geography](08_map_generation_improvements.md), saltwater border and 2/3/4/5 landmasses, freshwater watersheds, distributed resources and full-map testing inspector. Post-08 QoL and cargo agent guide also merged; historical balance/real-browser caveats remain. |
| 09 | [Optional rebels and civic defence](09_rebel_conflict_and_civic_defence.md): seven bounded prompts 09a–09g, mode selection, camps/scouts, supply and one infantry type, combat, damage/repair, autonomous counterattack and garrison, runner-derived art and extension documentation. Player remains transport operator. |
| 10 | [Technology and early civilisation progression](10_technology_and_early_progression.md): 10.01–10.09. Two trees, I–II playable slice, research, first processing chains, handcart/bridge grades, player enterprise, housing density/public cobble, coastal cargo boat/port, integration. |
| 11 | [Local named saves and resilient storage](11_save_game_management.md): upgrade the existing single-slot IndexedDB in place, migrate safely, metadata/thumbnails, autosave/revisions, import/export, persistent storage and versioning; no gameplay or cloud infrastructure. |
| 11b | Expanded industry chains beyond Section 10: classical/medieval materials, deeper specialisation, finite throughput and demand. |
| 12 | Expanded maritime transport: larger ships, harbour grades, longer sea routes and overseas exploration/settlement after the Section 10 coastal slice. |
| 13a | Further city development and specialisation beyond Section 10 density and public road upgrades; advanced civic contracts/milestones require approval. |
| 13b | Advanced infrastructure: engineered roads, tunnels, canals and locks, advanced bridges (including lake crossings only with appropriate tech), capacity constraints. Review terrain modification carefully; necessary maritime prerequisites can be specified in 12 without opening all infrastructure work. |
| 14 | Mechanical transport: steam power, railways, steamships and service economics; the preserved [mechanical condition/reliability prompt](../docs/prompts/14a-mechanical-condition-and-reliability.md) is gated until specific mode/service policy approved. |
| 15 | Civilisation prosperity: distinct company and civilisation success, access to essentials, population/wealth, technology, resilience and connectivity. Design scenario and victory conditions. |
| 16 | Security/military logistics expansion (optional, gated): build on 09, only if owner approves richer defence, additional unit types, later-era threats or factions. No player army command even here. |
| 17 | Modern/advanced transport: motor vehicles, improved rail, containerisation, aviation and optional later systems. |

## Eras and quality gates

1. **Early civilisation:** independently enjoyable core with pack animals, runner, carts, trails, barges, exploration, city growth and basic production.
2. **Classical/medieval:** engineered roads, specialised cities, caravans, better ships, harbours, canals/bridges.
3. **Industrial:** mechanisation, steam/rail, factories, condition and service.
4. **Motor/modern:** vehicles, large freight systems and aviation.
5. **Advanced (optional):** high-speed transport, automation, potentially supporting a civilisation space programme.

Do not automatically unlock eras on dates or force every new mode to supersede the old one. Owner-confirmed progression: complete two of the three branches in the current age (all designated core technologies in each chosen branch) to become eligible for the next age; player technology requires lifetime accepted cargo delivered plus cash investment. All cities belong to one nation with one shared research tree; the player's transport company has its own tree. New settlements inherit all national knowledge automatically. In-game age eligibility is not authorisation to implement the next milestone. Prioritise the early-era gameplay loop (including optional security, production chains, tech choices and city specialisation) before committing to industrial mechanics; playtest whether it is enjoyable over a multi-hour session. Separate design from runnable task prompts; when approved, subdivide each future milestone into bounded increments with acceptance tests, actual screenshots/traces, and adversarial review. Retain no-season rules, explicit physical deliveries, instantaneous player-paid construction, independent city construction, and the 30 FPS overview performance target. Future technology, maintenance, military and economy numbers remain provisional; 09 is accepted and merged. Section 10 is approved for prompt authoring, not implementation or final balance. Section 11 is approved for prompt authoring only; the former strategic industry milestone 11 is retained as 11b, not runnable until separately designed and approved. Keep stable 14a and existing historical IDs/reports intact; 13a/13b preserve earlier separate city and infrastructure scopes after resequencing. Read the tracker for the only authorised NEXT stage.

## Future expansion candidate (not authorised)

Other nations with separate research and economies, and AI transport companies serving them and competing with the player. Preserve the current single-nation assumption in playable Section 10; define rules and separate prompts before any rival systems are implemented.
