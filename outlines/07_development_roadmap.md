# CivTransport — Longer-term development roadmap

**Status:** Strategic backlog, recorded 2026-12-26 after owner direction to define waterways and exploration. Not authorisation to implement later milestones. Detailed prompts exist for 07–08; all subsequent work needs design, scope and owner approval. Order may change as playtesting reveals dependencies. Preserve the established transport-company / independently developing civilisation distinction.

## Current development sequence

| Milestone | Goal / dependency |
| --- | --- |
| 00–06e | Accepted baseline: world/roads, five transporters, city economy, stamina, cargo weight and provenance, time-sensitive payouts, costs, profitability and evidence. |
| 07 | Waterways and multimodal transport: branched rivers, lakes, optional sea, water-dependent settlements, bridge legality, currents, wharves, mixed-cargo barges, logistics and economic balance. |
| 08 | Fog of war, adventurer expeditions, population-funded settlers, and independent city expansion. |
| Post-08 map generation | [Proposed map quality milestone](08_map_generation_improvements.md): distributed watersheds, connected settlement capacity, regional resource placement, viable starts and seeded validation. Scope/targets await owner approval before runnable prompts; do not begin Prompt 09 first. |
| 09 | Industry chains: resource → processor → manufactured goods → demand (e.g. wood → planks; ore → metal → tools). Cities/industries independently produce and request goods; the company transports them. Establish finite throughput and demand; do not make every cargo identical. |
| 10 | Technology/research progression: deepen the existing separate civ and player tracks, regional and era unlocks, possible research sponsorship. Old modes retain niches; upgrades create new options. |
| 11 | City development and specialisation: geography, resources, industries, food, wealth and connectivity create different growth patterns and evolving demand. |
| 12 | Advanced infrastructure: engineered roads, tunnels, canals and locks, advanced bridges (including lake crossings only with appropriate tech), capacity constraints. Review terrain modification carefully. |
| 13 | Maritime transport: sailing ships, ports and coastal/overseas trade, cargo transshipment and distinct seaworthiness. Build on 07's water graph and cargo rules. |
| 14 | Mechanical transport: steam power, railways, steamships and service economics; the preserved [mechanical condition/reliability prompt](../docs/prompts/14a-mechanical-condition-and-reliability.md) is gated until specific mode/service policy approved. |
| 15 | Civilisation prosperity: distinct company and civilisation success, access to essentials, population/wealth, technology, resilience and connectivity. Design scenario and victory conditions. |
| 16 | Security and military logistics: independent civic response, logistical demand; player does not command armies. Additional factions only with approval. |
| 17 | Modern/advanced transport: motor vehicles, improved rail, containerisation, aviation and optional later systems. |

## Eras and quality gates

1. **Early civilisation:** independently enjoyable core with pack animals, runner, carts, trails, barges, exploration, city growth and basic production.
2. **Classical/medieval:** engineered roads, specialised cities, caravans, better ships, harbours, canals/bridges.
3. **Industrial:** mechanisation, steam/rail, factories, condition and service.
4. **Motor/modern:** vehicles, large freight systems and aviation.
5. **Advanced (optional):** high-speed transport, automation, potentially supporting a civilisation space programme.

Do not automatically unlock eras on dates or force every new mode to supersede the old one. Prioritise the early-era gameplay loop (including production chains, tech choices and city specialisation) before committing to industrial mechanics; playtest whether it is enjoyable over a multi-hour session. Separate design from runnable task prompts; when approved, subdivide each future milestone into bounded increments with acceptance tests, actual screenshots/traces, and adversarial review. Retain no-season rules, explicit physical deliveries, instantaneous player-paid construction, independent city construction, and the 30 FPS overview performance target. Future technology, maintenance, military and economy numbers remain unresolved, not approved by this roadmap.
