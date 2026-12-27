// Reproducible combined 06a–06e evidence, no browser or mock screenshots.
// npm run build && node artwork/00b/economics_evidence_stage06extensions.mjs <new-output.json>
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {GameSimulation,advanceStamina,enduranceSpeeds,CARGO_WEIGHTS,VEHICLE_WEIGHT_LIMITS,
  cargoCapacity,VEHICLE_DEFS,CARGO_TIME_PROFILES,cargoPayment,paymentRetention,companyFinancials,
  operatingTotals,estimateRoundTrip,hexKey} from '../../packages/sim/dist/index.js';
const out=resolve(process.argv[2]||'docs/evidence/stage-06extensions/combined-trace.json');
const kinds=Object.keys(VEHICLE_DEFS),cargos=['mail','food','wood','stone'];
const capacity=kinds.map(kind=>({kind,base:cargos.map(c=>cargoCapacity(kind,c,[])),upgraded:cargos.map(c=>cargoCapacity(kind,c,['pack_saddles','reinforced_axles']))}));
const fatigue=kinds.map(kind=>({kind,profiles:['plains','hills','forest','mountain','marsh','river'].map(terrain=>({
 terrain,samples:[0,.5,1,4,15,20,30].map(distance=>({distance,stamina:advanceStamina(kind,1,1,distance,terrain,1)}))})),
 stationary:[0,3,6,12,15].map(seconds=>({seconds,stamina:advanceStamina(kind,0,seconds,0,'plains',1)}))}));
const mixed={runner:advanceStamina('runner',advanceStamina('runner',1,1,1,'hills',1),1,2,'plains',1),
 trafficRecovery:advanceStamina('runner',.4,1,enduranceSpeeds('runner',.4,1.45).sustainable/2,'hills',1.45,true)};
const curves=cargos.map(cargo=>({cargo,profile:CARGO_TIME_PROFILES[cargo],samples:[2,10,25].flatMap(distance=>[.2,.6].map(speed=>({distance,speed,seconds:distance/speed,
 ...cargoPayment(cargo,1,distance,distance/speed),neutral:cargoPayment(cargo,1,distance,distance/speed,1,1,true)})))}));
