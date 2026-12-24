"""Run from repository root after npm run build.
Requires Python Playwright + Chromium (optional CHROMIUM_PATH override).
All assets are served from the built local bundle by Playwright's router.
"""
import asyncio
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright

OUT=Path('docs/evidence/art-00b-v3')
SETUP="""() => {
  const c=__civ,s=c.sim;
  c.paused=true;
  s.state.playerMoney=100000;
  const path=[[0,0],[1,0],[2,-1],[3,-2],[4,-2],[5,-2],[5,-1],[6,-1],[7,-1],[8,-1]].map(([q,r])=>({q,r}));
  const actions=[];
  for(let i=1;i<path.length;i++)actions.push(s.connectHexes(path[i-1],path[i]));
  const farm=[[0,0],[-1,0],[-2,1],[-3,1]].map(([q,r])=>({q,r}));
  for(let i=1;i<farm.length;i++)actions.push(s.connectHexes(farm[i-1],farm[i],false,'trail'));
  const money=s.state.playerMoney;
  const blocked=s.connectHexes({q:4,r:-2},{q:4,r:-1},false,'trail');
  const cliff=s.canBuildRoadSegment({q:4,r:-2},{q:4,r:-3},'trail');
  const unchanged=money===s.state.playerMoney;
  const station=s.buildStation({q:8,r:-1});
  const donkey=s.buyVehicle('donkey',{q:3,r:-2});
  const order=donkey.vehicle?s.assignOrder(donkey.vehicle.id,{origin:{q:3,r:-2},destination:{q:8,r:-1},cargo:'stone',repeat:false}):null;
  const v=donkey.vehicle;
  let steps=0;
  // Advance actual simulation, not a debug teleport, until donkey crosses
  // the authored pass. Benchmark both renderers at the identical state.
  if(v&&order?.ok)for(;steps<600;steps++){
    if(v.pos.q===4&&v.pos.r===-2&&v.nextPos?.q===5&&v.edgeProgress>.28)break;
    s.step(.25);
  }
  c.renderer.camera={x:176,y:-80,zoom:3.2};
  return {actions,blocked,cliff,unchanged,station,order,vehicle:v&&{pos:v.pos,next:v.nextPos,progress:v.edgeProgress,cargo:v.cargoAmount},steps};
}"""
PERF="""async()=>{
  const r=__civ.renderer,orig=r.render.bind(r),dur=[];
  r.render=(...args)=>{const t=performance.now();orig(...args);dur.push(performance.now()-t);};
  const start=performance.now();let frames=0;
  await new Promise(done=>{function f(){frames++;if(performance.now()-start>=2500)done();else requestAnimationFrame(f);}requestAnimationFrame(f);});
  r.render=orig;const sorted=dur.slice().sort((a,b)=>a-b);
  return {fps:frames*1000/(performance.now()-start),medianMs:sorted[Math.floor(sorted.length/2)],p95Ms:sorted[Math.floor(sorted.length*.95)],frames,stats:r.stats};
}"""

