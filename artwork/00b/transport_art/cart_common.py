"""Shared native cart components (depth ordering, axle and loaded/empty tray).

Both rigs remain in the same 16×16 anchored atlas cell. Project the cart
body with one-pixel stepped rails for NE/SE, not rotated raster pixels.
"""
from PIL import Image, ImageColor

SIZE=(16,16)
ANCHOR=(8,11)


def rig_canvas(direction,frame):
    if direction not in range(6) or frame not in range(4):
        raise ValueError("direction must be 0..5 and frame must be 0..3")
    im=Image.new("RGBA",SIZE)
    mirror=-1 if direction in (2,3,4) else 1
    pose=("E","NE","NE","E","SE","SE")[direction]
    def put(x,y,color):
        im.putpixel((ANCHOR[0]+mirror*x,ANCHOR[1]+y),ImageColor.getcolor(color,"RGBA"))
    return im,pose,put


def paint_cart(put,pose,frame,loaded,heavy=False):
    """Hand-projected wood tray; wagon sideboards/cargo differ by class."""
    dark,wood,rail,edge=("#523527","#8d5030","#ba804a","#d2a06c") if heavy else ("#63462f","#9e7045","#cd9b63","#e0b982")
    tray="#4d3c2d"
    tire="#3f3932"
    hub="#bb9661" if heavy else "#d3af74"
    cargo="#c18d4a"
    cargo_lit="#ecd19a"
    cargo_shade="#986a39"
    def offset(x):
        return 0 if pose=="E" else (1-(x+6)//3 if pose=="NE" else -1+(x+6)//3)
    # Far tyre/shadow behind wood.
    p=-2
    for x,y in [(p,-2),(p-1,-1),(p+1,-1),(p,0)]:
        put(x,y+offset(p),"#695a49")
    # Five-pixel bed stops before the hitch so the wagon and animal read
    # as separate objects; the front shaft occupies the gap.
    rim_y=-5 if heavy else -4
    for x in range(-6,-1):
        oy=offset(x)
        put(x,rim_y+oy,rail if x in (-6,-2) else tray)
        for y in range(rim_y+1,-1):
            c=wood if y<-2 else dark
            if x in (-6,-2):c=rail if y==rim_y+1 else dark
            put(x,y+oy,c)
        put(x,rim_y+1+oy,rail if x in (-6,-2) else wood)
        if heavy:put(x,-3+oy,rail if x in (-6,-2) else wood)
    # Upper rail highlight on the back edge, loaded crates sit inside it.
    put(-6,rim_y+offset(-6),edge)
    put(-2,rim_y+offset(-2),edge)
    if loaded:
        for x in (-5,-4,-3,-2):
            py=rim_y+offset(x)-1
            put(x,py,cargo_lit if x in (-5,-3) else cargo)
            put(x,py+1,cargo if x in (-5,-3) else cargo_shade)
        if heavy:
            # Higher stacked crate, wider sideboard and a tie-down.
            put(-4,rim_y+offset(-4)-2,cargo_lit)
            put(-3,rim_y+offset(-3)-2,cargo_lit)
            put(-4,rim_y+offset(-4)-1,cargo_shade)
    # Grounded near wheel and a moving rim light; rotate *highlights*,
    # not the ring/anchor. The 3px wheel remains visually round at scale.
    wx=-4;wy=-1+offset(wx)
    ring=[(wx,wy-1),(wx+1,wy),(wx,wy+1),(wx-1,wy)]
    for x,y in [(wx-1,wy-1),(wx+1,wy-1),(wx-1,wy+1),(wx+1,wy+1)]:
        put(x,y,'#675344')
    for x,y in ring:put(x,y,tire)
    put(wx,wy,hub)
    put(*ring[frame],rail)
    # Draw the shaft out of the front of the cart to the animal's harness.
    put(-1,-2+offset(-1),edge)
    put(-1,-1+offset(-1),dark)
    put(0,-2,"#b58e5b")
