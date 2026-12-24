"""Browser-check the readable donkey at normal and close zoom.

Run after npm run build; requires Python Playwright and Chromium.
The debug fixture places one loaded donkey part-way across an existing road.
This does not affect the default starting world or simulation.
"""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
import os
import shutil
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/evidence/donkey-readability'
OUT.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT/'packages/web/dist')))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}'
try:
    with sync_playwright() as p:
        chromium=os.getenv('CHROMIUM_PATH') or shutil.which('chromium') or None
        browser=p.chromium.launch(executable_path=chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        page=browser.new_page(viewport={'width':1060,'height':680},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(url+'/?debug=1')
        page.wait_for_function("window.__civ?.renderer.stats.art?.transportState==='ready' && window.__civ.renderer.stats.art.buildingState==='ready'")
        page.evaluate("""() => {
          const c=window.__civ;
          c.paused=true;
          const r=c.sim.buyVehicle('donkey',{q:-1,r:0});
          if(!r.ok)throw new Error(r.reason);
          Object.assign(r.vehicle,{nextPos:{q:0,r:0},route:[{q:-1,r:0},{q:0,r:0}],
            edgeProgress:0.52,routeIndex:0,facingDir:0,state:'to_destination',cargoKind:'food',cargoAmount:10});
        }""")
        page.wait_for_function("window.__civ.renderer.stats.art.pixelTransportersByKind.donkey===1")
        # Verify the renderer's measured road position and enlarged picking
        # bound. At zoom 4, 7 world-px above anchor is beyond the old donkey
        # bound plus click padding, but inside the new one.
        assert page.evaluate("""() => {
          const c=window.__civ,r=c.renderer,v=c.sim.state.vehicles[0];
          const position=r.vehicleScreenPositions.get(v.id);
          const sample=r.tileArt.sample(c.sim.getTile(v.pos),c.sim.getTile(v.nextPos),0,v.edgeProgress,c.sim.state.tiles);
          if(Math.hypot(position.x-sample.x,position.y-sample.y)>0.001)return false;
          r.camera={x:position.x,y:position.y,zoom:4};
          const s=r.worldToScreen(position.x,position.y-7);
          return r.pickVehicleAtScreen(s.x,s.y)===v.id;
        }""")
        page.wait_for_timeout(350)
        page.screenshot(path=str(OUT/'01-close-up.jpg'),type='jpeg',quality=83)
        page.evaluate("window.__civ.renderer.camera.zoom=1.3")
        page.wait_for_timeout(180)
        page.screenshot(path=str(OUT/'02-normal.jpg'),type='jpeg',quality=78)
        page.goto(url+'/?sprites=1')
        page.wait_for_function("document.querySelector('[data-art-status]')?.textContent.includes('Native pixel art')")
        assert page.locator('[data-sprite-key="donkey:0"]').count()==1
        assert page.locator('[data-sprite-key="donkey:1"]').count()==1
        assert not errors,errors
        browser.close()
finally:
    server.shutdown()
    server.server_close()
print('PASS: production donkey drawn at shared atlas scale, same projected road sample, enlarged hit bounds, two zoom levels and sprite viewer.')
