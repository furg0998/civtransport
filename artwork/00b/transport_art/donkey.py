"""Original six-pixel pack donkey for Civ Transport.

This preserves the tiny silhouette of the first 00b donkey: a rump, torso,
head, ear, dorsal pixel and one alternating hoof.  The dorsal pixel is muted
coat when empty and warm canvas when carrying cargo.  Six directions share a
fixed road-contact anchor and four gait phases; no rotation or resampling.
"""
from PIL import Image

CANVAS = (16, 16)
ANCHOR = (8, 11)

# The first atlas's earthy donkey tones, slightly desaturated to distinguish
# it from the taller chestnut pack horse.
RUMP = "#5b5148"
BODY = "#897b65"
HEAD = "#aa9a80"
EAR = "#665a4e"
BACK = "#a39780"
PACK = "#d3ae69"
HOOF_NEAR = "#483d34"
HOOF_FAR = "#69594a"

# E, NE and SE poses; west directions mirror coordinates (not the image).
# Relative to the road contact anchor.  The SE head is one pixel lower and
# NE head is one pixel higher, just like the original six-pixel donkey.
POSES = {
    "E": [(-1, -1, RUMP), (0, -1, BODY), (1, -1, HEAD), (1, -2, EAR)],
    "NE": [(-1, 0, RUMP), (0, -1, BODY), (1, -2, HEAD), (1, -3, EAR)],
    "SE": [(-1, -2, RUMP), (0, -1, BODY), (1, 0, HEAD), (1, -1, EAR)],
}

# Three hoof placements, alternating the darker near and lighter far hoof
# during the passing phases.  At six opaque pixels, the two passing phases
# intentionally have the same geometry but distinct colour.
GAITS = {
    "E": [(-1, 0, HOOF_NEAR), (0, 0, HOOF_FAR), (1, 0, HOOF_NEAR), (0, 0, HOOF_NEAR)],
    "NE": [(-1, -1, HOOF_NEAR), (0, 0, HOOF_FAR), (1, -1, HOOF_NEAR), (0, 0, HOOF_NEAR)],
    "SE": [(-1, -1, HOOF_NEAR), (0, 0, HOOF_FAR), (-1, 0, HOOF_NEAR), (0, 0, HOOF_NEAR)],
}


def _rgba(color: str) -> tuple[int, int, int, int]:
    return tuple(bytes.fromhex(color[1:])) + (255,)


def render(direction: int, frame: int, loaded: bool) -> Image.Image:
    """Draw one 16×16 binary-alpha cell (E, NE, NW, W, SW, SE; gait 0–3)."""
    if direction not in range(6) or frame not in range(4):
        raise ValueError("direction must be 0..5 and frame must be 0..3")
    pose = ("E", "NE", "NE", "E", "SE", "SE")[direction]
    mirror = -1 if direction in (2, 3, 4) else 1
    image = Image.new("RGBA", CANVAS)
    pixels = [*POSES[pose], (0, -2, PACK if loaded else BACK), GAITS[pose][frame]]
    for x, y, color in pixels:
        image.putpixel((ANCHOR[0] + mirror * x, ANCHOR[1] + y), _rgba(color))
    return image
