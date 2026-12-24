"""Verify all committed building sprite cells against the authored pixels."""
from pathlib import Path
from PIL import Image
import json
from generate_buildings import BUILDINGS, Sprite, CELL, ANCHOR

root = Path(__file__).parent
m = json.loads((root/'building_manifest.json').read_text())
atlas = Image.open(root/m['atlas']).convert('RGBA')
assert m['cell']==list(CELL) and m['anchor']==list(ANCHOR)
assert set(m['kinds'])==set(BUILDINGS)
assert atlas.size==(CELL[0]*2,CELL[1]*len(BUILDINGS))
rects=set()
for row,(kind,(draw,footprint)) in enumerate(BUILDINGS.items()):
    entry=m['kinds'][kind]
    assert entry['footprint']==list(footprint)
    assert len(entry['variants'])==2
    frames=[]
    for v,variant in enumerate(entry['variants']):
        x,y,w,h=variant['rect']
        assert (x,y,w,h)==(v*CELL[0],row*CELL[1],*CELL)
        assert tuple(variant['rect']) not in rects
        rects.add(tuple(variant['rect']))
        cell=atlas.crop((x,y,x+w,y+h))
        expected=Sprite(100+row*7+v)
        draw(expected,v)
        assert cell.tobytes()==expected.im.tobytes(), (kind,v)
        box=cell.getbbox()
        assert box and 0<box[0]<box[2]<w and 0<box[1]<box[3]<h
        assert variant['bounds']==[box[0]-ANCHOR[0],box[1]-ANCHOR[1],box[2]-ANCHOR[0],box[3]-ANCHOR[1]]
        assert set(cell.getchannel('A').tobytes())=={0,83,255},(kind,v)
        frames.append(cell.tobytes())
    assert frames[0]!=frames[1]
    print(kind,'2 native variants; exact source, bounds and transparent padding')
assert len(rects)==14
print('PASS: 14 building sprites')
