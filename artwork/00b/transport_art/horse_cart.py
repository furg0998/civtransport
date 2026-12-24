"""Native six-direction horse & cart, at 00b world-pixel scale.

Every point is authored on the integer 16x16 canvas; diagonal silhouettes
are separate drawings, not rotated side views.  The hitch and overall road
contact remain in the same place through the four-frame walk/roll loop.
"""
from PIL import Image

SIZE = 16
ANCHOR = (8, 11)

# Warm leather/wood, ochre cargo and dark spokes still read at one world px.
INK = "#3c302a"
MANE = "#61442e"
COAT = "#b88855"
SUN = "#dfbc8a"
MUZZLE = "#96704c"
HARNESS = "#e4cc91"
FAR_LEG = "#73543c"
NEAR_LEG = "#9b7047"
FAR_WHEEL = "#51453a"
TIRE = "#3c3530"
SPOKE = "#bc9660"
WOOD = "#98653d"
RIM = "#ce9e67"
EMPTY = "#69503b"
CARGO = "#e8c778"
CARGO_SIDE = "#bd9150"
STRAP = "#89613d"


def render(direction: int, frame: int, loaded: bool) -> Image.Image:
    """0=E, 1=NE, 2=NW, 3=W, 4=SW, 5=SE; frame=0..3.

    Returned RGBA pixels are fully opaque or fully transparent. The
    anchor (8, 11) marks the approximate center/road contact of the rig.
    """
    if direction not in range(6) or frame not in range(4):
        raise ValueError("direction must be 0..5 and frame must be 0..3")
    image = Image.new("RGBA", (SIZE, SIZE))
    # The three east-facing layouts have different foreshortening. Flip
    # the integer coordinates for west-facing, never the raster; retain
    # the distinct front/back depth ordering and walk cycle.
    west = direction in (2, 3, 4)
    orient = direction if not west else (3 - direction) % 6

    def p(x, y, color):
        image.putpixel((ANCHOR[0] + (-x if west else x), ANCHOR[1] + y), _rgb(color))

    def pts(coords, color):
        for x, y in coords:
            p(x, y, color)

    def wheel(x, y):
        # Near wheel: four dark rim pixels with one rotating hub glint.
        # The wheel stays fixed to the cart body in all four phases.
        ring = [(x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)]
        pts(ring, TIRE)
        p(*ring[frame], SPOKE)

    if orient == 0:  # E / W: long side view, visible hind and fore legs.
        # Far-side wheel and legs sit behind the horse/cart bodies.
        p(-4, -1, FAR_WHEEL)
        pts(([(0, -1), (3, -1)], [(1, -1), (3, 0)],
             [(1, -1), (2, -1)], [(0, 0), (2, -1)])[frame], FAR_LEG)
        # Cart bed, shadowed inner tray and front-facing wooden side.
        pts([(-5, -3), (-4, -3), (-3, -3), (-2, -3)], RIM)
        pts([(-4, -3), (-3, -3)], EMPTY)
        pts([(-5, -2), (-4, -2), (-3, -2), (-2, -2)], WOOD)
        p(-5, -1, INK)
        p(-2, -1, INK)
        if loaded:
            pts([(-4, -4), (-3, -4)], CARGO)
            p(-4, -3, CARGO_SIDE)
            p(-3, -3, STRAP)
        # Fixed hitch, horse barrel, sloping neck and head.
        p(-1, -2, HARNESS)
        pts([(0, -2), (1, -2), (2, -2), (2, -3), (3, -3)], COAT)
        pts([(0, -3), (1, -3), (3, -4)], SUN)
        p(4, -4, MUZZLE)
        p(3, -5, MANE)
        p(2, -3, MANE)
        p(1, -2, HARNESS)
        # Diagonal pairs of hooves move one pixel at a time.
        hind, fore = ([(0, 0), (3, 0)], [(1, 0), (3, -1)],
                      [(1, -1), (2, 0)], [(0, -1), (2, -1)])[frame]
        p(0, -1, NEAR_LEG)
        p(2, -1, NEAR_LEG)
        p(*hind, INK)
        p(*fore, INK)
        # Wheel overlaps the cart's bottom edge, near side.
        wheel(-4, -1)

    elif orient == 1:  # NE/NW: horse further up-screen, cart nearer.
        # Far legs first; diagonal arrangement makes two hoof heights clear.
        pts(([(1, -1), (3, -2)], [(1, -2), (4, -2)],
             [(2, -2), (3, -1)], [(2, -1), (3, -2)])[frame], FAR_LEG)
        # Tapered horse neck/body, then fixed connector to the cart.
        pts([(0, -2), (1, -2), (1, -3), (2, -3), (2, -4)], COAT)
        pts([(0, -3), (1, -4), (3, -5)], SUN)
        p(2, -4, MANE)
        p(4, -5, MUZZLE)
        p(3, -6, MANE)
        p(1, -3, HARNESS)
        p(-1, -1, HARNESS)
        hind, fore = ([(0, -1), (3, -1)], [(1, 0), (3, -2)],
                      [(1, -1), (2, -1)], [(0, -2), (3, -2)])[frame]
        p(0, -1, NEAR_LEG)
        p(2, -2, NEAR_LEG)
        p(*hind, INK)
        p(*fore, INK)
        # Wedge shaped cart bed. It occludes the far-side axle.
        p(-2, -1, FAR_WHEEL)
        pts([(-4, -1), (-3, -2), (-2, -2)], RIM)
        p(-3, -1, EMPTY)
        p(-2, -1, EMPTY)
        pts([(-4, 0), (-3, 0), (-2, 0), (-1, -1)], WOOD)
        p(-4, 1, INK)
        if loaded:
            pts([(-3, -3), (-2, -3)], CARGO)
            p(-3, -2, CARGO_SIDE)
            p(-2, -2, STRAP)
            p(-3, -1, CARGO_SIDE)
        wheel(-3, 0)

    else:  # SE/SW: cart further up-screen, horse nearer.
        p(-3, -2, FAR_WHEEL)
        pts([(-4, -4), (-3, -4), (-2, -3)], RIM)
        p(-3, -3, EMPTY)
        p(-2, -2, EMPTY)
        pts([(-4, -3), (-4, -2), (-3, -2), (-2, -2), (-1, -1)], WOOD)
        if loaded:
            pts([(-4, -5), (-3, -5)], CARGO)
            p(-4, -4, CARGO_SIDE)
            p(-3, -4, STRAP)
            p(-3, -3, CARGO_SIDE)
        wheel(-3, -2)
        # Near horse overlaps the hitch, and stands lower in projection.
        p(-1, -2, HARNESS)
        pts(([(1, 0), (3, 1)], [(0, 0), (4, 0)],
             [(1, 1), (3, 0)], [(0, 1), (3, 0)])[frame], FAR_LEG)
        pts([(0, -2), (1, -2), (1, -1), (2, -1), (3, -1), (3, -2)], COAT)
        pts([(0, -3), (1, -2), (3, -3)], SUN)
        p(2, -2, MANE)
        p(4, -2, MUZZLE)
        p(3, -4, MANE)
        p(1, -1, HARNESS)
        hind, fore = ([(0, 0), (3, 1)], [(1, 1), (4, 1)],
                      [(1, 0), (3, 2)], [(0, 1), (3, 0)])[frame]
        p(0, -1, NEAR_LEG)
        p(0, 0, NEAR_LEG)
        p(2, 0, NEAR_LEG)
        if frame == 2:
            p(3, 1, NEAR_LEG)  # support the lower hoof in this phase
        p(*hind, INK)
        p(*fore, INK)

    return image


def _rgb(color):
    return tuple(int(color[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
