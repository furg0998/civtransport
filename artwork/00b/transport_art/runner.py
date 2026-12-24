"""Import the original four-frame Piskel runner supplied by the project owner's son.

Native source pixels are retained exactly. The source is a side view; the
six hex directions reuse the appropriate right/left-facing profile. Loaded
frames add a small satchel only in otherwise transparent pixels.
"""
from pathlib import Path
from functools import lru_cache
import base64
import io
import json
from PIL import Image

CANVAS = (16, 16)
ANCHOR = (8, 11)
SOURCE = Path(__file__).with_suffix('.piskel')


@lru_cache(maxsize=1)
def source_frames():
    piskel = json.loads(SOURCE.read_text())['piskel']
    width, height = piskel['width'], piskel['height']
    layer, = map(json.loads, piskel['layers'])
    frames = {}
    for chunk in layer['chunks']:
        sheet = Image.open(io.BytesIO(base64.b64decode(chunk['base64PNG'].split(',', 1)[1]))).convert('RGBA')
        for x, column in enumerate(chunk['layout']):
            for y, index in enumerate(column):
                if index >= 0:
                    frames[index] = sheet.crop((x*width, y*height, (x+1)*width, (y+1)*height))
    assert set(frames) == set(range(4))
    boxes = [frame.getbbox() for frame in frames.values()]
    # Use the union, not per-frame cropping: the body and ground anchor
    # must not shift when a limb moves.
    crop = (min(b[0] for b in boxes), min(b[1] for b in boxes),
            max(b[2] for b in boxes), max(b[3] for b in boxes))
    return tuple(frames[i].crop(crop) for i in range(4))


def render(direction, frame, loaded):
    if direction not in range(6) or frame not in range(4):
        raise ValueError('direction must be 0..5 and frame must be 0..3')
    sprite = source_frames()[frame]
    image = Image.new('RGBA', CANVAS)
    left = ANCHOR[0] - sprite.width // 2
    top = ANCHOR[1] - sprite.height + 1
    image.paste(sprite, (left, top))
    if loaded:
        for dx, dy, color in [(-3,-3,(168,116,64,255)), (-3,-2,(105,68,39,255)),
                              (-2,-3,(216,175,108,255)), (-2,-2,(132,85,45,255))]:
            pos = (ANCHOR[0]+dx, ANCHOR[1]+dy)
            if image.getpixel(pos)[3] == 0:
                image.putpixel(pos,color)
    if direction in (2,3,4):
        # Reflect about the fixed ground anchor (x=8), rather than the
        # even-sized cell centre (x=7.5).
        mirrored = Image.new('RGBA', CANVAS)
        for y in range(CANVAS[1]):
            for x in range(1,CANVAS[0]):
                mirrored.putpixel((2*ANCHOR[0]-x,y),image.getpixel((x,y)))
        image = mirrored
    return image
