# Donkey readability — candidate fleet reference

**Previous art revision:** `d009802022fa08fa315359e93fb7a7a3e2ff9d1c56255138876dc3902d644cfd`
(transport/world-scale and building art branch).

Glen reported that the six-ink-pixel donkey was too small to identify. Rather
than magnifying the original abstract icon, the new original pixel artwork
uses a compact grey body, two upright ears, pale muzzle, tail, alternating
hooves and warm loaded panniers.

| Measure | Previous | Revised |
|---|---:|---:|
| Native opaque pixels per frame | 6 | 19–22 |
| Native visible silhouette | 3×3–4 px | 6×6 px |
| Rendered silhouette at 1× world/camera scale | 4.5×4.5–6 px | 9×9 px |
| Shared art runtime multiplier | 1.5× | 1.5× |
| Cell and road contact anchor | 16×16, (8,11) | unchanged |
| Direction / gait / cargo frames | 6 × 4 × 2 | unchanged |

The animal still occupies only about 17% of a 52-pixel-wide hex. At normal
camera zoom 1.3 it spans about 12×12 CSS pixels; at close zoom 4 it spans
36×36 CSS pixels. The exact raster coverage may vary by a pixel due to
fractional device/camera coordinates.

This is a candidate reference size, not a final fleet scale. The horse
currently has a similar source bounding envelope; the horse and other
transports can be redesigned proportionally after playtest approval.
No other sprite source, movement, timing, animation phase logic, or
simulation rule changed.

## Evidence

- [Before/after at shared magnification](../../artwork/00b/previews/donkey_readability.png)
- [Actual close-up screenshot (4×)](donkey-readability/01-close-up.jpg)
- [Actual normal zoom screenshot (1.3×)](donkey-readability/02-normal.jpg)
- [Updated native fleet catalogue](../../artwork/00b/previews/transport_catalogue.png)

The screenshots show a debug fixture with one food-loaded donkey mid-route on
the existing capital road. They do not alter the default starting world.

## Verification

- `python artwork/00b/validate_transport.py`: all 240 frames pass, including
  48 unique 6×6 donkey frames with verified source pixels, alpha, bounds,
  direction, stride and load state.
- Compared the old and new transport atlas RGBA rows: all 192 non-donkey
  cells are identical byte-for-byte.
- `npm test`: 29 tests pass; `npm run typecheck` and `npm run build`: pass.
- `python artwork/00b/browser_smoke_donkey.py`: production Chromium
  draw, unchanged road anchor/path sample, enlarged picking bounds,
  both zoom captures and Sprite Viewer pass.
- No new gameplay/performance or economic balancing changes.

The new source is in `artwork/00b/transport_art/donkey.py`. Regenerate the
atlas with `python artwork/00b/generate_transport.py`. Regenerate the
comparison with `python artwork/00b/preview_donkey_scale.py PATH_TO_PREVIOUS_ATLAS`
using the atlas from the preceding commit.
