"""Repair existing packed atlas centreline holes without regenerating terrain.
Idempotent; generate_tiles.py uses the same helper when regenerated normally.
"""
import json
from pathlib import Path
from PIL import Image
from road_centerline import ensure_centreline, missing_centreline_pixels

root=Path(__file__).parent
manifest=json.loads((root/'manifest.json').read_text())
atlas_path=root/'atlases/terrain_and_roads.png'
atlas=Image.open(atlas_path).convert('RGBA')
changed=0;added=0;largest=0
for tile in manifest['terrain']:
    for route in tile['routes']+tile['arms']:
        for tier,key in route['overlays'].items():
            f=manifest['spriteFrames'][key]
            assert f['atlas']=='atlases/terrain_and_roads.png'
            x,y,w,h=f['rect']
            old=atlas.crop((x,y,x+w,y+h))
            missing=missing_centreline_pixels(old,route['centerline'])
            if missing:
                fixed=ensure_centreline(old,route['centerline'],tier)
                assert missing_centreline_pixels(fixed,route['centerline'])==0
                atlas.paste(fixed,(x,y))
                changed+=1;added+=missing;largest=max(largest,missing)
if changed:atlas.save(atlas_path,optimize=True)
print(f'Centreline repair: {changed} frames, {added} missing pixels filled (max {largest} per frame).')
