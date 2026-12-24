"""Original deterministic pixel-art terrain renderer for Civ Transport.
Requires Pillow; draws at native resolution, never resamples source artwork.
"""
from PIL import Image, ImageDraw
from road_centerline import ensure_centreline
import math, random, json
from pathlib import Path
ROOT=Path(__file__).parent
OUT=ROOT/'sprites'; OUT.mkdir(exist_ok=True)
# Clear only previously generated sprite PNG names so changed route IDs cannot
# remain in the next atlas. This directory is owned by the generator.
for old in OUT.glob('*.png'): old.unlink()
R=30; YS=.78; W,H=64,96; AX,AY=32,65
A=R*math.sqrt(3)/2
P=[(A*math.cos(math.radians(a)),A*math.sin(math.radians(a))*YS) for a in [0,-60,-120,180,120,60]]
P=[tuple(round(z,5) for z in p) for p in P]
GRASS=['#4b6039','#5d743e','#6e8546','#80974e','#91a857','#a2b45e','#b4c36e']
ROCK=['#343e48','#495460','#606b6b','#817c6c','#a28f74','#c0aa86','#d0bc94']
SNOW=['#809ba5','#a4bdc4','#c6d3cc','#e6dfc5','#f5eacb']
MARSH=['#495c3b','#617047','#798347','#8c9652','#a0a261']
WATER=['#315f70','#387c8a','#4d9baa','#64b3ba','#91c6be']
ROAD={'trail':['#806747','#b29a65','#d2bb81'],'dirt':['#826a47','#bd9b65','#d5b67d'],'cobble':['#454b49','#88877d','#b7b6a1'],'bridge':['#4d4335','#9c7950','#d0aa70']}
TYPES=['trail','dirt','cobble']
def clamp(v,lo,hi):return max(lo,min(hi,v))
def noise(x,y,seed):
    # Deterministic integer hash; independent of iteration order.
    k=(int(x)*374761393+int(y)*668265263+seed*1442695041)&0xffffffff
    k=((k^(k>>13))*1274126177)&0xffffffff
    return ((k^(k>>16))&0xffff)/65535
def clustered(x,y,s):
    return .55*noise(math.floor(x/3),math.floor(y/3),s)+.30*noise(math.floor(x/6),math.floor(y/5),s+2)+.15*noise(math.floor(x),math.floor(y),s+1)
def inside(x,y):
    return abs(x)<=A and abs(y)<=R*YS-abs(x)*YS/math.sqrt(3)+.001
def edge_distance(x,y):
    return min(A-abs(x),(R*YS-abs(y)-abs(x)*YS/math.sqrt(3))/.98)
def distline(p,pts):
    best=(1e9,0,0)
    along=0
    for a,b in zip(pts,pts[1:]):
        dx=b[0]-a[0];dy=b[1]-a[1];n=dx*dx+dy*dy
        t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/max(n,1e-9),0,1)
        d=math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
        if d<best[0]:best=(d,along+t*math.sqrt(n),t)
        along+=math.sqrt(n)
    return best
def smooth(pts,steps=8):
    out=[]
    for i in range(len(pts)-1):
        a=pts[max(0,i-1)]; b=pts[i]; c=pts[i+1];d=pts[min(len(pts)-1,i+2)]
        for j in range(steps):
            t=j/steps
            out.append(tuple(.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in range(2)))
    out.append(tuple(pts[-1]));return out
def route(a,b,mid=()):return smooth([P[a],*mid,P[b]])
def hill(x,y,c):
    cx,cy,h,rx,ry=c
    # Angular, ridged tapered peaks rather than round domes.
    dx=(x-cx)/rx;dy=(y-cy)/ry
    n=math.sqrt(dx*dx+dy*dy)
    ang=math.atan2(dy,dx); n*=1+.13*math.sin(ang*5+.7)+.07*math.cos(ang*3)
    return h*max(0,1-n)**.85
