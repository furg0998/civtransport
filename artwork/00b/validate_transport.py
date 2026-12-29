"""Validate every packed frame against its deterministic source module."""
from pathlib import Path
from PIL import Image
import importlib
import json
import hashlib

root=Path(__file__).parent
m=json.loads((root/'transport_manifest.json').read_text())
atlas=Image.open(root/m['atlas']).convert('RGBA')
assert m['phaseCount']==4 and m['cell']==[16,16] and m['anchor']==[8,11]
assert m['directions']==['E','NE','NW','W','SW','SE']
assert set(m['kinds'])=={'runner','donkey','horse','horse_cart','ox_cart','handcart'}
assert atlas.size==(128,576)
# Glen approved this exact donkey reference before the other art was redrawn.
assert hashlib.sha256(atlas.crop((0,96,128,192)).tobytes()).hexdigest()=='f02b9211b2f6597dbec829ac5bcddc163cc55a44e88e0022fbdca628a902187f'
# Ink and silhouette ranges verify the designed relative scale at source,
# independent of padding or the common 1.5x world-draw multiplier.
proportions={
    'runner':(5,6,7,7,20,24),
    'donkey':(6,6,6,6,19,22),
    'horse':(8,8,7,8,30,35),
    'horse_cart':(13,13,7,10,53,61),
    'ox_cart':(13,13,7,10,63,72),
    'handcart':(10,11,7,10,37,45),
}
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
                minw,maxw,minh,maxh,minink,maxink=proportions[kind]
                assert minw<=box[2]-box[0]<=maxw and minh<=box[3]-box[1]<=maxh,(kind,d,phase,key,box)
                assert minink<=ink<=maxink,(kind,d,phase,key,ink)
                counts.append(ink);boxes.append(box)
                images.append(im.tobytes());all_frames.add(im.tobytes());kind_frames.append(im.tobytes())
            assert len(set(images))==4,(kind,d,key,'phase duplicates')
            phases[key]=images
        assert all(a!=b for a,b in zip(phases['empty'],phases['loaded'])),(kind,d,'load state identical')
    expected_unique=16 if kind=='runner' else 48
    assert len(set(kind_frames))==expected_unique,(kind,'direction/load/phase duplicate')
    if kind=='runner':
        # The artist supplied four side-view phases, not six different poses.
        # All original coloured pixels must remain intact in both load states.
        for phase,source in enumerate(src.source_frames()):
            assert source.size==(5,7)
            for direction in range(6):
                empty=src.render(direction,phase,False)
                loaded=src.render(direction,phase,True)
                for x in range(5):
                    for y in range(7):
                        expected=source.getpixel((x,y))
                        sx=6+x if direction in (0,1,5) else 10-x
                        if expected[3]:
                            assert empty.getpixel((sx,5+y))==expected
                            assert loaded.getpixel((sx,5+y))==expected
                assert sum(a!=0 for a in empty.getchannel('A').tobytes())==20
                assert empty.tobytes()==src.render(0 if direction in (0,1,5) else 3,phase,False).tobytes()
    ax,ay=m['anchor']
    bounds=[min(b[0] for b in boxes)-ax,min(b[1] for b in boxes)-ay,
            max(b[2] for b in boxes)-ax,max(b[3] for b in boxes)-ay]
    assert rec['bounds']==bounds
    print(kind,f'{expected_unique} distinct images in 48 slots; opaque pixels',min(counts),'-',max(counts),'bounds',bounds)
assert len(rects)==288 and len(all_frames)==256
print('PASS: 288 native RGBA slots (256 unique images); exact source match, alpha, bounds, all six directions, four phases and load states.')
