"""Original horse cart using the same eight-ish pixel horse anatomy."""
from .cart_common import rig_canvas, paint_cart
from .horse import paint_horse


def render(direction,frame,loaded):
    im,pose,put=rig_canvas(direction,frame)
    shift_y={"E":0,"NE":-1,"SE":1}[pose]
    # NE points away: near wagon side occludes the far horse tail. SE
    # points toward the viewer: horse overlays hitch. E is side-on.
    if pose=="NE":
        paint_horse(put,pose,frame,harness=True,dx=3,dy=shift_y)
        paint_cart(put,pose,frame,loaded)
    else:
        paint_cart(put,pose,frame,loaded)
        paint_horse(put,pose,frame,harness=True,dx=3,dy=shift_y)
    return im
