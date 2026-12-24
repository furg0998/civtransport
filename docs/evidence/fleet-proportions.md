# Fleet proportions — approved donkey reference

25 December 2026 · branch `art/larger-transport-and-settlement-sprites`

Glen approved the redrawn donkey as the baseline for the other animals.
This revision keeps its artwork unchanged and redraws the runner, pack horse,
horse cart and ox cart to a coherent comparative scale. No transport class,
cost, capacity, speed, access restriction, road geometry or movement rule has
changed. The approved 1.5× rendering multiplier and (8,11) ground-contact
anchor are unchanged.

## Visual evidence

- [Equal-scale loaded / unloaded fleet reference](../../artwork/00b/previews/fleet_scale_reference.png)
- [Animated fleet](../../artwork/00b/previews/transport_fleet.gif)
- [All 240 frames](../../artwork/00b/previews/transport_catalogue.png)
- [Fleet moving in the actual game](fleet-proportions/01-fleet-on-map.jpg)
- [Production sprite viewer](fleet-proportions/02-fleet-viewer.jpg)
- [Viewer with alternate direction](fleet-proportions/03-fleet-both-directions.jpg)

All five types use 16×16 transparent cells drawn at 24×24 world pixels, not
24×24 opaque silhouettes. The visible native dimensions vary with bearing,
gait and cargo; representative ranges are:

| Transport | Native silhouette (px) | World silhouette (px, 1× camera) | Design |
|---|---|---|---|
| Runner | 4–5 × 7 | 6–7.5 × 10.5 | Narrow and upright; blue tunic and red cap |
| Donkey | 6 × 6 | 9 × 9 | Approved reference; unchanged |
| Pack horse | 8 × 7–8 | 12 × 10.5–12 | Taller neck, longer body and legs |
| Horse cart | 13 × 7–10 | 19.5 × 10.5–15 | Matching horse anatomy, separate cargo tray and wheels |
| Ox cart | 13 × 7–10 | 19.5 × 10.5–15 | Broader horned animal and heavier wagon |

The cart silhouettes have a similar maximum projected length, but the ox cart
is intentionally more massive (63–72 opaque pixels versus 53–61 for the horse
cart). Final visual balance at the player's preferred zoom remains subject to
playtest. Loaded sprites show generic cargo rather than specific cargo types.

## Automated verification

- `python artwork/00b/generate_transport.py` and
  `python artwork/00b/validate_transport.py`: 240 RGBA frames verified,
  including six directions, four movement phases and two load states per kind.
  Distinct frames, clipping checks, silhouette ranges and source/atlas parity
  pass. The 48 donkey cells are byte-identical to the approved atlas in
  commit `53a5155d9a46a74c40563deca7da7dddbcbd7a0a841180d1a0f6d7dfbec447c3`
  (RGBA region SHA-256
  `f02b9211b2f6597dbec829ac5bcddc163cc55a44e88e0022fbdca628a902187f`).
- `npm test`: 29 passed (12 simulation, 17 web), including updated exact
  silhouette-derived selection bounds.
- `npm run typecheck` and `npm run build`: passed.
- Real browser smoke via `artwork/00b/browser_smoke_transport.py`:
  all five types purchased, given orders, selected, paused, stepped and
  delivered cargo; viewer direction, phase and loaded/empty controls verified
  across ten production canvases; legacy-transport fallback confirmed;
  no page errors.
- Short active-fleet overview sample (headless Chromium, 0.45× zoom,
  721 visible tiles, 25 transporters, 21 pixel buildings, cache hit,
  no legacy tiles): 60.27 FPS, median frame render 1.2 ms, p95 2.8 ms.
  This is an environment-specific short smoke measurement, not a guarantee
  of performance on a player's hardware or a large future map.

To reproduce the browser evidence without overwriting the original
transport integration screenshots:

```sh
CIV_TRANSPORT_EVIDENCE_DIR=docs/evidence/fleet-proportions python artwork/00b/browser_smoke_transport.py
```
