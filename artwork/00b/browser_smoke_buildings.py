"""Production build smoke test. Run from repo root after npm run build.

Uses a local static HTTP server and Python Playwright/Chromium. Screenshots are
real game captures; the city test adds a station and workshop to empty tiles
through the existing opt-in debug hook, so every building type is represented.
No simulation/production rules are modified by the test.
"""
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
import json
import os
import shutil
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/evidence/art-buildings'
OUT.mkdir(parents=True,exist_ok=True)

@contextmanager
def serve():
    handler=partial(SimpleHTTPRequestHandler,directory=str(ROOT/'packages/web/dist'))
    server=ThreadingHTTPServer(('127.0.0.1',0),handler)
    thread=Thread(target=server.serve_forever,daemon=True)
    thread.start()
    try: yield f'http://127.0.0.1:{server.server_port}'
    finally: server.shutdown();server.server_close()

with serve() as url, sync_playwright() as p:
    chromium=os.getenv('CHROMIUM_PATH') or shutil.which('chromium') or None
    browser=p.chromium.launch(executable_path=chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1200,'height':780},device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.add_init_script("""(() => {
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      window.restoreDrawImage=()=>{CanvasRenderingContext2D.prototype.drawImage=draw;};
      window.assetDraws={};window.buildingRows={};
      CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
        if(source instanceof HTMLImageElement && args.length===8) {
          const name=source.src.split('/').pop().split('-')[0];
          const key=name+':'+args[6]+'x'+args[7];
          window.assetDraws[key]=(window.assetDraws[key]||0)+1;
          if(name==='buildings')window.buildingRows[args[1]/52]=true;
        }
        return draw.call(this,source,...args);
      };
    })()""")
    page.goto(url+'/?debug=1')
    page.wait_for_function("window.__civ?.renderer.stats.art?.buildingState==='ready' && window.__civ.renderer.stats.art.transportState==='ready'")
    page.evaluate("""() => {
      const c=window.__civ;
      c.paused=true;
      c.renderer.camera={x:0,y:-45,zoom:2.0};
      c.sim.getTile({q:1,r:0}).building='workshop';
      c.sim.getTile({q:0,r:1}).building='station';
      c.sim.state.playerMoney=100000;
      c.sim.getTile({q:-1,r:0}).roadSurface='cobble';
      const spawns=[{q:0,r:0},{q:-1,r:0},{q:0,r:-1},{q:1,r:0},{q:-1,r:0}];
      ['runner','donkey','horse','horse_cart','ox_cart'].forEach((kind,i)=>{
        const result=c.sim.buyVehicle(kind,spawns[i]);
        if(!result.ok) throw new Error(kind+': '+result.reason);
      });
    }""")
    page.wait_for_function("window.__civ.renderer.stats.art.pixelTransporters>=5")
    stats=page.evaluate("window.__civ.renderer.stats.art")
    draws=page.evaluate("window.assetDraws")
    assert stats['buildingState']=='ready' and stats['pixelBuildings']>=7,stats
    assert all(n>0 for n in stats['pixelTransportersByKind'].values()),stats
    assert draws.get('transport:24x24',0)>0 and draws.get('buildings:52x52',0)>0,draws
    assert len(page.evaluate('window.buildingRows'))==7
    page.wait_for_timeout(350)
    page.screenshot(path=str(OUT/'01-city-and-industries.jpg'),type='jpeg',quality=78)
    print('Normal/close art:', json.dumps(stats), 'draw calls:',json.dumps(draws))
    # Actual screen picking using an isolated runner and the unchanged position
    # of its road anchor. Existing click padding and enlarged hit bounds apply.
    assert page.evaluate("""() => {
      const c=window.__civ;
      const v=c.sim.state.vehicles.find(v=>v.kind==='runner');
      const p=c.renderer.vehicleScreenPositions.get(v.id);
      const s=c.renderer.worldToScreen(p.x,p.y-5);
      return c.renderer.pickVehicleAtScreen(s.x,s.y)===v.id;
    }""")
    page.evaluate("window.restoreDrawImage();window.__civ.renderer.camera.zoom=0.62")
    page.wait_for_function("window.__civ.renderer.stats.art.terrainCache==='hit'")
    page.screenshot(path=str(OUT/'02-overview.jpg'),type='jpeg',quality=72)
    # Smoke-check the overview with the normal simulation running at 1x;
    # an idle fleet in this environment is not a loaded-route FPS benchmark.
    page.evaluate("window.__civ.paused=false")
    frame_ms=page.evaluate("""() => new Promise(resolve=>{
      const times=[];let last;
      function frame(t){if(last!==undefined)times.push(t-last);last=t;
        if(times.length<60)requestAnimationFrame(frame);else resolve(times.reduce((a,b)=>a+b,0)/times.length);}
      requestAnimationFrame(frame);
    })""")
    print('Overview mean frame interval (ms):', round(frame_ms,2))
    page.goto(url+'/?sprites=1')
    page.wait_for_function("document.querySelector('[data-art-status]')?.textContent.includes('1.5× world size')")
    page.locator('[data-dir="both"]').click()
    page.locator('[data-phase="2"]').click()
    page.wait_for_timeout(100)
    assert page.locator('.sv-canvas').count()==10
    page.screenshot(path=str(OUT/'03-sprite-viewer.jpg'),type='jpeg',quality=78)
    page.goto(url+'/?debug=1&buildings=legacy')
    page.wait_for_function("window.__civ?.renderer.stats.art?.buildingState==='legacy' && window.__civ.renderer.stats.art.transportState==='ready'")
    assert page.evaluate("window.__civ.renderer.stats.art.pixelBuildings") == 0
    assert not errors, errors
    browser.close()
print('PASS: production atlas loading, 24×24 transport draw cells, all five kinds, selection, building drawing, overview cache, viewer and building fallback.')
