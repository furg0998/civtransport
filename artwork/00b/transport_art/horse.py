"""Native pack-horse pixels. Contact anchor (8, 11); 6 directions, 4 strides.

At this scale we use deliberately authored projected silhouettes rather than
rotating a larger sprite (which rotates the anatomy and mixes pixels).
The head, crest and body remain fixed. Alternating planted/swing hooves give
a short four-phase walk, with the top-side pack only on loaded frames.
"""
from PIL import Image

SIZE = (16, 16)
ANCHOR = (8, 11)
COLORS = {
    "tail": "#614135",
    "mane": "#48382F",
    "far": "#6B4B39",
    "hoof": "#47382F",
    "body": "#A56A43",
    "light": "#C18B58",
    "dark": "#80553B",
    "head": "#A9754F",
    "blaze": "#DBBA86",
    "pack": "#D6B16C",
    "strap": "#9B7548",
}

# Relative coordinates for the three eastward poses: E, NE and SE.
# Other poses mirror horizontally, preserving the vertical screen axis.
# Tuple coordinates are relative to the contact anchor and use whole pixels.
TORSOS = {
    # Broad four-pixel-long body, long head/neck, short dark mane.
    "E": [
        (-3,-2,"tail"),(-2,-3,"dark"),(-1,-3,"light"),(0,-3,"light"),
        (1,-3,"body"),(-2,-2,"dark"),(-1,-2,"body"),(0,-2,"body"),
        (1,-2,"dark"),(1,-4,"mane"),(2,-4,"head"),(2,-3,"blaze"),
    ],
    # Shoulder rises as the horse faces away. The mane is a distinct dark pixel.
    "NE": [
        (-3,-1,"tail"),(-2,-2,"dark"),(-1,-3,"light"),(0,-3,"light"),
        (-1,-2,"body"),(0,-2,"body"),(-2,-1,"dark"),(-1,-1,"dark"),
        (1,-4,"mane"),(1,-3,"body"),(2,-4,"head"),(2,-5,"blaze"),
    ],
    # Shoulder is below the rump as it faces towards the viewer.
    "SE": [
        (-3,-3,"tail"),(-2,-4,"dark"),(-1,-4,"light"),(-2,-3,"dark"),
        (-1,-3,"body"),(0,-3,"light"),(0,-2,"body"),(-1,-2,"dark"),
        (1,-3,"mane"),(1,-2,"body"),(2,-3,"head"),(2,-2,"blaze"),
    ],
}
# The offside limbs are shorter and darker. The near fore/hind pairs alternate
# and their hooves sweep around their individual contact points, not the body.
# Per-direction authored phase locations keep the footprint inside the native
# silhouette and avoid a fake sideways body translation.
LEGS = {
    "E": [
        [(-2,-1,"far"),(1,-1,"far"),(-2,0,"hoof"),(1,0,"hoof")],
        [(-1,-1,"far"),(1,-1,"far"),(-1,0,"hoof"),(2,-1,"hoof")],
        [(-2,-1,"far"),(0,-1,"far"),(-1,-1,"hoof"),(0,0,"hoof")],
        [(-2,-1,"far"),(1,-1,"far"),(-3,-1,"hoof"),(1,0,"hoof")],
    ],
    "NE": [
        [(-2,0,"hoof"),(-1,0,"far"),(0,-1,"far"),(1,-1,"hoof")],
        [(-1,0,"hoof"),(-2,0,"far"),(0,-1,"far"),(1,-2,"hoof")],
        [(-1,0,"hoof"),(0,0,"far"),(0,-1,"hoof"),(1,-1,"far")],
        [(-3,0,"hoof"),(-1,0,"far"),(0,-1,"hoof"),(1,-1,"far")],
    ],
    "SE": [
        [(-2,-2,"far"),(-2,-1,"hoof"),(0,-1,"far"),(1,0,"hoof")],
        [(-2,-2,"far"),(-1,-1,"hoof"),(1,-1,"far"),(2,0,"hoof")],
        [(-1,-2,"far"),(-2,-1,"hoof"),(0,-1,"hoof"),(0,0,"hoof")],
        [(-2,-2,"far"),(-1,-1,"hoof"),(1,-1,"hoof"),(0,0,"far")],
    ],
}
SADDLES = {
    "E": [(-1,-4,"pack"),(0,-4,"pack"),(0,-3,"strap")],
    "NE": [(-1,-4,"pack"),(0,-4,"pack"),(0,-3,"strap")],
    "SE": [(-1,-5,"pack"),(0,-4,"pack"),(0,-3,"strap")],
}

def render(direction: int, frame: int, loaded: bool) -> Image.Image:
    """Return exact RGBA pixels (no resampling; transparent outside silhouette)."""
    if not 0 <= direction < 6 or not 0 <= frame < 4:
        raise ValueError("direction must be 0..5 and frame 0..3")
    pose = ("E","NE","NE","E","SE","SE")[direction]
    mirror = -1 if direction in (2,3,4) else 1
    image = Image.new("RGBA", SIZE)
    from PIL import ImageColor
    # Paint hooves first, then torso to avoid overpainting the animal body.
    pixels = LEGS[pose][frame] + TORSOS[pose]
    if loaded:
        pixels += SADDLES[pose]
    for x, y, color in pixels:
        image.putpixel((ANCHOR[0] + mirror*x, ANCHOR[1] + y),
                       ImageColor.getcolor(COLORS[color], "RGBA"))
    return image
