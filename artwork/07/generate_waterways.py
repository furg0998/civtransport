#!/usr/bin/env python3
"""Original native-pixel waterways art; reproducible with Pillow.
Six true projected directions, vertical posts/crew, no resampled rotations.
All coordinates are in map-world pixels (HEX_Y_SCALE=.78).
"""
from PIL import Image, ImageDraw
from pathlib import Path
import math, json
HERE = Path(__file__).resolve().parent
OUT = HERE / "waterways.png"
W, H = 64, 56
AX, AY = 32, 34
outline = "#493a30"
wood = "#ba8953"
light = "#e1b77a"
mid = "#a77546"
shade = "#735039"
deep = "#533e30"
roof = "#9d5940"
rooflight = "#c77b51"
roofdark = "#704539"

def sprite(direction):
    im = Image.new("RGBA", (W,H))
    d = ImageDraw.Draw(im)
    a = -math.pi * direction / 3
    cs,sn = math.cos(a),math.sin(a)
    def p(u,v,z=0):
        return round(AX+u*cs-v*sn),round(AY+.78*(u*sn+v*cs)-z)
    def poly(points, color, edge=None):
        d.polygon([p(*pt) for pt in points],fill=color,outline=edge)
    def line(points,color):
        d.line([p(*pt) for pt in points],fill=color)
    def dot(u,v,z,color):
        d.point(p(u,v,z),fill=color)
    return im,d,p,poly,line,dot

def box(poly, u0,u1,v0,v1,z0,z1, color, side, end, direction):
    pts = [(u0,v0),(u1,v0),(u1,v1),(u0,v1)]
    # Paint far sides first; top is always last.
    faces=[]
    for i in range(4):
        a,b=pts[i],pts[(i+1)%4]
        angle=-math.pi*direction/3
        depth=(a[0]+b[0])*math.sin(angle)+(a[1]+b[1])*math.cos(angle)
        faces.append((depth,[(*a,z0),(*b,z0),(*b,z1),(*a,z1)],side if i%2==0 else end))
    for _,pts2,c in sorted(faces):poly(pts2,c,outline)
    poly([(*pt,z1) for pt in pts],color,outline)

def wharf(direction):
    im,d,p,poly,line,dot=sprite(direction)
    # Rough landward hardstand; open gangway reaches the exact shared edge.
    yard=[(-23,-10),(-20,-14),(1,-14),(5,-10),(5,10),(1,14),(-20,14),(-23,10)]
    poly([(*a,0) for a in yard],"#9c8c69","#776b51")
    poly([(-21,-10,0),(-19,-12,0),(0,-12,0),(3,-9,0),(3,9,0),(0,12,0),(-19,12,0),(-21,9,0)],"#bdab7b")
    # Broken stone edging and subtle dirt/gravel texture, not a solid box.
    for u,v in [(-20,-9),(-19,8),(-14,-12),(-14,11),(-8,12),(-3,-11),(1,10),(2,-7),(-7,-6),(-4,6),(-18,-2),(-11,3),(-4,-3)]:
        dot(u,v,0,"#8c7a59")
        dot(u+1,v,0,"#d1be8c")
    for u in range(-20,2,4):
        line([(u,13,0),(u+2,13,0)],"#81765c")
    for v in range(-9,10,4):
        dot(-22,v,0,"#d0c097")
    # Small wooden ramp between gravel and raised decking.
    poly([(0,-4,0),(3,-4,3),(3,4,3),(0,4,0)],mid,shade)
    line([(1,-3,1),(1,3,1)],light)
    # Piers support the deck above the water. Vertical posts stay vertical.
    for u in [17,25]:
        for v in [-5,5]:
            box(poly,u-1,u+1,v-1,v+1,-2,5,mid,deep,shade,direction)
    box(poly,3,29,-5,5,0,3,wood,shade,deep,direction)
    for u in range(5,29,3):
        line([(u,-4,3),(u,4,3)],shade)
        line([(u+1,-4,3),(u+1,4,3)],light)
    line([(4,-4,3),(28,-4,3)],light)
    line([(4,4,3),(28,4,3)],mid)
    # Two upright bollards and a coil of rope. Dock centre remains open.
    for v in [-5,5]:
        box(poly,25,27,v-1,v+1,3,7,light,shade,deep,direction)
    # Compact roofed freight shelter alongside the gangway.
    u0,u1,v0,v1=0,9,-14,-6
    box(poly,u0,u1,v0,v1,0,7,"#d9bd87","#b79764","#9c784b",direction)
    # Gable roof, ridge running parallel to the dock.
    vm=(v0+v1)/2
    poly([(u0-1,v0-1,7),(u0-1,vm,12),(u0-1,v1+1,7)],"#d4b17c",outline)
    poly([(u1+1,v0-1,7),(u1+1,vm,12),(u1+1,v1+1,7)],"#b28f60",outline)
    planes=[([(u0-1,v0-1,7),(u1+1,v0-1,7),(u1+1,vm,12),(u0-1,vm,12)],rooflight, v0),
            ([(u0-1,vm,12),(u1+1,vm,12),(u1+1,v1+1,7),(u0-1,v1+1,7)],roof,v1)]
    for face,col,_ in sorted(planes,key=lambda f:f[2]*math.cos(-direction*math.pi/3)):
        poly(face,col,roofdark)
        for u in [2,5,8]:
            edge=face[0][1] if col==rooflight else v1+1
            line([(u,vm,11),(u,edge,7)],roofdark)
    line([(u0-1,vm,12),(u1+1,vm,12)],"#e29a63")
    # Door/window on visible end; roof overhang is above these.
    end=u1 if math.sin(-direction*math.pi/3)>=0 else u0
    poly([(end,-12,1),(end,-9,1),(end,-9,5),(end,-12,5)],deep)
    line([(end,-12,1),(end,-12,5)],"#e0c18d")
    return im

