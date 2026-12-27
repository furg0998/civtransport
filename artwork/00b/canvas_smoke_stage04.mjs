/** Stage 04 real simulation evidence, with production renderer screenshots
 * using an optional Node Canvas2D backend. No browser DOM is simulated.
 * npm run build && CANVAS_MODULE=/path/to/@napi-rs/canvas node artwork/00b/canvas_smoke_stage04.mjs
 */
import assert from 'node:assert/strict';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const {createCanvas,Image}=createRequire(import.meta.url)(process.env.CANVAS_MODULE||'@napi-rs/canvas');
const W=1200,H=800,dir=resolve('packages/web/src/renderer'),bundle=resolve(dir,'.stage04-renderer-evidence.mjs');
const out=resolve(process.env.CIV_STAGE04_OUT||'docs/evidence/stage-04');
const makeCanvas=(w,h)=>{const c=createCanvas(w,h);c.getBoundingClientRect=()=>({width:c.width,height:c.height,left:0,top:0});return c;};
globalThis.window={devicePixelRatio:1,location:{search:''}};
globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return makeCanvas(1,1);}};
globalThis.Image=class FileImage extends Image{
  set src(value){super.src=readFileSync(fileURLToPath(value));}
};
const overlay={hoveredHex:null,selectedHex:null,selectedVehicleId:null,roadDraft:null,roadBlockedReason:null,
  routePreview:null,orderOriginHex:null,orderMode:'none'};
