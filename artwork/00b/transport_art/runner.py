"""Original native-pixel courier gait for Civ Transport's shared transport atlas.

Coordinates are hand-authored at native resolution relative to ground centre.
The old vector courier's cobalt tunic and terracotta cap are carried into the
new art; no resampling, rotation, anti-aliasing, or external sprite sources.
"""
from PIL import Image

CANVAS = (16, 16)
ANCHOR = (8, 11)

# Readability on pale dirt and green terrain: a small blue tunic and red cap,
# contrasted with earthy boots and a gold-lit leather satchel.
CAP = '#b94d38'
CAP_BACK = '#914133'
SKIN = '#e4be88'
SKIN_SHADE = '#b68d65'
TUNIC = '#316d91'
TUNIC_LIGHT = '#5795b4'
TUNIC_DARK = '#28506a'
TROUSERS = '#76563e'
BOOT_NEAR = '#594335'
BOOT_FAR = '#382d29'
SATCHEL = '#8d633e'
SATCHEL_LIGHT = '#d3ad66'


def render(direction: int, frame: int, loaded: bool) -> Image.Image:
    """Draw one courier stride frame, facing E, NE, NW, W, SW, or SE.

    Four phases alternate the near/far leading legs and counter-swinging arms.
    Diagonal travel hand-places the foot a projected pixel higher/lower rather
    than rotating the upright silhouette. Loaded couriers carry a one- or
    two-pixel visible leather satchel; unladen couriers retain the blue tunic.
    """
    if direction not in range(6) or frame not in range(4):
        raise ValueError('direction must be 0..5 and frame must be 0..3')
    im = Image.new('RGBA', CANVAS)
    sx = 1 if direction in (0,1,5) else -1
    north = direction in (1,2)
    south = direction in (4,5)

    def put(x: int, y: int, tint: str) -> None:
        im.putpixel((ANCHOR[0] + x, ANCHOR[1] + y), _rgb(tint))

    # A projected walk: the far-facing step travels one pixel up the screen,
    # or one pixel down when walking back toward the viewer. Both legs remain
    # tight to the fixed anchor, so the sprite doesn't appear to jump between
    # path points. Distinct boot colours make the two wide-stride frames read
    # differently despite the sub-icon scale.
    front = (sx, -1 if north else 0)
    rear = (-sx, -1 if south else 0)
    centre = (0, 0)
    lifted_front = (sx, -1)
    lifted_rear = (-sx, -1)
    near, far = (
        (front, rear),
        (centre, lifted_front),
        (rear, front),
        (lifted_rear, centre),
    )[frame]
    put(*far, BOOT_FAR)
    put(*near, BOOT_NEAR)
    put(0, -1, TROUSERS)

    # Arm counter-swing, carrying the sense of haste from the vector courier.
    # Draw the forward-facing hand beside the tunic in the passing phases.
    arm_x, arm_y = ((-sx, -2), (sx, -1), (sx, -2), (-sx, -1))[frame]
    put(arm_x, arm_y, TUNIC_DARK if frame in (0,3) else SKIN_SHADE)
    put(0, -2, TUNIC if not north else TUNIC_DARK)
    put(sx, -2, TUNIC_LIGHT if not north else TUNIC)
    # North-facing couriers show the shaded back of the head, while south-facing
    # figures catch a lit cheek at the front. The asymmetric cap indicates left/
    # right bearing and the head/foot placement resolves the six directions.
    put(sx, -3, SKIN_SHADE if north else SKIN)
    put(sx, -4, CAP_BACK if north else CAP)
    if south:
        put(0, -3, TUNIC_LIGHT)
    if loaded:
        put(-sx, -2, SATCHEL)
        put(-sx, -3, SATCHEL_LIGHT)
    return im


def _rgb(hex_color: str) -> tuple[int, int, int, int]:
    return tuple(bytes.fromhex(hex_color[1:])) + (255,)