const capital={q:0,r:0},farm={q:-3,r:1},wood={q:-1,r:-3},stone={q:3,r:-2};
const farmRoute=[capital,{q:-1,r:0},{q:-2,r:1},farm],woodRoute=[capital,{q:0,r:-1},{q:0,r:-2},{q:-1,r:-2},wood],stoneRoute=[capital,{q:1,r:0},{q:2,r:-1},stone];
const route=(s,p)=>{for(let i=1;i<p.length;i++){const r=s.connectHexes(p[i-1],p[i]);assert(r.ok,r.reason);}};
const haul=(s,kind,origin,destination,cargo,repeat=false)=>{
 const b=s.buyVehicle(kind,origin);assert(b.ok,b.reason);
 const r=s.assignOrder(b.vehicle.id,{origin,destination,cargo,repeat});assert(r.ok,r.reason);return b.vehicle;
};
const until=(s,fn,seconds=200)=>{for(let i=0;i<seconds/.025;i++){if(fn())return;s.step(.025);}assert(fn(),'fixture timed out');};
const economy=(options={})=>{
 const s=new GameSimulation(42,undefined,{discovery:'all',...options});
 route(s,farmRoute);route(s,woodRoute);route(s,stoneRoute);
 haul(s,'donkey',farm,capital,'food',true);haul(s,'donkey',wood,capital,'wood',true);
 s.simulateMonths(12);haul(s,'donkey',stone,capital,'stone',true);s.simulateMonths(108);
 return {cash:s.state.playerMoney,prosperity:s.getProsperityScore(),cities:s.state.cities.length,metrics:s.state.metrics,finance:companyFinancials(s.state)};
};
// Scenario C matches original starting city and route, preserves historical comparator.
const unitEconomics=options=>kinds.filter(k=>k!=='ox_cart').map(kind=>{
 const s=new GameSimulation(42,undefined,{discovery:'all',...options});route(s,farmRoute);
 const b=s.buyVehicle(kind,capital);assert(b.ok);assert(s.assignOrder(b.vehicle.id,{origin:farm,destination:capital,cargo:'food',repeat:true}).ok);
 s.simulateMonths(24);const v=b.vehicle,f=operatingTotals(v);return {kind,trips:v.tripsCompleted,units:s.state.metrics.totalUnitsDelivered.food,...f,afterPurchase:f.profit-f.purchase};
});
// Real partial staging with known original cargo. Use isolated real map station not next to a city.
const relay=new GameSimulation(42,undefined,{discovery:'all',operatingCosts:{donkey:{perHex:.7,perSecond:.01}}});relay.state.playerMoney=10000;
route(relay,farmRoute);const station={q:-3,r:2};assert(relay.connectHexes(farm,station).ok);assert(relay.buildStation(station).ok);
relay.getTile(station).stockpile.food=77;
const feeder=haul(relay,'donkey',farm,station,'food');
until(relay,()=>feeder.cargoAmount>0);
const pickup=structuredClone(feeder.cargoLots);
until(relay,()=>feeder.cargoAmount===7);
const partial={vehicle:structuredClone(feeder.cargoLots),station:structuredClone(relay.state.stationCargoLots[hexKey(station)]),revenue:relay.state.metrics.totalRevenue};
relay.step(1.2);
const retry={vehicle:structuredClone(feeder.cargoLots),station:structuredClone(relay.state.stationCargoLots[hexKey(station)]),revenue:relay.state.metrics.totalRevenue};
const collector=haul(relay,'donkey',station,capital,'food');until(relay,()=>collector.cargoAmount>0);
const reload=structuredClone(collector.cargoLots);until(relay,()=>collector.state==='idle');
const relayEvidence={pickup,partial,retry,reload,deliveries:relay.state.cargoHistory,feeder:operatingTotals(feeder),collector:operatingTotals(collector),company:companyFinancials(relay.state)};
const known=new GameSimulation(42,undefined,{discovery:'all',operatingCosts:{donkey:{perHex:.7,perSecond:.01}}});known.state.playerMoney=10000;
route(known,farmRoute);assert(known.connectHexes(farm,station).ok);assert(known.buildStation(station).ok);
const f=haul(known,'donkey',farm,station,'food');until(known,()=>f.cargoAmount>0);const knownPickup=structuredClone(f.cargoLots);
until(known,()=>f.state==='idle');const knownStage=structuredClone(known.state.stationCargoLots[hexKey(station)]);known.step(24);
const c=haul(known,'donkey',station,capital,'food');until(known,()=>c.cargoAmount>0);const knownReload=structuredClone(c.cargoLots);
until(known,()=>c.state==='idle');const knownRelay={pickup:knownPickup,staged:knownStage,reloaded:knownReload,delivery:known.state.cargoHistory[0],company:companyFinancials(known.state),feeder:operatingTotals(f),collector:operatingTotals(c)};
const shortCash=new GameSimulation(42,undefined,{discovery:'all'});const v=shortCash.buyVehicle('donkey',capital).vehicle;assert(v);shortCash.state.playerMoney=.2;shortCash.step(12);
const cashShortage={cash:shortCash.state.playerMoney,upkeep:v.operating.upkeep,company:companyFinancials(shortCash.state)};
const estimates=cargos.flatMap(cargo=>kinds.flatMap(kind=>['plains','hills'].flatMap(terrain=>[2,10,25].map(distance=>({
 cargo,kind,terrain,distance,result:estimateRoundTrip({kind,cargo,terrain,distance,surface:'cobble',techs:[]})})))));
const negative=estimateRoundTrip({kind:'runner',cargo:'stone',terrain:'hills',distance:25,surface:'dirt',techs:[],operatingCosts:{runner:{perHex:2,perSecond:1}}});
const trace={seed:42,CARGO_WEIGHTS,VEHICLE_WEIGHT_LIMITS,capacity,fatigue,mixed,curves,relay:relayEvidence,knownRelay,cashShortage,
 economy:{neutral:economy({neutralWeights:true,legacyPayout:true}),actual:economy()},unitEconomics:{neutral:unitEconomics({neutralWeights:true,legacyPayout:true}),actual:unitEconomics({})},estimates,negative};
await mkdir(dirname(out),{recursive:true});await writeFile(out,JSON.stringify(trace)+'\n',{flag:'wx'});
console.log(JSON.stringify({actual:trace.economy.actual,unitEconomics:trace.unitEconomics.actual,negative},null,2));