def barge(direction, loaded):
    im,d,p,poly,line,dot=sprite(direction)
    # Broad shallow-draft hull: eight-point bow and stern, dark waterline,
    # warm raised gunwale and shaded plank deck. Stern is negative u.
    shape=[(-14,-3),(-11,-5),(8,-5),(14,-2),(15,0),(14,2),(8,5),(-11,5),(-14,3)]
    poly([(*a,-1) for a in shape],"#344848")
    poly([(*a,0) for a in shape],deep,outline)
    faces=[]
    angle=-math.pi*direction/3
    for i,a in enumerate(shape):
        b=shape[(i+1)%len(shape)]
        depth=(a[0]+b[0])*math.sin(angle)+(a[1]+b[1])*math.cos(angle)
        faces.append((depth,[(*a,0),(*b,0),(*b,3),(*a,3)]))
    for _,face in sorted(faces): poly(face,shade,outline)
    poly([(*a,3) for a in shape],light,outline)
    inside=[(-12,-2),(-10,-3),(8,-3),(12,0),(8,3),(-10,3),(-12,2)]
    poly([(*a,3) for a in inside],"#9e7149",shade)
    for u in range(-10,10,3):
        line([(u,-2,3),(u,2,3)],"#765537")
    line([(-11,-4,3),(8,-4,3),(13,-1,3)],"#f0ce90")
    line([(-11,4,3),(8,4,3),(13,1,3)],mid)
    # Low hold coaming and contrasting empty/loaded interior.
    box(poly,-6,8,-3,3,3,4,wood,shade,deep,direction)
    if loaded:
        loads=[(-5,0,-2,2),(1,6,-2,2)]
        for u0,u1,v0,v1 in sorted(loads,key=lambda a:(a[0]+a[1])*math.sin(angle)):
            box(poly,u0,u1,v0,v1,4,8,"#d4b278","#a87545","#82603d",direction)
            line([((u0+u1)/2,v0,8),((u0+u1)/2,v1,8)],"#9f784d")
            line([(u0,v0,8),(u1,v0,8)],"#f1cf8b")
    else:
        poly([(-5,-2,4),(7,-2,4),(7,2,4),(-5,2,4)],"#68503a")
        for u in [-4,0,4]:line([(u,-2,4),(u,2,4)],"#976c45")
    # Tiller, little upright boatman wearing a weathered teal coat and hat.
    line([(-14,0,4),(-9,0,5)],deep)
    x,y=p(-10,0,5)
    d.rectangle((x-1,y-3,x+1,y),fill="#466e71")
    d.point((x-1,y-2),fill="#82a6a0")
    d.rectangle((x-1,y-5,x,y-4),fill="#d8aa76")
    d.line((x-2,y-6,x+1,y-6),fill="#d5b668")
    d.point((x,y-7),fill="#e6c783")
    # Bow cleat and light plank at the nose.
    line([(10,0,3),(12,0,3)],deep)
    return im

