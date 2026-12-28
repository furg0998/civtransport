// npm run build --workspace=@civtransport/sim && node scripts/audit-conflict.mjs --quick
// Uses actual road construction and freight orders; never seeds free military supplies.
import {GameSimulation,MAP_SIZES,hexDistance,hexKey,expeditionRoutes} from '../packages/sim/dist/index.js';
const quick=process.argv.includes('--quick'), seeds=quick?[42]:[0,42,77];
const selected=process.argv.find(s=>s.startsWith('--size='))?.split('=')[1];
const policyArg=process.argv.find(s=>s.startsWith('--policy='))?.split('=')[1];
const policies=policyArg?[policyArg]:['peaceful','none','timely','delayed'];
function supply(sim,city=sim.knownCities[0],cargos=['food','wood','stone']){
  let orders=0;
  for(const cargo of cargos){
    if(sim.knownVehicles.some(v=>v.order?.cargo===cargo&&hexKey(v.order.destination)===hexKey(city.center)&&v.state!=='blocked'))continue;
    const paths=expeditionRoutes(sim.state.tiles,city.center,sim.isDiscovered);
    const candidates=[...paths].filter(([k])=>(sim.state.tiles.get(k).productionRate[cargo]??0)>0)
      .sort((a,b)=>a[1].cost-b[1].cost);
    for(const [key,route] of candidates){
      if(route.path.length<2)continue;
      const q=sim.previewRoadRoute(route.path,'trail');
      if(!q.ok||!sim.buildRoadRoute(route.path,'trail',q.cost).ok)continue;
      const v=sim.buyVehicle('donkey',city.center);
      if(v.ok&&sim.assignOrder(v.vehicle.id,{origin:sim.state.tiles.get(key),destination:city.center,cargo,repeat:true}).ok)orders++;
      break;
    }
  }
  return orders;
}
for(const size of MAP_SIZES.filter(s=>!selected||s.id===selected))for(const seed of seeds)for(const policy of policies){
  const start=performance.now(),sim=new GameSimulation(seed,size.radius,{mode:policy==='peaceful'?'peaceful':'conflict',geography:'regional-v2'});
  let orders=0,peakCamps=0,peakInfantry=0,peakScouts=0,monthsWithAlerts=0;
  if(policy==='timely')orders=supply(sim);
  for(let m=0;m<120;m++){
    if(m===24&&policy==='delayed')orders=supply(sim);
    if(policy==='timely'||policy==='delayed'&&m>=24){
      for(const d of sim.knownDamage)if(d.playerOwned)sim.repairInfrastructure(d.id);
      for(const city of sim.knownCities.filter(x=>sim.cityWarning(x.id)))orders+=supply(sim,city,['wood','stone']);
    }
    sim.simulateMonths(1);
    const c=sim.state.conflict;
    peakCamps=Math.max(peakCamps,c?.camps.length??0);peakInfantry=Math.max(peakInfantry,c?.infantry.length??0);peakScouts=Math.max(peakScouts,c?.scouts.length??0);
    if(c?.alerts.length)monthsWithAlerts++;
  }
  const s=sim.state,c=s.conflict,l=s.populationLedger;
  const residents=s.cities.reduce((n,x)=>n+x.population,0),travellers=s.expeditions.reduce((n,x)=>n+x.people,0),troops=c?.infantry.filter(x=>x.faction==='city').length??0,training=Object.values(c?.defence??{}).reduce((n,d)=>n+d.training.length,0);
  const result={size:size.id,seed,policy,orders,months:s.monthIndex,cities:s.cities.length,residents,travellers,troops,training,
    populationError:residents+travellers+troops+training-(l.initial+l.births-l.deaths+l.legacyCreated),
    playerMoney:s.playerMoney,revenue:s.metrics.totalRevenue,upkeep:s.metrics.totalOperatingPaid,deliveries:s.metrics.totalDeliveries,
    wealth:s.cities.reduce((n,x)=>n+x.wealth,0),discovered:Object.keys(s.discovered).length,foodBalance:s.cities.reduce((n,x)=>n+x.foodLastSurplus,0),
    peakCamps,peakScouts,peakInfantry,monthsWithAlerts,raids:c?.confirmedRaids??0,cleared:c?.clearedCamps??0,cityDeaths:c?.cityDeaths??0,rebelDeaths:c?.rebelDeaths??0,
    damage:c?.damageCount??0,repairs:c?.repairCount??0,paths:c?.pathSearches??0,checks:c?.candidateChecks??0,
    blocked:s.vehicles.filter(v=>v.state==='blocked').length,
    negativeStock:[...s.tiles.values()].some(t=>Object.values(t.stockpile).some(n=>n<0)),
    elapsedMs:Math.round(performance.now()-start)};
  console.log(JSON.stringify(result));
}