SPEC=[
 dict(id='mountain_horn',terrain='mountain',seed=11,peaks=[(-5,-5,34,25,19),(12,-3,16,14,15),(-16,3,13,13,11)],routes=[(3,5,[(-16,6),(-8,11),(1,10),(8,7),(12,13)]),(3,0,[(-16,7),(-7,13),(4,11),(15,6)])]),
 dict(id='mountain_saddle',terrain='mountain',seed=23,peaks=[(-13,-4,33,17,20),(13,-3,30,16,18),(-17,7,12,13,13)],routes=[(3,5,[(-18,6),(-9,8),(-3,-4),(2,0),(8,7)]),(0,4,[(18,5),(10,8),(3,-4),(-2,0),(-9,10)])]),
 dict(id='mountain_switchback',terrain='mountain',seed=35,peaks=[(-7,-6,36,23,18),(10,-4,24,16,17),(1,4,20,23,16)],routes=[(3,0,[(-17,-2),(-14,-7),(6,-2),(9,2),(-5,5),(-4,9),(12,9),(19,5)]),(3,5,[(-17,1),(-11,9),(-3,11),(8,9),(12,14)])]),
 dict(id='plains_meadow',terrain='plains',seed=49,peaks=[]),
 dict(id='plains_rocky',terrain='plains',seed=51,peaks=[(-12,-4,3,7,7),(13,9,2.5,6,5)]),
 dict(id='plains_rolling',terrain='plains',seed=57,peaks=[(-10,-4,6,19,13),(13,5,4,14,10)]),
 dict(id='river_straight',terrain='river',seed=68,peaks=[],water=(3,0,[(-10,-2),(6,1)]),cross=(2,5,[(0,0)])),
 dict(id='river_bend',terrain='river',seed=72,peaks=[],water=(3,1,[(-13,1),(-2,4),(6,-5)]),cross=(2,5,[(-2,0)])),
 dict(id='river_gorge',terrain='river',seed=84,peaks=[(-5,-12,10,23,12),(6,12,12,22,11)],water=(3,0,[(-10,0),(0,2),(13,-1)]),cross=(2,5,[(0,1)])),
]
# Additional landforms. All new non-mountain land tiles have a stable shared
# centre hub, with paths winding around their relief or vegetation.
# Mountain alternatives intentionally have different approaches and no
# all-six-way cliff junction. Do not rotate sprites: regenerate their relief.
REFERENCE_SPEC=SPEC[:]
SPEC.extend([
 dict(id='mountain_north_col',terrain='mountain',seed=103,peaks=[(0,-5,35,11,18),(-22,1,21,6,12),(22,1,23,6,12)],routes=[(1,5,[(14,-10),(16,-3),(15,6),(13,12)]),(2,4,[(-14,-10),(-17,-3),(-15,6),(-13,12)])]),
 dict(id='mountain_ridge',terrain='mountain',seed=109,peaks=[(-6,-7,37,18,15),(-15,3,22,13,13),(4,5,13,8,11)],routes=[(3,1,[(-17,3),(-11,9),(3,11),(17,5),(16,-7)]),(0,4,[(17,5),(8,10),(-3,12),(-8,14)])]),
 dict(id='mountain_cirque',terrain='mountain',seed=117,peaks=[(-23,0,21,7,15),(0,-7,38,11,17),(15,-1,32,14,18)],routes=[(2,0,[(-15,-10),(-16,-3),(-12,7),(5,12),(19,7)]),(4,5,[(-8,14),(-3,10),(3,10),(9,13)])]),
 dict(id='forest_pines',terrain='forest',seed=121,peaks=[],trees='pine'),
 dict(id='forest_mixed',terrain='forest',seed=127,peaks=[(-12,-3,2,12,9)],trees='mixed'),
 dict(id='forest_oaks',terrain='forest',seed=133,peaks=[],trees='broadleaf'),
 dict(id='hills_rolling',terrain='hills',seed=139,peaks=[(-11,-4,12,21,17),(13,4,7,15,12)]),
 dict(id='hills_ridge',terrain='hills',seed=143,peaks=[(-8,-4,14,17,17),(8,-2,11,16,15),(16,6,5,11,11)]),
 dict(id='hills_knolls',terrain='hills',seed=149,peaks=[(-12,3,9,14,13),(4,-9,11,14,11),(14,7,8,13,11)]),
 dict(id='marsh_reeds',terrain='marsh',seed=151,peaks=[],pools=[(-12,-5,7,5),(12,9,8,4)],reeds=True),
 dict(id='marsh_pools',terrain='marsh',seed=157,peaks=[],pools=[(0,-11,9,4),(-15,8,7,5),(15,4,6,4)],reeds=True),
 dict(id='marsh_fen',terrain='marsh',seed=163,peaks=[],pools=[(12,-8,8,4),(-5,9,8,5)],reeds=True),
])
# Additional native river orientations; ground-plane geometry is regenerated,
# never rotate a raster (that would rotate the projection/lighting as well).
known={tuple(sorted(s['water'][:2])) for s in SPEC if 'water' in s}
for a in range(6):
    for b in range(a+1,6):
        if (a,b) in known:continue
        # Tangents enter the shared ports perpendicular to the hex border.
        va,vb=P[a],P[b]
        mid=[(va[0]*.53,va[1]*.53),((va[0]+vb[0])*.13,(va[1]+vb[1])*.13),(vb[0]*.53,vb[1]*.53)]
        cross=next((u,(u+3)%6,[(0,0)]) for u in range(3) if not {u,(u+3)%6}&{a,b})
        SPEC.append(dict(id=f'river_ports_{a}{b}',terrain='river',seed=91+a*6+b,peaks=[],water=(a,b,mid),cross=cross))
