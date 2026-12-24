"""Original, readable miniature pack donkey for Civ Transport.

Replace the original six-ink-pixel icon with an authored 6-ish-pixel-wide
animal. A compact grey body, upright ears, pale muzzle, tail, hooves and
optional ochre panniers distinguish it from the chestnut horse. The existing
16×16 cell, road-contact anchor, four gait phases and six bearings stay fixed.
"""
from PIL import Image, ImageColor

CANVAS = (16, 16)
ANCHOR = (8, 11)

COLORS = {
    "tail": "#535047",
    "ear": "#514e49",
    "ear_light": "#a99d88",
    "dark": "#615e55",
    "body": "#858174",
    "light": "#ada796",
    "head": "#999386",
    "muzzle": "#d4c5ac",
    "eye": "#3e3933",
    "leg": "#77736a",
    "far": "#55534d",
    "hoof": "#403c36",
    "pack": "#bf8b4e",
    "pack_light": "#e3b976",
    "strap": "#72513a",
}

# The silhouettes are hand-pixelled in the three eastward bearings. The
# opposite bearings mirror coordinates only; there is no raster resampling.
TORSOS = {
    "E": [
        (0,-5,"ear"), (2,-5,"ear_light"),
        (0,-4,"dark"), (1,-4,"eye"), (2,-4,"head"),
        (-3,-3,"tail"), (-2,-3,"dark"), (-1,-3,"light"), (0,-3,"light"),
        (1,-3,"head"), (2,-3,"muzzle"),
        (-2,-2,"dark"), (-1,-2,"body"), (0,-2,"body"), (1,-2,"dark"),
    ],
    "NE": [
        (0,-5,"ear"), (2,-5,"ear_light"),
        (0,-4,"dark"), (1,-4,"head"), (2,-4,"muzzle"),
        (-2,-3,"light"), (-1,-3,"light"), (0,-3,"body"), (1,-3,"eye"),
        (-3,-2,"tail"), (-2,-2,"dark"), (-1,-2,"body"), (0,-2,"dark"),
        (-2,-1,"dark"), (-1,-1,"body"),
    ],
    "SE": [
        (1,-5,"ear"), (2,-5,"ear_light"),
        (-2,-4,"light"), (-1,-4,"light"), (1,-4,"head"), (2,-4,"eye"),
        (-3,-3,"tail"), (-2,-3,"dark"), (-1,-3,"body"), (0,-3,"body"),
        (1,-3,"head"), (2,-3,"muzzle"),
        (-2,-2,"dark"), (-1,-2,"body"), (0,-2,"dark"), (1,-2,"dark"),
    ],
}

# Offside and nearside legs alternate. Foot coordinates are authored for
# each projection; the torso and actual path sample do not bob or translate.
LEGS = {
    "E": [
        [(-2,-1,"leg"),(1,-1,"leg"),(-2,0,"hoof"),(1,0,"hoof")],
        [(-2,-1,"far"),(1,-1,"leg"),(-1,0,"hoof"),(2,-1,"hoof")],
        [(-2,-1,"leg"),(0,-1,"far"),(-3,0,"hoof"),(0,0,"hoof")],
        [(-1,-1,"leg"),(1,-1,"far"),(-1,0,"hoof"),(2,0,"hoof")],
    ],
    "NE": [
        [(-2,0,"hoof"),(-1,0,"leg"),(0,-1,"far"),(1,-1,"hoof")],
        [(-2,0,"far"),(-1,0,"hoof"),(0,-1,"leg"),(2,-2,"hoof")],
        [(-3,0,"hoof"),(-1,0,"far"),(0,-1,"hoof"),(1,-1,"leg")],
        [(-1,0,"leg"),(0,0,"hoof"),(0,-1,"far"),(1,-2,"hoof")],
    ],
    "SE": [
        [(-2,-1,"hoof"),(-1,-1,"far"),(1,-1,"leg"),(1,0,"hoof")],
        [(-1,-1,"hoof"),(-2,-1,"far"),(1,-1,"leg"),(2,0,"hoof")],
        [(-3,-1,"hoof"),(-1,-1,"leg"),(0,-1,"far"),(0,0,"hoof")],
        [(-2,-1,"leg"),(-1,0,"hoof"),(1,-1,"far"),(1,0,"hoof")],
    ],
}
PACKS = {
    "E": [(-1,-4,"pack_light"), (-1,-3,"pack"), (0,-3,"pack_light"), (-1,-2,"strap")],
    "NE": [(-1,-4,"pack_light"), (-2,-3,"pack"), (-1,-3,"pack_light"), (-1,-2,"strap")],
    "SE": [(-1,-5,"pack_light"), (-1,-4,"pack"), (0,-4,"pack_light"), (-1,-3,"strap")],
}


def render(direction: int, frame: int, loaded: bool) -> Image.Image:
    """Native RGBA cell (E, NE, NW, W, SW, SE; four gait phases)."""
    if direction not in range(6) or frame not in range(4):
        raise ValueError("direction must be 0..5 and frame must be 0..3")
    pose = ("E", "NE", "NE", "E", "SE", "SE")[direction]
    mirror = -1 if direction in (2, 3, 4) else 1
    image = Image.new("RGBA", CANVAS)
    pixels = LEGS[pose][frame] + TORSOS[pose]
    if loaded:
        pixels += PACKS[pose]
    for x, y, color in pixels:
        image.putpixel((ANCHOR[0] + mirror*x, ANCHOR[1] + y),
                       ImageColor.getcolor(COLORS[color], "RGBA"))
    return image