try{
  await mkdir(out,{recursive:true});
  await build({stdin:{contents:`
    export {WorldCanvasRenderer} from './canvasRenderer.ts';
    export {hexToWorld} from './geometry.ts';
    export {vehicleDetails} from '../ui/vehicleDetails.ts';
    export {GameSimulation,SIM_CONFIG,VEHICLE_DEFS,preciseMoney} from '@civtransport/sim';
    export {A,B,FARM,RELAY,MID,HOUSE,ADJACENT_STATION,orderFixture,buy,order,until} from '../../../sim/tests/orderFixtures.ts';
  `,resolveDir:dir,sourcefile:'stage04-evidence.ts',loader:'ts'},outfile:bundle,bundle:true,format:'esm',platform:'node'});
  const {WorldCanvasRenderer,hexToWorld,vehicleDetails,GameSimulation,SIM_CONFIG,VEHICLE_DEFS,preciseMoney,A,B,FARM,RELAY,MID,HOUSE,ADJACENT_STATION,orderFixture,buy,order,until}=await import(pathToFileURL(bundle));
  const deliveries=s=>s.state.recentEvents.filter(e=>e.kind==='delivery');
  const summary=(s,vs)=>({time:s.state.elapsedSeconds,playerMoney:s.state.playerMoney,metrics:structuredClone(s.state.metrics),
    cities:s.state.cities.map(({id,name,totalDeliveriesReceived,foodDeliveredThisMonth,wealth})=>({id,name,totalDeliveriesReceived,foodDeliveredThisMonth,wealth})),
    vehicles:vs.map(v=>({details:vehicleDetails(s,v),vehicle:structuredClone(v)})),events:structuredClone(deliveries(s))});
  // Real seed-42 terrain/industries and ordinary player construction.
  const sim=new GameSimulation(42,undefined,{discovery:'all'});sim.state.playerMoney=10000;
  const cap={q:0,r:0},foodSite={q:-3,r:1},woodSite={q:-1,r:-3};
  const paths=[[cap,{q:-1,r:0},{q:-2,r:1},foodSite],[cap,{q:0,r:-1},{q:0,r:-2},{q:-1,r:-2},woodSite]];
  for(const path of paths)for(let i=1;i<path.length;i++)assert(sim.connectHexes(path[i-1],path[i]).ok);
  const food=buy(sim,'donkey',foodSite),wood=buy(sim,'horse',woodSite);
  order(sim,food,foodSite,cap,'food',false);
  order(sim,wood,woodSite,cap,'wood',true);
  const canvas=makeCanvas(W,H),r=new WorldCanvasRenderer(canvas,sim);
  r.resize();r.camera={x:-55,y:-30,zoom:3.2};
  for(let i=0;i<100&&!r.tileArt.ready;i++)await new Promise(r=>setTimeout(r,30));
  assert(r.tileArt.ready&&r.transportArt.ready&&r.buildingArt.ready);
  const render=async(name,selected=null,showTransportBars=false)=>{
    r.render(sim.state.elapsedSeconds,0,{...overlay,selectedVehicleId:selected,showTransportBars});
    assert.equal(r.stats.art.pixelTransporters,2);
    await writeFile(resolve(out,name+'.jpg'),canvas.toBuffer('image/jpeg',83));
  };
  until(sim,()=>food.state==='to_destination'&&wood.state==='to_destination'&&food.edgeProgress>.25&&wood.edgeProgress>.05);
  const simultaneous=summary(sim,[food,wood]);
  assert(food.cargoKind==='food'&&wood.cargoKind==='wood');
  assert.equal(sim.state.metrics.totalRevenue,0);
  await render('01-concurrent');
  await render('05-transport-bars',null,true);
  await render('02-food-selected',food.id);
  await render('03-wood-selected',wood.id);
  until(sim,()=>food.tripsCompleted===1&&wood.tripsCompleted>=1);
  const completed=summary(sim,[food,wood]);assert(food.state==='idle'&&wood.order?.repeat);
  assert.equal(preciseMoney(completed.events.reduce((sum,e)=>sum+e.amount,0)),sim.state.metrics.totalRevenue);
  assert.equal(preciseMoney(food.totalEarned+wood.totalEarned),sim.state.metrics.totalRevenue);
  await render('04-after-deliveries',wood.id);

  // Exact controlled fixture: real orders on reciprocal roads between two halls.
  const mail=orderFixture(),courier=buy(mail,'runner',A);
  const bad=[];
  for(const [origin,destination] of [[RELAY,B],[A,HOUSE],[A,RELAY],[A,ADJACENT_STATION]]){
    const result=mail.assignOrder(courier.id,{origin,destination,cargo:'mail',repeat:false});
    assert.equal(result.ok,false);bad.push({origin,destination,result});
  }
  mail.step(2);assert.equal(mail.state.metrics.totalRevenue,0);
  const invalidMail={attempts:bad,after:summary(mail,[courier])};
  order(mail,courier,A,B,'mail');
  until(mail,()=>courier.cargoAmount>0);
  const mailLoaded=summary(mail,[courier]);
  const redirect=mail.assignOrder(courier.id,{origin:B,destination:A,cargo:'mail',repeat:false});
  assert.equal(redirect.ok,false);
  until(mail,()=>courier.tripsCompleted===1);
  const mailDelivered=summary(mail,[courier]);assert.equal(mailDelivered.events.length,1);

  // Ox has legal endpoints but an intervening dirt tile; can't be assigned.
  const ox=orderFixture('cobble'),cart=buy(ox,'ox_cart',FARM);
  ox.getTile(MID).roadSurface='dirt';
  const oxRejected=ox.assignOrder(cart.id,{origin:FARM,destination:B,cargo:'food',repeat:false});
  assert.equal(oxRejected.ok,false);ox.step(2);assert.equal(ox.state.metrics.totalRevenue,0);
  const invalidOx={result:oxRejected,invalidTile:MID,after:summary(ox,[cart])};
  assert(ox.upgradeRoad(MID,'cobble').ok);
  order(ox,cart,FARM,B,'food');
  until(ox,()=>cart.tripsCompleted===1);
  const oxDelivered=summary(ox,[cart]);assert.equal(oxDelivered.events.length,1);

  const roster=[];
  for(const kind of Object.keys(VEHICLE_DEFS)){
    const s=orderFixture(kind==='ox_cart'?'cobble':'dirt'),v=buy(s,kind,FARM);
    order(s,v,FARM,A,'food');until(s,()=>v.cargoAmount>0);
    const units=v.cargoAmount;until(s,()=>v.tripsCompleted===1);
    roster.push({kind,units,purchase:v.purchaseCost,payout:v.totalEarned,trips:v.tripsCompleted,delivery:deliveries(s)[0]});
  }
  const data={renderBackend:'production WorldCanvasRenderer, Node Skia Canvas2D; not browser DOM',
    seed:42,simultaneous,completed,invalidMail,mailLoaded,redirect,mailDelivered,invalidOx,oxDelivered,roster};
  await writeFile(resolve(out,'order-trace.json'),JSON.stringify(data,null,2));
  console.log(JSON.stringify({simultaneous:simultaneous.vehicles.map(v=>v.details),completed:completed.vehicles.map(v=>v.details),
    events:completed.events,invalidMail:bad.map(x=>x.result.reason),mailDelivery:mailDelivered.events,oxRejected,oxDelivery:oxDelivered.events,roster},null,2));
}finally{await rm(bundle,{force:true});}
