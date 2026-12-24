"""Original heavy ox wagon, proportioned against the approved donkey.

A low muscular barrel, broad face, pale horns and yoke distinguish the
ox from the higher, slender chestnut horse. The deeper, stacked wagon
makes the rig heavier than the horse cart, within the same cell.
"""
from .cart_common import rig_canvas, paint_cart

COLORS={
    "t":"#4f3528","d":"#6f442d","c":"#925d3b","l":"#b7804c",
    "L":"#c59360","h":"#a77750","m":"#d6b08a","e":"#f1e0b7",
    "k":"#3b2d24","y":"#d0aa72","g":"#8b5839","f":"#60432f","o":"#3b2b22",
}
# Right-facing muzzle and twin ivory horns. The body has 3-pixel thickness
# rather than the horse's narrow breast, making the wagon look heavy.
OX={
    "E": [(4,-6,"e.e"),(0,-5,"lLLlehe"),
          (-1,-4,"tllclyhm"),(-1,-3,"tdcccchk"),
          (0,-2,"dcccd")],
    "NE":[(4,-7,"e.e"),(3,-6,"lehe"),
          (0,-5,"lLLlyhm"),(-1,-4,"tllccch"),
          (-1,-3,"tdcccd"),(0,-2,"dccd")],
    "SE":[(4,-5,"e.e"),(0,-5,"lLLl"),
          (3,-4,"lehe"),(-1,-4,"tllc"),
          (-1,-3,"tdcclyhm"),(0,-2,"dcccdhk")],
}
FEET={
    "E":[
        [(0,-1,"g"),(0,0,"o"),(1,-1,"f"),(4,-1,"g"),(4,0,"o"),(3,-1,"f")],
        [(0,-1,"f"),(1,0,"o"),(0,0,"f"),(4,-1,"g"),(5,-1,"o"),(3,0,"o")],
        [(0,-1,"g"),(-1,0,"o"),(1,0,"f"),(4,-1,"g"),(3,0,"o"),(5,-1,"f")],
        [(1,-1,"g"),(2,0,"o"),(0,-1,"f"),(4,-1,"f"),(4,0,"o"),(5,0,"f")],
    ],
    "NE":[
        [(0,-1,"g"),(0,0,"o"),(1,0,"f"),(4,-2,"g"),(4,-1,"o"),(3,-2,"f")],
        [(0,-1,"f"),(1,0,"o"),(0,0,"f"),(4,-2,"g"),(5,-2,"o"),(3,-1,"o")],
        [(0,-1,"g"),(-1,0,"o"),(1,0,"f"),(4,-2,"g"),(3,-1,"o"),(5,-2,"f")],
        [(1,-1,"g"),(2,0,"o"),(0,-1,"f"),(4,-2,"f"),(4,-1,"o"),(5,-1,"f")],
    ],
    "SE":[
        [(0,-1,"g"),(0,0,"o"),(1,-1,"f"),(4,0,"g"),(4,1,"o"),(3,0,"f")],
        [(0,-1,"f"),(1,0,"o"),(0,0,"f"),(4,0,"g"),(5,0,"o"),(3,1,"o")],
        [(0,-1,"g"),(-1,0,"o"),(1,0,"f"),(4,0,"g"),(3,1,"o"),(5,0,"f")],
        [(1,-1,"g"),(2,0,"o"),(0,-1,"f"),(4,0,"f"),(4,1,"o"),(5,1,"f")],
    ],
}

def render(direction,frame,loaded):
    im,pose,put=rig_canvas(direction,frame)
    def ox():
        def p(x,y,c):put(x,y,COLORS[c])
        for x,y,c in FEET[pose][frame]:p(x,y,c)
        for x,y,row in OX[pose]:
            for i,c in enumerate(row):
                if c!=".":p(x+i,y,c)
        p(1,-3,"y");p(2,-3,"d")
    if pose=="NE":
        ox()
        paint_cart(put,pose,frame,loaded,heavy=True)
    else:
        paint_cart(put,pose,frame,loaded,heavy=True)
        ox()
    return im