def land_arms(s):
    arms={}
    for direction,(x,y) in enumerate(P):
        if s['terrain']=='hills':
            # Contour-softened paths turn around the hill, meeting the same hub.
            bend=(2.5+(s['seed']%3)) * (1 if direction%2 else -1)
        elif s['terrain']=='forest':bend=2.5 * (1 if direction%2 else -1)
        elif s['terrain']=='marsh':bend=-3 * (1 if direction%2 else -1)
        else:bend=0
        length=math.hypot(x,y)
        arms[direction]=smooth([(0,0),(x*.50-y/length*bend,y*.50+x/length*bend),(x,y)])
    return arms
for s in SPEC:
    if s['terrain']=='plains':
        s['routes']=[(a,b,[(2*math.sin((a+b)*2.0),2*math.cos((a+b)*1.5))]) for a in range(6) for b in range(a+1,6)]
    elif s['terrain']=='river':s['routes']=[s['cross']]
    if s['terrain'] in ('forest','hills','marsh'):
        s['arm_paths']=land_arms(s)
        # Three common through-routes have a single overlay. All other
        # masks use the same composable hub arms (including arbitrary bends).
        s['paths']={(a,a+3):list(reversed(s['arm_paths'][a]))+s['arm_paths'][a+3][1:] for a in range(3)}
    else:s['paths']={(a,b):route(a,b,mid) for a,b,mid in s['routes']}
    if 'water' in s:
        a,b,mid=s['water'];s['riverpath']=route(a,b,mid)
def height(s,x,y):
    ed=edge_distance(x,y)
    if ed<=0:return 0
    z=0
    for peak in s['peaks']:z=max(z,hill(x,y,peak))
    z*=min(1,ed/4)
    if s['terrain']=='mountain':
        # Carve a visual shelf at approved corridors. A pass is a permanent
        # landform, not terrain mutation when the player places a road.
        for path in s['paths'].values():
            d,along,t=distline((x,y),path)
            if d<4.4:
                cap=4+min(13,z*.57)
                if s['id']=='mountain_switchback':cap=4+min(16,z*.72)
                z=min(z,cap+(z-cap)*clamp((d-1.6)/2.8,0,1)) if z>cap else z
        z+=max(0, min(ed/3,1))*(clustered(x,y,s['seed'])-.5)*1.8
    if s['terrain']=='hills':
        # Carve subtle shelves on the composable corridors rather than paths
        # climbing the tallest parts of the knolls.
        d=min(distline((x,y),p)[0] for p in s['arm_paths'].values())
        if d<3.2:z*=.70+.30*clamp(d/3.2,0,1)
    if s['terrain']=='river':
        d=distline((x,y),s['riverpath'])[0]
        if d<5:z*=clamp((d-2.6)/2.4,0,1)
    return max(0,z)
def pool(s,x,y):
    return min((math.hypot((x-cx)/rx,(y-cy)/ry) for cx,cy,rx,ry in s.get('pools',[])),default=9)
