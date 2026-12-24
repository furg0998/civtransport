import asyncio
import json
import os
from pathlib import Path
from playwright.async_api import async_playwright
async def run():
 async with async_playwright() as p:
  executable=os.environ.get("CHROMIUM_PATH")
  browser=await p.chromium.launch(executable_path=executable,headless=True,
      args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  Path('docs/evidence/art-00b').mkdir(parents=True,exist_ok=True)
  page=await browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
  from urllib.parse import urlparse
  import mimetypes
  dist=Path.cwd()/'packages/web/dist'
  async def local_asset(route):
   name=urlparse(route.request.url).path.lstrip('/') or 'index.html'
   file=dist/name
   if file.is_file():
    await route.fulfill(status=200,content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream',body=file.read_bytes())
   else:await route.fulfill(status=404,body='')
  await page.route('http://civ.test/**',local_asset)
  errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
  await page.goto('http://civ.test/?debug=1',wait_until='networkidle',timeout=30000)
  await page.wait_for_function("window.__civ?.renderer?.stats?.art?.assetState==='ready'")
  print('INITIAL',await page.evaluate("({stats:__civ.renderer.stats,world:__civ.sim.state.tiles.size})"))
  await page.evaluate("window.__civ.paused=true")
  await page.screenshot(path='docs/evidence/art-00b/01-normal-initial.jpg',type='jpeg',quality=88)
  setup="""() => {
   const c=window.__civ,s=c.sim;
   s.state.playerMoney=100000;
   const path=[[0,0],[1,0],[2,-1],[3,-2],[4,-2],[5,-2],[5,-1],[6,-1],[7,-1],[8,-1]].map(([q,r])=>({q,r}));
   const actions=[];
   for(let i=1;i<path.length;i++)actions.push(s.connectHexes(path[i-1],path[i],false));
   const farm=[[0,0],[-1,0],[-2,1],[-3,1]].map(([q,r])=>({q,r}));
   for(let i=1;i<farm.length;i++)actions.push(s.connectHexes(farm[i-1],farm[i],false,'trail'));
   const donkey=s.buyVehicle('donkey',{q:0,r:0});
   const order=donkey.vehicle?s.assignOrder(donkey.vehicle.id,{origin:{q:3,r:-2},destination:{q:0,r:0},cargo:'stone',repeat:true}):null;
   c.renderer.camera={x:120,y:-80,zoom:1.3};
   return {actions,order,terrain:path.map(p=>({q:p.q,r:p.r,terrain:s.getTile(p)?.terrain,mask:s.getTile(p)?.roadMask,surface:s.getTile(p)?.roadSurface})),donkey:donkey.vehicle?.id};
  }"""
  data=await page.evaluate(setup)
  assert all(action["ok"] for action in data["actions"]), data
  assert data["order"]["ok"] and data["donkey"], data
  print('ACTIONS',json.dumps(data))
  await page.wait_for_timeout(500)
  await page.screenshot(path='docs/evidence/art-00b/02-normal-built-network.jpg',type='jpeg',quality=88)
  # Put the purchased vehicle halfway through the actual mountain curve using
  # the debug hook, without altering the saved game or code.
  position="""() => {
    const c=__civ,s=c.sim,v=s.state.vehicles[0];
    if(v){v.pos={q:4,r:-2};v.nextPos={q:5,r:-2};v.edgeProgress=.3;v.facingDir=0;v.state='to_destination';}
    c.renderer.camera={x:176,y:-80,zoom:3.2};
    const a=s.getTile({q:4,r:-2}),b=s.getTile({q:5,r:-2});
    return {plan:c.renderer.tileArt.plan(a,s.state.tiles).template?.id,road:c.renderer.tileArt.plan(a,s.state.tiles).roadOverlays,continuity:c.renderer.tileArt.edgePath(a,b,0,s.state.tiles)};
  }"""
  pos=await page.evaluate(position)
  assert pos["plan"]=="mountain_horn" and pos["road"] and pos["continuity"],pos
  print('MOUNTAIN',json.dumps(pos)[:1000])
  await page.wait_for_timeout(300)
  await page.screenshot(path='docs/evidence/art-00b/03-close-mountain-donkey.jpg',type='jpeg',quality=88)
  await page.evaluate("window.__civ.renderer.camera={x:0,y:0,zoom:.45}")
  await page.wait_for_timeout(400)
  await page.screenshot(path='docs/evidence/art-00b/04-overview.jpg',type='jpeg',quality=88)
  perf=await page.evaluate("""async()=>{const r=__civ.renderer,orig=r.render.bind(r),dur=[];r.render=(...args)=>{const t=performance.now();orig(...args);dur.push(performance.now()-t);};const start=performance.now();let frames=0;await new Promise(done=>{function f(){frames++;if(performance.now()-start>=2200)done();else requestAnimationFrame(f);}requestAnimationFrame(f);});r.render=orig;const sorted=dur.slice().sort((a,b)=>a-b);return {fps:frames*1000/(performance.now()-start),medianMs:sorted[Math.floor(sorted.length/2)],p95Ms:sorted[Math.floor(sorted.length*.95)],frames,stats:r.stats};}""")
  print('PERF_ATLAS',json.dumps(perf))
  assert not errors, errors
  print('PAGE_ERRORS',errors)
  # Legacy comparison under same environment; same world seed and zoom.
  await page.goto('http://civ.test/?debug=1&art=legacy',wait_until='networkidle')
  await page.wait_for_function("window.__civ?.renderer?.stats?.art?.assetState==='legacy'")
  await page.evaluate("__civ.paused=true")
  await page.evaluate(setup)
  await page.evaluate(position)
  await page.evaluate("__civ.renderer.camera={x:0,y:0,zoom:.45}")
  await page.wait_for_timeout(400)
  old=await page.evaluate("""async()=>{const r=__civ.renderer,orig=r.render.bind(r),dur=[];r.render=(...args)=>{const t=performance.now();orig(...args);dur.push(performance.now()-t);};const start=performance.now();let frames=0;await new Promise(done=>{function f(){frames++;if(performance.now()-start>=2200)done();else requestAnimationFrame(f);}requestAnimationFrame(f);});r.render=orig;const sorted=dur.slice().sort((a,b)=>a-b);return {fps:frames*1000/(performance.now()-start),medianMs:sorted[Math.floor(sorted.length/2)],p95Ms:sorted[Math.floor(sorted.length*.95)],frames,stats:r.stats};}""")
  print('PERF_LEGACY',json.dumps(old))
  assert not errors, errors
  await browser.close()
asyncio.run(run())