def sailboat(direction,loaded):
    im=barge(direction,loaded)
    d=ImageDraw.Draw(im);_,_,p,_,_,_=sprite(direction)
    # The mast and cloth stay upright across all six projected directions.
    x,y=p(2,0,3)
    d.line((x,y,x,y-22),fill="#523d2d",width=2)
    side=-1 if direction in (2,3,4) else 1
    d.polygon([(x+side,y-21),(x+side*13,y-5),(x+side,y-4)],fill="#e9dcb6",outline="#9f8659")
    d.line((x+side*4,y-15,x+side*4,y-6),fill="#c0ac83")
    d.line((x,y-4,x+side*14,y-4),fill="#614936")
    d.rectangle((x-1,y-23,x+1,y-21),fill="#bc5b48")
    return im

def port(direction):
    im=wharf(direction);d=ImageDraw.Draw(im);_,_,p,_,_,_=sprite(direction)
    x,y=p(-9,8,4)
    d.rectangle((x-5,y-6,x+5,y+1),fill="#756a54",outline="#4d443a")
    d.polygon([(x-6,y-6),(x,y-11),(x+6,y-6)],fill="#467786",outline="#354b51")
    return im

def wake(direction,phase):
    im,d,p,poly,line,dot=sprite(direction)
    # Movement only, sparse trails behind the stern; phase cycles by progress.
    for v in [-4,4]:
        u=-16-phase*2
        line([(u,v,0),(u-3,v+(1 if v>0 else -1),0)],"#8ac7cf")
        dot(u-4,v+(2 if v>0 else -2),0,"#b7e0dd")
    return im

def cargo(kind):
    im=Image.new("RGBA",(W,H));d=ImageDraw.Draw(im)
    def r(x,y,w,h,c):d.rectangle((AX+x,AY+y,AX+x+w-1,AY+y+h-1),fill=c)
    def poly(points,c):d.polygon([(AX+x,AY+y) for x,y in points],fill=c)
    # Native clusters: contrasting top, darker front, and material-specific detail.
    r(-3,0,7,2,"#736448")
    if kind=="wood":
        poly([(-3,-3),(2,-3),(4,-2),(4,0),(-2,0),(-3,-1)],"#6a4630")
        r(-2,-3,5,1,"#bd8b50");r(-2,-1,5,1,"#a27240");r(2,-2,2,2,"#e2b579")
        r(-2,-5,5,2,"#895d39");r(-2,-5,4,1,"#c49154");r(2,-4,1,1,"#e2b579")
    elif kind=="stone":
        poly([(-4,-1),(-3,-4),(0,-5),(2,-3),(4,-2),(4,0),(1,1),(-3,0)],"#596365")
        poly([(-3,-3),(-1,-4),(1,-3),(0,-1),(-2,-1)],"#b6bab1")
        poly([(1,-3),(3,-2),(3,0),(1,0)],"#959e99");r(-2,-4,2,1,"#d7d5c5")
    elif kind=="food":
        poly([(-4,-1),(-3,-4),(-1,-5),(0,-3),(2,-4),(4,-2),(4,0),(2,1),(-3,0)],"#916335")
        r(-3,-3,3,3,"#dbac64");r(-2,-4,1,1,"#f3d89a")
        r(1,-3,2,3,"#e6bc7b");r(2,-3,1,1,"#fae4ad")
    elif kind=="mail":
        poly([(-3,-4),(2,-5),(4,-3),(4,0),(-2,1),(-3,0)],"#896c4f")
        poly([(-3,-4),(2,-5),(4,-3),(-1,-2)],"#ead5ae")
        poly([(-1,-2),(4,-3),(4,0),(-1,1)],"#c4a782")
        r(1,-3,1,3,"#a44d45");r(-2,-3,1,1,"#f5e8ce")
    elif kind=="planks":
        for y in [-1,-3,-5]:
            poly([(-5,y),(-2,y-2),(5,y-2),(5,y),(-2,y+2),(-5,y+1)],"#975f36")
            r(-2,y-2,7,1,"#dba66b")
    elif kind=="stone_blocks":
        for x,y in [(-4,-2),(1,-2),(-1,-6)]:
            poly([(x,y),(x+2,y-1),(x+5,y),(x+5,y+3),(x,y+3)],"#75818a")
            r(x,y,5,1,"#c4c8be");r(x+4,y+1,1,2,"#4f5860")
    elif kind=="copper_ore":
        poly([(-5,0),(-4,-3),(-2,-5),(1,-3),(3,-5),(5,-1),(4,1)],"#704337")
        r(-3,-3,2,2,"#c68c56");r(1,-3,2,2,"#e5a56e");r(0,-1,2,1,"#63ad91")
    elif kind=="tools":
        r(-4,-5,2,7,"#8f5736");r(-5,-6,5,2,"#bdc7cc");r(0,-2,5,2,"#6f8791")
        poly([(0,-1),(3,-5),(5,-5),(3,-1)],"#d0c7a0")
    elif kind=="luxury":
        poly([(-5,-3),(0,-5),(5,-3),(5,1),(-5,1)],"#8d537d")
        r(-4,-3,8,1,"#eebd7f");r(-4,-2,2,3,"#b85c88");r(-1,-2,2,3,"#75b8bf");r(2,-2,2,3,"#d99c51")
    else:
        raise ValueError(f"Add native pixel art for {kind!r} to cargo()")
    return im

