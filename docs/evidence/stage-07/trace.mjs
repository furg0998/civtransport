// Run from repo root after npm run build: node docs/evidence/stage-07/trace.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { GameSimulation, generateWorld, FIXED_PLACEMENTS, hexKey, hexDistance, hexNeighbor, nearFreshwater, navigableWater,
  isRoadSurfaceAllowedOnTerrain, canAddRoadEdge, estimateRoundTrip, estimateWaterwayTrip, companyFinancials } from '../../../packages/sim/dist/index.js';
const seeds=[];
for(let seed=30;seed<50;seed++){
  const coastal=seed%2===0,{tiles,cities}=generateWorld(seed,15,{coastal});
  const water=[...tiles.values()].filter(t=>t.water).map(t=>[t.q,t.r,t.water.kind,t.water.mask,t.water.downstream??null,t.water.freshwater]);
  const histogram=[0,0,0,0];for(const t of tiles.values()){const d=[0,1,2].find(d=>nearFreshwater(tiles,t,d));histogram[d??3]++;}
  seeds.push({seed,coastal,tileCount:tiles.size,capital:cities[0].center,freshwaterDistanceHistogram:histogram,water});
}
function dryPath(s,from,to){
  const start=s.getTile(from),end=s.getTile(to);if(!start||!end)return null;
  const queue=[start],prev=new Map([[hexKey(start),null]]);
  for(let i=0;i<queue.length;i++){
    const t=queue[i];
    if(t===end){const result=[];let x=t;while(x){result.push({q:x.q,r:x.r});x=prev.get(hexKey(x));}const path=result.reverse(),quote=s.previewRoadRoute(path,'dirt');return quote.valid&&quote.ok?path:null;}
    for(let d=0;d<6;d++){const n=s.getTile(hexNeighbor(t,d));
      if(!n||n.terrain==='river'||!isRoadSurfaceAllowedOnTerrain(n.terrain,'dirt')||prev.has(hexKey(n))||!canAddRoadEdge(t,d)||!canAddRoadEdge(n,(d+3)%6))continue;
      prev.set(hexKey(n),t);queue.push(n);
    }
  }
  return null;
}
const seed=42,base=new GameSimulation(seed);base.state.playerMoney=10000;
const city=base.state.cities[0].center;
const bank=[...base.state.tiles.values()].filter(t=>base.previewWharf(t).ok);
const nearCity=bank.map(t=>({t,path:dryPath(base,t,city)})).filter(x=>x.path&&x.path.length<=7);
const feedback=process.argv.includes("--owner-feedback");
// Replay the original, committed selection so faster barges cannot change the comparison route.
let chosen=feedback?JSON.parse(readFileSync("docs/evidence/stage-07/economy-trace.json","utf8")).comparison.chosen:undefined;
if(!feedback)for(const producer of [...base.state.tiles.values()].filter(t=>t.building==='quarry'||t.building==='lumber_camp')){
  const direct=dryPath(base,producer,city);if(!direct||direct.length<6)continue;
  for(const a of bank.filter(t=>hexDistance(t,producer)<=4)){
    const first=dryPath(base,producer,a);if(!first||first.length>7)continue;
    for(const b of nearCity){
      if(hexDistance(a,b.t)<2)continue;
      for(const e1 of base.wharfDockEdges(a))for(const e2 of base.wharfDockEdges(b.t)){
        a.building='wharf';a.dockEdge=e1;b.t.building='wharf';b.t.dockEdge=e2;
        const seconds=base.bargeRouteSeconds(a,b.t);
        a.building='none';delete a.dockEdge;b.t.building='none';delete b.t.dockEdge;
        if(seconds===null||seconds<12)continue;
        const score=direct.length-first.length-b.path.length;
        if(!chosen||score>chosen.score)chosen={score,producer:{q:producer.q,r:producer.r},cargo:producer.building==='quarry'?'stone':'wood',direct,first,last:b.path,wharfA:{q:a.q,r:a.r},wharfB:{q:b.t.q,r:b.t.r},e1,e2,waterSeconds:seconds};
      }
    }
  }
}
function run(mode){
  const s=new GameSimulation(seed);s.state.playerMoney=10000;
  if(!chosen)return null;
  const road=path=>{const q=s.previewRoadRoute(path,'dirt');if(!q.ok||!s.buildRoadRoute(path,'dirt',q.cost).ok)throw Error('Fixture road failed');};
  const order=(kind,o,d,cargo)=>{const v=s.buyVehicle(kind,o).vehicle;if(!v||!s.assignOrder(v.id,{origin:o,destination:d,cargo,repeat:true}).ok)throw Error('Fixture assignment failed');return v;};
  if(mode==='road'){road(chosen.direct);order('horse_cart',chosen.producer,city,chosen.cargo);}
  else{
    if(!s.buildWharf(chosen.wharfA,chosen.e1).ok||!s.buildWharf(chosen.wharfB,chosen.e2).ok)throw Error('wharf');
    road(chosen.first);road(chosen.last);
    order('horse_cart',chosen.producer,chosen.wharfA,chosen.cargo);
    const boat=s.buyVehicle('barge',chosen.wharfA).vehicle;
    if(!boat||!s.assignBargeOrder(boat.id,{stops:[{wharf:chosen.wharfA,load:[chosen.cargo],unload:[]},{wharf:chosen.wharfB,load:[],unload:[chosen.cargo]}],repeat:true}).ok)throw Error('barge');
    order('horse_cart',chosen.wharfB,city,chosen.cargo);
  }
  const months=[];
  for(let m=1;m<=120;m++){
    s.step(12);
    if(m%12===0)months.push({month:m,money:s.state.playerMoney,units:{...s.state.metrics.totalUnitsDelivered},cities:s.state.cities.map(c=>({center:c.center,pop:c.population,wealth:c.wealth,food:c.foodLastSurplus,resilience:c.foodResilienceMonths})),metrics:{...s.state.metrics},financials:companyFinancials(s.state)});
  }
  const liveLots=[...s.state.vehicles.flatMap(v=>v.cargoLots),...Object.values(s.state.stationCargoLots).flatMap(rec=>Object.values(rec).flat())];
  return {mode,months,final:{cash:s.state.playerMoney,financials:companyFinancials(s.state),vehicles:s.state.vehicles.map(v=>({kind:v.kind,units:v.cargoAmount,earned:v.totalEarned,operating:v.operating,state:v.state})),lots:liveLots.map(l=>({id:l.id,parentId:l.parentId,cargo:l.cargo,units:l.units,source:l.source,pickedUpAt:l.pickedUpAt,transitAgeSeconds:l.transitAgeSeconds,carriedHexes:l.carriedHexes})),creditedRevenue:s.state.vehicles.reduce((n,v)=>n+v.totalEarned,0),creditReconciliation:s.state.vehicles.reduce((n,v)=>n+v.totalEarned,0)-s.state.metrics.totalRevenue,cashReconciliation:s.state.playerMoney-10000-companyFinancials(s.state).netCashChange}};
}
const comparison={chosen,road:run('road'),water:run('water')};
const economics=[];
for(const distance of [2,10,25])for(const cargo of ['mail','food','wood','stone']){
  economics.push({distance,cargo,road:['runner','donkey','horse','horse_cart','ox_cart'].map(kind=>({kind,estimate:estimateRoundTrip({kind,cargo,distance,terrain:'plains',surface:'cobble',techs:[]})})),
    water:['downstream','upstream','calm'].map(direction=>({direction,full:estimateWaterwayTrip({distance,direction,cargos:[{cargo,units:30},{cargo:cargo==='stone'?'wood':'stone',units:30}]}),limited:estimateWaterwayTrip({distance,direction,cargos:[{cargo,supplyPerMonth:1}],feederSeconds:30,feederCosts:20,feederCapital:440})}))});
}
if(!feedback) writeFileSync('docs/evidence/stage-07/hydrology-manifest.json',JSON.stringify({format:'[q,r,kind,mask,downstream,freshwater]; histogram distance 0,1,2,>2',seeds,fixedPlacements:FIXED_PLACEMENTS}));
writeFileSync(feedback?'docs/evidence/stage-07/economy-trace-owner-feedback.json':'docs/evidence/stage-07/economy-trace.json',JSON.stringify({comparison,economics})+'\n');
console.log(JSON.stringify({chosen,road:comparison.road?.final,water:comparison.water?.final},null,2));
