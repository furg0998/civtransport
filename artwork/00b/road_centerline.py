"""Keep the authored projected road centreline visible in the native atlas.

The relief rasterizer can hide narrow road pixels behind nearby projected
terrain columns. A one-pixel minimum centreline beneath the existing road
ink closes those holes without moving any route, repainting existing pixels,
or changing the terrain/road width elsewhere.
"""
import math
from PIL import Image, ImageDraw, ImageChops

ROAD_CENTRE_COLOUR={
    'trail':'#b29a65','dirt':'#bd9b65','cobble':'#88877d','bridge':'#9c7950',
}

def centreline_mask(size, points):
    mask=Image.new('L',size,0)
    # Projected coordinates are in the same pixel space as the manifest.
    # Floor chooses the pixel cell containing each coordinate.
    ImageDraw.Draw(mask).line([(math.floor(x),math.floor(y)) for x,y in points],fill=255,width=1)
    return mask

def ensure_centreline(overlay, points, tier):
    mask=centreline_mask(overlay.size,points)
    missing=ImageChops.subtract(mask,overlay.getchannel('A'))
    result=overlay.copy()
    result.paste(ROAD_CENTRE_COLOUR[tier],(0,0,*overlay.size),missing)
    return result

def missing_centreline_pixels(overlay, points):
    return sum(bool(m) and not a for m,a in zip(centreline_mask(overlay.size,points).getdata(),
                                               overlay.getchannel('A').getdata()))