# Row 0: wharves; 1/2: empty & loaded hulls; 3–6: animated wake;
# rows 7+: material-specific cargo sprites, six per row.
# Keep IDs in catalogue order; every kind needs its own cargo() branch.
cargo_kinds=["food","wood","stone","mail","planks","stone_blocks","copper_ore","tools","luxury"]
sea_row=7+math.ceil(len(cargo_kinds)/6)
atlas=Image.new("RGBA",(W*6,H*(sea_row+3)))
for direction in range(6):
    for row,im in [(0,wharf(direction)),(1,barge(direction,False)),(2,barge(direction,True))]+[(3+i,wake(direction,i)) for i in range(4)]:
        atlas.paste(im,(direction*W,row*H))
for i,kind in enumerate(cargo_kinds):atlas.paste(cargo(kind),((i%6)*W,(7+i//6)*H))
for direction in range(6):
    for row,im in [(sea_row,sailboat(direction,False)),(sea_row+1,sailboat(direction,True)),(sea_row+2,port(direction))]:atlas.paste(im,(direction*W,row*H))
atlas.save(OUT,optimize=True)
def rect(d,row):return [d*W,row*H,W,H]
bounds=[]
for d in range(6):
    for row in [1,2]:
        b=atlas.crop((d*W,row*H,(d+1)*W,(row+1)*H)).getbbox()
        bounds.append([b[0]-AX,b[1]-AY,b[2]-AX,b[3]-AY])
manifest={"version":1,"atlas":"waterways.png","cell":[W,H],"anchor":[AX,AY],"directions":["E","NE","NW","W","SW","SE"],
          "wharves":[rect(d,0) for d in range(6)],
          "barges":{"empty":[rect(d,1) for d in range(6)],"loaded":[rect(d,2) for d in range(6)],
                    "wake":[[rect(d,3+i) for i in range(4)] for d in range(6)],
                    "bounds":[min(b[0] for b in bounds),min(b[1] for b in bounds),max(b[2] for b in bounds),max(b[3] for b in bounds)]},
          "sailboats":{"empty":[rect(d,sea_row) for d in range(6)],"loaded":[rect(d,sea_row+1) for d in range(6)]},"ports":[rect(d,sea_row+2) for d in range(6)],
          "cargo":{kind:rect(i%6,7+i//6) for i,kind in enumerate(cargo_kinds)}}
(HERE/"waterway_manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
print(OUT,atlas.size,manifest["barges"]["bounds"])
