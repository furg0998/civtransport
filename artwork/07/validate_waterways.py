"""Check native waterway rectangles and loaded/empty states."""
from pathlib import Path
from PIL import Image
import json
root=Path(__file__).parent
m=json.loads((root/'waterway_manifest.json').read_text())
im=Image.open(root/m['atlas']).convert('RGBA')
def sprite(r):
    x,y,w,h=r
    assert x>=0 and y>=0 and x+w<=im.width and y+h<=im.height
    s=im.crop((x,y,x+w,y+h))
    box=s.getbbox()
    assert box and 0<=box[0]<box[2]<=w and 0<=box[1]<box[3]<=h,(r,box)
    return s.tobytes()
for kind in ('barges','sailboats'):
    a,b=m[kind]['empty'],m[kind]['loaded']
    assert len(a)==len(b)==6
    assert len({sprite(r) for r in a+b})==12
for kind in ('wharves','ports'):
    assert len(m[kind])==6
    for r in m[kind]:sprite(r)
for r in m['cargo'].values():sprite(r)
for a,b in zip(m['wharves'],m['ports']):assert sprite(a)!=sprite(b)
print('PASS: 6 directions, 12 barge and 12 sailboat frames, 6 freshwater wharves, 6 coastal ports and all cargo sprites.')
