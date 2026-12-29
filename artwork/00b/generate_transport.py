"""Build the native transporter atlas from the five independent authored modules.
Run from any location; requires Pillow. No remote assets or generated loose sprites.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import importlib
import json

ROOT=Path(__file__).parent
KINDS=[('runner','Human runner',10),('donkey','Pack donkey',7),('horse','Pack horse',7),
       ('horse_cart','Horse & cart',6),('ox_cart','Ox & cart',5),('handcart','Handcart',6)]
DIRECTIONS=['E','NE','NW','W','SW','SE']
SIZE=(16,16)
ANCHOR=(8,11)
PHASES=4

def main():
    # Each row: one kind + direction; left quartet empty, right quartet loaded.
    atlas=Image.new('RGBA',(8*SIZE[0],len(KINDS)*6*SIZE[1]))
    manifest={'version':1,'atlas':'atlases/transport.png','cell':list(SIZE),'anchor':list(ANCHOR),
              'directions':DIRECTIONS,'phaseCount':PHASES,'kinds':{}}
    for i,(kind,label,cycles) in enumerate(KINDS):
        art=importlib.import_module('transport_art.'+kind)
        record={'label':label,'cyclesPerHex':cycles,'directions':[]}
        boxes=[]
        for direction in range(6):
            entry={'empty':[],'loaded':[]}
            for loaded in (False,True):
                for frame in range(PHASES):
                    image=art.render(direction,frame,loaded)
                    assert image.mode=='RGBA' and image.size==SIZE and image.getbbox()
                    x=(frame+4*loaded)*SIZE[0];y=(i*6+direction)*SIZE[1]
                    atlas.alpha_composite(image,(x,y))
                    entry['loaded' if loaded else 'empty'].append([x,y,*SIZE])
                    boxes.append(image.getbbox())
            record['directions'].append(entry)
        record['bounds']=[min(b[0] for b in boxes)-ANCHOR[0],min(b[1] for b in boxes)-ANCHOR[1],
                          max(b[2] for b in boxes)-ANCHOR[0],max(b[3] for b in boxes)-ANCHOR[1]]
        manifest['kinds'][kind]=record
    (ROOT/'atlases').mkdir(exist_ok=True);(ROOT/'previews').mkdir(exist_ok=True)
    atlas.save(ROOT/'atlases/transport.png',optimize=True)
    (ROOT/'transport_manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')

    # Contact sheet uses the same source pixels at one shared 6× scale.
    # Direction labels and phase headings make every frame directly comparable.
    scale=6;cell=SIZE[0]*scale;left=134;header=78;row_height=cell+6
    sheet=Image.new('RGB',(left+8*cell+18,header+len(KINDS)*6*row_height+12),'#e8e3d3')
    d=ImageDraw.Draw(sheet)
    try:
        font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',13)
        title=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',22)
    except OSError:font=ImageFont.load_default();title=font
    d.text((14,12),'CIV TRANSPORT / Native fleet · six directions, four phases',font=title,fill='#35453b')
    for col in range(8):
        d.text((left+col*cell+15,50),('Empty' if col<4 else 'Loaded')+f' {col%4+1}',font=font,fill='#35453b')
    for i,(kind,label,_) in enumerate(KINDS):
        for direction,dir_name in enumerate(DIRECTIONS):
            row=i*6+direction;y=header+row*row_height
            if direction==0:d.text((12,y+12),label,font=font,fill='#35453b')
            d.text((96,y+42),dir_name,font=font,fill='#35453b')
            for col in range(8):
                x=left+col*cell
                # The native road strip at ground anchor provides scale and contrast.
                d.rectangle((x,y,x+cell-2,y+cell-2),fill='#80974e')
                ay=y+ANCHOR[1]*scale
                d.rectangle((x,ay-8,x+cell-2,ay+8),fill='#b99b66')
                src=atlas.crop((col*16,row*16,col*16+16,row*16+16)).resize((cell,cell),Image.Resampling.NEAREST)
                sheet.paste(src,(x,y),src)
    sheet.save(ROOT/'previews/transport_catalogue.png',optimize=True)
    # Shared-scale reference at one readable pose, without auto-fitting
    # individual sprites. The same anchor runs along every road strip.
    scale=9;cell=SIZE[0]*scale;left=78;colw=164
    reference=Image.new('RGB',(left+len(KINDS)*colw+16,430),'#e8e3d3')
    d=ImageDraw.Draw(reference)
    d.text((14,12),'CIV TRANSPORT / Fleet proportion reference',font=title,fill='#35453b')
    d.text((15,42),'East facing · 9× native art · same pixel and ground-contact scale',font=font,fill='#526653')
    for i,(kind,label,_) in enumerate(KINDS):
        x=left+i*colw
        d.text((x+5,71),label,font=font,fill='#35453b')
        for loaded in (False,True):
            y=96+158*int(loaded)
            if i==0:d.text((12,y+78),'Loaded' if loaded else 'Empty',font=font,fill='#35453b')
            d.rectangle((x,y,x+cell-1,y+cell-1),fill='#80974e')
            ay=y+ANCHOR[1]*scale
            d.rectangle((x,ay-9,x+cell-1,ay+9),fill='#b99b66')
            sx,sy,w,h=manifest['kinds'][kind]['directions'][0]['loaded' if loaded else 'empty'][0]
            src=atlas.crop((sx,sy,sx+w,sy+h)).resize((cell,cell),Image.Resampling.NEAREST)
            reference.paste(src,(x,y),src)
    d.text((15,409),'Donkey unchanged · horse uses shared anatomy in both horse sprites · ox wagon has more visual mass',font=font,fill='#526653')
    reference.save(ROOT/'previews/fleet_scale_reference.png',optimize=True)
    # Animated comparison, six orientations in sequence. Each four-frame
    # gait is shown twice before changing direction; same 9× magnification.
    size=9*16;pad=14;heading=60
    animated=[]
    for direction,name in enumerate(DIRECTIONS):
        for repeat in range(2):
            for phase in range(PHASES):
                gif=Image.new('RGB',(pad*2+5*size,heading+2*(size+24)+pad),'#e8e3d3')
                draw=ImageDraw.Draw(gif)
                draw.text((pad,10),'CIV TRANSPORT / Native fleet animation',font=title,fill='#35453b')
                draw.text((pad,38),f'Facing {name} · 9× native · phase {phase+1}/4',font=font,fill='#35453b')
                for i,(kind,label,_) in enumerate(KINDS):
                    x=pad+i*size
                    draw.text((x+4,heading),label,font=font,fill='#35453b')
                    for loaded in (False,True):
                        y=heading+22+int(loaded)*(size+24)
                        draw.rectangle((x,y,x+size-2,y+size-2),fill='#80974e')
                        ground=y+ANCHOR[1]*9
                        draw.rectangle((x,ground-12,x+size-2,ground+12),fill='#b99b66')
                        key='loaded' if loaded else 'empty'
                        sx,sy,w,h=manifest['kinds'][kind]['directions'][direction][key][phase]
                        src=atlas.crop((sx,sy,sx+w,sy+h)).resize((size,size),Image.Resampling.NEAREST)
                        gif.paste(src,(x,y),src)
                        draw.text((x+4,y+4),'Loaded' if loaded else 'Empty',font=font,fill='#283d2b')
                animated.append(gif)
    animated[0].save(ROOT/'previews/transport_fleet.gif',save_all=True,append_images=animated[1:],
                     duration=150,loop=0,optimize=True)
    # Small direct preview at the supplied runner's original 7 FPS.
    runner_frames=[]
    for phase in range(PHASES):
        preview=Image.new('RGB',(288,144),'#80974e')
        draw=ImageDraw.Draw(preview)
        draw.rectangle((0,91,288,109),fill='#b99b66')
        for column,x in enumerate((phase*16,(phase+4)*16)):
            sprite=atlas.crop((x,0,x+16,16)).resize((144,144),Image.Resampling.NEAREST)
            preview.paste(sprite,(column*144,0),sprite)
        draw.text((8,8),'Empty',fill='white')
        draw.text((152,8),'Loaded',fill='white')
        runner_frames.append(preview)
    runner_frames[0].save(ROOT/'previews/runner.gif',save_all=True,
                          append_images=runner_frames[1:],duration=[140,140,150,140],loop=0,optimize=True)
    print(f'Generated {len(KINDS)*6*2*PHASES} frames: {atlas.width}x{atlas.height}')

if __name__=='__main__':main()
