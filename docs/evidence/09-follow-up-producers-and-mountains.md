# 09 follow-up — regional producers, icon-only labels and mountain access

Base: feature/prompt-09-conflict at bce0952. This is separate from 09 conflict implementation; no merge or deployment.

## Changes and assumptions

- Regional-v2 new maps: independent lumber camp target of one per 240 landmass hexes (rounded up), at least two on the capital continent when suitable sites exist. Prefer dispersed existing forest, preserve starter tiles and water; on exceptionally sparse seeds use a small two-tile woodland on free dry plains to add a second capital-continent camp. Other islands may still lack forest; transport difficulty remains a design feature. Existing saved tiles are not regenerated.
- Regional cities can found lumber camps on forests and quarries on hills/mountains autonomously after farm priorities. Use the existing farm project cost (22 city wealth), duration (10 months), optional 12 wood delivery quota, and existing production rates/stocks (wood 11/month, stone 9/month; stock 28/24). Prototype supply target: one locally reachable producer of each kind plus one per 50 population, within six hexes of the city, avoiding foreign territory and reservations. Historical fixture geographies remain unchanged. Player funds and city food mechanics are unchanged.
- Farm, lumber and quarry map badges show the cargo graphic alone, including zero stock; inspection still shows live quantities. Native art and fallback share the icon painter. Existing city labels and station/wharf stock indicators are unchanged.
- Mountain art contracts are now preferred artwork rather than restrictive movement rules. Any two dry ports may form a pass, no three-way junction; actual water constraints, bridge rules, road grade and vehicle restrictions remain. Authored routes retain atlas overlays; new valid pairs use winding procedural road paths over the native mountain tile, shared by render, route preview and vehicle movement. Existing roads/save data remain valid. 

## Verification

PASS: `npm ci`; `npm run verify` (typecheck, 178 simulation tests, 86 web tests, production builds). Build retains its large-chunk warning. The previous one-source problem was reproduced on small seeds 154, 348, 364, 397, 408; a new deterministic regression test covers those. In addition to the normal regional suite across four sizes, a separate audit generated small continental seeds 10–409 inclusive: minimum 2 lumber camps, zero single-source maps. Project tests cover autonomous forest/hill/mountain placement, city budget, completion, production, and save/load. Mountain tests cover every legal mask, multi-hex winding passes, invalid junctions, and matching native/fallback path geometry. Producer icon tests cover all three cargo shapes, no rendered text and unchanged icons at empty and full stock.

NOT TESTED: actual desktop/mobile browser rendering. The installed Chromium launcher references an absent browser binary; the Playwright smoke attempt could not launch. The owner should visually check the markers and new mountain passes in playtesting. Full real-time balance and overview FPS have not been independently benchmarked.
