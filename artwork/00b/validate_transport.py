"""Validate every packed frame against its deterministic source module."""
from pathlib import Path
from PIL import Image
import importlib
import json

root=Path(__file__).parent
m=json.loads((root/'transport_manifest.json').read_text())
atlas=Image.open(root/m['atlas']).convert('RGBA')
assert m['phaseCount']==4 and m['cell']==[16,16] and m['anchor']==[8,11]
assert m['directions']==['E','NE','NW','W','SW','SE']
assert set(m['kinds'])=={'runner','donkey','horse','horse_cart','ox_cart'}
assert atlas.size==(128,480)
rects=set();all_frames=set()
for kind,rec in m['kinds'].items():
    assert len(rec['directions'])==6
    src=importlib.import_module('transport_art.'+kind)
    boxes=[];counts=[];kind_frames=[]
    for d,entry in enumerate(rec['directions']):
        assert set(entry)=={'empty','loaded'}
        phases={}
        for loaded in (False,True):
            key='loaded' if loaded else 'empty';images=[]
            assert len(entry[key])==4
            for phase,rect in enumerate(entry[key]):
                x,y,w,h=rect
                assert (w,h)==(16,16) and x%16==0 and y%16==0
                assert 0<=x and 0<=y and x+w<=atlas.width and y+h<=atlas.height
                assert tuple(rect) not in rects
                rects.add(tuple(rect))
                im=atlas.crop((x,y,x+w,y+h))
                assert im.tobytes()==src.render(d,phase,loaded).tobytes(),(kind,d,phase,key)
                alpha=im.getchannel('A').tobytes()
                assert set(alpha)=={0,255}
                box=im.getbbox();assert box and 0<box[0]<box[2]<16 and 0<box[1]<box[3]<16
                ink=sum(v!=0 for v in alpha)
                if kind=='donkey':
                    # All 48 redrawn donkey frames have a compact 6×6
                    # silhouette and sufficient authored pixels for the ears,
                    # body, muzzle and gait. Never regress to the six-ink icon.
                    assert (box[2]-box[0],box[3]-box[1])==(6,6),(d,phase,key,box)
                    assert 19<=ink<=22,(d,phase,key,ink)
                counts.append(ink);boxes.append(box)
                images.append(im.tobytes());all_frames.add(im.tobytes());kind_frames.append(im.tobytes())
            assert len(set(images))==4,(kind,d,key,'phase duplicates')
            phases[key]=images
        assert all(a!=b for a,b in zip(phases['empty'],phases['loaded'])),(kind,d,'load state identical')
    assert len(set(kind_frames))==48,(kind,'direction/load/phase duplicate')
    ax,ay=m['anchor']
    bounds=[min(b[0] for b in boxes)-ax,min(b[1] for b in boxes)-ay,
            max(b[2] for b in boxes)-ax,max(b[3] for b in boxes)-ay]
    assert rec['bounds']==bounds
    print(kind,'48 distinct frames; opaque pixels',min(counts),'-',max(counts),'bounds',bounds)
assert len(rects)==240 and len(all_frames)==240
print('PASS: 240 native RGBA frames; exact source match, alpha, bounds, all six directions, four phases and load states.')
