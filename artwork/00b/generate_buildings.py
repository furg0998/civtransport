"""Original native-resolution, transparent building sprites for Civ Transport.

Run with Pillow. All polygons/lines are drawn directly on the pixel grid; no
resampling or imported art. Shared north-west lighting, muted earth colours,
and the same ground-plane projection as the 00b terrain atlas.
"""
from pathlib import Path
from PIL import Image, ImageDraw
import json
import random

ROOT = Path(__file__).parent
CELL = (52, 52)
ANCHOR = (26, 38)
INK = '#49392c'
TIMBER = ('#543b2c', '#79503a', '#a2774a', '#c89b61')
PLASTER = ('#85725a', '#b6a184', '#e0cba4', '#f5e2b9')
STONE = ('#49545a', '#707a77', '#9a9c88', '#c1bda2')
RED = ('#66352b', '#944435', '#bb6242', '#e18a57')
GOLD = ('#765537', '#ad803d', '#d6ac55', '#efcb72')
BLUE = ('#344e59', '#4f7180', '#68979b', '#9abbb5')
GREEN = ('#3d5534', '#59723b', '#81964b', '#a4b45b')


class Sprite:
    def __init__(self, seed):
        self.im = Image.new('RGBA', CELL)
        self.d = ImageDraw.Draw(self.im)
        self.rng = random.Random(seed)

    def p(self, x, y):
        return (int(x)+ANCHOR[0], int(y)+ANCHOR[1])

    def poly(self, pts, fill, outline=None):
        self.d.polygon([self.p(*p) for p in pts], fill=fill, outline=outline)

    def line(self, pts, fill, width=1):
        self.d.line([self.p(*p) for p in pts], fill=fill, width=width)

    def rect(self, x, y, w, h, fill):
        self.d.rectangle([self.p(x,y), self.p(x+w-1,y+h-1)], fill=fill)

    def dot(self,x,y,fill):
        self.d.point(self.p(x,y), fill=fill)

    def ellipse(self,x,y,w,h,fill):
        self.d.ellipse([self.p(x,y),self.p(x+w-1,y+h-1)], fill=fill)

    def shadow(self,x,y,w,h):
        self.ellipse(x-w//2+2,y-h//2+1,w,h,(39,47,29,83))

    def box(self,x,y,w,depth,h,pal):
        """Front-left / right wall and top; x,y is broad front corner."""
        a=(x-w,y-depth); b=(x,y); c=(x+depth,y-depth); d=(x-w+depth,y-2*depth)
        self.poly([a,b,(b[0],b[1]-h),(a[0],a[1]-h)],pal[2],pal[0])
        self.poly([b,c,(c[0],c[1]-h),(b[0],b[1]-h)],pal[1],pal[0])
        self.poly([(p[0],p[1]-h) for p in [a,b,c,d]],pal[3],pal[0])
        return a,b,c,d

    def window(self,x,y,light='#eac476'):
        self.rect(x,y,3,4,INK)
        self.rect(x+1,y+1,1,2,light)
        self.dot(x+2,y+1,'#907c54')

    def cottage(self,x,y,w=12,depth=6,h=8,rise=6,roof=RED,wall=PLASTER,chimney=True,door=True):
        a,b,c,d=self.box(x,y,w,depth,h,wall)
        # Front face timberwork follows the downward-facing wall.
        self.line([(a[0]+1,a[1]-h+1),(b[0]-1,b[1]-h+1)],TIMBER[0])
        self.line([(a[0]+1,a[1]-2),(b[0]-1,b[1]-2)],wall[1])
        xdoor=x-4
        if door:
            self.rect(xdoor,y-7,3,6,TIMBER[0])
            self.rect(xdoor+1,y-6,1,4,TIMBER[1])
            self.dot(xdoor+2,y-4,'#e3bc72')
        if w>=10:
            self.window(x-w+2,y-depth-h+3)
        if depth>=5:
            self.rect(x+2,y-h-3,2,3,INK)
            self.dot(x+2,y-h-2,'#bd995f')
        # Pitched roof: long ridge recedes towards the upper-right, overhang
        # on all walls; contrasting lit slope, dark gable, two tile courses.
        af=(a[0]-1,a[1]-h-1); bf=(b[0],b[1]-h+1)
        cf=(c[0]+1,c[1]-h); df=(d[0],d[1]-h-2)
        ridge1=(round((af[0]+bf[0])/2),round((af[1]+bf[1])/2)-rise)
        ridge2=(ridge1[0]+depth+1,ridge1[1]-depth)
        self.poly([af,df,ridge2,ridge1],roof[3],roof[0])
        self.poly([ridge1,ridge2,cf,bf],roof[2],roof[0])
        self.poly([af,ridge1,bf],wall[2],roof[0])
        self.line([af,df],roof[2])
        self.line([ridge1,ridge2],roof[3])
        self.line([bf,cf],roof[0])
        for i in range(1,3):
            t=i/3
            l=(round(ridge1[0]+(bf[0]-ridge1[0])*t),round(ridge1[1]+(bf[1]-ridge1[1])*t))
            r=(round(ridge2[0]+(cf[0]-ridge2[0])*t),round(ridge2[1]+(cf[1]-ridge2[1])*t))
            self.line([l,r],roof[1])
        if chimney:
            chx=ridge2[0]-3; chy=ridge2[1]+2
            self.rect(chx,chy-5,3,6,STONE[0]);self.rect(chx,chy-5,2,5,STONE[2])
            self.rect(chx-1,chy-6,4,1,STONE[3])

    def pine(self,x,y,h=15):
        self.rect(x-1,y-5,2,5,TIMBER[1])
        for i in range(3):
            yy=y-2-i*(h//4)
            w=5-i
            self.poly([(x-w,yy),(x,yy-h//2),(x+w,yy),(x+1,yy+2)],GREEN[1],GREEN[0])
            self.line([(x-w+1,yy-1),(x,yy-h//2+1)],GREEN[2])
            self.line([(x+1,yy-h//2+2),(x+w-1,yy)],GREEN[0])
        self.dot(x-1,y-h+2,GREEN[3])

    def crate(self,x,y,pal=TIMBER):
        self.box(x,y,4,2,4,pal)
        self.line([(x-3,y-3),(x-1,y-1)],pal[0])

    def logs(self,x,y,n=3):
        for i in range(n):
            yy=y-i*3; xx=x+(i%2)
            self.poly([(xx-6,yy-3),(xx+3,yy-6),(xx+5,yy-4),(xx-4,yy)],TIMBER[1],TIMBER[0])
            self.line([(xx-5,yy-3),(xx+3,yy-5)],TIMBER[2])
            self.ellipse(xx-7,yy-3,5,4,TIMBER[3])
            self.dot(xx-5,yy-2,TIMBER[1])

    def stone(self,x,y,w=5,h=4):
        self.box(x,y,w,3,h,STONE)


def houses(s,v):
    s.shadow(0,1,28,12)
    s.cottage(-3,-3,11,5,7,5,RED if not v else GOLD,PLASTER,True)
    s.cottage(10,5,11,5,7,5,GOLD if not v else RED,PLASTER,False)
    s.rect(-5,5,2,2,'#b69f76')
    s.line([(-3,5),(0,5)],TIMBER[2])


def hall(s,v):
    s.shadow(0,3,34,14)
    s.cottage(5,6,22,8,11,7,RED if not v else BLUE,PLASTER,False)
    # Square civic tower behind the front, bright finial and asymmetric banner.
    x=3
    s.box(x,-7,7,4,12,PLASTER)
    s.window(x-5,-18,'#f4d387')
    s.poly([(x-9,-22),(x-3,-31),(x+6,-25),(x+4,-20),(x,-18)],RED[2] if not v else BLUE[2],INK)
    s.line([(x-8,-22),(x-3,-30)],RED[3] if not v else BLUE[3])
    s.line([(x-3,-31),(x-3,-34)],TIMBER[0])
    s.poly([(x-3,-34),(x+4,-33),(x+1,-30),(x-3,-31)],GOLD[3],GOLD[1])
    s.rect(0,0,4,5,INK)
    s.rect(1,0,2,4,TIMBER[2])
    s.line([(-4,6),(4,6)],STONE[2])


def farm(s,v):
    s.shadow(0,3,35,14)
    # Diamond field, four separated furrows with clustered ripe wheat.
    left=(-18,0); right=(2,-9); tip=(17,-1); bottom=(-3,9)
    s.poly([left,right,tip,bottom],GOLD[1],GOLD[0])
    for i in range(4):
        x=-16+i*4; y=1+i*2
        s.line([(x,y),(x+18,y-8)],GOLD[0],2)
        for j in range(7):
            xx=x+j*2; yy=y-round(j*.9)-1
            s.line([(xx,yy),(xx,yy-2)],GOLD[2])
            s.dot(xx,yy-2,GOLD[3] if (j+i+v)%3 else '#f5dc91')
    s.cottage(13,-3,10,5,7,5,RED if not v else TIMBER,PLASTER,False)
    s.rect(-17,-2,2,3,TIMBER[1]);s.rect(-13,-4,1,3,TIMBER[2])


def lumber(s,v):
    s.shadow(0,4,33,14)
    s.pine(-12,-3,17); s.pine(12,-3,15)
    s.cottage(3,0,12,6,7,5,TIMBER,PLASTER,False)
    s.logs(8,7,3)
    s.ellipse(-14,4,5,3,TIMBER[0]);s.ellipse(-13,4,3,2,TIMBER[3])
    if v:
        s.logs(-7,10,2)
    else:
        s.crate(-7,8)


def quarry(s,v):
    s.shadow(0,4,35,16)
    # Open stone cut: exposed stepped quarry wall, darker recessed floor,
    # light cutting ledges. Front faces read as rock, not a generic grey oval.
    s.poly([(-18,0),(-10,-10),(8,-12),(18,-4),(18,4),(1,10),(-15,6)],STONE[1],STONE[0])
    s.poly([(-16,0),(-8,-7),(7,-9),(13,-3),(8,2),(-3,6),(-12,4)],STONE[0])
    s.poly([(-14,-1),(-7,-6),(7,-8),(12,-3),(7,-1),(-2,2),(-9,1)],STONE[2])
    s.poly([(-12,-2),(-6,-8),(7,-10),(13,-5),(10,-4),(6,-7),(-5,-5)],STONE[3])
    s.line([(-12,2),(-5,4),(7,1),(12,-2)],STONE[1])
    for j in range(8):
        x=s.rng.randint(-13,11); y=s.rng.randint(-1,4)
        s.dot(x,y,STONE[2] if j%2 else STONE[1])
    s.stone(-6,7,5,4);s.stone(3,10,5,4);s.stone(13,6,4,4)
    if v: s.crate(16,2)
    else: s.stone(14,2,3,3)


def station(s,v):
    s.shadow(0,4,32,14)
    s.cottage(7,4,19,8,9,5,BLUE if not v else GREEN,PLASTER,False)
    # Striped canvas awning/poles across the loading bay.
    s.poly([(-13,-7),(7,-1),(9,3),(-14,-3)],BLUE[2],BLUE[0])
    for i in range(4):
        x=-12+i*5;y=-6+i*2
        s.line([(x,y),(x-1,y+3)],PLASTER[3],2)
    s.line([(-13,-3),(-13,2)],TIMBER[0]);s.line([(8,2),(8,7)],TIMBER[0])
    s.crate(-8,6);s.crate(15,7)


def workshop(s,v):
    s.shadow(0,4,33,14)
    s.cottage(7,5,19,8,10,6,BLUE if not v else TIMBER,STONE,False)
    # Masonry forge stack, open workshop bay, anvil and fuel pile.
    s.box(12,-8,4,3,17,STONE)
    s.rect(9,-26,5,2,STONE[3])
    s.rect(-3,-2,5,6,STONE[0]);s.rect(-2,0,3,2,'#cc7746')
    s.rect(-12,5,4,2,STONE[0]);s.rect(-11,4,2,3,STONE[2]);s.rect(-13,3,6,1,STONE[3])
    s.logs(15,7,2)


def sawmill(s,v):
    s.shadow(0,4,33,14);s.cottage(5,2,16,7,7,5,TIMBER,PLASTER,False)
    s.logs(-10,3,4);s.box(11,5,7,3,3,TIMBER)
    s.line([(-3,-2),(3,-5),(6,-3)],STONE[3],2)

def stone_cutter(s,v):
    s.shadow(0,4,33,14);s.cottage(6,2,15,7,7,4,BLUE,STONE,False)
    for x,y in [(-12,5),(-6,7),(8,8)]:s.box(x,y,5,3,4,STONE)
    s.line([(-8,-2),(-4,-9),(-2,-2)],TIMBER[0],2)

def copper_mine(s,v):
    s.shadow(0,4,33,14);s.stone(4,-8,16,12)
    s.box(-3,5,10,5,8,TIMBER);s.rect(-7,-5,8,7,'#30292c')
    s.box(9,7,7,4,3,STONE);s.rect(7,2,5,2,'#b96f3d')

def metalworks(s,v):
    s.shadow(0,4,33,14);s.cottage(5,3,17,8,8,5,RED,STONE,False)
    s.box(10,-6,5,3,15,STONE);s.rect(-8,-2,7,5,"#d37640")
    s.box(-10,6,8,3,3,TIMBER);s.rect(-12,3,4,2,"#a6c1c7")

def fishery(s,v):
    s.shadow(0,4,30,14);s.cottage(1,0,13,6,6,5,BLUE,TIMBER,False)
    s.box(11,7,8,5,2,TIMBER);s.line([(7,1),(13,7),(16,1)],'#8aa9b9',2)
    s.crate(-10,6)

def luxury_gatherer(s,v):
    s.shadow(0,4,31,14);s.cottage(2,0,14,6,6,5,RED,PLASTER,False)
    s.crate(-9,5);s.crate(8,7);s.rect(-11,0,4,2,"#b35fa6");s.rect(8,2,4,2,"#e0a15e")

def permanent_houses(s,v):
    s.shadow(0,2,31,13)
    s.cottage(-1,-1,19,7,13,7,RED if not v else BLUE,STONE,True)
    s.window(-10,-13,'#f4d387');s.window(-4,-15,'#f4d387')
    s.cottage(11,7,10,5,7,5,GOLD,STONE,False)
    s.line([(-8,7),(5,7)],STONE[2])

def warehouse(s,v):
    s.shadow(0,3,34,14)
    s.cottage(4,5,24,9,11,7,BLUE if not v else GOLD,TIMBER,False)
    s.crate(-12,7);s.crate(-5,8);s.crate(11,10)

# Footprint is the ground site, not the taller projected silhouette. Used
# only by the visual placement scorer; the simulation still owns occupancy.
BUILDINGS = {
    'house': (houses,(14,7)),
    'city_hall': (hall,(18,8)),
    'farm': (farm,(18,9)),
    'lumber_camp': (lumber,(17,9)),
    'quarry': (quarry,(19,10)),
    'station': (station,(17,8)),
    'workshop': (workshop,(17,8)),
    'sawmill': (sawmill,(17,8)),
    'stone_cutter': (stone_cutter,(17,8)),
    'copper_mine': (copper_mine,(17,8)),
    'metalworks': (metalworks,(17,8)),
    'fishery': (fishery,(16,8)),
    'luxury_gatherer': (luxury_gatherer,(16,8)),
    'house_level2': (permanent_houses,(15,8)),
    'warehouse': (warehouse,(18,9)),
}

def generate():
    atlas=Image.new('RGBA',(CELL[0]*2,CELL[1]*len(BUILDINGS)))
    manifest={'version':1,'atlas':'atlases/buildings.png','cell':list(CELL),'anchor':list(ANCHOR),'kinds':{}}
    preview=Image.new('RGB',(2*76*4,len(BUILDINGS)*66*4),'#80974e')
    for row,(kind,(draw,footprint)) in enumerate(BUILDINGS.items()):
        variants=[]
        for v in range(2):
            s=Sprite(100+row*7+v);draw(s,v)
            x,y=v*CELL[0],row*CELL[1]
            box=s.im.getbbox()
            assert box and 0<box[0]<box[2]<CELL[0] and 0<box[1]<box[3]<CELL[1],(kind,v,box)
            variants.append({'rect':[x,y,*CELL],'bounds':[box[0]-ANCHOR[0],box[1]-ANCHOR[1],box[2]-ANCHOR[0],box[3]-ANCHOR[1]]})
            atlas.paste(s.im,(x,y))
            pic=s.im.resize((CELL[0]*4,CELL[1]*4),Image.Resampling.NEAREST)
            preview.paste(pic,(v*76*4+48,row*66*4+16),pic)
            ImageDraw.Draw(preview).text((v*76*4+48,row*66*4+218),f'{kind} {v+1}',fill='#263725')
        manifest['kinds'][kind]={'footprint':list(footprint),'variants':variants}
    (ROOT/'atlases').mkdir(exist_ok=True)
    (ROOT/'previews').mkdir(exist_ok=True)
    atlas.save(ROOT/manifest['atlas'])
    (ROOT/'building_manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    preview.save(ROOT/'previews/building_catalogue.png')

if __name__=='__main__':
    generate()
