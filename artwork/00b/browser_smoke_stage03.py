"""Browser-specific supplementary Prompt 03 check. Build first, then run
CHROMIUM_PATH=/path/to/chromium python artwork/00b/browser_smoke_stage03.py.
Uses real pointer/touch input on the production game canvas. Not required
for the independent Node Canvas pixel measurements.
"""
import asyncio
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright

DIST = Path('packages/web/dist')
OUT = Path(os.environ.get('CIV_STAGE03_BROWSER_OUT', 'docs/evidence/stage-03/browser'))
SETUP = """() => {
  const c=__civ,s=c.sim,r=c.renderer;c.paused=true;s.state.playerMoney=100000;
  const path=[[0,0],[1,0],[2,-1],[3,-2],[4,-2],[5,-2],[5,-1],[6,-1],[7,-1],[8,-1]].map(([q,r])=>({q,r}));
  for(let i=1;i<path.length;i++)if(!s.connectHexes(path[i-1],path[i]).ok)throw Error('road');
  if(!s.buildStation({q:8,r:-1}).ok)throw Error('station');
  const v=s.buyVehicle('donkey',{q:3,r:-2}).vehicle;
  if(!v||!s.assignOrder(v.id,{origin:{q:3,r:-2},destination:{q:8,r:-1},cargo:'stone',repeat:false}).ok)throw Error('order');
  for(let i=0;i<2400&&!(v.pos.q===4&&v.pos.r===-2&&v.edgeProgress>=.24&&v.cargoAmount>0);i++)s.step(.025);
  if(v.pos.q!==4||v.pos.r!==-2||!v.cargoAmount)throw Error('fixture did not reach mountain');
  r.render(1,0,c.buildOverlayState());
  const p=r.vehicleScreenPositions.get(v.id);r.camera={...p,zoom:.62};
  r.render(1,0,c.buildOverlayState());
  const screen=r.worldToScreen(p.x,p.y),box=c.canvas.getBoundingClientRect();
  return {id:v.id,x:screen.x+box.left,y:screen.y+box.top,pose:p};
}"""

async def main():
    assert (DIST/'index.html').is_file(), 'Run npm run build first'
    OUT.mkdir(parents=True,exist_ok=True)
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),
            headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
        results=[]
        for touch in (False,True):
            page=await browser.new_page(viewport={'width':412 if touch else 1440,'height':915 if touch else 900},
                device_scale_factor=1,has_touch=touch,is_mobile=touch)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            async def asset(route):
                f=DIST/(urlparse(route.request.url).path.lstrip('/') or 'index.html')
                await route.fulfill(status=200 if f.is_file() else 404,
                    content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream',
                    body=f.read_bytes() if f.is_file() else b'')
            await page.route('http://civ.test/**',asset)
            await page.goto('http://civ.test/?debug=1&discovery=all',wait_until='networkidle')
            await page.wait_for_function("__civ?.renderer?.stats?.art?.assetState==='ready' && __civ.renderer.stats.art.transportState==='ready'")
            v=await page.evaluate(SETUP)
            await page.screenshot(path=str(OUT/('touch-before.png' if touch else 'mouse-before.png')))
            if touch: await page.touchscreen.tap(v['x']+15,v['y']-2)
            else: await page.mouse.click(v['x'],v['y']-2)
            await page.wait_for_function("id=>__civ.selectedVehicleId===id",arg=v['id'])
            await page.screenshot(path=str(OUT/('touch-selected.png' if touch else 'mouse-selected.png')))
            assert not errors,errors
            results.append({'touch':touch,'id':v['id'],'pose':v['pose'],'selected':True})
            await page.close()
        await browser.close()
        (OUT/'results.json').write_text(json.dumps(results,indent=2))

asyncio.run(main())
