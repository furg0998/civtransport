/** Production WorldCanvasRenderer with native Canvas2D and actual atlases.
 * npm run build; CANVAS_MODULE=/path/to/@napi-rs/canvas node artwork/00b/canvas_smoke_large_maps.mjs
 * No browser DOM, GPU or device performance claim. */
import assert from 'node:assert/strict';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const {createCanvas,Image}=createRequire(import.meta.url)(process.env.CANVAS_MODULE||'@napi-rs/canvas');
const out=resolve(process.env.CIV_GAME_SESSION_OUT||'docs/evidence/stage-08-game-session');
const dir=resolve('packages/web/src/renderer'),bundle=resolve(dir,'.game-session-renderer-evidence.mjs');
const W=1440,H=900;
const makeCanvas=(w,h)=>{const c=createCanvas(w,h);c.getBoundingClientRect=()=>({width:c.width,height:c.height,left:0,top:0});return c;};
globalThis.window={devicePixelRatio:1,location:{search:''}};
globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return makeCanvas(1,1);}};
globalThis.Image=class FileImage extends Image{set src(value){super.src=readFileSync(fileURLToPath(value));}};
const overlay={hoveredHex:null,selectedHex:null,selectedVehicleId:null,roadDraft:null,roadBlockedReason:null,routePreview:null,orderOriginHex:null,orderMode:'none'};
try {
  await mkdir(out,{recursive:true});
  await build({stdin:{contents:`
    export { WorldCanvasRenderer } from './canvasRenderer.ts';
    export { hexToWorld } from './geometry.ts';
    export { GameSimulation, hexKey, hexDistance } from '@civtransport/sim';
  `,resolveDir:dir,sourcefile:'game-session-evidence.ts',loader:'ts'},outfile:bundle,bundle:true,format:'esm',platform:'node'});
  const {WorldCanvasRenderer,hexToWorld,GameSimulation,hexKey,hexDistance}=await import(pathToFileURL(bundle));
  const benchmark=async(radius)=>{
    const started=performance.now();
    const s=new GameSimulation(42,radius);
    const generationMs=performance.now()-started;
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
    while(performance.now()-start<(radius===90?10000:3000)){
      const t=performance.now(),dt=Math.min(.1,(t-previous)/1000);previous=t;
      s.step(dt);render.render((t-start)/1000,dt,overlay);
      samples.push(performance.now()-t);if(render.stats.art.terrainCache==='hit')hit++;frames++;
      // Pace to the target 30 FPS rather than saturating the native allocator.
      // Measured frame cost excludes the wait, both scenarios have comparable sim time.
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,1000/30-(performance.now()-t))));
    }
    samples.sort((a,b)=>a-b);
    const result={radius,generationMs,tiles:s.state.tiles.size,known:Object.keys(s.state.discovered).length,active:s.state.vehicles.length,frames,simulationSeconds:s.state.elapsedSeconds,
      meanMs:samples.reduce((a,b)=>a+b,0)/samples.length,p95Ms:samples[Math.ceil(samples.length*.95)-1],cacheHits:hit};
    const saveStarted=performance.now(),snapshot=s.snapshot(),snapshotMs=performance.now()-saveStarted;
    const saveBytes=Buffer.byteLength(JSON.stringify(snapshot));const restoreStarted=performance.now();
    const restored=GameSimulation.fromSnapshot(snapshot);const restoreMs=performance.now()-restoreStarted;
    assert.deepEqual(restored.snapshot(),snapshot);
    Object.assign(result,{snapshotMs,saveBytes,restoreMs});
    if(radius===90)await writeFile(resolve(out,'huge-overview.jpg'),c.toBuffer('image/jpeg',85));
    if(radius===90){const edge=hexToWorld(89,0,0);render.camera={...edge,zoom:.62};render.render(0,0,overlay);await writeFile(resolve(out,'huge-map-edge.jpg'),c.toBuffer('image/jpeg',85));}
    return result;
  };
  const benchmarks=[];for(const radius of [15,30,60,90]){const result=await benchmark(radius);benchmarks.push(result);console.log(result);}
  await writeFile(resolve(out,'large-map-benchmark.json'),JSON.stringify({seed:42,viewport:[W,H],dpr:1,backend:'production renderer + native Canvas2D (not browser)',benchmarks},null,2)+'\n');
}finally{await rm(bundle,{force:true});}