async def run():
    OUT.mkdir(parents=True,exist_ok=True)
    dist=Path('packages/web/dist')
    assert (dist/'index.html').is_file(), 'Run npm run build first'
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,
            args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
        page=await browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        async def local_asset(route):
            name=urlparse(route.request.url).path.lstrip('/') or 'index.html'
            f=dist/name
            if f.is_file():
                await route.fulfill(status=200,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream',body=f.read_bytes())
            else:await route.fulfill(status=404,body='')
        await page.route('http://civ.test/**',local_asset)
        for mode,suffix,state in [('cached','','ready'),('direct','&terrainCache=off','ready'),('legacy','&art=legacy','legacy')]:
            await page.goto('http://civ.test/?debug=1'+suffix,wait_until='networkidle')
            await page.wait_for_function(f"__civ?.renderer?.stats?.art?.assetState==='{state}'")
            data=await page.evaluate(SETUP)
            assert all(a['ok'] for a in data['actions']),data
            assert data['station']['ok'] and data['order']['ok'] and data['unchanged'],data
            assert not data['cliff']['ok'] and not data['blocked']['ok'],data
            assert data['vehicle']['pos']=={'q':4,'r':-2} and data['vehicle']['next']=={'q':5,'r':-2} and data['vehicle']['cargo']>0,data
            print('SETUP',mode,json.dumps(data),flush=True)
            if mode=='cached':
                await page.wait_for_timeout(300)
                await page.screenshot(path=str(OUT/'01-mountain-delivery.jpg'),type='jpeg',quality=85)
                # UI's inspect menu and build preview show actual terrain access.
                await page.evaluate("""()=>{const c=__civ;c.selectedHex={q:4,r:-2};c.mode='inspect';c.refreshUI()}""")
                await page.wait_for_selector('.tile-menu')
                menu=await page.locator('.tile-menu').inner_text()
                assert 'Mountain passes' in menu and 'Available edges' in menu,menu
                await page.locator('[data-ctx="build_road"]').click()
                await page.locator('[data-road-surface="trail"]').click()
                await page.evaluate("""()=>{__civ.hoveredHex={q:4,r:-1}}""")
                preview=await page.evaluate("""()=>__civ.buildOverlayState().roadBlockedReason""")
                assert preview and 'mountain pass' in preview,preview
                await page.wait_for_timeout(200)
                await page.screenshot(path=str(OUT/'02-blocked-mountain-junction.jpg'),type='jpeg',quality=85)
                await page.evaluate("""()=>{const c=__civ;c.mode='inspect';c.selectedHex=null;c.roadAnchorHex=null;c.hoveredHex=null;c.refreshUI();c.renderer.camera={x:0,y:0,zoom:1.3}}""")
                await page.wait_for_timeout(300)
                await page.screenshot(path=str(OUT/'03-normal-landforms.jpg'),type='jpeg',quality=85)
            await page.evaluate("__civ.renderer.camera={x:0,y:0,zoom:.45}")
            await page.wait_for_timeout(500)
            if mode=='cached':
                await page.screenshot(path=str(OUT/'04-overview.jpg'),type='jpeg',quality=85)
            perf=await page.evaluate(PERF)
            assert perf['stats']['visibleTiles']==721,perf
            if mode!='legacy':
                assert perf['stats']['art']['atlasTiles']==721 and perf['stats']['art']['legacyTiles']==0,perf
            assert perf['stats']['art']['terrainCache']==('hit' if mode=='cached' else 'off'),perf
            print('PERF',mode,json.dumps(perf),flush=True)
            if mode=='cached':
                result=await page.evaluate("""()=>{
                  const c=__civ,s=c.sim,r=c.renderer;
                  const redraw=()=>{r.render(1,0,c.buildOverlayState());return r.stats.art.terrainCache};
                  const hit=redraw();
                  r.camera.x+=15;const pan=redraw();r.camera.x-=15;
                  const build=s.connectHexes({q:0,r:0},{q:0,r:1},false,'trail');
                  const onBuild=redraw(),afterBuild=redraw();
                  const upgrade=s.upgradeRoad({q:0,r:1},'dirt'),onUpgrade=redraw(),afterUpgrade=redraw();
                  const v=s.state.vehicles[0];
                  for(let i=0;i<600&&v.tripsCompleted===0;i++)s.step(.25);
                  return {hit,pan,build,onBuild,afterBuild,upgrade,onUpgrade,afterUpgrade,trips:v.tripsCompleted,stone:s.getTile({q:8,r:-1}).stockpile.stone};
                }""")
                assert result['hit']==result['pan']==result['afterBuild']==result['afterUpgrade']=='hit',result
                assert result['build']['ok'] and result['upgrade']['ok'] and result['onBuild']==result['onUpgrade']=='rebuild',result
                assert result['trips']>=1 and result['stone']>0,result
                print('CACHE_AND_DELIVERY',json.dumps(result),flush=True)
                fleet=await page.evaluate("""()=>{
                  const c=__civ,s=c.sim;
                  const actions=[];
                  for(let i=0;i<14;i++){
                    const bought=s.buyVehicle('donkey',{q:0,r:0});
                    if(!bought.ok){actions.push(bought);continue;}
                    actions.push(s.assignOrder(bought.vehicle.id,{origin:i%2?{q:3,r:-2}:{q:-3,r:1},destination:{q:0,r:0},cargo:i%2?'stone':'food',repeat:true}));
                  }
                  c.paused=false;c.speed=1;
                  return {actions,count:s.state.vehicles.length};
                }""")
                assert fleet['count']==15 and all(a['ok'] for a in fleet['actions']),fleet
                await page.wait_for_timeout(500)
                active=await page.evaluate(PERF)
                assert active['stats']['art']['tinyDonkeys']==15 and active['stats']['art']['terrainCache']=='hit',active
                print('PERF_ACTIVE_FLEET',json.dumps(active),flush=True)
        assert not errors,errors
        print('PAGE_ERRORS',errors,flush=True)
        await browser.close()

asyncio.run(run())
