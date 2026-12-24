"""Built-game fleet and Sprite Viewer smoke test. Python Playwright + Chromium.
Run from repository root after npm run build; CHROMIUM_PATH optional.
"""
import asyncio
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright

OUT=Path(os.environ.get('CIV_TRANSPORT_EVIDENCE_DIR','docs/evidence/art-00b-transport'))
SETUP="""()=>{
  const c=__civ,s=c.sim;c.paused=true;s.state.playerMoney=100000;
  const tech=[s.researchPlayerTech('pack_saddles'),s.researchPlayerTech('cobblestone_roads')];
  const routes=[
    [[0,0],[-1,0],[-2,1],[-3,1]],
    [[0,0],[0,-1],[0,-2],[-1,-2],[-1,-3]],
    [[0,0],[1,0],[2,-1],[3,-2]]
  ].map(path=>path.map(([q,r])=>({q,r})));
  const roads=[],coords=new Map();
  for(const route of routes){
    for(const p of route)coords.set(p.q+','+p.r,p);
    for(let i=1;i<route.length;i++)roads.push(s.connectHexes(route[i-1],route[i],false,'cobble'));
  }
  const upgrades=[];
  for(const p of coords.values())if(s.getTile(p).roadSurface!=='cobble')upgrades.push(s.upgradeRoadToCobble(p));
  const kinds=['runner','donkey','horse','horse_cart','ox_cart'];
  const specs=[
    {start:{q:0,r:0},origin:{q:-3,r:1},cargo:'food'},
    {start:{q:-1,r:-3},origin:{q:-1,r:-3},cargo:'wood'},
    {start:{q:3,r:-2},origin:{q:3,r:-2},cargo:'stone'},
    {start:{q:-3,r:1},origin:{q:-3,r:1},cargo:'food'},
    {start:{q:0,r:0},origin:{q:3,r:-2},cargo:'stone'}
  ];
  const orders=kinds.map((kind,i)=>{
    const v=s.buyVehicle(kind,specs[i].start);
    return {kind,buy:v.ok,order:v.ok?s.assignOrder(v.vehicle.id,{origin:specs[i].origin,destination:{q:0,r:0},cargo:specs[i].cargo,repeat:true}):null};
  });
  // Actual fixed-step simulation, not hand-positioned demonstration sprites.
  for(let i=0;i<20;i++)s.step(.25);
  c.renderer.camera={x:0,y:-45,zoom:3.2};c.refreshUI();
  return {tech,roads,upgrades,orders,vehicles:s.state.vehicles.map(v=>({kind:v.kind,pos:v.pos,next:v.nextPos,cargo:v.cargoAmount,progress:v.edgeProgress}))};
}"""
PERF="""async()=>{
  const r=__civ.renderer,orig=r.render.bind(r),dur=[];
  r.render=(...args)=>{const t=performance.now();orig(...args);dur.push(performance.now()-t)};
  const start=performance.now();let frames=0;
  await new Promise(done=>{function f(){frames++;if(performance.now()-start>=2500)done();else requestAnimationFrame(f)}requestAnimationFrame(f)});
  r.render=orig;const sorted=dur.slice().sort((a,b)=>a-b);
  return {fps:frames*1000/(performance.now()-start),medianMs:sorted[Math.floor(sorted.length/2)],p95Ms:sorted[Math.floor(sorted.length*.95)],stats:r.stats};
}"""

