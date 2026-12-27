"""Prompt 01 runtime evidence from the built app (not a mock).
Run npm run build, then CHROMIUM_PATH=/usr/bin/chromium python artwork/00b/browser_smoke_stage01.py.
Uses normal simulation road construction and transport orders; the debug hook
only pauses, funds, steps and frames the deterministic seed-42 test map.
"""
import asyncio
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright

OUT=Path(os.environ.get('CIV_STAGE01_BROWSER_OUT', 'docs/evidence/stage-01'))
DIST=Path('packages/web/dist')
SETUP="""() => {
  const c=__civ,s=c.sim;
  c.paused=true;s.state.playerMoney=100000;
  const ds=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
  const nb=(t,d)=>({q:t.q+ds[d][0],r:t.r+ds[d][1]});
  const path=[[0,0],[1,0],[2,-1],[3,-2],[4,-2],[5,-2],[5,-1],[6,-1],[7,-1],[8,-1]].map(([q,r])=>({q,r}));
  const actions=path.slice(1).map((b,i)=>s.connectHexes(path[i],b));
  if(!actions.every(a=>a.ok))throw Error(JSON.stringify(actions));
  const station=s.buildStation({q:8,r:-1}),buy=s.buyVehicle('donkey',{q:3,r:-2});
  const order=buy.vehicle&&s.assignOrder(buy.vehicle.id,{origin:{q:3,r:-2},destination:{q:8,r:-1},cargo:'stone',repeat:false});
  if(!(station.ok&&buy.ok&&order.ok))throw Error(JSON.stringify({station,buy,order}));
  const mountain=s.getTile({q:4,r:-2});
  const cases=[{name:'mountain',q:mountain.q,r:mountain.r,dirs:[0,3],terrain:mountain.terrain}];
  const configs=[
    ['plains','plains',[0,3]],['forest','forest',[0,3]],['hills','hills',[0,3]],
    ['three-way','plains',[0,2,4]],['six-way','plains',[0,1,2,3,4,5]],
  ];
  const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
  for(const [name,terrain,dirs] of configs){
    const candidates=[...s.state.tiles.values()].filter(t=>t.terrain===terrain&&t.roadMask===0&&t.building==='none'&&
      cases.every(x=>distance(t,x)>=4)&&path.every(x=>distance(t,x)>=3)&&
      dirs.every(d=>{const n=s.getTile(nb(t,d));return n&&n.roadMask===0&&n.building==='none'&&
        n.terrain!=='mountain'&&n.terrain!=='river'&&s.canBuildRoadSegment(t,n,'trail').ok;}));
    candidates.sort((a,b)=>distance(a,{q:0,r:0})-distance(b,{q:0,r:0}));
    const t=candidates[0];if(!t)throw Error('No candidate '+name);
    const results=dirs.map(d=>s.connectHexes(t,nb(t,d),false,'trail'));
    if(!results.every(a=>a.ok))throw Error(JSON.stringify({name,results}));
    cases.push({name,q:t.q,r:t.r,dirs,terrain,mask:t.roadMask,elevation:t.elevation});
  }
  return {cases,vehicle:buy.vehicle.id,route:path,station,actions};
}"""
FRAME="""({q,r,zoom})=>{
  const c=__civ,t=c.sim.getTile({q,r});
  c.renderer.camera={x:30*Math.sqrt(3)*(q+r/2),y:30*1.5*r*.78-t.elevation*9*30/52,zoom};
  c.renderer.render(1,0,c.buildOverlayState());
  return {art:c.renderer.stats.art,center:c.renderer.camera};
}"""
ADVANCE="""({seconds})=>{
  const c=__civ,s=c.sim,v=s.state.vehicles[0],r=c.renderer;
  for(let i=0;i<Math.round(seconds/.05)&&v.tripsCompleted===0;i++)s.step(.05);
  r.render(1,0,c.buildOverlayState());
  const ta=s.getTile(v.pos),tb=v.nextPos?s.getTile(v.nextPos):null;
  const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
  const dir=tb?dirs.findIndex(d=>d[0]===tb.q-ta.q&&d[1]===tb.r-ta.r):-1;
  const expected=r.tileArt.sample(ta,tb,dir,v.edgeProgress,s.state.tiles),actual=r.vehicleScreenPositions.get(v.id);
  return {pos:v.pos,next:v.nextPos,progress:v.edgeProgress,terrain:ta.terrain,elevation:ta.elevation,nextElevation:tb?.elevation,
    expected,actual,error:Math.hypot(expected.x-actual.x,expected.y-actual.y),cargo:v.cargoAmount,trips:v.tripsCompleted};
}"""

