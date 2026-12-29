// Run against the compiled source of the exact historical commit; no hand-written snapshots.
// node scripts/capture-save-fixture.mjs /path/to/sim/dist/index.js legacy|section10 output.json.gz
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const [source,kind,output]=process.argv.slice(2);
const {GameSimulation,hexKey,hexNeighbor,WaterRouter,newCargoLot}=await import(pathToFileURL(resolve(source)));
const sim=new GameSimulation(42,15,{mode:kind==='legacy'?'peaceful':'conflict'});
const must=(result)=>{if(!result.ok)throw Error(result.reason);return result.vehicle;};
const path=[{q:0,r:0},{q:-1,r:0},{q:-2,r:1},{q:-3,r:1}];
const c=sim.state.cities[0];
// Explicit deterministic QA setup, then use real simulation actions and tick state.
sim.state.playerMoney=10000;
c.population=65;c.housingCapacity=100;c.wealth=300;c.foodDeliveredThisMonth=30;c.foodResilienceMonths=5;c.settlerProgress=100;
sim.state.populationLedger.initial=65;
for(let i=1;i<path.length;i++)must(sim.connectHexes(path[i-1],path[i],false,'dirt'));
const sold=must(sim.buyVehicle('runner',path[0]));must(sim.sellVehicle(sold.id));
const v=must(sim.buyVehicle('donkey',path.at(-1)));
must(sim.assignOrder(v.id,{origin:path.at(-1),destination:path[0],cargo:'food',repeat:true}));
must(sim.sponsorCivTech());
if(kind==='legacy')must(sim.researchPlayerTech('pack_saddles'));
sim.step(17.013);
if(kind==='section10'){
  for(let i=0;i<24&&!sim.previewPlayerResearch('pack_saddles').ok;i++)sim.simulateMonths(1);
  must(sim.researchPlayerTech('pack_saddles'));
  for(let i=0;i<24&&!sim.previewPlayerResearch('surveying').ok;i++)sim.simulateMonths(1);
  must(sim.researchPlayerTech('surveying'));
  for(let i=0;i<36&&!sim.state.conflict.camps.length;i++)sim.simulateMonths(1);
  if(!sim.state.conflict.camps.length)throw Error('no seeded conflict camp');
  // Build a real navigable wharf pair using the discovered-map/full-map QA option
  // only for this fixture. The separate ordinary fixture retains fog.
  sim.revealFromObservation(path[0],30);
  const banks=[...sim.state.tiles.values()].filter(t=>sim.previewWharf(t).ok);
  const a=banks[0];must(sim.buildWharf(a));
  const b=banks.slice(1).find(t=>sim.wharfDockEdges(t).some(d=>new WaterRouter(sim.state.tiles).find(sim.dockWater(a),hexNeighbor(t,d),1)?.path.length>=4));
  if(!b)throw Error('no navigable banks');
  const edge=sim.wharfDockEdges(b).find(d=>new WaterRouter(sim.state.tiles).find(sim.dockWater(a),hexNeighbor(b,d),1)?.path.length>=4);
  must(sim.buildWharf(b,edge));
  a.stockpile.food=10;a.stockpile.wood=10;
  sim.state.stationCargoLots[hexKey(a)]={food:[newCargoLot(sim.state,'food',10,path[3],null,0,false)],wood:[newCargoLot(sim.state,'wood',10,{q:-1,r:-3},null,0,false)]};
  const barge=must(sim.buyVehicle('barge',a));
  must(sim.assignBargeOrder(barge.id,{repeat:false,stops:[{wharf:a,load:['food','wood'],unload:[]},{wharf:b,load:[],unload:['food','wood']}]}));
  for(let i=0;i<10000&&!(barge.cargoLots.length===2&&barge.nextPos&&barge.edgeProgress>0);i++)sim.step(.025);
  if(barge.cargoLots.length!==2||!barge.nextPos)throw Error('missing mixed cargo in motion');
}
const view={camera:{x:120,y:44,zoom:.62},speed:3,paused:true,tooltipsEnabled:false,showTransportBars:true};
const value={version:1,savedAt:12345,simulation:sim.snapshot(),view};
// Same explicit scalars as the Section 11 payload contract, preserving undefined.
const json=JSON.stringify(value,(_,v)=>v===undefined?{'$civtransport':'undefined'}:Object.is(v,-0)?{'$civtransport':'-0'}:v);
writeFileSync(output,gzipSync(json));
console.log(kind,{month:sim.state.monthIndex,tiles:sim.state.tiles.size,vehicles:sim.state.vehicles.length,expeditions:sim.state.expeditions.length,deliveries:sim.state.cargoHistory.length,tech:sim.state.playerTechsUnlocked,project:sim.state.cities[0].activeProject?.kind,conflict:sim.state.conflict?.camps.length});
