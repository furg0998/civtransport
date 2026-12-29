"""Controlled Huge-world browser diagnostic (not a hardware certification).
Start local Vite and run with CHROMIUM_PATH and CIV_SAVE_TEST_URL as in browser-save-smoke.py.
The benchmark uses actual GameSession/Canvas/IndexedDB and deliberately seeded cash for fleet setup."""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
URL=os.environ.get('CIV_SAVE_TEST_URL','http://127.0.0.1:5173/')
OUT=Path('docs/evidence/stage-11.08');OUT.mkdir(exist_ok=True)
MODE=os.environ.get('CIV_QA_MODE','peaceful');SKIP_AUTO=os.environ.get('CIV_QA_SKIP_AUTOSAVE')=='1'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
    page=b.new_page(viewport={'width':1440,'height':900})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(URL);expect(page.get_by_text('No saved games yet.')).to_be_visible()
    page.evaluate("""async()=>{const {GameSession}=await import('/src/ui/gameSession.ts');const old=GameSession.prototype.launch;GameSession.prototype.launch=function(...args){window.qaSession=this;return old.apply(this,args);};}""")
    page.locator('#game-name').fill('Huge performance fixture')
    page.locator('input[name=radius][value="90"]').evaluate('(el)=>el.click()')
    page.locator('#world-seed').fill('42')
    page.locator('input[name=mode][value='+MODE+']').evaluate('(el)=>el.click()')
    page.locator('[data-start]').click();expect(page.locator('#game-canvas')).to_be_visible(timeout=60000)
    print('huge created',flush=True)
    setup=page.evaluate("""async()=>{
      const qa=window.qaSession,sim=qa.sim,s=sim.state,center=s.cities[0].center;
      const {createSavedGame,restoreSavedGame}=await import('/src/ui/gameSave.ts');
      qa.controller.paused=true;s.playerMoney=500000;
      const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]],key=p=>p.q+','+p.r;
      sim.revealFromObservation(center,25);
      // Search road-buildable paths with the actual quote/route rules.
      const queue=[[center]],seen=new Set([key(center)]);let route=null;
      for(let i=0;i<queue.length&&i<1000;i++){
        const path=queue[i],end=path.at(-1),tile=s.tiles.get(key(end));
        if(path.length>2&&tile?.productionRate.food>0&&sim.previewRoadRoute(path,'dirt').ok){route=path;break;}
        if(path.length>=12)continue;
        for(const [dq,dr] of dirs){
          const pos={q:end.q+dq,r:end.r+dr},k=key(pos),t=s.tiles.get(k);
          if(!t||seen.has(k)||t.water?.kind==='sea'||t.water?.kind==='lake'||t.terrain==='mountain')continue;
          const next=[...path,pos];if(!sim.previewRoadRoute(next,'dirt').valid)continue;seen.add(k);queue.push(next);
        }
      }
      if(!route)throw Error('no viable food route');
      for(let i=1;i<route.length;i++)if(!sim.connectHexes(route[i-1],route[i],false,'dirt').ok)throw Error('road construction failed');
      for(let i=0;i<12;i++){
        const r=sim.buyVehicle('donkey',center);
        if(!r.ok||!sim.assignOrder(r.vehicle.id,{origin:route.at(-1),destination:center,cargo:'food',repeat:true}).ok)throw Error('fleet order failed');
      }
      sim.simulateMonths(24,1);
      qa.controller.renderer.camera.zoom=.45;qa.controller.paused=false;qa.controller.speed=1;
      const original=createSavedGame(sim,qa.controller.saveView());window.qaOriginal=original;
      // Prepare a stable committed starting point for the two matched windows.
      const m=await qa.store.save(qa.active.id,qa.active.revision,original);
      const restored=restoreSavedGame(original);qa.launch(restored.sim,restored.view,m,m.name);
      return {mode:s.mode,radius:s.radius,tiles:s.tiles.size,months:s.monthIndex,fleet:s.vehicles.length,orders:s.vehicles.filter(v=>v.order).length,cities:s.cities.length,deliveries:s.metrics.totalDeliveries,discovered:Object.keys(s.discovered).length};
    }""")
    print(json.dumps(setup),flush=True)
    measure="""async save=>{
      const qa=window.qaSession,{restoreSavedGame}=await import('/src/ui/gameSave.ts');
      const row=await qa.store.read(qa.active.id),restored=restoreSavedGame(window.qaOriginal);
      qa.launch(restored.sim,restored.view,row.metadata,row.metadata.name);
      // Exclude controller construction and texture decode from frame window.
      await new Promise(r=>setTimeout(r,1000));
      const before=performance.now(),frames=[],metrics={};
      let prev=before,flight=null;
      await new Promise(resolve=>{function frame(t){
        frames.push(t-prev);prev=t;
        if(save&&t-before>=5000&&!flight){
          const capture=qa.sim.snapshot.bind(qa.sim);
          qa.sim.snapshot=()=>{const at=performance.now(),v=capture();metrics.snapshotMs=performance.now()-at;return v;};
          const original=qa.store.save.bind(qa.store);qa.store.save=async(...args)=>{const at=performance.now();try{return await original(...args);}finally{metrics.thumbnailAndTransactionMs=performance.now()-at;}};
          const at=performance.now();flight=qa.scheduler.request(true).then(()=>metrics.totalSaveMs=performance.now()-at);
        }
        if(t-before<11000)requestAnimationFrame(frame);else resolve();
      }requestAnimationFrame(frame);});
      if(flight)await flight;
      const total=frames.reduce((a,b)=>a+b,0),sorted=[...frames].sort((a,b)=>a-b);
      return {fps:1000*frames.length/total,frames:frames.length,durationMs:total,p95Ms:sorted[Math.floor(.95*sorted.length)],maxMs:sorted.at(-1),...metrics};
    }"""
    baseline=page.evaluate(measure,False);print('baseline',baseline,flush=True)
    saving=page.evaluate(measure,True);print('saving',saving,flush=True)
    data=page.evaluate("""async()=>{
      const qa=window.qaSession,{createSavedGame}=await import('/src/ui/gameSave.ts'),{renderSaveThumbnail}=await import('/src/ui/saveThumbnail.ts'),{encodeSavePayload}=await import('/src/ui/saveCodec.ts');
      const game=createSavedGame(qa.sim,qa.controller.saveView());
      let at=performance.now();const thumbnail=renderSaveThumbnail(game),thumbnailMs=performance.now()-at;
      at=performance.now();const encoded=new Blob([encodeSavePayload(game)]),encodeMs=performance.now()-at;
      const m=qa.active,backups=await qa.store.listRevisions(m.id);
      const estimate=await navigator.storage.estimate();
      return {thumbnailMs,thumbnailBytes:thumbnail?.size??0,encodeMs,portablePayloadBytes:encoded.size,revision:m.revision,backupCount:backups.length,originBytes:estimate.usage};
    }""")
    # Real scheduler: let the running visible game continue after the manual
    # save until its next ordinary 60-second wall-clock autosave.
    before=data['revision']
    if not SKIP_AUTO:page.wait_for_function('window.qaSession.active.revision>'+str(before),timeout=90000)
    auto=page.evaluate("""async()=>{const qa=window.qaSession;return {revision:qa.active.revision,backups:(await qa.store.listRevisions(qa.active.id)).length,status:qa.saveStatus};}""")
    page.screenshot(path=OUT/('08-huge-autosave.jpg' if MODE=='peaceful' else '09-huge-conflict.jpg'),type='jpeg',quality=72)
    result={'environment':'headless Chromium / Linux container 1440x900 DPR1; controlled fixture, CPU contention possible','setup':setup,'matchedNoSave':baseline,'matchedManualSave':saving,'payload':data,'nativeAutosave':auto if not SKIP_AUTO else 'not run','pageErrors':errors}
    assert (SKIP_AUTO or auto['revision']>before) and not errors,result
    (OUT/('performance-results.json' if MODE=='peaceful' else 'performance-conflict-results.json')).write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result,indent=2))
    b.close()
