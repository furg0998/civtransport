"""Proportioned original pack horse.

The approved donkey is six pixels across and tall. The horse is longer,
taller, chestnut, with short ears, a dark mane, longer legs and a pale
muzzle. The same horse anatomy is used in the horse-cart rig. All cells
retain their original contact anchor; no raster scaling or rotation.
"""
from PIL import Image, ImageColor

SIZE = (16, 16)
ANCHOR = (8, 11)
COLORS = {
    "t":"#51402e", "m":"#4b362b", "e":"#ba956d",
    "H":"#d5a36d", "h":"#aa744c", "k":"#493323",
    "b":"#dbbc8d", "l":"#c08a56", "L":"#d49d62",
    "c":"#a76b46", "d":"#795039", "g":"#916244",
    "f":"#684b38", "o":"#49372b",
    "p":"#c49150", "P":"#e6c281", "s":"#815734",
    "a":"#e0cc96",  # tack / harness
}

# Row patterns are native pixels in E, NE, SE; other bearings mirror x.
# Short ears, rising neck and extended tail distinguish the horse.
TORSO = {
    "E": [(1,-7,"me"),(1,-6,"mhH"),(0,-5,"mHkb"),
          (-3,-4,"lLLcch"),(-4,-3,"tdcccd"),(-4,-2,"t")],
    "NE":[(1,-7,"me"),(1,-6,"mhH"),(0,-5,"mHkb"),
          (-2,-5,"lL"),(-3,-4,"lLccd"),(-4,-3,"tdcccd"),
          (-3,-2,"dc"),(-4,-2,"t")],
    "SE":[(1,-6,"me"),(-3,-5,"lLL.mhH"),
          (-4,-4,"tdcccHkb"),(-4,-3,"tdcccdh"),
          (-2,-2,"dc.d")],
}

# Authored offside/front and nearside/hind limb placements. Each stride
# changes planted/swing hooves, while the barrel and neck remain fixed.
LEGS = {
    "E": [
        [(-3,-2,"g"),(-3,-1,"g"),(-3,0,"o"),(-2,-1,"f"),(1,-2,"g"),(1,-1,"g"),(2,0,"o"),(0,-1,"f")],
        [(-3,-2,"f"),(-2,-1,"g"),(-2,0,"o"),(-3,-1,"f"),(1,-2,"g"),(2,-1,"g"),(3,-1,"o"),(0,0,"o")],
        [(-3,-2,"g"),(-3,-1,"g"),(-4,0,"o"),(-2,-1,"f"),(1,-2,"g"),(0,-1,"g"),(0,0,"o"),(2,-1,"f")],
        [(-3,-2,"g"),(-2,-1,"g"),(-1,0,"o"),(-3,-1,"f"),(1,-2,"f"),(1,-1,"g"),(1,0,"o"),(2,-1,"f")],
    ],
    "NE":[
        [(-3,-1,"g"),(-3,0,"o"),(-2,-1,"f"),(-2,0,"f"),(1,-3,"g"),(1,-2,"g"),(2,-1,"o"),(0,-2,"f")],
        [(-3,-1,"f"),(-2,0,"o"),(-3,0,"f"),(1,-3,"g"),(2,-2,"g"),(3,-2,"o"),(0,-1,"o")],
        [(-3,-1,"g"),(-4,0,"o"),(-2,0,"f"),(1,-3,"g"),(0,-2,"g"),(0,-1,"o"),(2,-2,"f")],
        [(-3,-1,"g"),(-1,0,"o"),(-3,0,"f"),(1,-3,"f"),(1,-2,"g"),(1,-1,"o"),(2,-2,"f")],
    ],
    "SE":[
        [(-3,-2,"g"),(-3,-1,"g"),(-3,0,"o"),(-2,-1,"f"),(1,-2,"g"),(1,-1,"g"),(2,0,"o"),(0,-1,"f")],
        [(-3,-2,"f"),(-2,-1,"g"),(-2,-1,"o"),(-3,0,"f"),(1,-2,"g"),(2,-1,"g"),(3,0,"o"),(0,-1,"f")],
        [(-3,-2,"g"),(-4,-1,"o"),(-2,0,"f"),(1,-2,"g"),(0,-1,"g"),(0,0,"o"),(2,-1,"f")],
        [(-3,-2,"g"),(-2,-1,"g"),(-1,0,"o"),(-3,-1,"f"),(1,-2,"f"),(1,-1,"g"),(1,0,"o"),(2,-1,"f")],
    ],
}

PACK = {
    "E": [(-2,-6,"PP"),(-2,-5,"pP"),(-2,-4,"ps"),(-2,-3,"s")],
    "NE":[(-2,-6,"PP"),(-2,-5,"pP"),(-2,-4,"ps"),(-2,-3,"s")],
    "SE":[(-2,-6,"PP"),(-2,-5,"pP"),(-2,-4,"ps"),(-2,-3,"s")],
}


def paint_horse(put, pose, frame, loaded=False, harness=False, dx=0, dy=0):
    """Draw the same anatomy onto its own frame or a horse-cart frame."""
    def pixel(x,y,c): put(x+dx,y+dy,COLORS[c])
    def rows(pattern):
        for x,y,row in pattern:
            for i,c in enumerate(row):
                if c!=".": pixel(x+i,y,c)
    for x,y,c in LEGS[pose][frame]: pixel(x,y,c)
    rows(TORSO[pose])
    if loaded: rows(PACK[pose])
    if harness:
        # Breast collar and shaft attachment, not a pack on the cart horse.
        pixel(0,-4,"a"); pixel(1,-3,"a")
        pixel(-2,-3,"s")


def render(direction, frame, loaded):
    if direction not in range(6) or frame not in range(4):
        raise ValueError("direction must be 0..5 and frame must be 0..3")
    pose=("E","NE","NE","E","SE","SE")[direction]
    mirror=-1 if direction in (2,3,4) else 1
    im=Image.new("RGBA",SIZE)
    def put(x,y,color):
        im.putpixel((ANCHOR[0]+mirror*x,ANCHOR[1]+y),ImageColor.getcolor(color,"RGBA"))
    paint_horse(put,pose,frame,loaded)
    return im
