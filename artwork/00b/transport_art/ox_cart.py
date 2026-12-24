"""Original native-pixel, six-direction ox wagon for Civ Transport.

Unlike the taller horse, the ox has a low square barrel, heavy hooves, a
broad muzzle and two pale horn pixels. A deeper five-pixel oak cart bed,
three-pixel wheel and stacked load make this the largest carrier in the
00b atlas. All coordinates are authored in integer world pixels, with
constant ground contact at (8, 11). No raster rotations or anti-aliasing.
"""
from PIL import Image

SIZE = (16, 16)
ANCHOR = (8, 11)

# The umber ox is intentionally darker than the horse's golden sorrel coat;
# cream horns, ochre cargo and a reddish oak wagon distinguish the rig.
INK = "#302a25"
HOOF = "#39291e"
FAR = "#63462d"
BELLY = "#704626"
COAT = "#8c5b34"
LIGHT = "#b07e4b"
HEAD = "#95633b"
MUZZLE = "#b69676"
HORN = "#e5d6b1"
YOKE = "#cfaa6a"
WOOD_DARK = "#563b29"
WOOD = "#8c5832"
RIM = "#bf8750"
TRAY = "#4e3b2a"
TIRE = "#413931"
AXLE = "#9d794d"
SPOKE = "#d7b07a"
CARGO_DARK = "#986b39"
CARGO = "#cb9f54"
CARGO_LIT = "#e7c581"


