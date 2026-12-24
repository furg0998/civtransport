"""Validate art-only atlas/manifest contracts; no game or network dependencies."""
import json, math
from pathlib import Path
from PIL import Image
from road_centerline import missing_centreline_pixels
root=Path(__file__).parent
m=json.loads((root/'manifest.json').read_text())
g=m['geometry']; assert g['radius']==30 and g['yScale']==.78
assert len(m['terrain'])==34
assert m['version']==3
assert len({tuple(sorted(t['riverEdges'])) for t in m['terrain'] if t['terrain']=='river'})==15
assert len(m['spriteFrames'])==631
atlases={name:Image.open(root/name).convert('RGBA') for name in {f['atlas'] for f in m['spriteFrames'].values()}}
def frame(key):
    f=m['spriteFrames'][key]; x,y,w,h=f['rect']; im=atlases[f['atlas']]
    assert 0<=x and 0<=y and x+w<=im.width and y+h<=im.height
    a=im.crop((x,y,x+w,y+h)); assert a.getbbox()
    assert a.getchannel('A').getextrema()==(0,255)
    return a
for t in m['terrain']:
    assert frame(t['base']).size==(64,96)
    count={'plains':15,'mountain':2,'river':1,'hills':3,'forest':3,'marsh':3}[t['terrain']]
    assert len(t['routes'])==count
    assert (sorted({x for r in t['routes'] for x in r['edges']}) if t['terrain']=='mountain' else list(range(6)))==t['access']
    if t['terrain']=='river':
        assert len(t['riverEdges'])==2
        for i,p in [(t['riverEdges'][0],t['riverCenterline'][0]),(t['riverEdges'][1],t['riverCenterline'][-1])]:
            assert math.dist(p,g['edgeMidpoints'][i])<.002
    for r in t['routes']:
        a,b=r['edges'];assert a!=b
        path=r['centerline']
        assert math.dist(path[0],g['edgeMidpoints'][a])<.002,(t['id'],a)
        assert math.dist(path[-1],g['edgeMidpoints'][b])<.002,(t['id'],b)
        assert set(r['overlays'])=={'plains':{'trail','dirt','cobble'},'forest':{'trail','dirt','cobble'},'hills':{'trail','dirt','cobble'},'marsh':{'trail','cobble'},'mountain':{'trail','cobble'},'river':{'bridge'}}[t['terrain']]
        for tier,key in r['overlays'].items():
            im=frame(key);assert im.size==(64,96)
            assert missing_centreline_pixels(im,path)==0,(key,'invisible centreline')
            alpha=im.getchannel('A')
            for point in (path[0],path[-1]):
                # Actual overlay ink must come within 2 pixels of each port.
                x,y=point
                assert any(alpha.getpixel((i,j)) for i in range(max(0,round(x)-2),min(64,round(x)+3)) for j in range(max(0,round(y)-2),min(96,round(y)+3))), (key,point)
for t in m['terrain']:
    assert {x['edge'] for x in t['arms']}==set(t['access'] if t['terrain']=='mountain' else range(6))
    for arm in t['arms']:
        assert set(arm['overlays'])=={'plains':{'trail','dirt','cobble'},'forest':{'trail','dirt','cobble'},'hills':{'trail','dirt','cobble'},'marsh':{'trail','cobble'},'mountain':{'trail','cobble'},'river':{'bridge'}}[t['terrain']]
        point=arm['centerline'][-1]
        assert math.dist(point,g['edgeMidpoints'][arm['edge']])<.002
        for tier,key in arm['overlays'].items():
            im=frame(key);assert im.size==(64,96)
            assert missing_centreline_pixels(im,arm['centerline'])==0,(key,'invisible centreline')
            alpha=im.getchannel('A')
            x,y=point
            assert any(alpha.getpixel((i,j)) for i in range(max(0,round(x)-2),min(64,round(x)+3)) for j in range(max(0,round(y)-2),min(96,round(y)+3))), (key,point)
for d in m['donkey']['directions']:
    for k in d['frames']:
        im=frame(k);assert im.size==(7,7)
        assert 5<=sum(n>0 for n in im.getchannel('A').getdata())<=6
layout={(k['q'],k['r']):k for k in m['preview']['layout']}
assert len(layout)==19
dirs=[(1,0),(1,-1),(0,-1),(-1,0),(-1,1),(0,1)]
idmap={t['id']:t for t in m['terrain']}
for (q,r),k in layout.items():
    assert max(abs(q),abs(r),abs(q+r))<=2
    if k['route']:
        a,b,tier=k['route']
        assert any(set(r['edges'])=={a,b} and tier in r['overlays'] for r in idmap[k['terrain']]['routes']),(q,r)
        for i in (a,b):
            dq,dr=dirs[i];n=layout.get((q+dq,r+dr))
            if n:assert n['route'] and (i+3)%6 in n['route'][:2],(q,r,i)
generated=(root.parent.parent/'packages/sim/src/mountainTopology.generated.ts').read_text()
contract=json.loads(generated.split('export const MOUNTAIN_TOPOLOGY = ',1)[1].rsplit(' as const;',1)[0])
assert contract==[{'id':t['id'],'access':t['access'],'pairs':[r['edges'] for r in t['routes']]} for t in m['terrain'] if t['terrain']=='mountain']
pairs=sum(len(t['routes']) for t in m['terrain']);arms=sum(len(t['arms']) for t in m['terrain'])
print(f"PASS: {len(m['spriteFrames'])} RGBA atlas frames, {len(m['terrain'])} terrain variants, {pairs} route definitions, {arms} arms, 15 river orientations, 12 donkey frames, 19 preview hexes; simulation contract matches manifest.")