async def run():
    OUT.mkdir(parents=True,exist_ok=True)
    dist=Path('packages/web/dist')
    assert (dist/'index.html').is_file(),'Run npm run build first'
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,
            args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
        page=await browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        async def asset(route):
            f=dist/(urlparse(route.request.url).path.lstrip('/') or 'index.html')
            if f.is_file():await route.fulfill(status=200,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream',body=f.read_bytes())
            else:await route.fulfill(status=404,body='')
        await page.route('http://civ.test/**',asset)
        await page.goto('http://civ.test/?debug=1',wait_until='networkidle')
        await page.wait_for_function("__civ.renderer.stats.art?.assetState==='ready' && __civ.renderer.stats.art?.transportState==='ready'")
        result=await page.evaluate(SETUP)
        assert all(a['ok'] for a in result['tech']+result['roads']+result['upgrades']),result
        assert all(v['buy'] and v['order']['ok'] for v in result['orders']),result
        print('SETUP',json.dumps(result),flush=True)
        await page.wait_for_function("__civ.renderer.stats.art.pixelTransporters===5")
        stats=await page.evaluate("__civ.renderer.stats.art")
        assert set(stats['pixelTransportersByKind'].values())=={1} and 0<stats['loadedTransporters']<5,stats
        await page.wait_for_timeout(250)
        await page.screenshot(path=str(OUT/'01-fleet-on-map.jpg'),type='jpeg',quality=85)
        # Native selection/hit bounds on the actual rendered world positions.
        picked=await page.evaluate("""()=>{
          const c=__civ,r=c.renderer;
          return c.sim.state.vehicles.map(v=>{
            const w=r.vehicleScreenPositions.get(v.id),p=r.worldToScreen(w.x,w.y);
            return {kind:v.kind,id:v.id,hit:r.pickVehicleAtScreen(p.x,p.y)};
          });
        }""")
        assert all(v['hit']==v['id'] for v in picked),picked
        print('PICK',json.dumps(picked),flush=True)
        # No actual position change while paused, even if the UI renders.
        before=await page.evaluate("__civ.sim.state.vehicles.map(v=>[v.pos,v.edgeProgress])")
        await page.wait_for_timeout(400)
        assert before==await page.evaluate("__civ.sim.state.vehicles.map(v=>[v.pos,v.edgeProgress])")
        # Let every transport complete a delivery on the real cobblestone network.
        delivered=await page.evaluate("""()=>{
          const s=__civ.sim;
          for(let i=0;i<1200&&!s.state.vehicles.every(v=>v.tripsCompleted>0);i++)s.step(.25);
          return s.state.vehicles.map(v=>({kind:v.kind,trips:v.tripsCompleted,earned:v.totalEarned}));
        }""")
        assert all(v['trips']>0 for v in delivered),delivered
        print('DELIVERED',json.dumps(delivered),flush=True)
        await page.evaluate("""()=>{
          const c=__civ,s=c.sim,kinds=['runner','donkey','horse','horse_cart','ox_cart'];
          for(let i=0;i<20;i++){
            const v=s.buyVehicle(kinds[i%5],{q:0,r:0});
            if(v.ok)s.assignOrder(v.vehicle.id,{origin:{q:-3,r:1},destination:{q:0,r:0},cargo:'food',repeat:true});
          }
          c.renderer.camera={x:0,y:0,zoom:.45};c.paused=false;c.speed=1;
        }""")
        await page.wait_for_timeout(500)
        perf=await page.evaluate(PERF)
        assert perf['stats']['art']['pixelTransporters']==25 and perf['stats']['art']['terrainCache']=='hit',perf
        print('PERF_ACTIVE_FLEET',json.dumps(perf),flush=True)
        # New viewer uses all real frames with explicit load state and controls.
        await page.goto('http://civ.test/?sprites=1',wait_until='networkidle')
        await page.wait_for_function("document.querySelector('[data-art-status]').textContent.includes('Native pixel art')")
        assert await page.locator('[data-sprite-key]').count()==10
        await page.locator('[data-phase="0"]').click()
        await page.wait_for_timeout(120)
        pixels=lambda:page.evaluate("Array.from(document.querySelectorAll('[data-sprite-key]'),c=>c.toDataURL())")
        a=await pixels()
        await page.locator('[data-phase="1"]').click();await page.wait_for_timeout(120)
        b=await pixels()
        assert all(i!=j for i,j in zip(a,b)), 'Phase controls did not update every sprite'
        await page.locator('[data-dir="1"]').click();await page.wait_for_timeout(120)
        c=await pixels()
        assert all(i!=j for i,j in zip(b,c)), 'Direction controls did not update every sprite'
        assert all(c[i]!=c[i+1] for i in range(0,10,2)), 'Loaded sprite differs from empty'
        await page.locator('[data-dir="0"]').click()
        await page.locator('[data-phase="0"]').click();await page.wait_for_timeout(120)
        await page.screenshot(path=str(OUT/'02-fleet-viewer.jpg'),type='jpeg',quality=90)
        await page.locator('[data-dir="both"]').click();await page.wait_for_timeout(120)
        await page.screenshot(path=str(OUT/'03-fleet-both-directions.jpg'),type='jpeg',quality=90)
        print('VIEWER controls and 10 canvases verified',flush=True)
        # Keep original transport vector fallback independent of terrain art.
        await page.goto('http://civ.test/?debug=1&transport=legacy',wait_until='networkidle')
        await page.wait_for_function("__civ.renderer.stats.art?.assetState==='ready' && __civ.renderer.stats.art?.transportState==='legacy'")
        await page.evaluate("__civ.paused=true; __civ.sim.buyVehicle('runner',{q:0,r:0});")
        await page.wait_for_function("__civ.renderer.vehicleScreenPositions.size===1")
        legacy=await page.evaluate("__civ.renderer.stats.art")
        assert legacy['pixelTransporters']==0 and legacy['transportState']=='legacy' and legacy['atlasTiles']>0,legacy
        print('LEGACY_TRANSPORT',legacy,flush=True)
        assert not errors,errors
        print('PAGE_ERRORS',errors,flush=True)
        await browser.close()

asyncio.run(run())