def render(direction: int, frame: int, loaded: bool) -> Image.Image:
    """Return a 16×16 RGBA sprite for E/NE/NW/W/SW/SE and gait phase 0–3.

    The cart chassis, yoke and animal body stay anchored through all four
    frames; animated hooves and a travelling rim glint suggest a plodding
    gait and rolling wheel without moving the carrier off its road point.
    Loaded wagons show two small, strapped stacks above the sideboards.
    """
    if direction not in range(6) or frame not in range(4):
        raise ValueError("direction must be 0..5 and frame must be 0..3")
    image = Image.new("RGBA", SIZE)
    pose = ("E", "NE", "NE", "E", "SE", "SE")[direction]
    mirror = -1 if direction in (2, 3, 4) else 1

    def p(x, y, color):
        image.putpixel((ANCHOR[0] + mirror*x, ANCHOR[1] + y),
                       tuple(bytes.fromhex(color[1:])) + (255,))

    def ps(coords, color):
        for x, y in coords:
            p(x, y, color)

    def row(x0, x1, y, color):
        ps(((x, y) for x in range(x0, x1 + 1)), color)

    def wheel(x, y):
        # A native three-pixel circular silhouette, a stable axle, and
        # rotating rim highlights; its bottom pixel defines road contact.
        ring = [(x, y-1), (x+1, y), (x, y+1), (x-1, y)]
        ps(ring, TIRE)
        p(x, y, AXLE)
        p(*ring[frame], SPOKE)

    if pose == "E":
        # Offside wheel and far legs, then the deeper oak wagon.
        p(-4, -1, WOOD_DARK)
        ps(([(0,-1),(3,-1)],[(1,-1),(3,0)],
            [(1,0),(2,-1)],[(0,0),(4,-1)])[frame], FAR)
        row(-5, -1, -4, RIM)
        row(-4, -2, -4, TRAY)
        row(-5, -1, -3, WOOD)
        row(-5, -1, -2, WOOD_DARK)
        ps([(-5,-3),(-1,-3)], RIM)
        if loaded:
            ps([(-4,-5),(-3,-5),(-2,-5)], CARGO)
            ps([(-4,-6),(-2,-6)], CARGO_LIT)
            ps([(-4,-4),(-2,-4)], CARGO_DARK)
            p(-3,-5,CARGO_DARK)
        # A broad low ox rather than the horse's high sloping neck.
        row(0,3,-3,LIGHT)
        row(0,3,-2,COAT)
        ps([(0,-2),(1,-2)], BELLY)
        ps([(1,-4),(2,-4),(3,-4)], COAT)
        p(3,-3,YOKE)
        p(-1,-2,RIM)    # visible connection between the rig and barrel
        ps([(4,-3),(4,-2)], HEAD)
        p(5,-3,MUZZLE)
        ps([(4,-5),(5,-4)], HORN)
        p(4,-4,HEAD)
        ps([(0,-1),(3,-1)], BELLY)
        hind, fore = ([(0,0),(3,0)],[(1,0),(4,-1)],
                      [(1,-1),(2,0)],[(0,-1),(3,0)])[frame]
        p(*hind,HOOF)
        p(*fore,HOOF)
        wheel(-3,-1)

    elif pose == "NE":
        # Ox further away, broad back and horns framing the small head.
        ps(([(0,-1),(3,-2)],[(1,-1),(4,-2)],
            [(1,0),(3,-3)],[(0,0),(2,-2)])[frame], FAR)
        ps([(0,-3),(1,-4),(2,-4)], LIGHT)
        ps([(0,-2),(1,-3),(2,-3),(3,-3)], COAT)
        ps([(0,-1),(1,-2),(2,-2)], BELLY)
        p(3,-4,YOKE)
        p(4,-4,HEAD)
        p(4,-3,MUZZLE)
        ps([(3,-5),(5,-5)], HORN)
        p(4,-5,HEAD)
        hind, fore = ([(0,0),(3,-1)],[(1,0),(4,-2)],
                      [(0,-1),(2,-1)],[(1,-1),(3,-2)])[frame]
        p(*hind,HOOF)
        p(*fore,HOOF)
        # Wagon closer to camera: diagonally staggered sideboards.
        p(-1,-1,YOKE)
        ps([(-4,-2),(-3,-3),(-2,-3),(-1,-2)], RIM)
        ps([(-3,-2),(-2,-2)], TRAY)
        ps([(-4,-1),(-3,-1),(-2,-1),(-1,-1)], WOOD)
        ps([(-4,0),(-3,0),(-2,0),(-1,-1)], WOOD_DARK)
        p(-4,-1,RIM)
        if loaded:
            ps([(-3,-4),(-2,-4)], CARGO_LIT)
            ps([(-4,-3),(-3,-3),(-2,-3)], CARGO)
            p(-3,-2,CARGO_DARK)
        # Wheel is placed on the nearest side of the bed.
        wheel(-3,0)

    else:  # SE: wagon to the rear up-screen, ox nearer.
        ps([(-4,-4),(-3,-4),(-2,-4),(-1,-3)], RIM)
        ps([(-3,-3),(-2,-3)], TRAY)
        ps([(-4,-3),(-3,-2),(-2,-2),(-1,-2)], WOOD)
        ps([(-4,-2),(-3,-2),(-2,-1)], WOOD_DARK)
        p(-4,-3,RIM)
        if loaded:
            ps([(-4,-5),(-3,-6),(-2,-5)], CARGO_LIT)
            ps([(-4,-4),(-3,-5),(-2,-4)], CARGO)
            p(-3,-4,CARGO_DARK)
        wheel(-3,-2)
        p(-1,-2,YOKE)
        ps(([(0,0),(3,1)],[(1,0),(4,0)],
            [(0,1),(2,-1)],[(1,1),(3,0)])[frame], FAR)
        ps([(0,-3),(1,-3),(2,-2)], LIGHT)
        ps([(0,-2),(1,-2),(2,-1),(3,-1),(3,-2)], COAT)
        ps([(0,-1),(1,-1),(2,0)], BELLY)
        p(3,-2,YOKE)
        ps([(4,-2),(4,-1)], HEAD)
        p(5,-1,MUZZLE)
        ps([(4,-4),(5,-3)], HORN)
        p(4,-3,HEAD)
        p(3,0,BELLY)
        if frame == 2:
            p(3,1,FAR)
        hind, fore = ([(0,0),(3,1)],[(1,1),(4,0)],
                      [(1,0),(3,2)],[(0,1),(4,1)])[frame]
        p(*hind,HOOF)
        p(*fore,HOOF)

    return image
