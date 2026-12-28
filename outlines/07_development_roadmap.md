# CivTransport — Longer-term development roadmap

**Status:** Updated 2026-12-28 for owner-directed optional rebel conflict before research/industry. 00–08 and owner-playtested post-08 changes are accepted; prompts 09a–09g are authored for review only. Later milestones remain strategic backlog, not implementation authorisation. Preserve the established transport-company / independently developing civilisation distinction.

## Current development sequence

| Milestone | Goal / dependency |
| --- | --- |
| 00–06e | Accepted baseline: world/roads, five transporters, city economy, stamina, cargo weight and provenance, time-sensitive payouts, costs, profitability and evidence. |
| 07 | Waterways and multimodal transport: branched rivers, lakes, optional sea, water-dependent settlements, bridge legality, currents, wharves, mixed-cargo barges, logistics and economic balance. |
| 08 | Fog of war, adventurer expeditions, population-funded settlers, and independent city expansion. |
| Post-08 map generation | Accepted owner-playtested map branch ([PR #22](https://github.com/furg0998/civtransport/pull/22)): [regional-v2 continental geography](08_map_generation_improvements.md), saltwater border and 2/3/4/5 landmasses, freshwater watersheds, distributed resources and full-map testing inspector. Post-08 QoL and cargo agent guide also merged; historical balance/real-browser caveats remain. |
| 09 | [Optional rebels and civic defence](09_rebel_conflict_and_civic_defence.md): seven bounded prompts 09a–09g, mode selection, camps/scouts, supply and one infantry type, combat, damage/repair, autonomous counterattack and garrison, runner-derived art and extension documentation. Player remains transport operator. |
| 10 | Technology/research progression: deepen the existing separate civ and player tracks, geography/exploration/settlement improvements, regional and era unlocks, possible research sponsorship. Old modes retain niches; upgrades create new options. Add military unlocks only in conflict mode where approved. |
| 11 | Industry chains: resource → processor → manufactured goods → demand (e.g. wood → planks; ore → metal → tools). Cities/industries independently produce and request goods; the company transports them. Establish finite throughput and demand; do not make every cargo identical. |
| 12 | Maritime transport: sailing ships, ports and coastal/overseas trade, cargo transshipment and distinct seaworthiness. Build on 07's water graph, cargo rules and regional-v2 continental barriers. Overseas settlement/explorer tech is separately specified. |
| 13a | City development and specialisation: geography, resources, industries, food, wealth and connectivity create different growth patterns and evolving demand. Assess optional civic contracts/milestones within this stage, not yet approved. |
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

Do not automatically unlock eras on dates or force every new mode to supersede the old one. Prioritise the early-era gameplay loop (including optional security, production chains, tech choices and city specialisation) before committing to industrial mechanics; playtest whether it is enjoyable over a multi-hour session. Separate design from runnable task prompts; when approved, subdivide each future milestone into bounded increments with acceptance tests, actual screenshots/traces, and adversarial review. Retain no-season rules, explicit physical deliveries, instantaneous player-paid construction, independent city construction, and the 30 FPS overview performance target. Future technology, maintenance, military and economy numbers remain provisional; 09's qualitative direction is approved for prompt authoring, not implementation or balance. Keep stable 14a and existing historical IDs/reports intact; 13a/13b preserve earlier separate city and infrastructure scopes after resequencing. Read the tracker for the only authorised NEXT stage.
