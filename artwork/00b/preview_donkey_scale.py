"""Compare the preceding transport atlas with the current donkey at equal scale.

Usage: python artwork/00b/preview_donkey_scale.py /path/to/previous/transport.png
The two atlases use identical cells, rows and anchors. All comparisons share
the original ground-contact point, not a tight crop or automatic fit.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import sys

ROOT=Path(__file__).parent
old=Image.open(sys.argv[1]).convert('RGBA')
new=Image.open(ROOT/'atlases/transport.png').convert('RGBA')
assert old.size==new.size==(128,480)

sheet=Image.new('RGB',(862,415),'#e8e3d3')
d=ImageDraw.Draw(sheet)
font_path='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
try:
    font=ImageFont.truetype(font_path,12)
    heading=ImageFont.truetype(font_path,22)
    label=ImageFont.truetype(font_path,14)
except OSError:
    font=heading=label=ImageFont.load_default()
d.text((18,13),'Pack donkey | Readability and scale',font=heading,fill='#26392e')
d.text((19,44),'Equal magnification (12× native source pixels), fixed ground anchor',font=font,fill='#526653')

for i,(atlas,row_name,description) in enumerate([
    (old,'Before','Six opaque pixels'),
    (new,'Revised','6×6 silhouette'),
]):
    y=92+i*148
    d.text((17,y+34),row_name,font=label,fill='#26392e')
    d.text((17,y+55),description,font=font,fill='#526653')
    # 112 px cell = visible central portion of the 16×16 source cell.
    for j,(direction,name) in enumerate([(0,'E'),(1,'NE'),(5,'SE')]):
        for loaded in (0,1):
            x=145+(j*2+loaded)*116
            if i==0:
                d.text((x+12,73),f'{name} · '+('Loaded' if loaded else 'Empty'),font=font,fill='#26392e')
            d.rectangle((x,y,x+110,y+136),fill='#80974e')
            ground=y+103
            d.rectangle((x,ground-6,x+110,ground+6),fill='#b99b66')
            a=atlas.crop((loaded*64,(6+direction)*16,loaded*64+16,(7+direction)*16))
            pic=a.crop((4,3,13,14)).resize((108,132),Image.Resampling.NEAREST)
            # Crop begins at (4,3); fixed anchor (8,11) lands 48,96 px in.
            sheet.paste(pic,(x+7,ground-96),pic)
d.text((19,392),'Revised game size: 9×9 world pixels. Other transporters are intentionally unchanged.',font=font,fill='#526653')
sheet.save(ROOT/'previews/donkey_readability.png',optimize=True)
