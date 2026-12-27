/** Actual production renderer/native Canvas2D. Not browser/mobile/GPU evidence. */
import assert from 'node:assert/strict';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const {createCanvas,Image}=createRequire(import.meta.url)(process.env.CANVAS_MODULE||'@napi-rs/canvas');
const out=resolve(process.env.CIV_STAGE08_OUT??'docs/evidence/stage-08d'),dir=resolve('packages/web/src/renderer'),bundle=resolve(dir,'.stage08-evidence.mjs');
const W=1440,H=900,canvas=(w,h)=>{const c=createCanvas(w,h);c.getBoundingClientRect=()=>({width:c.width,height:c.height,left:0,top:0});return c;};
globalThis.window={devicePixelRatio:1,location:{search:''}};globalThis.document={createElement:()=>canvas(1,1)};
globalThis.Image=class FileImage extends Image{set src(value){super.src=readFileSync(fileURLToPath(value));}};
const overlay={hoveredHex:null,selectedHex:null,selectedVehicleId:null,roadDraft:null,roadBlockedReason:null,routePreview:null,orderOriginHex:null,orderMode:'none'};
try{
  await mkdir(out,{recursive:true});await build({stdin:{contents:`export {WorldCanvasRenderer} from './canvasRenderer.ts';export {hexToWorld} from './geometry.ts';export {GameSimulation,hexKey,hexDistance,SIM_CONFIG} from '@civtransport/sim';`,resolveDir:dir,sourcefile:'stage08-evidence.ts',loader:'ts'},outfile:bundle,bundle:true,format:'esm',platform:'node'});
  const {WorldCanvasRenderer,hexToWorld,GameSimulation,hexKey,hexDistance,SIM_CONFIG}=await import(pathToFileURL(bundle));
  function setup(){
    const sim=new GameSimulation(42),cap=sim.state.cities[0];
    cap.population=65;cap.housingCapacity=100;cap.wealth=300;cap.foodResilienceMonths=5;cap.foodDeliveredThisMonth=30;cap.settlerProgress=100;sim.state.populationLedger.initial=65;
    sim.state.playerMoney=1e6;
    const p=[{q:0,r:0},{q:-1,r:0},{q:-2,r:1},{q:-3,r:1}],q=sim.previewRoadRoute(p,'dirt');assert(q.ok);assert(sim.buildRoadRoute(p,'dirt',q.cost).ok);
    for(let i=0;i<25;i++){const v=sim.buyVehicle('donkey',p[0]).vehicle;assert(v);assert(sim.assignOrder(v.id,{origin:p.at(-1),destination:p[0],cargo:'food',repeat:true}).ok);}
    return sim;
  }
  const c=canvas(W,H);
  let sim=setup(),r=new WorldCanvasRenderer(c,sim);r.resize();
  for(let i=0;i<100&&!(r.tileArt.ready&&r.transportArt.ready&&r.buildingArt.ready);i++)await new Promise(r=>setTimeout(r,30));
  assert(r.tileArt.ready&&r.transportArt.ready&&r.buildingArt.ready);
  sim.step(17);assert(sim.state.expeditions.some(g=>g.kind==='adventurer'));assert(sim.state.expeditions.some(g=>g.kind==='settler'));
  const photos=[];
  async function capture(name,coord,zoom,selected=null){
    const t=sim.getKnownTile(coord),p=hexToWorld(t.q,t.r,t.elevation);r.camera={...p,zoom};
    r.render(sim.state.elapsedSeconds,0,{...overlay,selectedVehicleId:selected});
    await writeFile(resolve(out,name+'.jpg'),c.toBuffer('image/jpeg',86));photos.push({name,coord:hexKey(coord),zoom,known:Object.keys(sim.state.discovered).length,groups:sim.state.expeditions.length});
  }
  for(const g of sim.state.expeditions){await capture(g.kind+'-in-transit',g.pos,1.3,g.id);
    const pos=r.expeditionPositions.get(g.id),screen=r.worldToScreen(pos.x,pos.y-6);assert.equal(r.pickExpeditionAtScreen(screen.x,screen.y),g.id);
    await capture(g.kind+'-closeup',g.pos,2.8,g.id);}
  r.camera={x:0,y:0,zoom:.62};for(let i=0;i<10;i++)r.render(17,0,overlay);
  const samples=[],groups=[],start=performance.now();let last=start;
  while(performance.now()-start<10000){
    const t=performance.now(),dt=Math.min(.1,(t-last)/1000);last=t;sim.step(dt);r.render((t-start)/1000,dt,overlay);
    samples.push(performance.now()-t);groups.push(sim.state.expeditions.length);
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,1000/30-(performance.now()-t))));
  }
  samples.sort((a,b)=>a-b);
  const benchmark={seed:42,tiles:sim.state.tiles.size,viewport:[W,H],dpr:1,zoom:.62,activeVehicles:sim.state.vehicles.length,minGroups:Math.min(...groups),maxGroups:Math.max(...groups),frames:samples.length,meanMs:samples.reduce((a,b)=>a+b,0)/samples.length,p95Ms:samples[Math.ceil(samples.length*.95)-1]};
  await capture('overview-with-parties',sim.state.cities[0].center,.62);
  // Replay the same seeded fixture independently of the timed render run so
  // image encoding and the exact founding capture cannot pollute timings.
  sim=setup();r=new WorldCanvasRenderer(c,sim);r.resize();
  for(let i=0;i<100&&!(r.tileArt.ready&&r.transportArt.ready&&r.buildingArt.ready);i++)await new Promise(r=>setTimeout(r,30));
  assert(r.tileArt.ready&&r.transportArt.ready&&r.buildingArt.ready);sim.step(17);
  let beforeSurvey=null;
  for(let i=0;i<5760&&sim.state.cities.length<2;i++){
    const g=sim.state.expeditions.find(g=>g.kind==='settler');
    if(!beforeSurvey&&g?.target&&g.nextPos&&hexKey(g.target)===hexKey(g.nextPos)&&g.progress>.9){
      beforeSurvey={known:Object.keys(sim.state.discovered).length,center:hexKey(g.target)};
      await capture('before-founding',g.target,1.3,g.id);
    }
    sim.step(.025);
  }
  assert(sim.state.cities.length>1);assert(beforeSurvey);
  const child=sim.state.cities[1],event=sim.state.expeditionEvents.find(e=>e.action==='found');
  assert(event?.revealed?.length>0);
  const disk=[...sim.state.tiles.values()].filter(t=>hexDistance(child.center,t)<=SIM_CONFIG.SETTLEMENT_DISCOVERY_RADIUS);
  assert(disk.every(t=>sim.isDiscovered(t)));assert(event.revealed.every(k=>hexDistance(child.center,sim.state.tiles.get(k))<=3));
  await capture('new-settlement',child.center,1.3);
  const survey={...beforeSurvey,after:Object.keys(sim.state.discovered).length,radius:SIM_CONFIG.SETTLEMENT_DISCOVERY_RADIUS,disk:disk.length,newAtFounding:event.revealed};
  const trace={backend:'production renderer + native Canvas2D; no browser DOM/GPU/mobile',fixture:'normal fog; accelerated capital gates and 25 funded repeating donkeys',benchmark,photos,survey};
  await writeFile(resolve(out,'renderer-trace.json'),JSON.stringify(trace,null,2)+'\n');console.log(JSON.stringify(trace,null,2));
}finally{await rm(bundle,{force:true});}