async def run():
    OUT.mkdir(parents=True,exist_ok=True)
    assert (DIST/'index.html').is_file(), 'Run npm run build first'
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,
                  args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
        page=await browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        async def asset(route):
            f=DIST/(urlparse(route.request.url).path.lstrip('/') or 'index.html')
            if f.is_file():await route.fulfill(status=200,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream',body=f.read_bytes())
            else:await route.fulfill(status=404,body='')
        await page.route('http://civ.test/**',asset)
        logs={}
        for mode,suffix,expected in [('native','','ready'),('fallback','&art=legacy','legacy')]:
            await page.goto('http://civ.test/?debug=1&discovery=all'+suffix,wait_until='networkidle')
            await page.wait_for_function(f"__civ?.renderer?.stats?.art?.assetState==='{expected}'")
            if mode=='native': await page.wait_for_function("__civ.renderer.stats.art.transportState==='ready' && __civ.renderer.stats.art.buildingState==='ready'")
            data=await page.evaluate(SETUP)
            # Determine the actual game canvas centre, then capture a close crop
            # of the real app, keeping an unaltered screenshot.
            canvas=page.locator('canvas').first
            box=await canvas.bounding_box()
            cx,cy=box['x']+box['width']/2,box['y']+box['height']/2
            clip={'x':cx-270,'y':cy-180,'width':540,'height':360}
            for case in data['cases']:
                stats=await page.evaluate(FRAME,{**case,'zoom':4})
                assert stats['art']['assetState']==expected,stats
                if mode=='native':assert stats['art']['legacyTiles']==0,stats
                if mode=='native' or case['name'] in ('plains','hills','six-way','mountain'):
                    await page.screenshot(path=str(OUT/f"{mode}-{case['name']}.jpg"),type='jpeg',quality=85,clip=clip)
            # Use the same route and clock for both render modes. Capture
            # samples along the genuine loaded trip; verify the renderer
            # actually places the donkey on the shared path at each sample.
            await page.evaluate(FRAME,{'q':4,'r':-2,'zoom':3.2})
            trace=[]
            for i in range(250):
                v=await page.evaluate(ADVANCE,{'seconds':.25})
                assert v['error']<1e-8,v
                trace.append(v)
                if v['trips']:break
            assert trace[-1]['trips']==1,trace[-1]
            assert any(v['terrain']=='mountain' and v['cargo']>0 for v in trace)
            assert any(v['nextElevation'] is not None and v['elevation']!=v['nextElevation'] for v in trace)
            logs[mode]={'cases':data['cases'],'samples':len(trace),'maxError':max(v['error'] for v in trace),'trips':trace[-1]['trips'],'trace':trace}
            print(mode,json.dumps({k:v for k,v in logs[mode].items() if k!='trace'}),flush=True)
            # Replay a second fresh genuine trip for the requested frame sequence.
            if mode=='native':
                await page.reload(wait_until='networkidle')
                await page.wait_for_function("__civ?.renderer?.stats?.art?.transportState==='ready' && __civ.renderer.stats.art.assetState==='ready'")
                await page.evaluate(SETUP)
                await page.evaluate(FRAME,{'q':4,'r':-2,'zoom':3.2})
                frames=0
                for i in range(250):
                    v=await page.evaluate(ADVANCE,{'seconds':.25})
                    if v['pos']=={'q':4,'r':-2} and (frames==0 or v['progress']>=frames*.17):
                        await page.screenshot(path=str(OUT/f'route-frame-{frames+1:02d}.jpg'),type='jpeg',quality=85,clip=clip)
                        frames+=1
                    if frames>=5 or v['trips']:break
                assert frames>=4,frames
        assert not errors,errors
        (OUT/'runtime-trace.json').write_text(json.dumps(logs,indent=2))
        await browser.close()
        print('PAGE_ERRORS',errors,flush=True)

asyncio.run(run())
