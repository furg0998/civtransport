/** Production WorldCanvasRenderer with native Canvas2D and actual atlases.
 * npm run build; CANVAS_MODULE=/path/to/@napi-rs/canvas node artwork/00b/canvas_smoke_stage08a.mjs
 * No browser DOM, GPU or device performance claim. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const {createCanvas,Image}=createRequire(import.meta.url)(process.env.CANVAS_MODULE||'@napi-rs/canvas');
const out=resolve(process.env.CIV_STAGE08A_OUT||'docs/evidence/stage-08a');
const dir=resolve('packages/web/src/renderer'),bundle=resolve(dir,'.stage08a-renderer-evidence.mjs');
const W=1440,H=900;
const makeCanvas=(w,h)=>{const c=createCanvas(w,h);c.getBoundingClientRect=()=>({width:c.width,height:c.height,left:0,top:0});return c;};
globalThis.window={devicePixelRatio:1,location:{search:''}};
globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return makeCanvas(1,1);}};
globalThis.Image=class FileImage extends Image{set src(value){super.src=readFileSync(fileURLToPath(value));}};
const overlay={hoveredHex:null,selectedHex:null,selectedVehicleId:null,roadDraft:null,roadBlockedReason:null,routePreview:null,orderOriginHex:null,orderMode:'none'};
const hash=canvas=>createHash('sha256').update(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data).digest('hex');

try {
  await mkdir(out,{recursive:true});
  await build({stdin:{contents:`
    export { WorldCanvasRenderer } from './canvasRenderer.ts';
    export { hexToWorld } from './geometry.ts';
    export { GameSimulation, hexKey, hexDistance } from '@civtransport/sim';
  `,resolveDir:dir,sourcefile:'stage08a-evidence.ts',loader:'ts'},outfile:bundle,bundle:true,format:'esm',platform:'node'});
  const {WorldCanvasRenderer,hexToWorld,GameSimulation,hexKey,hexDistance}=await import(pathToFileURL(bundle));
  const sim=new GameSimulation(42),canvas=makeCanvas(W,H),r=new WorldCanvasRenderer(canvas,sim);
  r.resize();
  for(let i=0;i<100&&!(r.tileArt.ready&&r.transportArt.ready&&r.buildingArt.ready);i++)await new Promise(r=>setTimeout(r,30));
  assert(r.tileArt.ready&&r.transportArt.ready&&r.buildingArt.ready,'Production atlases must load');
  const save=async(name,zoom)=>{
    r.camera={x:0,y:0,zoom};r.render(0,0,overlay);
    await writeFile(resolve(out,name+'.jpg'),canvas.toBuffer('image/jpeg',88));
    return {name,zoom,known:Object.keys(sim.state.discovered).length,cache:r.stats.art.terrainCache,hash:hash(canvas)};
  };
  const before=[await save('01-start-normal',1.3),await save('02-start-overview',.62)];
  r.render(0,0,overlay);
  const stableHash=hash(canvas),cacheBefore=r.stats.art.terrainCache;
  assert.equal(cacheBefore,'hit');
  // Hidden terrain, industry, city, unit, and event must not affect the
  // rendered frame, even if the hidden tile is radically altered.
  const hidden={q:6,r:0},tile=sim.getTile(hidden);
  assert(!sim.isDiscovered(hidden));assert(tile);
  const original=structuredClone(tile);
  tile.terrain='mountain';tile.elevation=3;tile.decorSeed=999;tile.building='quarry';tile.stockpile.stone=110;
  // No hidden vehicle may be picked even with the fleet supplied in model state.
  sim.state.playerMoney=10000;
  const v=sim.buyVehicle('donkey',{q:0,r:0}).vehicle;
  assert(v);v.pos={...hidden};
  sim.state.cities.push({...structuredClone(sim.state.cities[0]),id:'hidden-city',name:'HIDDEN CITY',center:{...hidden},tiles:[hidden]});
  sim.state.recentEvents.push({id:999,timeSeconds:0,kind:'settlement',coord:hidden,text:'HIDDEN CITY',hiddenAtEmission:true});
  r.render(0,0,overlay);
  const mutatedHash=hash(canvas);
  assert.equal(mutatedHash,stableHash,'Hidden state changed pixels');
  const p=hexToWorld(hidden.q,hidden.r,0),screen=r.worldToScreen(p.x,p.y);
  assert.equal(r.pickHexAtScreen(screen.x,screen.y),null);
  assert(r.isFogAtScreen(screen.x,screen.y));
  assert.equal(r.pickVehicleAtScreen(screen.x,screen.y,true),null);
  assert(!r.vehicleScreenPositions.has(v.id));
  // Restore actual world, reveal a frontier and ensure the same tile becomes
  // pickable, static terrain cache rebuilds on next overview, and photos show actual art.
  Object.assign(tile,original);
  sim.state.cities.pop();sim.state.vehicles.pop();
  const funds=sim.state.playerMoney,previous=Object.keys(sim.state.discovered).length;
  const added=sim.revealFromObservation(hidden,1);
  assert(added.includes(hexKey(hidden)));
  assert.equal(sim.state.playerMoney,funds);
  const revealed=await save('03-revealed-overview',.62);
  assert.equal(revealed.cache,'rebuild');
  r.render(0,0,overlay);assert.equal(r.stats.art.terrainCache,'hit');
  const revealedPoint=hexToWorld(tile.q,tile.r,tile.elevation),screen2=r.worldToScreen(revealedPoint.x,revealedPoint.y);
  assert.deepEqual(r.pickHexAtScreen(screen2.x,screen2.y),hidden);
  const normal=await save('04-revealed-normal',1.3);
  // Performance comparison with equivalent funded, repeating 25-vehicle
  // fixture on normal fog and explicit full reveal, at the 00b dimensions.
  const benchmark=async(full)=>{
    const s=new GameSimulation(42,undefined,full?{discovery:'all'}:{});
    s.state.playerMoney=1e6;
    const path=[{q:0,r:0},{q:-1,r:0},{q:-2,r:1},{q:-3,r:1}];
    const quote=s.previewRoadRoute(path,'dirt');assert(quote.ok,quote.reason);
    assert(s.buildRoadRoute(path,'dirt',quote.cost).ok);
    for(let i=0;i<25;i++){const v=s.buyVehicle('donkey',path[0]).vehicle;assert(v);
      assert(s.assignOrder(v.id,{origin:path.at(-1),destination:path[0],cargo:'food',repeat:true}).ok);}
    const c=makeCanvas(W,H),render=new WorldCanvasRenderer(c,s);render.resize();render.camera={x:0,y:0,zoom:.62};
    for(let i=0;i<100&&!(render.tileArt.ready&&render.transportArt.ready&&render.buildingArt.ready);i++)await new Promise(r=>setTimeout(r,30));
    assert(render.tileArt.ready&&render.transportArt.ready&&render.buildingArt.ready);
    for(let i=0;i<15;i++){s.step(.0167);render.render(i*.0167,.0167,overlay);}
    const samples=[],start=performance.now();let hit=0,frames=0,previous=start;
    while(performance.now()-start<10000){
      const t=performance.now(),dt=Math.min(.1,(t-previous)/1000);previous=t;
      s.step(dt);render.render((t-start)/1000,dt,overlay);
      samples.push(performance.now()-t);if(render.stats.art.terrainCache==='hit')hit++;frames++;
      // Pace to the target 30 FPS rather than saturating the native allocator.
      // Measured frame cost excludes the wait, both scenarios have comparable sim time.
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,1000/30-(performance.now()-t))));
    }
    samples.sort((a,b)=>a-b);
    const result={fullReveal:full,tiles:s.state.tiles.size,known:Object.keys(s.state.discovered).length,active:s.state.vehicles.length,frames,simulationSeconds:s.state.elapsedSeconds,
      meanMs:samples.reduce((a,b)=>a+b,0)/samples.length,p95Ms:samples[Math.ceil(samples.length*.95)-1],cacheHits:hit};
    if(!full)await writeFile(resolve(out,'05-25-transports.jpg'),c.toBuffer('image/jpeg',85));
    return result;
  };
  const benchmarks=[await benchmark(false),await benchmark(true)];
  const trace={seed:42,viewport:[W,H],dpr:1,backend:'production renderer + native Canvas2D (not browser)',initial:before,
    invariant:{hidden:hexKey(hidden),stableHash,mutatedHash,hiddenPick:null,hiddenFleetPick:null},reveal:{previous,added,count:Object.keys(sim.state.discovered).length,cacheAfterReveal:revealed.cache,cacheSubsequent:'hit',revealedPick:hidden},
    images:[revealed,normal],benchmarks};
  await writeFile(resolve(out,'discovery-trace.json'),JSON.stringify(trace,null,2)+'\n');
  console.log(JSON.stringify(trace,null,2));
}finally{await rm(bundle,{force:true});}
