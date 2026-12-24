"""Original native pixel courier proportioned against the six-pixel donkey."""
from PIL import Image, ImageColor

CANVAS=(16,16)
ANCHOR=(8,11)
COLORS={
    "C":"#c76344","c":"#8f3d32", "s":"#d6aa7f","S":"#efc78f",
    "B":"#5195b3","b":"#326d8b","d":"#294e66",
    "t":"#927152","r":"#6c5039","f":"#5b4334","o":"#3e3129",
    "p":"#a16b41","P":"#e1b975",
}
# A red cap, lit/shaded face, blue tunic, brown trousers and two legs.
# Three projected views, mirrored to the remaining directions. The
# runner is upright and narrow, a little taller than the donkey ears.
TORSO={
    "E":[(-1,-6,"cCC"),(-1,-5,"sSS"),(-1,-4,"dBb"),(-1,-3,"bBb"),(-1,-2,"rt")],
    "NE":[(-1,-6,"cCc"),(-1,-5,"ssS"),(-1,-4,"dbB"),(-1,-3,"dbb"),(-1,-2,"rt")],
    "SE":[(-1,-6,"cCC"),(-1,-5,"sSS"),(-1,-4,"bBB"),(-1,-3,"bBd"),(-1,-2,"tr")],
}
# All gait phases keep the same body/anchor; swing arms and planted feet
# describe running in place in the gait preview and movement on the map.
LIMBS={
    "E":[
        [(-1,-1,"r"),(-2,0,"o"),(1,-1,"t"),(2,0,"f"),(-2,-3,"d"),(2,-4,"S")],
        [(0,-1,"t"),(0,0,"f"),(-1,-1,"r"),(-2,-1,"o"),(-2,-4,"s"),(2,-3,"b")],
        [(1,-1,"r"),(2,0,"o"),(-1,-1,"t"),(-2,0,"f"),(-2,-4,"S"),(2,-3,"d")],
        [(0,-1,"r"),(0,0,"o"),(1,-1,"t"),(2,-1,"f"),(-2,-3,"b"),(2,-4,"s")],
    ],
    "NE":[
        [(-1,-1,"r"),(-2,0,"o"),(1,-2,"t"),(2,-1,"f"),(-2,-3,"d"),(2,-4,"s")],
        [(0,-1,"t"),(0,0,"f"),(-1,-1,"r"),(-2,-1,"o"),(-2,-4,"s"),(1,-3,"B")],
        [(1,-2,"r"),(2,-1,"o"),(-1,-1,"t"),(-2,0,"f"),(-2,-4,"b"),(2,-3,"s")],
        [(0,-1,"r"),(0,0,"o"),(1,-2,"t"),(2,-2,"f"),(-2,-3,"s"),(2,-4,"b")],
    ],
    "SE":[
        [(-1,-2,"r"),(-2,-1,"o"),(1,-1,"t"),(2,0,"f"),(-2,-4,"d"),(2,-3,"S")],
        [(0,-1,"t"),(0,0,"f"),(-1,-2,"r"),(-2,-2,"o"),(-2,-3,"S"),(2,-4,"b")],
        [(1,-1,"r"),(2,0,"o"),(-1,-2,"t"),(-2,-1,"f"),(-2,-3,"b"),(2,-4,"S")],
        [(0,-1,"r"),(0,0,"o"),(1,-1,"t"),(2,-1,"f"),(-2,-4,"S"),(2,-3,"b")],
    ],
}

def render(direction,frame,loaded):
    if direction not in range(6) or frame not in range(4):
        raise ValueError("direction must be 0..5 and frame must be 0..3")
    pose=("E","NE","NE","E","SE","SE")[direction]
    mirror=-1 if direction in (2,3,4) else 1
    im=Image.new("RGBA",CANVAS)
    def p(x,y,c):
        im.putpixel((ANCHOR[0]+mirror*x,ANCHOR[1]+y),ImageColor.getcolor(COLORS[c],"RGBA"))
    # Far limbs behind the torso.
    for x,y,c in LIMBS[pose][frame]:p(x,y,c)
    for x,y,row in TORSO[pose]:
        for i,c in enumerate(row):p(x+i,y,c)
    if loaded:
        p(-2,-4,"P");p(-2,-3,"p");p(-1,-3,"p");p(0,-4,"p")
    return im