def mat(s,x,y,z,dx,dy):
    k=clustered(x,y,s['seed'])
    # Upper left lighting: front/right faces are darker, north/west catch sunlight.
    shade=clamp((dx+dy*.8)*.8,-2.0,2.0)
    if s['terrain']=='river':
        d,al,_=distline((x,y),s['riverpath'])
        if d<=2.55:
            # Consistent width and bank colour at the ports; discrete ripple clusters.
            return WATER[2+(1 if k>.62 else -1 if k<.37 else 0)]
        if d<3.7:return '#d1bc83' if k>.56 else '#9b9d6d'
    if s['terrain']=='marsh':
        p=pool(s,x,y)
        if p<.8:return ['#42696a','#537f7d','#69908a'][clamp(round(1+(k-.5)*3),0,2)]
        if p<1.08:return '#7b8961'
        return MARSH[clamp(round(2+(k-.5)*4),0,4)]
    if s['terrain']=='hills' and z>6 and k>.64:
        return ROCK[clamp(round(3+shade+(k-.5)*2),0,6)]
    if s['terrain']=='forest':
        return GRASS[clamp(round(2+shade+(k-.5)*3.4),0,6)]
    if s['terrain']=='mountain' and z>6:
        ix=clamp(round(3.2+shade+(k-.5)*2.9),0,6)
        if z>22+k*4:return SNOW[clamp(round(2+shade+(k-.5)*2),0,4)]
        if z>9 and int(z*1.1+noise(x//3,y//3,s['seed'])*2)%7==0:ix=max(0,ix-1)
        return ROCK[ix]
    if s['terrain']=='plains' and s['id']=='plains_rocky' and z>1.45:return ROCK[clamp(round(3+shade+(k-.5)*2),0,6)]
    if s['terrain']=='river' and z>4.5:return ROCK[clamp(round(3+shade+(k-.5)*2),0,6)]
    ix=clamp(round(3+shade+(k-.5)*3.4),0,6)
    # Shared base border is quiet and not outlined.
    if edge_distance(x,y)<1.9:ix=3
    return GRASS[ix]
def draw_terrain(s):
    im=Image.new('RGBA',(W,H)); d=ImageDraw.Draw(im)
    fields={}
    # Columns rasterised back-to-front in 0.5 world-px steps. The visible
    # ground mapping allows independent surface overlays without hidden roads.
    for sx in range(W):
        x=sx-AX+.5
        prior=None
        for iy in range(-48,49):
            y=iy*.5
            if not inside(x,y):continue
            z=height(s,x,y); py=round(AY+y-z)
            dx=(height(s,x+.7,y)-height(s,x-.7,y))/1.4
            dy=(height(s,x,y+.7)-height(s,x,y-.7))/1.4
            c=mat(s,x,y,z,dx,dy)
            lo,hi=sorted((py,prior if prior is not None else py))
            # Retain depth order, paint each cliff segment.
            for sy in range(lo,hi+1):
                if 0<=sy<H:
                    d.point((sx,sy),fill=c);fields[(sx,sy)]=(x,y,z)
            prior=py
    # Hand-authored small grass/flower accents on visible, flat ground.
    for (sx,sy),(x,y,z) in list(fields.items()):
        if z>.8 or edge_distance(x,y)<4:continue
        if s['terrain']=='river' and distline((x,y),s['riverpath'])[0]<5:continue
        if s['terrain']=='mountain' and any(distline((x,y),p)[0]<4 for p in s['paths'].values()):continue
        if noise(sx,sy,s['seed']+33)>.984:
            d.point((sx,sy),fill='#b6bf79')
            if noise(sx,sy,s['seed']+3)>.65 and (sx,sy-1) in fields:d.point((sx,sy-1),fill='#d8cf8e')
    # Pixel-scale tree and reed silhouettes in the six inter-port wedges.
    # Clear all of the shared route arms so the overlay never paints a road
    # across a tree trunk. Ground coordinates and actual projected y agree.
    if s['terrain'] in ('forest','marsh'):
        arms=s['arm_paths'].values()
        slots=[]
        for i in range(6):
            angle=math.radians(60*i+30)
            for rad in (15,21):
                x=rad*math.cos(angle)+(noise(i,rad,s['seed'])-.5)*3
                y=rad*math.sin(angle)*YS+(noise(i,rad,s['seed']+5)-.5)*2
                if edge_distance(x,y)<3:continue
                if min(distline((x,y),p)[0] for p in arms)<(4.5 if s['terrain']=='forest' else 3.2):continue
                slots.append((x,y))
        for i,(x,y) in enumerate(sorted(slots,key=lambda p:p[1])):
            px=round(AX+x);py=round(AY+y-height(s,x,y))
            if s['terrain']=='forest':
                tall=8+round(noise(i,0,s['seed'])*5)
                broad=s['trees']=='broadleaf' or s['trees']=='mixed' and i%3==0
                d.line([(px,py-2),(px,py)],fill='#6c553a',width=2)
                if broad:
                    d.ellipse((px-4,py-tall,px+4,py-3),fill='#37543d')
                    d.ellipse((px-4,py-tall,px+1,py-5),fill='#63804c')
                    d.point((px-2,py-tall+2),fill='#8fa461')
                else:
                    for j in range(3):
                        ty=py-tall+j*3
                        half=2+j
                        d.polygon([(px,ty),(px-half,ty+5),(px+half,ty+5)],fill='#344f3e')
                        d.polygon([(px,ty),(px-half,ty+4),(px,ty+4)],fill='#58784a')
                    d.point((px,py-tall+1),fill='#8eaa63')
            else:
                if pool(s,x,y)<.75:continue
                for k in (-1,0,1):
                    reed=3+round(noise(i,k,s['seed'])*3)
                    d.line([(px+k,py),(px+k,py-reed)],fill='#53613a' if k==1 else '#a5ab67')
                    if k==0:d.point((px+k,py-reed),fill='#624d36')
    return im,fields
def overlay(s,fields,path,tier):
    im=Image.new('RGBA',(W,H));d=ImageDraw.Draw(im)
    half={'trail':.9,'dirt':1.7,'cobble':2.3,'bridge':2.2}[tier]
    col=ROAD[tier]
    for (sx,sy),(x,y,z) in fields.items():
        dist,al,t=distline((x,y),path)
        # Stabilise widths in the last few pixels near an edge.
        if dist>half+.4:continue
        v=noise(sx,sy,s['seed']+100)
        # Dirt shoulder, center, occasional pixel texture; cobbles are
        # blocky individual grey stones rather than a uniform grey stripe.
        if tier=='bridge':
            # No unsupported road across water; decking on the water and
            # dirt approaches on either bank.
            waterdist=distline((x,y),s['riverpath'])[0]
            if waterdist>4:
                if dist>1.75:continue
                c=ROAD['dirt'][0 if dist>1.25 else 1]
            else:c=col[0 if dist>1.55 else (2 if int(al)%3==0 else 1)]
        elif s['terrain']=='marsh' and tier=='trail' and pool(s,x,y)<1.1:
            # A narrow boardwalk in the permanent wet pools.
            c=ROAD['bridge'][0 if dist>.75 else 2 if int(al)%2==0 else 1]
        elif tier=='cobble':
            c=col[0 if dist>1.8 else 2 if (int(al)%3==0 or v>.7) else 1]
        elif tier=='dirt':
            c=col[0 if dist>1.25 else 2 if v>.7 else 1]
        else:c=col[0 if dist>.75 else 2 if v>.67 else 1]
        d.point((sx,sy),fill=c)
    return ensure_centreline(im,render_path(s,path),tier)
def save(im,name):
    im.save(OUT/(name+'.png'),optimize=True)
    return 'sprites/'+name+'.png'
def render_path(s,path):
    return [[round(x+AX,3),round(y-height(s,x,y)+AY,3)] for x,y in path]
def compose(im,over):
    a=im.copy();a.alpha_composite(over);return a
manifest={'version':3,'baseCommit':'0cd944c0261f7b7286c4f90a35c310e55bec3bbc52c3b82776dabe1617383306',
 'geometry':{'radius':R,'yScale':YS,'elevationPx':9*30/52,'footprint':[2*A,2*R*YS],'canvas':[W,H],'anchor':[AX,AY],
 'edgeOrder':['E','NE','NW','W','SW','SE'],'edgeMidpoints':[[round(x+AX,5),round(y+AY,5)]for x,y in P]},
 'terrain':[]}
bases={};overs={};fields_by={}
for s in SPEC:
    base,fields=draw_terrain(s);bases[s['id']]=base;fields_by[s['id']]=fields
    rec={'id':s['id'],'terrain':s['terrain'],'base':save(base,s['id']),'access':sorted({a for pair in s['paths'] for a in pair}) if s['terrain']=='mountain' else list(range(6)),'routes':[]}
    if 'water' in s:
        rec['riverEdges']=list(s['water'][:2]);rec['riverCenterline']=render_path(s,s['riverpath'])
    for (a,b),path in s['paths'].items():
        tiers=['trail','cobble'] if s['terrain'] in ('mountain','marsh') else ['bridge'] if s['terrain']=='river' else TYPES
        roads={}
        for tier in tiers:
            im=overlay(s,fields,path,tier)
            roads[tier]=save(im,f"{s['id']}_{a}{b}_{tier}")
            overs[s['id'],a,b,tier]=im
        rec['routes'].append({'edges':[a,b],'centerline':render_path(s,path),'overlays':roads})
    rec['arms']=[]
    tiers=['trail','cobble'] if s['terrain'] in ('mountain','marsh') else ['bridge'] if s['terrain']=='river' else TYPES
    for direction in (rec['access'] if s['terrain']=='mountain' else range(6)):
        if s['terrain']=='mountain':
            pair,path=next((pair,path) for pair,path in s['paths'].items() if direction in pair)
            m=len(path)//2
            path=list(reversed(path[:m+1])) if direction==pair[0] else path[m:]
        elif 'arm_paths' in s:path=s['arm_paths'][direction]
        else:
            x,y=P[direction]
            # Hub-to-port arms are composable in any mask; curve gently with
            # a shared midpoint and unchanged logical edge anchor.
            bend=1.5 if s['terrain']=='plains' else 0
            path=smooth([(0,0),(x*.48-y*.03*bend,y*.48+x*.03*bend),(x,y)])
        roads={}
        for tier in tiers:
            im=overlay(s,fields,path,tier)
            roads[tier]=save(im,f"{s['id']}_arm{direction}_{tier}")
        rec['arms'].append({'edge':direction,'centerline':render_path(s,path),'overlays':roads})
    manifest['terrain'].append(rec)
# Prototype 6-coloured-pixel donkey silhouette, two walking frames in 6 dirs.
# Pixel count is intentionally tiny (six opaque pixels, independent of zoom).
donkeys=[]
for direction in range(6):
    frames=[]
    for frame in range(2):
        im=Image.new('RGBA',(7,7));d=ImageDraw.Draw(im)
        # E, NE, NW, W, SW, SE: small body/pack/head/ear/alternating hoof.
        dx,dy=[(1,0),(1,-1),(-1,-1),(-1,0),(-1,1),(1,1)][direction]
        body=(3,3);head=(3+dx,3+dy);ear=(head[0],head[1]-1)
        back=(3-dx,3-dy);hoof=(3+(dx if frame else -dx),4 if dy!=1 else 5)
        pack=(3,2)
        for p,c in [(back,'#5b4636'),(body,'#8b7353'),(head,'#aa9473'),(ear,'#6b5947'),(hoof,'#433b33'),(pack,'#c2a05e')]:d.point(p,fill=c)
        frames.append(save(im,f'donkey_{direction}_{frame}'))
    donkeys.append({'direction':direction,'frames':frames})
manifest['donkey']={'anchor':[3,4],'canvas':[7,7],'directions':donkeys}
# Preview all selected sample surfaces, 4x nearest enlargement for inspection.
PRE=ROOT/'previews';PRE.mkdir(exist_ok=True)
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
from PIL import ImageFont
f=ImageFont.truetype(FONT,14);fb=ImageFont.truetype(FONT,20)
cols=['Base','Donkey track','Dirt road','Cobblestone / bridge']
sheet=Image.new('RGB',(816,9*148+66),'#eae5d6');d=ImageDraw.Draw(sheet)
d.text((12,10),'CIV TRANSPORT  /  00b  /  2× native tiles',font=fb,fill='#35453b')
for i,t in enumerate(cols):d.text((160+i*160,40),t,font=f,fill='#38483b')
for row,s in enumerate(REFERENCE_SPEC):
    y=66+row*148
    d.text((10,y+50),s['id'].replace('_',' '),font=f,fill='#38483b')
    a,b=s['routes'][0][:2]
    for j,tier in enumerate([None,'trail','dirt','cobble' if s['terrain']!='river' else 'bridge']):
        x=160+j*160
        # Show full sprite canvas at native 1x for scale, then 2x cropped
        # around actual bounding box in contact sheet.
        if tier and (s['id'],a,b,tier) not in overs:
            d.text((x+18,y+52),'not allowed',font=f,fill='#847b6c');continue
        im=bases[s['id']] if not tier else compose(bases[s['id']],overs[s['id'],a,b,tier])
        bbox=im.getbbox();im=im.crop(bbox)
        # use 1.5x? nearest 2x; mountain max height ~70 and sheet row height 122;
        # retain fully visible tile at native where greater.
        mag=2
        im=im.resize((im.width*mag,im.height*mag),Image.Resampling.NEAREST)
        sheet.paste(im,(x+(140-im.width)//2,y+(140-im.height)//2),im)
sheet.save(PRE/'terrain_catalogue.png',optimize=True)
NEW=[s for s in SPEC if s['id'] not in {v['id'] for v in REFERENCE_SPEC} and s['terrain']!='river']
sheet=Image.new('RGB',(816,len(NEW)*148+66),'#eae5d6');d=ImageDraw.Draw(sheet)
d.text((12,10),'CIV TRANSPORT / new landforms / 2× native tiles',font=fb,fill='#35453b')
for i,t in enumerate(cols):d.text((160+i*160,40),t,font=f,fill='#38483b')
for row,s in enumerate(NEW):
    y=66+row*148;d.text((10,y+50),s['id'].replace('_',' '),font=f,fill='#38483b')
    a,b=next(iter(s['paths']))
    for j,tier in enumerate([None,'trail','dirt','cobble']):
        x=160+j*160
        if tier and (s['id'],a,b,tier) not in overs:
            d.text((x+18,y+52),'not allowed',font=f,fill='#847b6c');continue
        im=bases[s['id']] if not tier else compose(bases[s['id']],overs[s['id'],a,b,tier])
        im=im.crop(im.getbbox());im=im.resize((im.width*2,im.height*2),Image.Resampling.NEAREST)
        sheet.paste(im,(x+(140-im.width)//2,y+(140-im.height)//2),im)
sheet.save(PRE/'new_landforms.png',optimize=True)
# 19-hex continuous landscape: actual 00b coordinates and elevation. Sample
# water runs west-east along r=0, connected road parallels it, with an eastern crossing.
layout={}
for q in range(-2,3):
    for r in range(-2,3):
        if max(abs(q),abs(r),abs(q+r))<=2:
            layout[q,r]=('plains_meadow','plains_rocky','plains_rolling')[(q*3+r*2)%3]
layout.update({(-1,-1):'mountain_horn',(0,-2):'mountain_saddle',(1,-2):'mountain_switchback',
 (0,-1):'mountain_horn',(-2,0):'river_straight',(-1,0):'river_straight',(0,0):'river_straight',(1,0):'river_gorge',(2,0):'river_straight'})
# Explicit connected example: NW-SE bridge through 0,0; connected adjacent
# paths use matching E/W, NW/SE endpoints.
roads={(-1,-1):(3,5,'trail'),(-2,-1):(0,3,'trail'),(-1,1):(1,4,'dirt'),(-2,2):(1,0,'dirt'),
       (0,0):(2,5,'bridge'),(0,-1):(3,5,'trail'),(0,1):(2,5,'dirt'),(0,2):(0,2,'dirt'),(1,1):(3,4,'cobble')}
# Use a coherent connected route across southern plains and a bridge.
roads={(-2,2):(0,1,'trail'),(-1,1):(0,4,'trail'),(0,1):(2,3,'trail'),(0,0):(2,5,'bridge'),(0,-1):(3,5,'trail'),(-1,-1):(0,3,'trail'),(-2,-1):(0,3,'trail'),
       (1,1):(3,0,'cobble'),(2,0):(2,5,'bridge')}
# The mountain path 3->0 for horn,3->5 for horn; no out-of-map phantom path:
# use actual 19 tiles only. Coordinates (-2,-1) are outside radius 2.
roads={k:v for k,v in roads.items() if k in layout}
roads.pop((2,0),None);roads.pop((1,1),None)
roads[(-1,2)]=(3,0,'dirt');roads[(0,2)]=(3,0,'cobble')
def map_preview():
    im=Image.new('RGBA',(300,235),'#cfd6be')
    # Fractional geometry remains in manifest and production; this native
    # raster preview uses rounded world positions with a shared fill underlay.
    draw=ImageDraw.Draw(im)
    elev={k: (0 if v.startswith('river') else 1) for k,v in layout.items()}
    centers={k:(150+R*math.sqrt(3)*(k[0]+k[1]/2),140+R*1.5*YS*k[1]-elev[k]*9*30/52) for k in layout}
    for k in sorted(layout,key=lambda z:(z[1],z[0])):
        cx,cy=centers[k]
        # Lower facets only in gaps caused by differing logical elevation.
        top=[(cx+R*math.cos(math.radians(60*i-30)),cy+R*YS*math.sin(math.radians(60*i-30)))for i in range(6)]
        for i in [1,2,3]:
            a,b=top[i],top[(i+1)%6];draw.polygon([a,b,(b[0],b[1]+5),(a[0],a[1]+5)],fill=['#52633e','#65784a','#768b54'][i-1])
        draw.polygon(top,fill=GRASS[3])
    for k in sorted(layout,key=lambda z:(z[1],z[0])):
        ident=layout[k];tile=bases[ident]
        if k in roads:
            a,b,t=roads[k];key=(ident,a,b,t)
            if key in overs:tile=compose(tile,overs[key])
            elif (ident,b,a,t) in overs:tile=compose(tile,overs[ident,b,a,t])
        cx,cy=centers[k];im.alpha_composite(tile,(round(cx-AX),round(cy-AY)))
    # Explicit transition connectors at shared ports. Integral preview
    # pixels bridge the five-pixel logical elevation step. In game, draw the
    # same transition and sample the same centerline for vehicles.
    d=ImageDraw.Draw(im)
    dirs=[(1,0),(1,-1),(0,-1),(-1,0),(-1,1),(0,1)]
    for k,(a,b,tier) in roads.items():
        for i in (a,b):
            dq,dr=dirs[i];neighbor=(k[0]+dq,k[1]+dr)
            if neighbor not in roads or k>neighbor:continue
            op=(i+3)%6; na,nb,nt=roads[neighbor]
            if op not in (na,nb):continue
            cx,cy=centers[k]; nx,ny=centers[neighbor]
            x,y=P[i]; ox,oy=P[op]
            start=(round(cx+x),round(cy+y));end=(round(nx+ox),round(ny+oy))
            if start==end:continue
            tier='trail' if tier=='trail' or nt=='trail' else 'dirt' if tier=='dirt' or nt=='dirt' else tier
            d.line([start,end],fill=ROAD[tier][0],width={'trail':2,'dirt':4,'cobble':5,'bridge':4}[tier])
            d.line([start,end],fill=ROAD[tier][1],width={'trail':1,'dirt':2,'cobble':3,'bridge':2}[tier])
    # Show one six-pixel donkey on the south road if available.
    k=(0,1);ident=layout[k];s=next(s for s in SPEC if s['id']==ident);path=s['paths'][2,3]
    x,y=path[len(path)//2];cx,cy=centers[k];sprite=Image.open(OUT/'donkey_2_0.png')
    im.alpha_composite(sprite,(round(cx+x-3),round(cy+y-height(s,x,y)-4)))
    return im
m=map_preview();m.save(PRE/'landscape_native.png',optimize=True)
m.resize((m.width*3,m.height*3),Image.Resampling.NEAREST).save(PRE/'landscape_3x.png',optimize=True)
# Native-scale combined preview image for simple browser inspection.
# Build compact texture atlases. Fixed cells and alpha make this usable as
# batched drawImage source rectangles without changing the current renderer.
ATLAS=ROOT/'atlases';ATLAS.mkdir(exist_ok=True)
manifest['spriteFrames']={}
for name,paths,cell,cols in [
    ('terrain_and_roads',sorted(p for p in OUT.glob('*.png') if not p.name.startswith('donkey_')),(W,H),16),
    ('donkeys',sorted(OUT.glob('donkey_*.png')),(7,7),6)
]:
    cw,ch=cell; rows=math.ceil(len(paths)/cols)
    atlas=Image.new('RGBA',(cw*cols,ch*rows))
    for i,p in enumerate(paths):
        im=Image.open(p).convert('RGBA');x=(i%cols)*cw;y=(i//cols)*ch
        atlas.alpha_composite(im,(x,y))
        manifest['spriteFrames']['sprites/'+p.name]={'atlas':'atlases/'+name+'.png','rect':[x,y,cw,ch]}
    atlas.save(ATLAS/(name+'.png'),optimize=True)
manifest['preview']={'layout':[{'q':q,'r':r,'terrain':v,'route':roads.get((q,r))}for(q,r),v in sorted(layout.items())]}
# Compact the generated manifest (one template per line; readable diffs without
# hundreds of thousands of bytes of indentation). The generated sim module is
# deliberately independent of browser/asset loading.
parts=['{']
for key,value in manifest.items():
    if key=='terrain':parts.append('  "terrain": [\n'+',\n'.join('    '+json.dumps(t,separators=(',',':')) for t in value)+'\n  ],')
    elif key=='spriteFrames':parts.append('  "spriteFrames": {\n'+',\n'.join('    '+json.dumps(k)+': '+json.dumps(v,separators=(',',':')) for k,v in value.items())+'\n  },')
    else:parts.append('  '+json.dumps(key)+': '+json.dumps(value,separators=(',',':'))+',')
parts[-1]=parts[-1].rstrip(',');parts.append('}')
(ROOT/'manifest.json').write_text('\n'.join(parts)+'\n')
mountains=[t for t in manifest['terrain'] if t['terrain']=='mountain']
contract=[{'id':t['id'],'access':t['access'],'pairs':[r['edges'] for r in t['routes']]} for t in mountains]
target=ROOT.parent.parent/'packages/sim/src/mountainTopology.generated.ts'
target.write_text('// Generated by artwork/00b/generate_tiles.py. Do not edit by hand.\n'
    +'export const MOUNTAIN_TOPOLOGY = '+json.dumps(contract,indent=2)+' as const;\n')
print('sprites:',len(list(OUT.glob('*.png'))),'terrain:',len(manifest['terrain']),'road overlays:',sum(len(r['overlays'])for t in manifest['terrain'] for r in t['routes']))
