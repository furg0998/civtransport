"""Original native handcart; a walking carrier and two-wheel timber tray."""
from .cart_common import rig_canvas,paint_cart

def render(direction,frame,loaded):
    im,pose,put=rig_canvas(direction,frame)
    paint_cart(put,pose,frame,loaded,False)
    dy=0 if pose=='E' else -1 if pose=='NE' else 1
    # Human pulling the shafts; distinct cap/brown body and alternating feet.
    put(2,-6+dy,'#c89762');put(3,-6+dy,'#c89762')
    put(2,-7+dy,'#436d79');put(3,-7+dy,'#436d79')
    for x in (2,3):
        for y in (-5,-4,-3):put(x,y+dy,'#526b52')
    put(1,-4+dy,'#d8aa7c');put(0,-3+dy,'#b88450');put(-1,-3+dy,'#b88450')
    legs=[((2,-2),(4,-1)),((2,-1),(3,0)),((3,-2),(1,0)),((2,0),(4,-2))]
    for x,y in legs[frame]:put(x,y+dy,'#453831')
    return im
